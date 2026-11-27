import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E3 Wave 14 capability-group smoke: browser-in-place equivalence proofs for
 * the four new driver capability groups (upload / timezone+fake-clock /
 * touch / axe), one flux-spec per plan Phase 1 exit criterion. Fixtures are
 * built in-page via ft.evaluate (no dependency on playground routes):
 *
 * - upload: a real `<input type="file">` — bridge.setInputFiles → CDP
 *   DOM.setFileInputFiles → the browser fires `change` with real File objects
 *   (name/size/type asserted from the input itself);
 * - timezone: ft.setTimezone('America/New_York') → Intl resolves the zone and
 *   formats a fixed UTC instant in EST/EDT wall time;
 * - touch: touch listeners on a div — ft.touchscreen.tap fires one
 *   touchstart/touchend; ft.touchscreen.drag fires ≥3 touchmove points;
 * - axe: a known a11y violation (img without alt, rule image-alt) is hit by
 *   ft.axe.run and clears once alt is set;
 * - fake clock: ft.clock.setFixedTime freezes Date.now/new Date (timers keep
 *   running — a setTimeout probe still fires); restore returns Date to the
 *   live clock.
 */

/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. this spec drives kernel/driver capability probes directly (stability, snapshot, screenshot, evalNode) and has zero bare-testid/locator DOM gates. Phase 3 terminal adjudication.
 */

