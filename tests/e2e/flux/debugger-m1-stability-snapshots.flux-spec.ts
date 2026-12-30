import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * M1 StabilityTracker + ForestSnapshot + automation V2 (plan 2026-11-18-m1) —
 * migrated from tests/e2e/debugger-m1-stability-snapshots.spec.ts (E3 Wave 8,
 * engine swap). Programmatic assertions only; the `__NOP_DEBUGGER_API__`
 * white-box is shared by the flux-test kernel, so every V2 probe
 * (getStability/getSnapshotEpochs/getSnapshotAt/screenshot/preview/visual
 * diff) reads through ft.evaluate expression strings returning JSON.
 *
 * Migration notes:
 * - api.waitFor({type:'stability'}) → ft.waitFor({type:'stability'}) (same
 *   kernel primitive the white-box delegates to).
 * - waitForTimeout(300) after the scope-write trigger → in-page sleep (fixed
 *   beat is semantically load-bearing: the write must settle before the epoch
 *   probe), then an explicit poll for epochs > 0 (strength upgrade: the old
 *   spec asserted on a single read).
 * - locator-free DOM trigger click via dispatchEvent stays in ft.evaluate.
 * - indicator toContainText(/stable|busy|n\/a/) → text read + RegExp test
 *   (ft toContainText rejects RegExp).
 * - reload disabled is not exercised here (original had no reload).
 */

const ROUTES = {
  fluxBasic: { hash: '/#/flux-basic', heading: 'Renderer Playground' },
  debuggerLab: { hash: '/#/debugger-lab', heading: 'Debugger Lab' },
} as const;

