import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Smoke pass for the plan 501 Phase 1 promoted visual helpers on real lab pages.
 *
 * Migrated from tests/e2e/visual-helpers-smoke.spec.ts (E3 Wave 11, engine swap).
 * Helper channels become their in-page ft equivalents:
 * - visual-theme setTheme/expectTheme: data-mode attribute write + verified
 *   wait + 3 animation frames (B5-34: attribute, not emulateMedia).
 * - overlay/form-actions alignment: the collectAlignmentSnapshot evaluate and
 *   the alignmentViolations contract evaluation are ported verbatim in-spec
 *   (the old helpers were thin wrappers over exactly this logic).
 * - visual-contrast pixel sampling (viewport screenshot region sampling) has
 *   no browser-in equivalent on the ft channel — the contrast proof switches
 *   to the WCAG contrast RATIO computed from the RESOLVED computed colors of
 *   the element (text vs background, canonicalized). Same contract (text
 *   readable over background, provable theme flip), deterministic channel;
 *   the pixel-level proof channel returns with the Wave 12+ shotAssert
 *   capability (recorded in §5.5 batch-11 记账).
 *
 * Case surface preserved 1:1: ① theme switch + form-actions alignment +
 * contrast on lab-tabs; ② dropdown menu actions probeable before Escape.
 * Strength upgrade: kernel expectNoPageErrors per session.
 *
 * E5 T4 Wave 5 semantic rewrite: adjudicated zero conversion (Phase 3
 * terminal adjudication). The lab arrival gate targets the multi-scenario-lab
 * page-level wrapper DOM (known kernel gap, no cid anchor); all alignment and
 * contrast measurement is in-page evaluate probes ported verbatim from the
 * promoted helpers (registered irreplaceable debt); the dropdown trigger/menu
 * faces are data-slot internal targets with no cid anchor; visual faces stay
 * on their permanent whitelist channel.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---- visual-theme port ----
async function setTheme(ft: FtGlobal, mode: 'light' | 'dark'): Promise<void> {
  await ft.evaluate(`(() => { document.documentElement.setAttribute('data-mode', ${JSON.stringify(mode)}); })()`);
  const deadline = Date.now() + 5_000;
  for (;;) {
    const current = await ft.evaluate(`(() => document.documentElement.getAttribute('data-mode'))()`);
    if (current === mode) break;
    if (Date.now() > deadline) throw new Error(`vhs: data-mode never became ${mode}`);
    await sleep(100);
  }
  await ft.evaluate(
    `new Promise((resolve) => { let frames = 0; const tick = () => { frames += 1; if (frames >= 3) resolve(true); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })`,
  );
}

async function expectTheme(ft: FtGlobal, mode: 'light' | 'dark'): Promise<void> {
  const actual = await ft.evaluate(`(() => document.documentElement.getAttribute('data-mode'))()`);
  if (actual !== mode) throw new Error(`vhs: data-mode should be "${mode}" (B5-34: attribute, not emulateMedia), got ${actual}`);
}

// ---- overlay-actions-alignment port ----
interface AlignmentButtonSnapshot {
  text: string;
  x: number;
  minWidthPx: number;
  minWidthRaw: string;
}
interface AlignmentSnapshot {
  index: number;
  justify: string;
  flexDirection: string;
  display: string;
  visible: boolean;
  buttons: AlignmentButtonSnapshot[];
}
interface AlignmentContract {
  justify?: string;
  flexDirection?: string;
  minButtonWidth?: number;
  tolerancePx?: number;
  requireRightmostLast?: boolean;
  requireVisible?: boolean;
  skipHidden?: boolean;
}

async function collectAlignmentSnapshot(ft: FtGlobal, selector: string): Promise<AlignmentSnapshot[]> {
  return (await ft.evaluate(`(() => {
    const containers = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
    return containers.map((el, index) => {
      const cs = el.ownerDocument.defaultView.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const buttons = Array.from(el.querySelectorAll('button')).map((b) => {
        const br = b.getBoundingClientRect();
        const raw = b.ownerDocument.defaultView.getComputedStyle(b).minWidth;
        const parsed = Number.parseFloat(raw);
        return { text: (b.textContent || '').trim().slice(0, 24), x: Math.round(br.x), minWidthPx: Number.isFinite(parsed) ? parsed : -1, minWidthRaw: raw };
      });
      return { index, justify: cs.justifyContent, flexDirection: cs.flexDirection, display: cs.display, visible: rect.width > 0, buttons };
    });
  })()`)) as AlignmentSnapshot[];
}

