import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * map dark 重绘响应断言（plan 482 R1/A5），宿主 map-demo：
 * - 属性态（判据主体）：data-mode 翻转 + map 子树 chrome 计算样式随主题 token 翻转。
 * - 画布存活性：pin 卡矢量画布有绘制（重绘路径无异常）。
 *
 * 像素颜色判据实测不可行（记入 daily log，plan 482 Non-Blocking Follow-ups）：
 * `resolveMapTheme` 探针以 `border: 1px solid var(--token)` 取色，而本仓主题 token 为
 * 裸 HSL 三元组（shadcn 约定，消费形如 `hsl(var(--token))`），探针计算值恒退化为
 * `rgb(0,0,0)`——OL 调色板与模式无关地恒黑，像素均值不随 data-mode 变化。该探针机制
 * 属 R7 族 watch-only（V11b Non-Goals），R1 触发器路径（MutationObserver → setTheme →
 * layer.changed）由 map 包单测三用例钉住。
 *
 * Migrated from tests/e2e/map-dark-redraw.spec.ts (E3 batch 5, engine swap +
 * strengthening: expect.poll canvas-alive probes became explicit retry loops on
 * the painted-pixel predicate, the data-mode flip is pinned by an exact
 * html data-mode attribute read, and kernel expectNoPageErrors guards the case).
 * Mapping notes: old getByLabel('模式') targets the NativeSelect aria-label in
 * apps/playground/src/theme-switcher.tsx → aria-label locator + driver
 * selectOption; old per-element computed-style reads → whole-page in-page
 * probes.
 *
 * E5 T4 Wave 5 semantic rewrite adjudication: zero converted sites in this
 * spec. Every page target is a data-slot subtree handle (the repeated
 * map-slot family with .first()/.nth(1) disambiguation, canvas descendants)
 * consumed by subsequent computed-style reads, or an aria-label host control
 * driven by selectOption — no bare-testid root arrival gate exists. The
 * data-mode flip and painted-pixel checks are in-page probes (registered
 * irreplaceable theme-probe debt, plan 482 Non-Blocking Follow-ups). Phase 3
 * terminal adjudication.
 */

// TODO(migrate-debt): evaluate fallback (locator.evaluate computed-style helper
// and expect.poll have no driver equivalent — both mapped to ft.evaluate probes)

const PIN_PAINT_PROBE = `(() => {
  const pinMap = document.querySelectorAll('[data-slot="map"]')[1];
  if (!pinMap) return 0;
  let n = 0;
  for (const canvas of Array.from(pinMap.querySelectorAll('canvas'))) {
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) continue;
    const width = canvas.width, height = canvas.height;
    if (width === 0 || height === 0) continue;
    const data = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 10) n++;
    }
  }
  return n;
})()`;

async function computedOn(ft: FtGlobal, selector: string, property: string): Promise<string> {
  return String(
    (await ft.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? getComputedStyle(el).getPropertyValue(${JSON.stringify(property)}).trim() : null; })()`,
    )) ?? '',
  );
}

// Upgrade point: replaces the old expect.poll with an explicit retry loop on
// the actual painted-pixel predicate (deadlines instead of Playwright's
// implicit poll scheduling).
async function waitForPaintedPinCanvas(ft: FtGlobal, when: string, timeoutMs = 15_000): Promise<number> {
  const deadline = Date.now() + timeoutMs;
  let painted = 0;
  while (Date.now() < deadline) {
    painted = Number((await ft.evaluate(PIN_PAINT_PROBE)) ?? 0);
    if (painted > 0) return painted;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`map-dark-redraw: pin canvas should have paint ${when}, paintedPx stayed ${painted}`);
}

export default async function mapDarkRedraw(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1600, 900);

  // Case 1: map demo responds to the data-mode flip (attribute state + canvas alive)
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/map-demo');

  await ft.expectWeb(ft.locator('[data-slot="map"]').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('[data-slot="map"]').nth(1).locator('canvas').first()).toBeVisible({
    timeoutMs: 30_000,
  });
  await waitForPaintedPinCanvas(ft, 'before the theme flip');

  // reset persisted theme to light so the flip direction matches the old spec
  // (fresh Playwright context started at light)
  const modeSelect = ft.locator('[aria-label="模式"]');
  if ((await ft.evaluate('document.documentElement.getAttribute("data-mode")')) !== 'light') {
    await modeSelect.selectOption('light');
  }

  const borderLight = await computedOn(ft, '[data-slot="map"]', 'border-top-color');
  const backgroundLight = await computedOn(ft, '[data-slot="map"]', 'background-color');

  await modeSelect.selectOption('dark');

  // exact-attribute flip check with retry (old spec: auto-retrying toHaveAttribute)
  const deadline = Date.now() + 5_000;
  let dataMode = '';
  while (Date.now() < deadline) {
    dataMode = String((await ft.evaluate('document.documentElement.getAttribute("data-mode")')) ?? '');
    if (dataMode === 'dark') break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (dataMode !== 'dark') {
    throw new Error(`map-dark-redraw: html data-mode should flip to dark, stayed "${dataMode}"`);
  }

  // 属性态：map 子树 chrome 消费主题 token，dark 翻转后计算样式变化（精确字符串对比）
  const borderDark = await computedOn(ft, '[data-slot="map"]', 'border-top-color');
  const backgroundDark = await computedOn(ft, '[data-slot="map"]', 'background-color');
  if (borderDark === borderLight) {
    throw new Error(`map-dark-redraw: border-top-color should flip under dark (both "${borderLight}")`);
  }
  if (backgroundDark === backgroundLight) {
    throw new Error(`map-dark-redraw: background-color should flip under dark (both "${backgroundLight}")`);
  }

  // 画布存活：主题翻转后 pin 卡画布仍有绘制（重绘路径未崩溃）
  await waitForPaintedPinCanvas(ft, 'after the theme flip');

  await expectNoPageErrors(ft, 'map-dark-redraw:mode-flip');

  return { cases: 1 };
}
