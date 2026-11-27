import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Smoke validation for the two page-form-factor replicas added after the
 * 41-archetype audit:
 *   - content-landing: marketing landing + embedded docs shell + portal tiles
 *   - bisheng-build:   bisheng (毕昇) workflow-builder chrome on designer-page
 * Assertions are programmatic (counts / structure / text), never screenshots.
 *
 * Migrated from tests/e2e/landing-bisheng-replica.spec.ts (E3 batch 5,
 * group B, engine swap; assertTrackedPageErrors upgraded to kernel white-box
 * expectNoPageErrors per case). Strength upgrades: the old
 * waitForTimeout(2500/300/300/300/300/400) sleeps become stability-gated
 * waits, route markers, and explicit retry loops; the hero-title check keeps
 * the whitespace-stripped exact-substring assertion.
 * TODO(migrate-debt): evaluate fallback (innerText / count / panel-height /
 * viewport-transform reads go through whole-page ft.evaluate — the driver
 * Locator has no innerText/count-of-children shortcuts for these probes).
 * Per-case isolation: each case bounces through '/#/' with a stability gate
 * so the route remounts (ft.reload() is unusable mid-spec).
 *
 * E5 T4 Wave 10 semantic rewrite: the bisheng-build-page arrival gate travels
 * the kernel semantic face (`ft.expect.cid('bisheng-build-page').visible()` retry — live probe
 * 2026-11-28, selfCid=1 non-null). Adjudicated residuals with no kernel
 * semantic equivalent (Phase 3 terminal adjudication): the bs-/lp- testid
 * click handles (real-input channel), the toHaveText content assertions
 * (bare-cid conversion would be a strength downgrade), the hero-title /
 * panel-height / palette-text evaluate probe reads, and the react-flow
 * internal-part handles stay locator- or probe-based.
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

