import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. All locator handles are
 * .react-flow__node internal parts with no cid anchor (Wave 4/5/6
 * flow-designer family adjudication); the evaluate sites are canvas
 * geometry/interaction probe faces. Phase 3 terminal adjudication.
 */

/**
 * TaskFlow designer UI surface coverage (entry page cards, graph/tree tabs,
 * toolbar, palette, edges, tree card redesign + concentric chain guard).
 *
 * Migrated from tests/e2e/taskflow-designer-ui.spec.ts (E3 Wave 11, engine swap).
 * - signIn flow: textboxes by placeholder/aria-label fallback (driver has no
 *   textbox-name role matcher); the wrong-credential retry ladder is preserved.
 * - hasText-filtered locators become in-page subtree text probes with
 *   evaluate-dispatched clicks (driver has no text-filter locator).
 * - waitForLoadState('networkidle') → stability wait is unnecessary here; the
 *   node-count wait covers readiness (same as the graph tab assertions).
 * - waitForTimeout dead-waits become explicit count/visibility polls.
 * Strength upgrades: kernel expectNoPageErrors per session; URL navigation
 * asserted via location.hash with an explicit poll.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// IS-taskflow-designer-004 (interaction-state ledger, watch-only): tree-tab
// entry toasts this registered benign host-rejection noise with zero user
// action — same filtered gate as taskflow-tree-ux-r12.flux-spec.ts.
const REGISTERED_BENIGN_ERROR_SUMMARY = 'error: Tree host input rejected: tree-host-epoch-required';

async function expectNoPageErrorsBeyondRegisteredNoise(ft: FtGlobal, marker: string): Promise<void> {
  const latest = (await ft.evaluate(
    'window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.getLatestErrors ? window.__NOP_DEBUGGER_API__.getLatestErrors() : []',
  )) as Array<{ summary?: string }>;
  const unexpected = latest.filter((e) => e.summary !== REGISTERED_BENIGN_ERROR_SUMMARY);
  if (unexpected.length > 0) {
    throw new Error(
      `page errors detected (${marker}): ${unexpected.length} tracked beyond registered benign noise; first: ${JSON.stringify(unexpected[0]).slice(0, 300)}`,
    );
  }
}


async function fillInput(ft: FtGlobal, name: string, value: string): Promise<void> {
  // find the first matching input and set through the locator channel so the
  // React value tracker is hit; fall back to the native setter + input event.
  const filled = await ft.evaluate(`(() => {
    const selectors = ['[placeholder=${JSON.stringify(name)}]', '[aria-label=${JSON.stringify(name)}]', '[name=${JSON.stringify(name.toLowerCase())}]'];
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (el) {
        const setter = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value')?.set;
        if (setter) setter.call(el, ${JSON.stringify(value)});
        else el.value = ${JSON.stringify(value)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    }
    return false;
  })()`);
  if (!filled) throw new Error(`taskflow-ui: input "${name}" not found for fill`);
}

async function clickButtonWithText(ft: FtGlobal, text: string, scopeSelector?: string): Promise<void> {
  const clicked = await ft.evaluate(`(() => {
    const root = ${scopeSelector ? `document.querySelector(${JSON.stringify(scopeSelector)})` : 'document'};
    if (!root) return false;
    const nodes = Array.from(root.querySelectorAll('button'));
    const hit = nodes.find((b) => (b.textContent || '').includes(${JSON.stringify(text)}));
    if (!hit) return false;
    hit.scrollIntoViewIfNeeded ? hit.scrollIntoViewIfNeeded() : hit.scrollIntoView();
    hit.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`taskflow-ui: button with text "${text}" not found${scopeSelector ? ` in ${scopeSelector}` : ''}`);
}

async function signInButtonVisible(ft: FtGlobal, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const hit = await ft.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === 'Sign in');
      if (!btn) return false;
      const r = btn.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    })()`);
    if (hit) return true;
    if (Date.now() > deadline) return false;
    await sleep(250);
  }
}

async function signIn(ft: FtGlobal): Promise<void> {
  if (!(await signInButtonVisible(ft, 2000))) return;
  await clickButtonWithText(ft, 'Sign in');
  if (!(await signInButtonVisible(ft, 1500))) return;
  await fillInput(ft, 'Username', 'admin');
  await fillInput(ft, 'Password', '123456');
  await clickButtonWithText(ft, 'Sign in');
  if (!(await signInButtonVisible(ft, 1500))) return;
  await fillInput(ft, 'Username', 'nop');
  await fillInput(ft, 'Password', '123');
  await clickButtonWithText(ft, 'Sign in');
  await sleep(1000);
}

async function gotoHome(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await signIn(ft);
  const deadline = Date.now() + 10_000;
  for (;;) {
    const count = await ft.evaluate(`(() => Array.from(document.querySelectorAll('button')).filter((b) => (b.textContent || '').trim() === 'Sign in').length)()`);
    if (count === 0) return;
    if (Date.now() > deadline) throw new Error('taskflow-ui: Sign in button never cleared after login');
    await sleep(300);
  }
}

async function pollNodeCount(ft: FtGlobal, expected: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let count = -1;
  for (;;) {
    count = await ft.locator('.react-flow__node').count();
    if (count === expected) return;
    if (Date.now() > deadline) throw new Error(`taskflow-ui: react-flow node count stuck at ${count} (expected ${expected})`);
    await sleep(300);
  }
}

async function openTaskFlowDesigner(ft: FtGlobal): Promise<void> {
  await gotoHome(ft);
  const deadline = Date.now() + 5_000;
  let visible = false;
  for (;;) {
    visible = await ft.evaluate(`(() => {
      const hit = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('TaskFlow'));
      if (!hit) return false;
      const r = hit.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    })()`);
    if (visible) break;
    if (Date.now() > deadline) throw new Error('taskflow-ui: TaskFlow card never visible on home');
    await sleep(300);
  }
  await clickButtonWithText(ft, 'TaskFlow');
  await pollNodeCount(ft, 7, 30_000);
}

async function expectToolbarButtons(ft: FtGlobal, names: string[]): Promise<void> {
  await ft.expectWeb(ft.locator('[data-testid="designer-toolbar"]').first()).toBeVisible({ timeoutMs: 10_000 });
  const found = (await ft.evaluate(`(() => {
    const toolbar = document.querySelector('[data-testid="designer-toolbar"]');
    if (!toolbar) return [];
    return Array.from(toolbar.querySelectorAll('button')).map((b) => (b.textContent || '').trim());
  })()`)) as string[];
  for (const name of names) {
    if (!found.includes(name)) throw new Error(`taskflow-ui: toolbar button "${name}" missing (buttons=${JSON.stringify(found)})`);
  }
}

// ---- 1: playground entry page renders all nav cards ----
async function testHomeCards(ft: FtGlobal): Promise<void> {
  await gotoHome(ft);
  const expectedCards: Array<[string, string]> = [
    ['component-lab', 'All Renderers'],
    ['flux-basic', 'Core Renderers'],
    ['flow-designer', 'Visual Workflow'],
    ['taskflow-designer', 'TaskFlow'],
    ['m5-showcase', 'All Mobile (M1–M5)'],
    ['report-designer', 'Spreadsheet + Metadata'],
    ['debugger-lab', 'DevTools'],
    ['condition-builder', 'Form Control'],
    ['code-editor', 'CodeMirror 6'],
    ['word-editor', 'Document Template'],
    ['performance-table', 'Large Data Stress'],
  ];
  for (const [cardId, eyebrow] of expectedCards) {
    await ft.expectWeb(ft.locator(`[data-home-card="${cardId}"]`)).toBeVisible({ timeoutMs: 5_000 });
    const text = (await ft.locator(`[data-home-card="${cardId}"]`).text()).toLowerCase();
    // innerText carries the CSS text-transform (eyebrow renders uppercase) — compare case-insensitively
    if (!text.includes(eyebrow.toLowerCase())) throw new Error(`taskflow-ui: card ${cardId} missing eyebrow "${eyebrow}"`);
  }
  // plan 502 round-3: card titles live in <span> inside <button>; assert exact copy per card.
  const titleCopy: Record<string, string> = {
    'component-lab': 'Component Lab',
    'flux-basic': 'Flux Basic',
    'flow-designer': 'Flow Designer',
    'taskflow-designer': 'TaskFlow Designer',
    'm5-showcase': 'Mobile Component Showcase',
    'report-designer': 'Report Designer',
    'debugger-lab': 'Debugger Lab',
    'condition-builder': 'Condition Builder',
    'code-editor': 'Code Editor',
    'word-editor': 'Word Editor',
    'performance-table': 'Performance Table',
  };
  for (const [cardId, title] of Object.entries(titleCopy)) {
    const text = (await ft.locator(`[data-home-card="${cardId}"]`).text()).toLowerCase();
    if (!text.includes(title.toLowerCase())) throw new Error(`taskflow-ui: card ${cardId} missing title "${title}"`);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:home-cards');
}

// ---- 2: TaskFlow card navigates to the designer ----
async function testCardNavigation(ft: FtGlobal): Promise<void> {
  await gotoHome(ft);
  await clickButtonWithText(ft, 'TaskFlow');
  const deadline = Date.now() + 10_000;
  for (;;) {
    const hash = String(await ft.evaluate('location.hash'));
    if (hash.includes('taskflow-designer')) break;
    if (Date.now() > deadline) throw new Error(`taskflow-ui: navigation to taskflow-designer never happened (hash=${hash})`);
    await sleep(300);
  }
  await pollNodeCount(ft, 7, 30_000);
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:navigation');
}

async function clickTab(ft: FtGlobal, label: string): Promise<void> {
  const tab = ft.getByRole('tab', { name: label });
  await ft.expectWeb(tab).toBeVisible({ timeoutMs: 8_000 });
  await tab.click();
}

// ---- 3: Graph tab renders 7 nodes and toolbar ----
async function testGraphTab(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await clickTab(ft, 'TaskFlow (Graph)');
  await sleep(2000);
  await pollNodeCount(ft, 7, 15_000);
  await expectToolbarButtons(ft, ['Export', 'Import', 'Save', 'Back']);

  const nodeLabels = (await ft.evaluate(`(() => Array.from(document.querySelectorAll('.react-flow__node')).map((n) => n.textContent || '').join('\\n'))()`)) as string;
  for (const expected of ['start', 'validateInput', 'subGraph', 'complete']) {
    if (!nodeLabels.includes(expected)) throw new Error(`taskflow-ui: node label "${expected}" missing (labels=${nodeLabels.slice(0, 200)})`);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:graph');
}

// ---- 4: Tree tab renders tree document ----
async function testTreeTab(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await sleep(1000);
  await clickTab(ft, 'TaskFlow (Tree)');
  await sleep(2000);
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 15_000 });
  await expectToolbarButtons(ft, ['Export', 'Save']);
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:tree');
}

// ---- 5: mode switching produces no errors ----
async function testModeSwitching(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await sleep(1000);
  for (const tabLabel of ['TaskFlow (Graph)', 'TaskFlow (Tree)']) {
    await clickTab(ft, tabLabel);
    await sleep(1500);
    await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 10_000 });
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:mode-switch');
}

// ---- 6: toolbar export + save functional ----
async function testToolbarActions(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await sleep(1000);
  await clickTab(ft, 'TaskFlow (Graph)');
  await sleep(2000);
  await pollNodeCount(ft, 7, 15_000);

  // plan 556: Export toggles the designer's built-in JSON panel (a real
  // surface). The panel is modal — close it before pressing Save.
  await clickButtonWithText(ft, 'Export', '[data-testid="designer-toolbar"]');
  const jsonPanel = ft.locator('[data-slot="designer-json-panel"]');
  await ft.expectWeb(jsonPanel).toBeVisible({ timeoutMs: 10_000 });
  await ft.keyboard.press('Escape');
  {
    const deadline = Date.now() + 10_000;
    for (;;) {
      if (!(await jsonPanel.isVisible())) break;
      if (Date.now() > deadline) throw new Error('taskflow-ui: json panel never closed after Escape');
      await sleep(300);
    }
  }

  await clickButtonWithText(ft, 'Save', '[data-testid="designer-toolbar"]');
  // plan 633 UR-5: schema-declared then chain (taskflow:save → showToast 已保存)
  const deadline = Date.now() + 10_000;
  let toastHit = false;
  for (;;) {
    toastHit = await ft.evaluate(`(() => Array.from(document.querySelectorAll('[data-sonner-toast]')).some((el) => (el.textContent || '').includes('已保存')))()`);
    if (toastHit) break;
    if (Date.now() > deadline) throw new Error('taskflow-ui: 已保存 toast never visible after Save');
    await sleep(300);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:toolbar');
}

// ---- 7: palette shows node types ----
async function testPalette(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await sleep(1000);
  await clickTab(ft, 'TaskFlow (Graph)');
  await sleep(2000);
  await pollNodeCount(ft, 7, 15_000);

  // Panel collapse state lives above the route (SPA-wide store; the old spec
  // got a fresh page per test via full reload) — expand explicitly if a prior
  // session collapsed the rail.
  {
    const expandRail = ft.locator('[data-testid="expand-left-panel"]');
    if ((await expandRail.count()) > 0) {
      await expandRail.first().click();
      await sleep(500);
    }
  }
  const leftPanel = ft.locator('[data-testid="left-panel-expanded"]').first();
  await ft.expectWeb(leftPanel).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="designer-palette-item"]').first()).toBeVisible({ timeoutMs: 5_000 });

  // leftPanel.getByText('Control') → real CDP click on the group header
  // (synthetic .click() does not toggle the group — pointer-driven header).
  for (const group of ['Control', 'Containers']) {
    const pos = (await ft.evaluate(`(() => {
      const panel = document.querySelector('[data-testid="left-panel-expanded"]');
      if (!panel) return null;
      const el = Array.from(panel.querySelectorAll('div,span')).find((n) => (n.textContent || '').trim() === ${JSON.stringify(group)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`)) as { x: number; y: number } | null;
    if (!pos) throw new Error(`taskflow-ui: palette group "${group}" header not found`);
    await ft.mouse.click(pos.x, pos.y);
    await sleep(200);
  }

  await ft.expectWeb(ft.locator('[data-slot="designer-palette-item"]').first()).toBeVisible({ timeoutMs: 5_000 });
  const combined = (await ft.evaluate(`(() => Array.from(document.querySelectorAll('[data-slot="designer-palette-item"]')).map((n) => n.textContent || '').join(' '))()`)) as string;
  for (const expected of ['Start', 'End', 'Script']) {
    if (!combined.includes(expected)) throw new Error(`taskflow-ui: palette missing "${expected}" (items=${combined.slice(0, 160)})`);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:palette');
}

// ---- 8: graph renders edges ----
async function testEdges(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await sleep(1000);
  await clickTab(ft, 'TaskFlow (Graph)');
  await sleep(2000);
  await pollNodeCount(ft, 7, 15_000);
  // SVG toBeVisible is unreliable (engine-level limitation) — geometric probe:
  // at least one edge path with a non-zero bounding rect.
  {
    const deadline = Date.now() + 8_000;
    let edgeCount = 0;
    let visible = false;
    for (;;) {
      const probe = (await ft.evaluate(`(() => {
        const edges = Array.from(document.querySelectorAll('.react-flow__edge'));
        const painted = edges.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
        return { count: edges.length, painted: painted.length };
      })()`)) as { count: number; painted: number };
      edgeCount = probe.count;
      if (probe.count > 0 && probe.painted > 0) { visible = true; break; }
      if (Date.now() > deadline) break;
      await sleep(300);
    }
    if (!visible) throw new Error(`taskflow-ui: no painted react-flow edge (count=${edgeCount})`);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:edges');
}

// ---- 9: no tree-layout debug toasts (plan 557 D1) ----
async function testNoDebugToasts(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await clickTab(ft, 'TaskFlow (Tree)');
  await sleep(3000);
  // Trigger at least one editor interaction so post-mount snapshot changes are covered too.
  await ft.locator('.react-flow__node').first().click();
  await sleep(1000);
  const layoutToasts = (await ft.evaluate(`(() => Array.from(document.querySelectorAll('[data-sonner-toast]')).map((el) => el.textContent || '').filter((text) => text.includes('tree-layout')))()`)) as string[];
  if (layoutToasts.length > 0) throw new Error(`taskflow-ui: tree-layout debug toasts leaked: ${JSON.stringify(layoutToasts)}`);
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:debug-toasts');
}

// ---- 10: tree renders carded taskflow nodes (plan 557 D2) ----
async function testCardedTreeNodes(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await clickTab(ft, 'TaskFlow (Tree)');
  await sleep(3000);
  const cardReadout = (await ft.evaluate(`(() => {
    const cards = Array.from(document.querySelectorAll('[data-slot="tf-node"]'));
    // offsetWidth = layout pixels, unaffected by the canvas fit-view transform
    return {
      count: cards.length,
      minWidth: cards.length ? Math.min(...cards.map((c) => c.offsetWidth)) : 0,
      hasHeader: cards.filter((c) => c.querySelector('[data-slot="tf-node-header"]')).length,
      hasSubtitle: cards.filter((c) => c.querySelector('[data-slot="tf-node-subtitle"]')).length,
    };
  })()`)) as { count: number; minWidth: number; hasHeader: number; hasSubtitle: number };
  if (cardReadout.count < 5) throw new Error(`taskflow-ui: tree card count ${cardReadout.count} < 5`);
  if (cardReadout.minWidth < 200) throw new Error(`taskflow-ui: tree card min width ${cardReadout.minWidth} < 200`);
  if (cardReadout.hasHeader !== cardReadout.count) throw new Error('taskflow-ui: some tree cards missing header');
  if (cardReadout.hasSubtitle !== cardReadout.count) throw new Error('taskflow-ui: some tree cards missing subtitle');
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:tree-cards');
}

// ---- 11: concentric chain + button (plan 557 follow-up) ----
async function testConcentricChain(ft: FtGlobal): Promise<void> {
  await openTaskFlowDesigner(ft);
  await clickTab(ft, 'TaskFlow (Tree)');
  await sleep(3000);

  // Edges re-mount on container resizes — sample in-page (yielding between
  // samples so React can commit) until connector lines settle.
  const geometry = (await ft.evaluate(
    `new Promise((resolve) => {
      const centerX = (el) => { const r = el.getBoundingClientRect(); return +(r.x + r.width / 2).toFixed(1); };
      const verticalSegmentXs = () => {
        const xs = [];
        for (const p of document.querySelectorAll('path')) {
          const d = p.getAttribute('d') || '';
          if (!d.startsWith('M') || !d.includes('L')) continue;
          const points = d.slice(1).split('L').map((pair) => pair.trim().split(/\\s+/).map(Number));
          const bbox = p.getBBox();
          const rect = p.getBoundingClientRect();
          const scaleX = bbox.width > 0 ? rect.width / bbox.width : 1;
          for (let i = 1; i < points.length; i++) {
            const [x1, y1] = points[i - 1];
            const [x2, y2] = points[i];
            if (x1 === x2 && Math.abs(y2 - y1) >= 20) {
              xs.push(+(rect.x + (x1 - bbox.x) * scaleX).toFixed(1));
            }
          }
        }
        return xs;
      };
      const plusCenters = () => Array.from(document.querySelectorAll('button.absolute')).filter((b) => (b.getAttribute('aria-label') || '').includes('节点')).map(centerX);
      const cardCenters = () => Array.from(document.querySelectorAll('[data-slot="tf-node"]')).map(centerX);
      const deadline = Date.now() + 10000;
      let best = { segments: verticalSegmentXs(), plusCenters: plusCenters(), cardCenters: cardCenters() };
      const tick = () => {
        if (best.segments.length >= 3 || Date.now() >= deadline) { resolve(best); return; }
        setTimeout(() => {
          const next = { segments: verticalSegmentXs(), plusCenters: plusCenters(), cardCenters: cardCenters() };
          if (next.segments.length >= best.segments.length) best = next;
          tick();
        }, 100);
      };
      tick();
    })`,
  )) as { segments: number[]; plusCenters: number[]; cardCenters: number[] };

  if (geometry.segments.length < 3) throw new Error(`taskflow-ui: only ${geometry.segments.length} vertical segments found`);
  if (geometry.plusCenters.length < 5) throw new Error(`taskflow-ui: only ${geometry.plusCenters.length} + buttons found`);
  if (geometry.cardCenters.length < 5) throw new Error(`taskflow-ui: only ${geometry.cardCenters.length} cards found`);

  // Concentric invariant (tolerance 2 screen px; the plan 557 double-translate
  // defect pushed segments ~4 screen px off and this convicts it).
  for (const plus of geometry.plusCenters) {
    const nearestSegment = Math.min(...geometry.segments.map((x) => Math.abs(x - plus)));
    if (nearestSegment > 2) throw new Error(`taskflow-ui: + at ${plus} not on a connector segment (nearest ${nearestSegment})`);
    const nearestCard = Math.min(...geometry.cardCenters.map((c) => Math.abs(c - plus)));
    if (nearestCard > 2) throw new Error(`taskflow-ui: + at ${plus} not on a card center (nearest ${nearestCard})`);
  }
  for (const segment of geometry.segments) {
    const nearestCard = Math.min(...geometry.cardCenters.map((c) => Math.abs(c - segment)));
    if (nearestCard > 2) throw new Error(`taskflow-ui: connector segment at ${segment} not through a card center (nearest ${nearestCard})`);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui:concentric');
}

export default async function taskflowDesignerUi(ft: FtGlobal): Promise<{ cases: number }> {
  // WorkbenchShell 1024px wide-viewport breakpoint (panels collapse zero-width
  // on Chrome's narrow default window).
  await ft.setViewportSize(1280, 800);
  await testHomeCards(ft);
  await testCardNavigation(ft);
  await testGraphTab(ft);
  await testTreeTab(ft);
  await testModeSwitching(ft);
  await testToolbarActions(ft);
  await testPalette(ft);
  await testEdges(ft);
  await testNoDebugToasts(ft);
  await testCardedTreeNodes(ft);
  await testConcentricChain(ft);
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-ui');
  return { cases: 11 };
}
