import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * arm10 R2 — P1-MA3.2-002 sundial-todo-dialog dark 弹层 token 混用回归门。
 *
 * 缺陷（2026-12-08 arm10 MA3.2 复核）：dark 态（html data-mode='dark'）打开
 * `/#/complex-pages/sundial-todo-dialog` 弹层，`.sd-dialog[data-slot='dialog-surface']`
 * 硬编码 `background: #fefefe`（复刻规格面板色），而弹层内部标题/输入控件走主题
 * 令牌（dark 下近白文字 + dark 填充）→ 白面板上近白标题 cr≈1.04 不可读。
 *
 * 判据：弹层面板 computed backgroundColor 随主题翻转；dark 与 light 下
 * 面板 vs header 文字、输入框底 vs 输入文字对比度均 ≥ 4.5。
 * 修复前 dark 断言必红（面板恒 rgb(254,254,254)）。
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function setTheme(ft: FtGlobal, mode: 'light' | 'dark'): Promise<void> {
  await ft.evaluate(
    `(() => { document.documentElement.setAttribute('data-mode', ${JSON.stringify(mode)}); })()`,
  );
  const deadline = Date.now() + 5_000;
  for (;;) {
    const current = await ft.evaluate(`(() => document.documentElement.getAttribute('data-mode'))()`);
    if (current === mode) break;
    if (Date.now() > deadline) throw new Error(`sundial-overlay-dark: data-mode never became ${mode}`);
    await sleep(100);
  }
  await ft.evaluate(
    `new Promise((resolve) => { let frames = 0; const tick = () => { frames += 1; if (frames >= 3) resolve(true); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })`,
  );
}

interface OverlayReading {
  panelBg: string;
  headerColor: string;
  inputBg: string;
  inputColor: string;
}

const OVERLAY_READ_PROBE = `(() => {
  const read = (sel, prop) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    return getComputedStyle(el).getPropertyValue(prop).trim();
  };
  return {
    panelBg: read('.sd-dialog[data-slot="dialog-surface"]', 'background-color'),
    headerColor: read('.sd-dialog [data-slot="dialog-header"]', 'color'),
    inputBg: read('.sd-dialog input', 'background-color'),
    inputColor: read('.sd-dialog input', 'color'),
  };
})()`;

function parseRgb(value: string): [number, number, number] | null {
  const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function luminance(rgb: [number, number, number]): number {
  const channel = (raw: number) => {
    const c = raw / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

function contrast(a: string, b: string): number {
  const rgbA = parseRgb(a);
  const rgbB = parseRgb(b);
  if (!rgbA || !rgbB) return -1;
  const la = luminance(rgbA);
  const lb = luminance(rgbB);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

async function openDialog(ft: FtGlobal): Promise<OverlayReading> {
  const trigger = ft.getByTestId('sundial-open-todo-dialog');
  await trigger.click();
  const deadline = Date.now() + 8_000;
  for (;;) {
    const reading = (await ft.evaluate(OVERLAY_READ_PROBE)) as OverlayReading | null;
    if (reading && reading.panelBg && reading.headerColor && reading.inputBg && reading.inputColor) {
      return reading;
    }
    if (Date.now() > deadline) {
      throw new Error(`sundial-overlay-dark: dialog did not open / probe incomplete: ${JSON.stringify(reading)}`);
    }
    await sleep(200);
  }
}

async function closeDialog(ft: FtGlobal): Promise<void> {
  await ft.keyboard.press('Escape');
  await sleep(300);
}

export default async function sundialOverlayDark(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/complex-pages/sundial-todo-dialog');
  await ft.expectWeb(ft.getByTestId('sundial-todo-dialog-page')).toBeVisible({ timeoutMs: 30_000 });

  // light 基线：面板白、深字，对比度达标（修复不得回归）
  await setTheme(ft, 'light');
  const light = await openDialog(ft);
  const lightHeaderCr = contrast(light.headerColor, light.panelBg);
  if (lightHeaderCr < 4.5) {
    throw new Error(
      `sundial-overlay-dark: light header contrast ${lightHeaderCr.toFixed(2)} < 4.5 (panel=${light.panelBg}, header=${light.headerColor})`,
    );
  }
  const lightInputCr = contrast(light.inputColor, light.inputBg);
  if (lightInputCr < 4.5) {
    throw new Error(
      `sundial-overlay-dark: light input contrast ${lightInputCr.toFixed(2)} < 4.5 (bg=${light.inputBg}, color=${light.inputColor})`,
    );
  }
  await closeDialog(ft);

  // dark：面板必须随主题翻转；标题/输入对比度达标（修复前红：面板恒白 cr≈1.04）
  await setTheme(ft, 'dark');
  const dark = await openDialog(ft);
  const darkPanel = parseRgb(dark.panelBg);
  if (!darkPanel) {
    throw new Error(`sundial-overlay-dark: dark panelBg not a resolved rgb color: ${dark.panelBg}`);
  }
  if (luminance(darkPanel) > 0.2) {
    throw new Error(
      `sundial-overlay-dark: dark panel should be a dark token value, got ${dark.panelBg} (P1-MA3.2-002: hardcoded #fefefe)`,
    );
  }
  const darkHeaderCr = contrast(dark.headerColor, dark.panelBg);
  if (darkHeaderCr < 4.5) {
    throw new Error(
      `sundial-overlay-dark: dark header contrast ${darkHeaderCr.toFixed(2)} < 4.5 (panel=${dark.panelBg}, header=${dark.headerColor})`,
    );
  }
  const darkInputCr = contrast(dark.inputColor, dark.inputBg);
  if (darkInputCr < 4.5) {
    throw new Error(
      `sundial-overlay-dark: dark input contrast ${darkInputCr.toFixed(2)} < 4.5 (bg=${dark.inputBg}, color=${dark.inputColor})`,
    );
  }
  await closeDialog(ft);

  await expectNoPageErrors(ft, 'sundial-overlay-dark');

  return { cases: 1 };
}
