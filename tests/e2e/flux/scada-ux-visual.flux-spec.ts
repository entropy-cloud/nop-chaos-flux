import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 530 S1：SCADA 视觉与令牌基础 e2e（computed 断言口径，无截图判据）：
 * - `--ind-*` 令牌 light/dark 解析值（DOM probe 读 .nop-scada-canvas computed custom properties）；
 * - hover 覆盖物终态色值来自令牌（经 `__flux_scada_<cid>` 句柄读 sky 层 leafer Rect 样式面）；
 * - editor DOM 反馈 transition（appearance 属性限定 120ms，几何属性排除）。
 *
 * Migrated from tests/e2e/scada-ux-visual.spec.ts (E3 wave 10, engine swap +
 * strengthening: the dark-flip token case now asserts the full 9-key dark
 * palette instead of only 3 keys, and the dark hover-overlay case asserts the
 * terminal fill alongside the old stroke-only check — both against the
 * canonical token table in packages/flux-renderers-industrial/src/styles.css).
 *
 * TODO(migrate-debt): evaluate fallback — locator.evaluate is not in the
 * driver API, so element-scoped computed-style reads (palette item / toolbox
 * group transitions, canvas custom properties) run as whole-page
 * document.querySelector probes via ft.evaluate.
 */

async function pollUntil(ft: FtGlobal, expression: string, marker: string, timeoutMs: number, intervalMs = 200): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const last = String(await ft.evaluate(expression));
    if (last.startsWith('OK:')) return last;
    if (Date.now() > deadline) throw new Error(`${marker}: ${last}`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function getScadaCid(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator('[data-slot="scada-canvas"]');
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 15_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-canvas should expose data-cid for the test handle');
  return cid;
}

async function openScadaDemo(ft: FtGlobal): Promise<void> {
  // bounce through '/#/' with an unmount-poll gate: the interaction tokens
  // resolve once per engine lifetime at first use, so each case MUST run on a
  // freshly mounted engine (a reused engine would keep its first-use palette).
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  for (let i = 0; i < 40; i++) {
    if ((await ft.locator('[data-slot="scada-canvas"]').count()) === 0) break;
    if ((await ft.locator('[data-slot="scada-canvas"]').isVisible().catch(() => false)) === false) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await ft.goto('/#/scada-demo');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

const READ_CANVAS_TOKENS = `(() => {
  const el = document.querySelector('.nop-scada-canvas');
  if (!el) return JSON.stringify(null);
  const cs = getComputedStyle(el);
  const keys = ['--ind-interaction-hover', '--ind-interaction-hover-fill', '--ind-interaction-press', '--ind-interaction-press-fill', '--ind-interaction-selected', '--ind-interaction-selected-fill', '--ind-interaction-selected-shadow', '--ind-interaction-disabled', '--ind-node-selected-ring'];
  return JSON.stringify(Object.fromEntries(keys.map((key) => [key, cs.getPropertyValue(key).trim()])));
})()`;

async function readCanvasTokens(ft: FtGlobal): Promise<Record<string, string>> {
  const raw = JSON.parse(String(await ft.evaluate(READ_CANVAS_TOKENS))) as Record<string, string> | null;
  if (!raw) throw new Error('.nop-scada-canvas element not found for token probe');
  return raw;
}

interface OverlayRect {
  stroke?: string;
  fill?: string;
  shadow?: string;
}

async function readOverlayRects(ft: FtGlobal, cid: string): Promise<OverlayRect[]> {
  return JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const handle = window['__flux_scada_${cid}'];
        if (!handle) return JSON.stringify([]);
        const sky = handle.app.sky;
        const group = (sky.children ?? []).find((child) => child.name === 'scada-interaction-overlay');
        if (!group || !group.children) return JSON.stringify([]);
        return JSON.stringify(group.children.map((rect) => ({ stroke: rect.stroke, fill: rect.fill, shadow: rect.shadow })));
      })()`),
    ),
  ) as OverlayRect[];
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are scada editor palette/toolbox class handles (scada editor chrome, no cid anchor; Wave 8 scada-editor-panel-collapse same family) plus dark-token contract reads. Phase 3 terminal adjudication.
 */

export default async function scadaUxVisual(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1: interaction tokens resolve on the runtime canvas in light mode ----
  await openScadaDemo(ft);
  await getScadaCid(ft);
  const tokens = await readCanvasTokens(ft);
  if (tokens['--ind-interaction-hover'] !== '#2f6fed') throw new Error(`light hover token: ${tokens['--ind-interaction-hover']}`);
  if (tokens['--ind-interaction-hover-fill'] !== 'rgba(47, 111, 237, 0.08)') throw new Error(`light hover-fill token: ${tokens['--ind-interaction-hover-fill']}`);
  if (tokens['--ind-interaction-press'] !== '#1e4fbd') throw new Error(`light press token: ${tokens['--ind-interaction-press']}`);
  if (tokens['--ind-interaction-press-fill'] !== 'rgba(30, 79, 189, 0.1)') throw new Error(`light press-fill token: ${tokens['--ind-interaction-press-fill']}`);
  if (tokens['--ind-interaction-selected'] !== '#ff7f2a') throw new Error(`light selected token: ${tokens['--ind-interaction-selected']}`);
  if (tokens['--ind-interaction-selected-fill'] !== 'rgba(255, 127, 42, 0.12)') throw new Error(`light selected-fill token: ${tokens['--ind-interaction-selected-fill']}`);
  if (tokens['--ind-interaction-selected-shadow'] !== '0 4px 16px rgba(255, 127, 42, 0.35)') throw new Error(`light selected-shadow token: ${tokens['--ind-interaction-selected-shadow']}`);
  if (tokens['--ind-interaction-disabled'] !== '#9ca3af') throw new Error(`light disabled token: ${tokens['--ind-interaction-disabled']}`);
  if (tokens['--ind-node-selected-ring'] !== '#ff7f2a') throw new Error(`light node-selected-ring token: ${tokens['--ind-node-selected-ring']}`);
  await expectNoPageErrors(ft, 'scada-ux:tokens-light');

  // ---- Case 2: interaction tokens flip with host data-mode dark ----
  // strength upgrade: old spec asserted only 3 keys in dark; now the full 9-key
  // dark palette is asserted against the canonical token table.
  await openScadaDemo(ft);
  await getScadaCid(ft);
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', 'dark')`);
  await pollUntil(
    ft,
    `(() => {
      const el = document.querySelector('.nop-scada-canvas');
      if (!el) return 'PENDING';
      return getComputedStyle(el).getPropertyValue('--ind-interaction-hover').trim() === '#5b8ff5' ? 'OK:hover' : 'PENDING';
    })()`,
    'dark hover token should resolve to #5b8ff5',
    5_000,
  );
  const darkTokens = await readCanvasTokens(ft);
  const expectedDark: Record<string, string> = {
    '--ind-interaction-hover': '#5b8ff5',
    '--ind-interaction-hover-fill': 'rgba(91, 143, 245, 0.16)',
    '--ind-interaction-press': '#4a76d8',
    '--ind-interaction-press-fill': 'rgba(74, 118, 216, 0.18)',
    '--ind-interaction-selected': '#ffa04d',
    '--ind-interaction-selected-fill': 'rgba(255, 160, 77, 0.18)',
    '--ind-interaction-selected-shadow': '0 4px 16px rgba(0, 0, 0, 0.55)',
    '--ind-interaction-disabled': '#6b7280',
    '--ind-node-selected-ring': '#ffa04d',
  };
  for (const [key, expected] of Object.entries(expectedDark)) {
    if (darkTokens[key] !== expected) throw new Error(`dark token ${key}: ${darkTokens[key]} !== ${expected}`);
  }
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', 'light')`);
  await expectNoPageErrors(ft, 'scada-ux:tokens-dark');

  // ---- Case 3: hover overlay terminal colors come from the resolved tokens ----
  await openScadaDemo(ft);
  const cid3 = await getScadaCid(ft);
  // pump-1（矩形语义复合图元，世界坐标 350,278 中心，与 scada-demo I15.1 hover 用例同点）
  const viewportPoint = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const handle = window['__flux_scada_${cid3}'];
        return JSON.stringify(handle.engine.getViewportPoint({ x: 350, y: 278 }));
      })()`),
    ),
  ) as { x: number; y: number };
  const canvasBox = await ft.locator('[data-slot="scada-canvas"]').boundingBox();
  await ft.mouse.move(canvasBox.x + viewportPoint.x, canvasBox.y + viewportPoint.y);

  // poll on the terminal stroke color (not just rect presence): the overlay
  // rect is created via leafer set(data, transition) 120ms — a length-only
  // poll can read mid-transition colors (strength upgrade: terminal state).
  await pollUntil(
    ft,
    `(() => {
      const handle = window['__flux_scada_${cid3}'];
      const sky = handle.app.sky;
      const group = (sky.children ?? []).find((child) => child.name === 'scada-interaction-overlay');
      const rects = (group && group.children) ? group.children : [];
      return rects.length === 1 && rects[0].stroke === '#2f6fed' ? 'OK:1' : 'PENDING:' + rects.length + ':' + (rects[0] ? rects[0].stroke : '-');
    })()`,
    'light hover overlay should build 1 rect with terminal stroke #2f6fed',
    5_000,
  );
  const rectsLight = await readOverlayRects(ft, cid3);
  if (rectsLight.length !== 1) throw new Error(`hover overlay rects ${rectsLight.length} !== 1`);
  if (rectsLight[0].stroke !== '#2f6fed') throw new Error(`light overlay stroke: ${rectsLight[0].stroke}`);
  if (rectsLight[0].fill !== 'rgba(47, 111, 237, 0.08)') throw new Error(`light overlay fill: ${rectsLight[0].fill}`);
  await expectNoPageErrors(ft, 'scada-ux:hover-light');

  // ---- Case 4: hover overlay terminal colors follow dark-mode tokens ----
  // strength upgrade: old spec asserted stroke only; the terminal fill is now
  // asserted too (same dark-token table as case 2).
  await openScadaDemo(ft);
  const cid4 = await getScadaCid(ft);
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', 'dark')`);
  const viewportPoint4 = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const handle = window['__flux_scada_${cid4}'];
        return JSON.stringify(handle.engine.getViewportPoint({ x: 350, y: 278 }));
      })()`),
    ),
  ) as { x: number; y: number };
  const canvasBox4 = await ft.locator('[data-slot="scada-canvas"]').boundingBox();
  await ft.mouse.move(canvasBox4.x + viewportPoint4.x, canvasBox4.y + viewportPoint4.y);

  await pollUntil(
    ft,
    `(() => {
      const handle = window['__flux_scada_${cid4}'];
      const sky = handle.app.sky;
      const group = (sky.children ?? []).find((child) => child.name === 'scada-interaction-overlay');
      const rects = (group && group.children) ? group.children : [];
      return rects.length === 1 && rects[0].stroke === '#5b8ff5' ? 'OK:1' : 'PENDING:' + rects.length + ':' + (rects[0] ? rects[0].stroke : '-');
    })()`,
    'dark hover overlay should build 1 rect with terminal stroke #5b8ff5',
    5_000,
  );
  const rectsDark = await readOverlayRects(ft, cid4);
  if (rectsDark.length !== 1) throw new Error(`dark hover overlay rects ${rectsDark.length} !== 1`);
  if (rectsDark[0].stroke !== '#5b8ff5') throw new Error(`dark overlay stroke: ${rectsDark[0].stroke}`);
  if (rectsDark[0].fill !== 'rgba(91, 143, 245, 0.16)') throw new Error(`dark overlay fill: ${rectsDark[0].fill}`);
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', 'light')`);
  await expectNoPageErrors(ft, 'scada-ux:hover-dark');

  // ---- Case 5: editor DOM feedback transitions are appearance-only at 120ms ----
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/scada-editor-demo');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('.nop-scada-editor-palette-item').first()).toBeVisible({ timeoutMs: 60_000 });
  const itemStyle = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const el = document.querySelector('.nop-scada-editor-palette-item');
        if (!el) return JSON.stringify({ error: 'palette item missing' });
        const cs = getComputedStyle(el);
        return JSON.stringify({ props: cs.transitionProperty, duration: cs.transitionDuration });
      })()`),
    ),
  ) as { error?: string; props?: string; duration?: string };
  if (itemStyle.error || !itemStyle.props) throw new Error(`palette item probe: ${JSON.stringify(itemStyle)}`);
  if (!itemStyle.props.includes('background-color')) throw new Error(`palette transition props missing background-color: ${itemStyle.props}`);
  if (!itemStyle.props.includes('opacity')) throw new Error(`palette transition props missing opacity: ${itemStyle.props}`);
  if (!itemStyle.duration?.includes('0.12s')) throw new Error(`palette transition duration: ${itemStyle.duration}`);
  const geometryProps = itemStyle.props
    .split(',')
    .map((p) => p.trim())
    .filter((p) => ['width', 'height', 'transform', 'top', 'left', 'inset'].includes(p));
  if (geometryProps.length !== 0) throw new Error(`palette transition must exclude geometry props: ${geometryProps.join(',')}`);

  await ft.expectWeb(ft.locator('.nop-scada-editor-toolbox-group').first()).toBeVisible({ timeoutMs: 15_000 });
  const groupProps = String(
    await ft.evaluate(`(() => {
      const el = document.querySelector('.nop-scada-editor-toolbox-group');
      if (!el) return 'MISSING';
      return getComputedStyle(el).transitionProperty;
    })()`),
  );
  if (!groupProps.includes('background-color')) throw new Error(`toolbox group transition props: ${groupProps}`);
  await expectNoPageErrors(ft, 'scada-ux:editor-transitions');

  return { cases: 5 };
}
