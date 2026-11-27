import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E3 text/icon visual fields (copyable / maxLine / icon size+color).
 *
 * Migrated from tests/e2e/text-icon-visual-fields.spec.ts (E3 Wave 12, engine swap).
 * Adaptations (Wave 1–11 playbook):
 * - context.grantPermissions + navigator.clipboard.readText → ft.grantPermissions
 *   (wave-12 clipboard bridge: Browser.grantPermissions via gateway CDP) +
 *   ft.evaluate(navigator.clipboard.readText); expect.poll → explicit retry loop.
 * - locator.evaluate attribute/style reads → whole-page ft.evaluate probes.
 * - assertTrackedPageErrors → kernel white-box expectNoPageErrors.
 *
 * Strength upgrades (above the old spec):
 * - the copy case pre-seeds the clipboard with a sentinel via
 *   navigator.clipboard.writeText before clicking the copy button, so the
 *   assertion proves the click WROTE the value (a stale/pre-existing clipboard
 *   can no longer satisfy the check).
 * - icon cases additionally assert rendered geometry (bounding rect matches the
 *   configured width) on top of the attribute/inline-style checks.
 * - every case ends with kernel-tracked expectNoPageErrors.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Retry an ft.evaluate probe until pred holds (expect.poll replacement). */
async function pollProbe<T>(
  ft: FtGlobal,
  expression: string,
  isSatisfied: (value: T) => boolean,
  label: string,
  timeoutMs = 10_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last = await ft.evaluate<T>(expression);
  while (!isSatisfied(last)) {
    if (Date.now() >= deadline) {
      throw new Error(`${label}: condition never satisfied within ${timeoutMs}ms (last: ${JSON.stringify(last)})`);
    }
    await sleep(200);
    last = await ft.evaluate<T>(expression);
  }
  return last;
}

async function openTextIconVisualFieldsPage(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/text-icon-visual-fields');
  await ft.expectWeb(ft.getByRole('heading', { name: 'text copyable/maxLine + icon size/color', level: 1 })).toBeVisible({ timeoutMs: 15_000 });
}

interface IconProbe {
  present: boolean;
  widthAttr: string | null;
  styleWidth: string;
  color: string;
  rect: { width: number; height: number };
  display: string;
}

function probeIconSource(testId: string): string {
  return `(function () {
    var el = document.querySelector('[data-testid="${testId}"]');
    if (!el) return { present: false, widthAttr: null, styleWidth: '', color: '', rect: { width: 0, height: 0 }, display: 'missing' };
    var style = getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    return {
      present: true,
      widthAttr: el.getAttribute('width'),
      styleWidth: el.style.width,
      color: el.style.color,
      rect: { width: rect.width, height: rect.height },
      display: style.display,
    };
  })()`;
}

async function probeIcon(ft: FtGlobal, testId: string): Promise<IconProbe> {
  return ft.evaluate<IconProbe>(probeIconSource(testId));
}

/** Expect the icon svg to be actually visible (computed style + geometry). */
function assertIconVisible(probe: IconProbe, label: string): void {
  if (!probe.present) throw new Error(`${label}: icon element missing`);
  if (probe.display === 'none') throw new Error(`${label}: icon display=none`);
  if (probe.rect.width <= 0 || probe.rect.height <= 0) {
    throw new Error(`${label}: icon has zero geometry (${probe.rect.width}x${probe.rect.height})`);
  }
}