export default async function capabilitySmoke(ft: FtGlobal): Promise<void> {
  // ── 1. setInputFiles (upload group) ──────────────────────────────────────
  await ft.evaluate(`(() => {
    const host = document.createElement('div');
    host.id = 'cap-smoke-upload';
    const input = document.createElement('input');
    input.type = 'file';
    // multiple: browser semantics — a non-multiple input keeps only the first
    // File of DOM.setFileInputFiles (Playwright rejects >1 there instead).
    input.setAttribute('multiple', '');
    input.setAttribute('data-testid', 'cap-smoke-file-input');
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []).map((f) => ({ name: f.name, size: f.size, type: f.type }));
      window.__capSmokeUpload = { count: files.length, files };
    });
    host.appendChild(input);
    document.body.appendChild(host);
    return true;
  })()`);
  await ft.setInputFiles('[data-testid="cap-smoke-file-input"]', [
    { name: 'scene-1.png', mimeType: 'image/png', buffer: new Uint8Array([137, 80, 78, 71, 1, 2, 3]) },
    { name: 'note.txt', mimeType: 'text/plain', buffer: new Uint8Array([104, 105]) },
  ]);
  const upload = await ft.evaluate<{ count: number; files: Array<{ name: string; size: number; type: string }> }>(
    `(() => {
      const probe = window.__capSmokeUpload;
      return probe ? JSON.parse(JSON.stringify(probe)) : null;
    })()`,
  );
  if (!upload || upload.count !== 2) {
    throw new Error(`upload smoke: change event did not deliver 2 files — ${JSON.stringify(upload)}`);
  }
  if (upload.files[0].name !== 'scene-1.png' || upload.files[0].size !== 7 || upload.files[0].type !== 'image/png') {
    throw new Error(`upload smoke: file 0 metadata mismatch — ${JSON.stringify(upload.files[0])}`);
  }
  if (upload.files[1].name !== 'note.txt' || upload.files[1].size !== 2 || upload.files[1].type !== 'text/plain') {
    throw new Error(`upload smoke: file 1 metadata mismatch — ${JSON.stringify(upload.files[1])}`);
  }

  // ── 2. setTimezone (clock/timezone group, half 1) ────────────────────────
  await ft.setTimezone('America/New_York');
  const tz = await ft.evaluate<{ zone: string; formatted: string; offsetHours: number }>(`(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const formatted = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short', hour: 'numeric' }).format(new Date('2026-01-15T12:00:00Z'));
    const offsetHours = -new Date('2026-01-15T12:00:00Z').getHours() + 12 - new Date('2026-01-15T12:00:00Z').getTimezoneOffset() / 60;
    return { zone, formatted, offsetHours: new Date('2026-01-15T12:00:00Z').getTimezoneOffset() };
  })()`);
  if (tz.zone !== 'America/New_York') {
    throw new Error(`timezone smoke: Intl zone ${tz.zone} !== America/New_York`);
  }
  if (!tz.formatted.includes('AM') || !tz.formatted.includes('EST')) {
    throw new Error(`timezone smoke: fixed UTC-noon instant did not format as EST morning — ${tz.formatted}`);
  }
  if (tz.offsetHours !== 300) {
    throw new Error(`timezone smoke: expected EST offset +300min, got ${tz.offsetHours}`);
  }
  await ft.setTimezone('Asia/Shanghai');

  // ── 3. touchscreen (touch group) ─────────────────────────────────────────
  await ft.evaluate(`(() => {
    const target = document.createElement('div');
    target.id = 'cap-smoke-touch';
    target.style.cssText = 'position:fixed;left:0;top:0;width:60px;height:60px;z-index:9999;';
    const log = { touchstart: 0, touchmove: 0, touchend: 0, lastX: -1, lastMoveY: -1 };
    window.__capSmokeTouch = log;
    const count = (ev) => { log[ev.type] += 1; if (ev.touches[0]) { log.lastX = ev.touches[0].clientX; if (ev.type === 'touchmove') log.lastMoveY = ev.touches[0].clientY; } };
    for (const kind of ['touchstart', 'touchmove', 'touchend']) target.addEventListener(kind, count);
    document.body.appendChild(target);
    return true;
  })()`);
  await ft.touchscreen.tap(30, 30);
  const afterTap = await ft.evaluate<{ touchstart: number; touchend: number }>(`JSON.parse(JSON.stringify(window.__capSmokeTouch))`);
  if (afterTap.touchstart !== 1 || afterTap.touchend !== 1) {
    throw new Error(`touch smoke: tap did not produce real TouchEvents — ${JSON.stringify(afterTap)}`);
  }
  await ft.touchscreen.drag({ x: 30, y: 40 }, { x: 30, y: 160 }, { steps: 6 });
  const afterDrag = await ft.evaluate<{ touchstart: number; touchmove: number; touchend: number; lastMoveY: number }>(
    `JSON.parse(JSON.stringify(window.__capSmokeTouch))`,
  );
  if (afterDrag.touchmove < 3 || afterDrag.touchend !== 2) {
    throw new Error(`touch smoke: drag did not produce a touchmove sequence — ${JSON.stringify(afterDrag)}`);
  }
  if (afterDrag.lastMoveY < 150) {
    throw new Error(`touch smoke: drag moves did not reach the drag target — ${JSON.stringify(afterDrag)}`);
  }

  // ── 4. axe.run (axe group) ────────────────────────────────────────────────
  await ft.evaluate(`(() => {
    const fixture = document.createElement('div');
    fixture.id = 'cap-smoke-axe';
    const img = document.createElement('img');
    img.id = 'cap-smoke-axe-img';
    img.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    fixture.appendChild(img);
    document.body.appendChild(fixture);
    return true;
  })()`);
  const violating = await ft.axe.run({ withRules: ['image-alt'] });
  if (!violating.violations.some((violation) => violation.id === 'image-alt' && violation.nodeCount >= 1)) {
    throw new Error(`axe smoke: expected image-alt violation on the alt-less fixture — ${JSON.stringify(violating.violations)}`);
  }
  await ft.evaluate(`(() => {
    document.getElementById('cap-smoke-axe-img').setAttribute('alt', 'red dot');
    return true;
  })()`);
  const cleared = await ft.axe.run({ withRules: ['image-alt'] });
  if (cleared.violations.some((violation) => violation.id === 'image-alt')) {
    throw new Error('axe smoke: image-alt violation persisted after alt was set');
  }
  if (cleared.passes < 1) {
    throw new Error(`axe smoke: summary shape wrong — ${JSON.stringify(cleared)}`);
  }

  // ── 5. fake clock (clock/timezone group, half 2) ─────────────────────────
  await ft.evaluate(`(() => {
    window.__capSmokeTimerFired = false;
    setTimeout(() => { window.__capSmokeTimerFired = true; }, 15);
    return true;
  })()`);
  await ft.clock.setFixedTime(1_782_748_800_000); // 2026-06-30T00:00:00Z
  const frozen = await ft.evaluate<{ now: number; iso: string; timer: boolean }>(`(() => {
    const probe = window.__capSmokeTimerFired;
    return { now: Date.now(), iso: new Date().toISOString(), timer: probe };
  })()`);
  const expectedIso = await ft.evaluate(`new Date(1782748800000).toISOString()`);
  if (frozen.now !== 1_782_748_800_000 || frozen.iso !== expectedIso || frozen.now !== Date.parse('2026-06-29T16:00:00Z')) {
    throw new Error(`clock smoke: Date not frozen at the fixed instant — ${JSON.stringify(frozen)}`);
  }
  // Playwright setFixedTime parity: timers keep running while Date is frozen.
  await new Promise((resolve) => setTimeout(resolve, 60));
  const timerFired = await ft.evaluate(`!!window.__capSmokeTimerFired`);
  if (!timerFired) {
    throw new Error('clock smoke: setTimeout stopped firing under the frozen clock');
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  const stillFrozen = await ft.evaluate<number>(`Date.now()`);
  if (stillFrozen !== 1_782_748_800_000) {
    throw new Error(`clock smoke: Date drifted while frozen — ${stillFrozen}`);
  }
  await ft.clock.restore();
  const restored = await ft.evaluate<number>(`Date.now()`);
  if (restored <= 1_782_748_800_000) {
    throw new Error(`clock smoke: restore did not return the live clock — ${restored}`);
  }

  // ── cleanup + white-box gate ──────────────────────────────────────────────
  await ft.evaluate(`(() => {
    for (const id of ['cap-smoke-upload', 'cap-smoke-touch', 'cap-smoke-axe']) {
      document.getElementById(id)?.remove();
    }
    delete window.__capSmokeUpload;
    delete window.__capSmokeTouch;
    delete window.__capSmokeTimerFired;
    return true;
  })()`);
  expectNoPageErrors(ft);
}
