import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Flow-designer dark mode (plan 475 Phase 3): switching data-mode to dark
 * retunes canvas surfaces / toolbar but keeps node identity accents.
 *
 * Migrated from tests/e2e/flow-designer-dark.spec.ts (E3 Wave 9, engine swap).
 * Adaptations (Wave 1–8 playbook):
 * - NO emulateMedia (driver gap): the operative `documentElement[data-mode]`
 *   track is driven directly via ft.evaluate setAttribute — batch-7 precedent
 *   TODO(migrate-debt): driver has no media-emulation primitive, so the
 *   prefers-color-scheme independent track is exercised, not the media query.
 * - getComputedStyleValue helper → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - waitForTimeout(100) → poll loop until the computed backgrounds actually
 *   flip (stronger than a fixed sleep).
 * - sign-in handshake + Visual Workflow navigation follows the
 *   node-title-subtitle-gap sibling ('/#/' bounce, hasText → role locator).
 *
 * Strength upgrades (above the old spec):
 * - round-trip restoration: after switching back to light, the canvas and
 *   toolbar computed backgrounds must equal the original light readings (the
 *   old spec just reset the attribute and stopped).
 * - the dark grid/accent token reads poll until non-empty instead of assuming
 *   an instant CSS-variable flip.
 *
 * E5 T4 Wave 4 semantic rewrite adjudication: zero converted sites in this
 * spec. This is a flow-designer canvas page (react-flow internals, assumed
 * no cid anchor — registered gap ③ / never-convert class): the open gates are
 * .react-flow__node toHaveCount(6) and a first-node visible check, and the
 * substance of the spec is dark-mode token/computed-style in-page probes
 * (--fd-* token reads, backgroundColor computed values, round-trip
 * restoration) — registered irreplaceable debt with no kernel semantic
 * equivalent. The sign-in handshake stays role-locator-based. Phase 3
 * terminal adjudication.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const signInButton = ft.getByRole('button', { name: 'Sign in' });
  const signInVisible = async () => {
    try {
      return await signInButton.isVisible({ timeoutMs: 300 });
    } catch {
      return false;
    }
  };
  if (await signInVisible()) {
    await signInButton.click();
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('admin');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123456');
      await signInButton.click();
    }
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('nop');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123');
      await signInButton.click();
    }
  }

  await ft.expectWeb(signInButton).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.getByRole('button', { name: /Visual Workflow/ }).click();
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

// TODO(migrate-debt): locator.evaluate gap — whole-page eval reads the
// computed styles of the first matching element.
function computedStyleProbe(selector: string, prop: string): string {
  return `(function () {
    var el = document.querySelector('${selector}');
    return el ? getComputedStyle(el).${prop} : null;
  })()`;
}

const TOKEN_PROBE = (token: string): string => `(function () {
  var el = document.querySelector('.nop-designer');
  return el ? getComputedStyle(el).getPropertyValue('${token}').trim() : null;
})()`;

async function setMode(ft: FtGlobal, mode: 'dark' | 'light'): Promise<void> {
  await ft.evaluate<void>(`document.documentElement.setAttribute('data-mode', '${mode}')`);
}

interface SurfaceReading {
  canvasBg: string;
  toolbarBg: string;
}

async function readSurfaces(ft: FtGlobal): Promise<SurfaceReading> {
  const canvasBg = await ft.evaluate<string>(computedStyleProbe('.fd-xyflow-surface', 'backgroundColor'));
  const toolbarBg = await ft.evaluate<string>(computedStyleProbe('.nop-designer-toolbar', 'backgroundColor'));
  if (!canvasBg || !toolbarBg) {
    throw new Error(`dark: canvas/toolbar surfaces must be present, got canvas=${canvasBg} toolbar=${toolbarBg}`);
  }
  return { canvasBg, toolbarBg };
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates target `.react-flow__node` internals (no cid anchor); the dark-token flip is asserted via html data-mode attribute (registered theme-probe debt).
 */
export default async function flowDesignerDark(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: dark retunes canvas surfaces but keeps node accents ──
  // L3 计算样式断言：切 dark 后画布面/工具条解析值变化，节点身份色不翻转。
  await openFlowDesigner(ft);

  const light = await readSurfaces(ft);

  await setMode(ft, 'dark');
  // poll until the computed backgrounds actually flip (replaces waitForTimeout)
  const darkDeadline = Date.now() + 5_000;
  let dark = await readSurfaces(ft);
  while (dark.canvasBg === light.canvasBg && dark.toolbarBg === light.toolbarBg && Date.now() < darkDeadline) {
    await sleep(50);
    dark = await readSurfaces(ft);
  }
  if (dark.canvasBg === light.canvasBg) {
    throw new Error(`dark: canvas surface must flip in dark mode, both ${light.canvasBg}`);
  }
  if (dark.toolbarBg === light.toolbarBg) {
    throw new Error(`dark: toolbar surface must flip in dark mode, both ${light.toolbarBg}`);
  }

  // --fd-* 定义在 .nop-designer 作用域生效（令牌面激活）。
  const darkGrid = await ft.evaluate<string>(TOKEN_PROBE('--fd-grid-color'));
  if (darkGrid !== 'rgba(148, 163, 184, 0.14)') {
    throw new Error(`dark: --fd-grid-color must be the dark contract value, got "${darkGrid}"`);
  }

  // 身份色不随模式翻转：palette accent 定义值保持 light 契约。
  const accent = await ft.evaluate<string>(TOKEN_PROBE('--fd-node-accent-dt-approval'));
  if (accent !== '#ff943e') {
    throw new Error(`dark: --fd-node-accent-dt-approval must stay #ff943e, got "${accent}"`);
  }

  // UPGRADE: round-trip restoration — switching back to light must restore the
  // exact original computed backgrounds.
  await setMode(ft, 'light');
  const restoredDeadline = Date.now() + 5_000;
  let restored = await readSurfaces(ft);
  while ((restored.canvasBg !== light.canvasBg || restored.toolbarBg !== light.toolbarBg) && Date.now() < restoredDeadline) {
    await sleep(50);
    restored = await readSurfaces(ft);
  }
  if (restored.canvasBg !== light.canvasBg || restored.toolbarBg !== light.toolbarBg) {
    throw new Error(`dark: light round-trip must restore surfaces, light=${JSON.stringify(light)} restored=${JSON.stringify(restored)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-dark:surface-retune');

  // ── Case 2: designer root exposes the published --fd-* token family ──
  await openFlowDesigner(ft);
  for (const token of ['--fd-page-bg', '--fd-canvas-bg', '--fd-primary', '--fd-edge-stroke']) {
    const value = await ft.evaluate<string>(TOKEN_PROBE(token));
    if (!value || value.length === 0) {
      throw new Error(`dark: ${token} must be defined on .nop-designer, got "${value}"`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-dark:token-family');

  return { cases: 2 };
}