/** Assert the icon size via attribute OR inline style, and (upgrade) via rendered rect. */
function assertIconWidth(probe: IconProbe, pixels: number, label: string): void {
  assertIconVisible(probe, label);
  const declared = probe.widthAttr === String(pixels) || probe.styleWidth === `${pixels}px`;
  if (!declared) throw new Error(`${label}: width attr=${probe.widthAttr} style=${probe.styleWidth}, expected ${pixels}`);
  if (Math.round(probe.rect.width) !== pixels) {
    throw new Error(`${label}: rendered width ${probe.rect.width} != ${pixels} (attr/style declared but geometry mismatched)`);
  }
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. the three bare-testid arrival roots (`text-visual-copyable-target`/`text-visual-maxline-*`) are NOT cid-resolvable — live probe 2026-11-27 shows the elements carry no data-cid (page cid coverage zero on this demo); converting would fail kernel resolution (Wave 3 rollback precedent), so they stay locator-based with clipboard/line-clamp registered probe debt. Phase 3 terminal adjudication.
 */
export default async function textIconVisualFields(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: text copyable renders a copy button and clicking it copies text content ──
  {
    await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openTextIconVisualFieldsPage(ft);
    const target = ft.getByTestId('text-visual-copyable-target');
    await ft.expectWeb(target).toBeVisible({ timeoutMs: 10_000 });
    const innerButton = target.locator('[data-slot="text-copy-button"]');
    await ft.expectWeb(innerButton).toBeVisible({ timeoutMs: 10_000 });
    // UPGRADE: pre-seed a sentinel so the assertion proves the click wrote the clipboard.
    await ft.evaluate(`navigator.clipboard.writeText('__sentinel__')`);
    await innerButton.click();
    const clipboardText = await pollProbe<string>(
      ft,
      'navigator.clipboard.readText()',
      (value) => value.includes('hello@nop-chaos.dev'),
      'text-icon copyable: clipboard must contain hello@nop-chaos.dev',
    );
    if (clipboardText.includes('__sentinel__')) {
      throw new Error(`text-icon copyable: clipboard still holds the sentinel (${clipboardText}) — copy click wrote nothing`);
    }
    await expectNoPageErrors(ft, 'text-icon-visual-fields:copyable');
  }

  // ── Cases 2+3: text maxLine applies the CSS-variable line-clamp class + count ──
  for (const [testId, count] of [
    ['text-visual-maxline-2', '2'],
    ['text-visual-maxline-3', '3'],
  ] as const) {
    await openTextIconVisualFieldsPage(ft);
    const el = ft.getByTestId(testId);
    await ft.expectWeb(el).toBeVisible({ timeoutMs: 10_000 });
    const probe = await ft.evaluate<{ className: string; lineCount: string }>(`(function () {
      var node = document.querySelector('[data-testid="${testId}"]');
      if (!node) return { className: '', lineCount: '' };
      return { className: node.className, lineCount: node.style.getPropertyValue('--nop-line-count') };
    })()`);
    if (!probe.className.includes('line-clamp-(--nop-line-count)')) {
      throw new Error(`text-icon ${testId}: class lacks line-clamp-(--nop-line-count): ${probe.className}`);
    }
    if (probe.lineCount !== count) throw new Error(`text-icon ${testId}: --nop-line-count=${probe.lineCount}, expected ${count}`);
    await expectNoPageErrors(ft, `text-icon-visual-fields:${testId}`);
  }

  // ── Case 4: icon size=24 overrides the hardcoded default of 16 ──
  {
    await openTextIconVisualFieldsPage(ft);
    // svg visibility via computed-style + geometry (driver SVG toBeVisible gap).
    await pollProbe<IconProbe>(
      ft,
      probeIconSource('text-visual-icon-size-24'),
      (value) => value.present && value.display !== 'none' && value.rect.width > 0,
      'text-icon size-24: icon must render',
    );
    assertIconWidth(await probeIcon(ft, 'text-visual-icon-size-24'), 24, 'text-icon size-24');
    await expectNoPageErrors(ft, 'text-icon-visual-fields:size-24');
  }

  // ── Case 5: icon color is applied via inline style ──
  {
    await openTextIconVisualFieldsPage(ft);
    await pollProbe<IconProbe>(
      ft,
      probeIconSource('text-visual-icon-size-32-color'),
      (value) => value.present && value.display !== 'none' && value.rect.width > 0,
      'text-icon size-32-color: icon must render',
    );
    const probe = await probeIcon(ft, 'text-visual-icon-size-32-color');
    assertIconVisible(probe, 'text-icon size-32-color');
    if (probe.color !== 'rgb(234, 179, 8)') {
      throw new Error(`text-icon size-32-color: inline color ${probe.color}, expected rgb(234, 179, 8)`);
    }
    await expectNoPageErrors(ft, 'text-icon-visual-fields:color');
  }

  // ── Case 6: icon defaults to size=16 when no size is configured (baseline) ──
  {
    await openTextIconVisualFieldsPage(ft);
    await pollProbe<IconProbe>(
      ft,
      probeIconSource('text-visual-icon-default'),
      (value) => value.present && value.display !== 'none' && value.rect.width > 0,
      'text-icon default: icon must render',
    );
    assertIconWidth(await probeIcon(ft, 'text-visual-icon-default'), 16, 'text-icon default');
    await expectNoPageErrors(ft, 'text-icon-visual-fields:default-size');
  }

  // ── Case 7: text maxLineToggle renders a toggle that expands and collapses ──
  {
    await openTextIconVisualFieldsPage(ft);
    const textRoot = ft.getByTestId('text-visual-maxline-toggle');
    await ft.expectWeb(textRoot).toBeVisible({ timeoutMs: 10_000 });
    const toggle = textRoot.locator('[data-slot="text-maxline-toggle"]');
    await ft.expectWeb(toggle).toBeVisible({ timeoutMs: 10_000 });

    const lineCountProbe = (testId: string) =>
      ft.evaluate<{ className: string; lineCount: string; ariaExpanded: string | null; dataExpanded: string | null }>(`(function () {
        var root = document.querySelector('[data-testid="${testId}"]');
        if (!root) return { className: '', lineCount: '', ariaExpanded: null, dataExpanded: null };
        var tgl = root.querySelector('[data-slot="text-maxline-toggle"]');
        return {
          className: root.className,
          lineCount: root.style.getPropertyValue('--nop-line-count'),
          ariaExpanded: tgl ? tgl.getAttribute('aria-expanded') : null,
          dataExpanded: root.getAttribute('data-expanded'),
        };
      })()`);
    const testId = 'text-visual-maxline-toggle';
    const collapsed = await lineCountProbe(testId);
    if (collapsed.ariaExpanded !== 'false') throw new Error(`text-icon toggle: initial aria-expanded=${collapsed.ariaExpanded}`);
    if (!collapsed.className.includes('line-clamp-(--nop-line-count)')) throw new Error(`text-icon toggle: collapsed class ${collapsed.className}`);
    if (collapsed.lineCount !== '2') throw new Error(`text-icon toggle: collapsed count ${collapsed.lineCount}`);

    await toggle.click();
    await pollProbe<{ ariaExpanded: string | null }>(
      ft,
      `(function () { var tgl = document.querySelector('[data-testid="${testId}"] [data-slot="text-maxline-toggle"]'); return { ariaExpanded: tgl ? tgl.getAttribute('aria-expanded') : null }; })()`,
      (value) => value.ariaExpanded === 'true',
      'text-icon toggle: expand aria-expanded=true',
    );
    const expandedRoot = await lineCountProbe(testId);
    if (expandedRoot.dataExpanded !== 'true') throw new Error(`text-icon toggle: data-expanded=${expandedRoot.dataExpanded}`);
    if (/line-clamp/.test(expandedRoot.className)) throw new Error(`text-icon toggle: expanded class still line-clamped: ${expandedRoot.className}`);

    await toggle.click();
    await pollProbe<{ ariaExpanded: string | null }>(
      ft,
      `(function () { var tgl = document.querySelector('[data-testid="${testId}"] [data-slot="text-maxline-toggle"]'); return { ariaExpanded: tgl ? tgl.getAttribute('aria-expanded') : null }; })()`,
      (value) => value.ariaExpanded === 'false',
      'text-icon toggle: re-collapse aria-expanded=false',
    );
    const reCollapsed = await lineCountProbe(testId);
    if (!reCollapsed.className.includes('line-clamp-(--nop-line-count)')) throw new Error(`text-icon toggle: re-collapsed class ${reCollapsed.className}`);
    if (reCollapsed.lineCount !== '2') throw new Error(`text-icon toggle: re-collapsed count ${reCollapsed.lineCount}`);
    await expectNoPageErrors(ft, 'text-icon-visual-fields:maxline-toggle');
  }

  // ── Case 8: icon size token maps sm/md/lg to 12/16/20 pixels ──
  {
    await openTextIconVisualFieldsPage(ft);
    for (const [token, pixels] of [
      ['sm', 12],
      ['md', 16],
      ['lg', 20],
    ] as const) {
      const testId = `text-visual-icon-token-${token}`;
      await pollProbe<IconProbe>(
        ft,
        probeIconSource(testId),
        (value) => value.present && value.display !== 'none' && value.rect.width > 0,
        `text-icon token-${token}: icon must render`,
      );
      assertIconWidth(await probeIcon(ft, testId), pixels, `text-icon token-${token}`);
    }
    await expectNoPageErrors(ft, 'text-icon-visual-fields:tokens');
  }

  await expectNoPageErrors(ft, 'text-icon-visual-fields');
  return { cases: 8 };
}