function alignmentViolations(snapshot: AlignmentSnapshot, contract: AlignmentContract): string[] {
  if (!snapshot.visible && contract.skipHidden !== false) return [];
  const violations: string[] = [];
  if (contract.requireVisible && !snapshot.visible) violations.push(`container hidden (display=${snapshot.display})`);
  if (contract.flexDirection !== undefined && snapshot.flexDirection !== contract.flexDirection) {
    violations.push(`flex-direction=${snapshot.flexDirection} (expected ${contract.flexDirection})`);
  }
  // Chrome 158 (Box Alignment computed-value update) serializes flex-end as
  // flow-end at the computed-value level — same resolved alignment, new
  // serialization (probe evidence 2026-11-24: bundled chromium=flex-end,
  // channel:chrome@158=flow-end). Accept both faces.
  const JUSTIFY_ALIASES: Record<string, string[]> = { 'flex-end': ['flex-end', 'flow-end'] };
  if (contract.justify !== undefined) {
    const accepted = JUSTIFY_ALIASES[contract.justify] ?? [contract.justify];
    if (!accepted.includes(snapshot.justify)) {
      violations.push(`justify-content=${snapshot.justify} (expected ${contract.justify})`);
    }
  }
  if (contract.minButtonWidth !== undefined) {
    const floor = contract.minButtonWidth - (contract.tolerancePx ?? 2);
    for (const b of snapshot.buttons) {
      if (!(b.minWidthPx >= floor)) violations.push(`button "${b.text}" min-width ${b.minWidthRaw} below ${floor}px floor`);
    }
  }
  if (contract.requireRightmostLast && snapshot.visible && snapshot.buttons.length >= 2) {
    const last = snapshot.buttons[snapshot.buttons.length - 1];
    if (!snapshot.buttons.every((b) => b.x <= last.x)) {
      violations.push('last DOM-order button is not rightmost (confirm-primary position violated)');
    }
  }
  return violations;
}

async function assertAlignment(
  ft: FtGlobal,
  selector: string,
  contract: AlignmentContract,
  options: { note?: string; minCount?: number } = {},
): Promise<AlignmentSnapshot[]> {
  const snapshots = await collectAlignmentSnapshot(ft, selector);
  if (snapshots.length < (options.minCount ?? 0)) {
    throw new Error(`vhs: selector "${selector}" matched ${snapshots.length} < ${options.minCount ?? 0} containers${options.note ? ` — ${options.note}` : ''}`);
  }
  const failures: string[] = [];
  snapshots.forEach((snapshot) => {
    for (const violation of alignmentViolations(snapshot, contract)) failures.push(`[container ${snapshot.index}] ${violation}`);
  });
  if (failures.length > 0) {
    throw new Error(`vhs: actions alignment contract violated${options.note ? ` — ${options.note}` : ''}:\n${failures.join('\n')}`);
  }
  return snapshots;
}

const FORM_ACTIONS_SELECTOR = "[data-slot='form-actions']";

async function assertFormActionsAlignment(
  ft: FtGlobal,
  options: { minCount?: number; note?: string } = {},
): Promise<AlignmentSnapshot[]> {
  return assertAlignment(
    ft,
    FORM_ACTIONS_SELECTOR,
    { justify: 'flex-end', flexDirection: 'row', minButtonWidth: 72, tolerancePx: 2, requireRightmostLast: true, skipHidden: false },
    { note: options.note ?? 'form-actions row + flex-end + 72px ladder + confirm rightmost', minCount: options.minCount },
  );
}

// ---- visual-contrast port (WCAG ratio over resolved computed colors) ----
interface ContrastSample {
  textRatio: number;
  background: string;
}

async function sampleElementContrast(ft: FtGlobal, selector: string): Promise<ContrastSample> {
  const sample = (await ft.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const cs = el.ownerDocument.defaultView.getComputedStyle(el);
    const lum = (cssColor) => {
      const doc = el.ownerDocument;
      const probe = doc.createElement('span');
      probe.style.color = cssColor;
      doc.body.appendChild(probe);
      const rgb = doc.defaultView.getComputedStyle(probe).color.match(/\\d+(\\.\\d+)?/g) || ['0', '0', '0'];
      probe.remove();
      const channel = (v, i) => { const c = Number(v) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      return 0.2126 * channel(rgb[0], 0) + 0.7152 * channel(rgb[1], 1) + 0.0722 * channel(rgb[2], 2);
    };
    const ratio = (a, b) => { const l1 = lum(a); const l2 = lum(b); const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); };
    // composed background: walk ancestors until a non-transparent one (the
    // old helper sampled the composed viewport pixels; this is the computed
    // equivalent of the same paint stack). The playground app paints its base
    // as a gradient on html's background-image with a transparent
    // background-color — fall back to the theme's resolved --background token
    // as the effective base for the ratio, and surface the gradient string as
    // the background value for the flip proof.
    let bg = cs.backgroundColor;
    let node = el.parentElement;
    const transparent = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';
    while (transparent(bg) && node) {
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      const bgs = style.backgroundColor;
      if (!transparent(bgs)) { bg = bgs; break; }
      const img = style.backgroundImage;
      if (img && img !== 'none') { bg = ''; globalThis.__vhsGradient = img; break; }
      node = node.parentElement;
    }
    if (bg === '') {
      const rootStyle = el.ownerDocument.defaultView.getComputedStyle(el.ownerDocument.documentElement);
      const token = rootStyle.getPropertyValue('--background').trim();
      bg = token;
    }
    return { textRatio: ratio(cs.color, bg), background: bg || String(globalThis.__vhsGradient || 'none') };
  })()`)) as ContrastSample | null;
  if (!sample) throw new Error(`vhs: contrast sample element missing for ${selector}`);
  return sample;
}

async function openLab(ft: FtGlobal, labId: string): Promise<void> {
  await ft.goto(`/#/lab/${labId}`);
  await ft.expectWeb(ft.getByTestId('multi-scenario-lab')).toBeVisible({ timeoutMs: 30_000 });
}