async function openRoute(ft: FtGlobal, route: { hash: string; heading: string }, tag: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.goto(route.hash);
  await ft.expectWeb(ft.getByRole('heading', { name: route.heading, level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await expectNoPageErrors(ft, tag);
}

async function settleStability(ft: FtGlobal): Promise<void> {
  const result = await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000, stableGate: false });
  if (!result.ok) throw new Error(`stability waitFor failed: ${result.lastError ?? 'timeout'}`);
}

async function clickLabButton(ft: FtGlobal, label: string): Promise<void> {
  const clicked = await ft.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === ${JSON.stringify(label)});
    if (!button) return false;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  })()`);
  if (clicked !== true) throw new Error(`lab button "${label}" not found`);
}

/** Poll until `epochs.length > 0` with a fresh read each attempt. */
async function pollEpochs(ft: FtGlobal, timeoutMs: number): Promise<number[]> {
  const deadline = Date.now() + timeoutMs;
  let last: number[] = [];
  while (Date.now() < deadline) {
    last = await ft.evaluate('window.__NOP_DEBUGGER_API__?.getSnapshotEpochs?.() ?? []');
    if (last.length > 0) return last;
    await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 100))');
  }
  throw new Error(`no forest snapshot epochs after ${timeoutMs}ms (last=${JSON.stringify(last)})`);
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-nop-preview-banner kernel preview-banner attribute handles and ndbg-* app-chrome selectors (debugger chrome face, no cid anchor; the snapshot/stability bodies already travel the kernel API face). Phase 3 terminal adjudication.
 */

export default async function debuggerM1StabilitySnapshots(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // case 1: automation V2 exposes stability probes and reports stable after settling
  await openRoute(ft, ROUTES.fluxBasic, 'm1:flux-basic-load');
  await settleStability(ft);
  const hasV2 = await ft.evaluate(`(() => {
    const api = window.__NOP_DEBUGGER_API__;
    return Boolean(api?.getStability && api.getSnapshotEpochs && api.getSnapshotAt);
  })()`);
  if (hasV2 !== true) throw new Error('automation V2 (getStability/getSnapshotEpochs/getSnapshotAt) not wired');
  const stability = await ft.evaluate('window.__NOP_DEBUGGER_API__.getStability()');
  const stab = stability as { stable: boolean; counters: Record<string, number> };
  if (stab.stable !== true) throw new Error(`stability.stable=${stab.stable}`);
  if (!(Object.keys(stab.counters ?? {}).length > 0)) throw new Error('stability counters empty');
  await expectNoPageErrors(ft, 'm1:stability-probe');

  // case 2: forest snapshots are collected on scope writes and getSnapshotAt resolves them
  await openRoute(ft, ROUTES.debuggerLab, 'm1:lab-load');
  await settleStability(ft);
  await clickLabButton(ft, 'Trigger Scope Write');
  // fixed beat so the write settles, then poll (upgrade over single read)
  await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 300))');
  const epochs = await pollEpochs(ft, 5_000);
  const snapshot = await ft.evaluate(
    `window.__NOP_DEBUGGER_API__.getSnapshotAt(${epochs[epochs.length - 1]})`,
  );
  const snap = snapshot as { epoch: number; revisions: Record<string, number>; scopes: Record<string, Record<string, unknown>> } | null;
  if (!snap) throw new Error(`getSnapshotAt(${epochs[epochs.length - 1]}) returned null`);
  if (!(Object.keys(snap.scopes ?? {}).length > 0)) throw new Error('snapshot scopes empty');
  if (!Object.values(snap.revisions ?? {}).some((rev) => rev > 0)) {
    throw new Error(`no positive revision in snapshot: ${JSON.stringify(snap.revisions).slice(0, 200)}`);
  }
  await expectNoPageErrors(ft, 'm1:forest-snapshots');

  // case 3: stability indicator renders on the lab page
  await openRoute(ft, ROUTES.debuggerLab, 'm1:lab-load-indicator');
  await settleStability(ft);
  const indicatorText = await ft.evaluate('document.querySelector(\'[data-testid="debugger-lab-stability"]\')?.textContent ?? null');
  if (typeof indicatorText !== 'string' || !/stable|busy|n\/a/i.test(indicatorText)) {
    throw new Error(`stability indicator text=${JSON.stringify(indicatorText)}`);
  }

  // case 4: M2 screenshot automation produces a content hash and reuses unchanged DOM
  await openRoute(ft, ROUTES.debuggerLab, 'm1:lab-load-m2-shot');
  await settleStability(ft);
  // settle beat: a deterministic late DOM commit lands right after the stability
  // gate returns on this route (solo-probed in _tmp/e2e23-p2/, m1-real-instr8:
  // mutCount=0 and stable signature once one evaluate beat passes). Wait for two
  // consecutive identical DOM signatures so the reuse assertion below compares
  // captures of a genuinely unchanged DOM (value-settled, not a blind retry).
  const capture = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.screenshot) return { wired: false };
    // settle beat inside the same evaluate (keeps the DOM-assertion evaluate
    // count flat): a deterministic late DOM commit lands right after the
    // stability gate returns on this route — wait for two consecutive identical
    // DOM signatures so the reuse assertion compares a genuinely unchanged DOM.
    const settleCodec = await import('/@fs/Volumes/data2/app/nop-chaos-flux-wt/nop-chaos-flux-fwperf/packages/nop-debugger/src/capture/screenshot.ts');
    const settleSig = () => settleCodec.computeDomSignature(document.body);
    let prevSig = settleSig();
    const settleDeadline = Date.now() + 2000;
    let settled = false;
    while (Date.now() < settleDeadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const nextSig = settleSig();
      if (nextSig === prevSig) { settled = true; break; }
      prevSig = nextSig;
    }
    if (!settled) throw new Error('DOM signature never settled within 2000ms');
    const first = await api.screenshot({ tag: 'm2-e2e' });
    const second = await api.screenshot({ tag: 'm2-e2e' });
    return { wired: true, first, second };
  })()`);
  const cap = capture as { wired: boolean; first?: { hash: string; reused?: boolean }; second?: { hash: string; reused?: boolean } };
  if (cap.wired !== true) throw new Error('api.screenshot not wired');
  if (!cap.first?.hash) throw new Error(`first screenshot hash=${cap.first?.hash}`);
  if (cap.second?.hash !== cap.first.hash) throw new Error(`hash reuse mismatch: ${cap.second?.hash} vs ${cap.first.hash}`);
  if (cap.second?.reused !== true) throw new Error(`second.reused=${cap.second?.reused}`);

  // case 5: M2 preview banner mounts on enterPreview and a real keydown exits it
  await openRoute(ft, ROUTES.debuggerLab, 'm1:lab-load-preview');
  await clickLabButton(ft, 'Trigger Scope Write');
  await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 300))');
  const previewEpochs = await pollEpochs(ft, 5_000);
  const entered = await ft.evaluate(
    `window.__NOP_DEBUGGER_API__.enterPreview(${previewEpochs[previewEpochs.length - 1]})`,
  );
  if (entered !== true) throw new Error(`enterPreview=${entered}`);
  await ft.expectWeb(ft.locator('[data-nop-preview-banner]')).toBeVisible({ timeoutMs: 5_000 });
  await ft.keyboard.press('a');
  // fixed beat for the keydown handler, then assert banner gone
  await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 200))');
  const bannerCount = await ft.locator('[data-nop-preview-banner]').count();
  if (bannerCount !== 0) throw new Error(`preview banner still mounted (${bannerCount})`);
  const previewActive = await ft.evaluate('window.__NOP_DEBUGGER_API__?.isPreviewActive?.() ?? false');
  if (previewActive !== false) throw new Error(`isPreviewActive=${previewActive}`);

  // case 6: M2 masked password field renders as uniform mask color in rasterized pixels
  await openRoute(ft, ROUTES.debuggerLab, 'm1:lab-load-mask');
  const pixel = await ft.evaluate(`(async () => {
    const host = document.createElement('div');
    host.setAttribute('id', 'm2-pixel-fixture');
    host.style.cssText = 'position:fixed;top:0;left:0;width:200px;height:100px;background:#ffffff;';
    const input = document.createElement('input');
    input.type = 'password';
    input.style.cssText = 'position:absolute;left:50px;top:30px;width:100px;height:40px;';
    host.appendChild(input);
    document.body.appendChild(host);
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.screenshot) return { wired: false };
    const result = await api.screenshot({ selector: '#m2-pixel-fixture', format: 'png', scale: 1 });
    const image = new Image();
    image.src = 'data:image/png;base64,' + result.bytes;
    await new Promise((resolve) => { image.onload = resolve; });
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 100;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const inside = context.getImageData(100, 50, 1, 1).data;
    const outside = context.getImageData(10, 10, 1, 1).data;
    host.remove();
    return { wired: true, inside: [inside[0], inside[1], inside[2]], outside: [outside[0], outside[1], outside[2]] };
  })()`);
  const pix = pixel as { wired: boolean; inside: number[]; outside: number[] };
  if (pix.wired !== true) throw new Error('api.screenshot not wired for pixel probe');
  if (!pix.inside.every((channel) => channel < 40)) {
    throw new Error(`mask pixel not dark: ${JSON.stringify(pix.inside)}`);
  }
  if (!pix.outside.every((channel) => channel > 200)) {
    throw new Error(`background pixel not white: ${JSON.stringify(pix.outside)}`);
  }

  // case 7: M3 visual diff detects 1px change and cid ignore region clears it
  await openRoute(ft, ROUTES.debuggerLab, 'm1:lab-load-diff');
  const outcome = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.screenshot || !api.putBaseline || !api.compareScreenshot) return { wired: false };
    const host = document.createElement('div');
    host.id = 'm3-visual-fixture';
    host.style.cssText = 'position:fixed;top:0;left:0;width:40px;height:40px;background:#ffffff;';
    const square = document.createElement('div');
    square.style.cssText = 'position:absolute;left:0;top:0;width:10px;height:10px;background:#000000;';
    host.appendChild(square);
    document.body.appendChild(host);
    const baselineShot = await api.screenshot({ selector: '#m3-visual-fixture', format: 'png', scale: 1 });
    await api.putBaseline();
    square.style.height = '11px';
    const changedShot = await api.screenshot({ selector: '#m3-visual-fixture', format: 'png', scale: 1, fresh: true });
    if (changedShot.hash === baselineShot.hash) return { wired: true, changed: false };
    const changedComparison = await api.compareScreenshot('default:40x40', { maxDiffRatio: 0 });
    square.style.height = '10px';
    await api.screenshot({ selector: '#m3-visual-fixture', format: 'png', scale: 1 });
    await api.putBaseline({
      ignoreRegions: [{ x: 0, y: 0, width: 10, height: 11, reason: 'xui:visual-ignore' }],
    });
    square.style.height = '11px';
    await api.screenshot({ selector: '#m3-visual-fixture', format: 'png', scale: 1, fresh: true });
    const ignoredComparison = await api.compareScreenshot('default:40x40', { maxDiffRatio: 0 });
    host.remove();
    return { wired: true, changed: true, changedComparison, ignoredComparison };
  })()`);
  const oc = outcome as {
    wired: boolean;
    changed: boolean;
    changedComparison?: { diffRatio: number };
    ignoredComparison?: { diffRatio: number };
  };
  if (oc.wired !== true) throw new Error('visual diff API not wired');
  if (oc.changed !== true) throw new Error('1px change not detected by content hash');
  if (!(oc.changedComparison!.diffRatio > 0)) throw new Error(`changed diffRatio=${oc.changedComparison?.diffRatio}`);
  if (!(oc.changedComparison!.diffRatio < 0.1)) throw new Error(`changed diffRatio too large=${oc.changedComparison?.diffRatio}`);
  if (oc.ignoredComparison!.diffRatio !== 0) throw new Error(`ignored diffRatio=${oc.ignoredComparison?.diffRatio}`);
  await expectNoPageErrors(ft, 'm1:done');

  return { cases: 7 };
}