async function gotoPage(ft: FtGlobal, route: string): Promise<void> {
  await ft.setViewportSize(1280, 720);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

async function readCount(ft: FtGlobal, selector: string): Promise<number> {
  return Number(await ft.evaluate(`document.querySelectorAll('${selector}').length`));
}

async function debugPanelHeight(ft: FtGlobal): Promise<number> {
  return Number(
    await ft.evaluate(`(() => {
      const el = document.querySelector('[data-testid="bs-debug"]');
      return el ? Math.round(el.getBoundingClientRect().height) : -1;
    })()`),
  );
}

async function viewportTransform(ft: FtGlobal): Promise<string> {
  return String(
    await ft.evaluate(
      `(document.querySelector('.react-flow__viewport') && document.querySelector('.react-flow__viewport').style.transform) || ''`,
    ),
  );
}

export default async function landingBishengReplica(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: marketing landing renders hero, features grid, docs shell,
  // portal tiles and footer
  await gotoPage(ft, '/#/complex-pages/content-landing');
  await ft.expectWeb(ft.getByTestId('content-landing-page')).toBeVisible({ timeoutMs: 20_000 });

  // nav + hero (marketing form)
  await ft.expectWeb(ft.getByTestId('lp-brand')).toBeVisible({ timeoutMs: 10_000 });
  const heroTitle = String(await ft.evaluate(`document.querySelector('[data-testid="lp-hero-title"]') ? document.querySelector('[data-testid="lp-hero-title"]').innerText : ''`));
  // hero headline renders as one phrase
  if (!heroTitle.replace(/\s+/g, '').includes('一份JSON')) {
    throw new Error(`hero headline should contain 一份JSON, got ${JSON.stringify(heroTitle)}`);
  }
  await ft.expectWeb(ft.getByTestId('lp-hero-cta')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('lp-browser-mockup')).toBeVisible({ timeoutMs: 10_000 });

  // mini dashboard inside the browser mockup proves nested page composition
  const miniRows = await readCount(ft, '[data-testid="lp-mini-table"] .lp-mini-row');
  if (miniRows !== 5) throw new Error(`mockup table rows should render 5, got ${miniRows}`);

  // features grid: 6 loop-rendered cards
  const featureCards = await readCount(ft, '[data-testid="lp-feature-card"]');
  if (featureCards !== 6) throw new Error(`six feature cards should be rendered by the loop, got ${featureCards}`);

  // docs-site form: markdown body renders GFM code + table-free content
  const docsText = String(
    await ft.evaluate(`document.querySelector('[data-testid="lp-docs-markdown"]') ? document.querySelector('[data-testid="lp-docs-markdown"]').innerText : ''`),
  );
  if (!docsText.includes('五分钟安装')) throw new Error('docs markdown should contain 五分钟安装');
  if (!docsText.includes('registerBasicRenderers')) {
    throw new Error('docs markdown should contain registerBasicRenderers');
  }

  // portal form: 8 tiles
  const tiles = await readCount(ft, '[data-testid="lp-portal-tile"]');
  if (tiles !== 8) throw new Error(`eight portal tiles should be rendered by the loop, got ${tiles}`);

  // stats band + footer columns
  const stats = await readCount(ft, '[data-testid="lp-stat"]');
  if (stats !== 4) throw new Error(`four stats should be rendered by the loop, got ${stats}`);
  await ft.expectWeb(ft.getByTestId('lp-footer')).toBeVisible({ timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'landing-bisheng-replica:content-landing');

  // Case 2: bisheng build-page replica — builder chrome renders top bar,
  // palette, designer canvas and inspector; debug panel toggles, drag-resize
  // and canvas pan work; publish dispatches a toast
  await gotoPage(ft, '/#/complex-pages/bisheng-build');
  await waitSemanticallyVisible(ft, 'bisheng-build-page', 20_000);

  // top bar chrome (toolbar region override)
  await ft.expectWeb(ft.getByTestId('bs-logo-name')).toHaveText('bisheng', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('bs-app-name')).toHaveText('客服工单助手', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('bs-btn-publish')).toBeVisible({ timeoutMs: 10_000 });

  // node palette: bisheng groups render (输入输出 / 模型 / 技能 / 逻辑)
  const paletteText = String(
    await ft.evaluate(`(document.querySelector('.bs-root') && document.querySelector('.bs-root').textContent) || ''`),
  );
  for (const group of ['输入输出', '模型', '技能', '逻辑']) {
    if (!paletteText.includes(group)) {
      throw new Error(`palette group ${group} should render`);
    }
  }

  // designer canvas: bisheng flow nodes render as React Flow nodes
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 20_000 });
  const nodes = (await ft.evaluate(`(() => ({
    flowNodes: document.querySelectorAll('.react-flow__node').length,
    edges: document.querySelectorAll('.react-flow__edge').length,
    llmLabel: Array.from(document.querySelectorAll('.bs-node-card-title')).map((el) => el.textContent || ''),
  }))()`)) as { flowNodes: number; edges: number; llmLabel: string[] };
  if (nodes.flowNodes !== 6) throw new Error(`six canvas nodes should render, got ${nodes.flowNodes}`);
  if (nodes.edges !== 6) throw new Error(`six edges should render, got ${nodes.edges}`);
  const llmJoined = nodes.llmLabel.join('|');
  if (!llmJoined.includes('azure_gpt_4')) throw new Error('azure_gpt_4 node title should render');
  if (!llmJoined.includes('deepseek-chat')) throw new Error('deepseek-chat node title should render');

  // inspector region override (bisheng node-params panel)
  await ft.expectWeb(ft.getByTestId('bs-inspector-title')).toHaveText('azure_gpt_4', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('bs-run-node')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('bs-delete-node')).toBeVisible({ timeoutMs: 10_000 });

  // bottom debug panel: collapsed by default (resizable panel
  // defaultCollapsed) so the canvas gets the vertical budget; the
  // component:toggle button and the drag handle both expand/collapse it.
  // (Collapse clips via the panel's overflow-hidden strip, so height — not
  // input visibility — is the observable signal.)
  const collapsedHeight = await debugPanelHeight(ft);
  if (!(collapsedHeight > 0)) throw new Error(`debug panel starts collapsed, height=${collapsedHeight}`);
  if (!(collapsedHeight < 70)) throw new Error(`debug panel starts collapsed, height=${collapsedHeight}`);

  await ft.getByTestId('bs-debug-toggle').click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const expandedViaButton = await debugPanelHeight(ft);
  // component:toggle expands the debug panel
  if (!(expandedViaButton > collapsedHeight)) {
    throw new Error(`component:toggle should expand the debug panel: ${collapsedHeight} -> ${expandedViaButton}`);
  }
  await ft.expectWeb(ft.getByTestId('bs-msg-user')).toContainText('订单还没发货', { timeoutMs: 5_000 });

  await ft.getByTestId('bs-debug-toggle').click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const recollapsedHeight = await debugPanelHeight(ft);
  // component:toggle collapses the debug panel
  if (!(recollapsedHeight < expandedViaButton)) {
    throw new Error(`component:toggle should collapse the debug panel: ${expandedViaButton} -> ${recollapsedHeight}`);
  }

  // vertical drag-resize: dragging the split handle up expands the debug
  // panel (canvas shrinks), dragging down past min collapses it to the
  // collapsedSize strip.
  const handle = ft.locator('[data-slot="resizable-panel-handle"]').first();
  await ft.expectWeb(handle).toBeVisible({ timeoutMs: 10_000 });
  const handleBox = await handle.boundingBox();
  if (!handleBox) throw new Error('resizable handle has no bounding box');
  const hx = handleBox.x + handleBox.width / 2;
  const hy = handleBox.y + handleBox.height / 2;
  await ft.mouse.move(hx, hy);
  await ft.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await ft.mouse.move(hx, hy - (120 * i) / 10);
  }
  await ft.mouse.up();
  // Panel height animates (CSS transition) — poll for the settled height
  // instead of the old single waitForTimeout(300) + immediate read.
  let expandedHeight = collapsedHeight;
  {
    const deadline = Date.now() + 3_000;
    while (Date.now() < deadline) {
      expandedHeight = await debugPanelHeight(ft);
      if (expandedHeight > collapsedHeight + 40) break;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  // dragging the handle up expands the debug panel
  if (!(expandedHeight > collapsedHeight + 40)) {
    throw new Error(`dragging the handle up should expand the debug panel: ${collapsedHeight} -> ${expandedHeight}`);
  }

  // canvas pan: left-drag on empty canvas pans the viewport (bisheng /
  // React Flow default — multiSelect disabled so left-drag is not box-select)
  const beforePan = await viewportTransform(ft);
  const pane = ft.locator('.react-flow__pane').first();
  const paneBox = await pane.boundingBox();
  if (!paneBox) throw new Error('react-flow pane has no bounding box');
  const px = paneBox.x + paneBox.width * 0.5;
  const py = paneBox.y + paneBox.height * 0.72;
  await ft.mouse.move(px, py);
  await ft.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await ft.mouse.move(px + (120 * i) / 12, py - (60 * i) / 12);
  }
  await ft.mouse.up();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const afterPan = await viewportTransform(ft);
  // left-drag on the canvas pans the viewport
  if (afterPan === beforePan) {
    throw new Error(`canvas pan should change the viewport transform (still ${afterPan})`);
  }

  // publish button dispatches without page errors (simulated toast path)
  await ft.getByTestId('bs-btn-publish').click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const toast = String(
    await ft.evaluate(`Array.from(document.querySelectorAll('[data-sonner-toast]')).map((el) => el.textContent || '').join('')`),
  );
  if (!toast.includes('发布流程')) {
    throw new Error(`publish should surface the 发布流程 toast, got ${JSON.stringify(toast)}`);
  }

  await expectNoPageErrors(ft, 'landing-bisheng-replica:bisheng-build');

  return { cases: 2 };
}