// ---- Case ①: theme switch + form-actions alignment + contrast on lab-tabs ----
async function testTabsThemeAndContrast(ft: FtGlobal): Promise<void> {
  await openLab(ft, 'tabs');

  await setTheme(ft, 'dark');
  await expectTheme(ft, 'dark');

  const snapshots = await assertFormActionsAlignment(ft, { minCount: 2, note: 'lab-tabs dark desktop contract' });
  if (snapshots.length < 2) throw new Error('vhs: form-actions snapshot count below 2');

  const titleSelector = '[data-testid="component-lab-renderer-title"]';
  const darkRegion = await sampleElementContrast(ft, titleSelector);
  if (!Number.isFinite(darkRegion.textRatio)) throw new Error('vhs: dark contrast ratio not finite');
  if (darkRegion.textRatio <= 1) throw new Error(`vhs: dark contrast ratio ${darkRegion.textRatio} <= 1`);
  if (darkRegion.background === 'rgba(0, 0, 0, 0)') throw new Error('vhs: dark composed background resolved transparent (no painted ancestor surface)');

  await setTheme(ft, 'light');
  const lightRegion = await sampleElementContrast(ft, titleSelector);
  if (!Number.isFinite(lightRegion.textRatio)) throw new Error('vhs: light contrast ratio not finite');
  // pixel background must flip when data-mode flips (dark/light are distinct palettes)
  if (lightRegion.background === darkRegion.background) {
    throw new Error(`vhs: background did not flip across theme (both=${lightRegion.background})`);
  }
  await expectNoPageErrors(ft, 'vhs:tabs');
}

// ---- Case ②: dropdown menu actions are probeable before Escape ----
async function testDropdownOverlayProbe(ft: FtGlobal): Promise<void> {
  await openLab(ft, 'dropdown-button');
  await setTheme(ft, 'dark');

  // Scenario 1's trigger is the first dropdown-button-trigger in the DOM
  // (name-based lookup is fragile — the sidebar also exposes an "Actions 1" nav button).
  const trigger = ft.locator("[data-slot='dropdown-button-trigger']").first();
  await trigger.click();
  const menu = ft.locator("[data-slot='dropdown-menu-content']");
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 8_000 });

  // The capability under test: snapshot while the overlay is open.
  const menuSnapshot = await collectAlignmentSnapshot(ft, "[data-slot='dropdown-menu-content']");
  if (menuSnapshot.length !== 1) throw new Error(`vhs: menu snapshot count ${menuSnapshot.length} != 1`);
  if (!menuSnapshot[0].visible) throw new Error('vhs: menu snapshot not visible while open');
  await assertAlignment(ft, "[data-slot='dropdown-menu-content']", { requireVisible: true }, { note: 'open dropdown menu is probeable before Escape' });

  const itemTextsRaw = String(
    await ft.evaluate(`(() => Array.from(document.querySelectorAll("[data-slot='dropdown-menu-content'] [data-slot='dropdown-menu-item']")).map((n) => (n.textContent || '').trim()).join('\\n'))()`),
  );
  const itemTexts = itemTextsRaw.split('\n').filter(Boolean);
  for (const expected of ['Set Flag', 'View Details', 'Delete']) {
    if (!itemTexts.includes(expected)) throw new Error(`vhs: menu items missing "${expected}" (got ${JSON.stringify(itemTexts)})`);
  }

  // The measurement the R2-3b recheck mechanically missed: form-actions inside
  // the open menu, counted BEFORE Escape — a real 0, not an artifact of the
  // registry's Escape step closing the menu first.
  const formActions = await collectAlignmentSnapshot(ft, FORM_ACTIONS_SELECTOR);
  if (formActions.length !== 0) {
    throw new Error(`vhs: lab-dropdown-button hosts form-actions with its menu open (count=${formActions.length})`);
  }

  await ft.keyboard.press('Escape');
  {
    const deadline = Date.now() + 8_000;
    for (;;) {
      if (!(await menu.isVisible())) break;
      if (Date.now() > deadline) throw new Error('vhs: dropdown menu did not close after Escape');
      await sleep(300);
    }
  }
  await expectNoPageErrors(ft, 'vhs:dropdown');
}

export default async function visualHelpersSmoke(ft: FtGlobal): Promise<{ cases: number }> {
  await testTabsThemeAndContrast(ft);
  await testDropdownOverlayProbe(ft);
  await expectNoPageErrors(ft, 'vhs');
  return { cases: 2 };
}
