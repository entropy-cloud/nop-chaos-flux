import type { FtGlobal } from '@nop-chaos/flux-test-driver';

// IS-taskflow-designer-004 (interaction-state ledger, watch-only): tree-tab
// entry toasts this registered benign host-rejection noise with zero user
// action — same filtered gate as taskflow-designer-ui.flux-spec.ts /
// taskflow-tree-ux-r12.flux-spec.ts.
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

/**
 * plan 556 (IS-taskflow-designer-002 successor closure): Save/Export/Import on
 * the TaskFlow demo must produce real, observable results.
 * Migrated from tests/e2e/taskflow-io-interaction-state.spec.ts (E3 Wave 12,
 * initScript bridge).
 *
 *   - Tree-tab Save previously failed with "No authoring model available.";
 *     the lib now bootstraps from the projection, so Save toasts 已保存.
 *   - Export previously toasted "已导出到检查器输出" while the toolbar channel
 *     discarded the provider result (fake feedback); it now toggles the
 *     designer's built-in JSON panel (designer:export), a real surface.
 *   - Import previously hard-failed; it now opens a page-level paste dialog,
 *     and a valid DSL re-injects the canvas document.
 *
 * initScript post-boot adjudication (wave 12, verified): the toast recorder is
 * self-contained (seeds `__toastLog`, interval + MutationObserver over
 * `[data-sonner-toast]`), consumed only by the spec at read time — no app
 * module captures it at init, so post-boot injection (ft.addInitScript
 * registers runner-side AND evaluates immediately) satisfies the old pre-boot
 * guarantee. Installed once; reset per case.
 *
 * Engine adaptations: single-document run — the old goto('/') signIn bounce is
 * kept as an in-page check (the runner already loads '/'; a location reassign
 * would reload and destroy the spec); expect.poll → explicit retry loops;
 * waitForTimeout(2000) tab-settle → stability gate + node-visibility wait;
 * assertTrackedPageErrors → kernel white-box expectNoPageErrors (upgrade).
 * TODO(migrate-debt): toolbar/tab/buttons matched via predicate locators
 * (Locator has no subtree getByRole); toast reads via whole-page ft.evaluate.
 */

const IMPORT_DSL = {
  kind: 'nop-taskflow',
  schemaVersion: '1.0',
  task: { graphMode: false },
  steps: [
    {
      type: 'sequential',
      name: 'importedSeq',
      steps: [{ type: 'script', name: 'importedScript' }],
    },
    {
      type: 'if',
      name: 'importedIf',
      branches: [
        { branchType: 'then', steps: [{ type: 'invoke', name: 'importedThenStep' }] },
      ],
    },
  ],
};

const INSTALL_RECORDER = `
  window.__toastLog = window.__toastLog || [];
  if (!window.__toastRecorderInstalled) {
    window.__toastRecorderInstalled = true;
    const record = () => {
      for (const el of document.querySelectorAll('[data-sonner-toast]')) {
        const text = (el.textContent ?? '').trim();
        if (text && !window.__toastLog.includes(text)) window.__toastLog.push(text);
      }
    };
    setInterval(record, 250);
    const attachObserver = () => {
      if (document.body) {
        new MutationObserver(record).observe(document.body, { childList: true, subtree: true });
      } else {
        setTimeout(attachObserver, 100);
      }
    };
    attachObserver();
  }
`;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

async function readToasts(ft: FtGlobal): Promise<string[]> {
  return ft.evaluate<string[]>('window.__toastLog ?? []');
}

/** Poll the monotonic toast log until it contains a toast with `snippet`. */
async function waitForToast(ft: FtGlobal, snippet: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const toasts = await readToasts(ft);
    if (toasts.some((text) => text.includes(snippet))) return;
    await sleep(150);
  }
  throw new Error(`toast containing "${snippet}" not observed within ${timeoutMs}ms; log: ${JSON.stringify(await readToasts(ft))}`);
}

async function signIn(ft: FtGlobal): Promise<void> {
  const signInCount = await ft.getByRole('button', { name: 'Sign in' }).count();
  if (signInCount > 0) {
    await ft.getByRole('button', { name: 'Sign in' }).click();
    await sleep(500);
  }
  await ft.expectWeb(ft.getByRole('button', { name: 'Sign in' })).toHaveCount(0, { timeoutMs: 10_000 });
}

async function openTaskFlowDesigner(ft: FtGlobal): Promise<void> {
  // Bounce through home (hash navigation, no document reload) so the TaskFlow
  // card is reachable from every case, whatever route the previous case left.
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await signIn(ft);
  const taskflowCard = ft.locator('button', { predicate: (el) => (el.textContent ?? '').includes('TaskFlow Designer') });
  await ft.expectWeb(taskflowCard.first()).toBeVisible({ timeoutMs: 5_000 });
  await taskflowCard.first().click();
  await retryEvaluate<boolean>(
    ft,
    `location.hash.startsWith('#/taskflow-designer')`,
    (value) => value === true,
    10_000,
    'url lands on #/taskflow-designer/',
  ).catch(async (err) => {
    throw new Error(`${err.message}; hash=${await ft.evaluate('location.hash')}; body=${JSON.stringify((await ft.evaluate<string>('document.body.innerText')).slice(0, 200))}`);
  });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
}

async function switchTab(ft: FtGlobal, label: 'TaskFlow (Graph)' | 'TaskFlow (Tree)'): Promise<void> {
  const tab = ft.locator('[role="tab"]', { predicate: (el) => (el.textContent ?? '').trim() === label });
  await ft.expectWeb(tab.first()).toBeVisible({ timeoutMs: 5_000 });
  await tab.first().click();
  // replaces the old fixed 2s settle: gate on stability, then wait for the
  // remounted canvas to actually expose a node.
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 15_000 });
}

async function toolbarButton(ft: FtGlobal, name: string) {
  const scope = await ft.evaluate<string>(
    `(() => { const bar = document.querySelector('[data-testid="designer-toolbar"]'); if (!bar) return 'missing'; const names = Array.from(bar.querySelectorAll('button')).map(function (b) { return (b.textContent || '').trim(); }); return JSON.stringify(names); })()`,
  );
  const button = ft.locator('[data-testid="designer-toolbar"] button', { predicate: (el) => (el.textContent ?? '').trim() === name });
  try {
    await ft.expectWeb(button).toBeVisible({ timeoutMs: 5_000 });
  } catch {
    throw new Error(`toolbar button ${name} not visible; toolbar buttons: ${scope}`);
  }
  return button;
}

async function nodeLabelsJoined(ft: FtGlobal): Promise<string> {
  return ft.evaluate<string>(
    `Array.from(document.querySelectorAll('.react-flow__node')).map(function (el) { return el.textContent || ''; }).join(' ')`,
  );
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot taskflow handles and IO interactions are real input (data-slot family precedent). Phase 3 terminal adjudication.
 */

export default async function taskflowIoInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await ft.addInitScript(INSTALL_RECORDER);

  // ── Case 1: Tree tab Save syncs the projection and toasts 已保存 ──
  await openTaskFlowDesigner(ft);
  await switchTab(ft, 'TaskFlow (Tree)');

  await (await toolbarButton(ft, 'Save')).click();
  await waitForToast(ft, '已保存');
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-io-interaction-state:save');

  // ── Case 2: Graph tab Export opens the built-in JSON panel (no fake toast) ──
  await openTaskFlowDesigner(ft);
  await switchTab(ft, 'TaskFlow (Graph)');

  await (await toolbarButton(ft, 'Export')).click();
  const jsonPanel = ft.locator('[data-slot="designer-json-panel"]');
  await ft.expectWeb(jsonPanel).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(jsonPanel).toContainText('nop-taskflow', { timeoutMs: 10_000 });

  {
    const toasts = await readToasts(ft);
    if (toasts.some((text) => text.includes('已导出到检查器输出'))) {
      throw new Error('export must not fake a success toast (已导出到检查器输出 observed)');
    }
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-io-interaction-state:export-graph');

  // ── Case 3: Tree tab Export opens the built-in JSON panel ──
  await openTaskFlowDesigner(ft);
  await switchTab(ft, 'TaskFlow (Tree)');

  await (await toolbarButton(ft, 'Export')).click();
  await ft.expectWeb(ft.locator('[data-slot="designer-json-panel"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-io-interaction-state:export-tree');

  // ── Case 4: Tree tab Import: paste dialog replaces the canvas document ──
  await openTaskFlowDesigner(ft);
  await switchTab(ft, 'TaskFlow (Tree)');

  const nodeCountBefore = await ft.locator('.react-flow__node').count();
  if (nodeCountBefore <= 0) throw new Error('demo canvas must render at least one node before import');

  await (await toolbarButton(ft, 'Import')).click();
  const dialog = ft.locator('[data-testid="taskflow-import-dialog"]');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });

  await ft.locator('[data-testid="taskflow-import-input"]').fill(JSON.stringify(IMPORT_DSL));
  await ft.locator('[data-testid="taskflow-import-confirm"]').click();

  await waitForToast(ft, '导入成功');

  // The imported document replaces the demo canvas; the rendered node set
  // must change to carry the imported step names.
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 15_000 });
  const combined = await nodeLabelsJoined(ft);
  if (!combined.includes('importedSeq')) {
    throw new Error(`imported canvas should carry importedSeq, got: ${combined.slice(0, 300)}`);
  }
  if (combined.includes('initSequence')) {
    throw new Error(`imported canvas should not keep the demo initSequence nodes, got: ${combined.slice(0, 300)}`);
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-io-interaction-state:import-valid');

  // ── Case 5: Tree tab Import: invalid paste toasts the parse error and
  // keeps the canvas (runs after case 4 — the canvas comparison is dynamic,
  // before/after equality, so the imported document from case 4 works) ──
  await openTaskFlowDesigner(ft);
  await switchTab(ft, 'TaskFlow (Tree)');

  const labelsBefore = await nodeLabelsJoined(ft);

  await (await toolbarButton(ft, 'Import')).click();
  await ft.expectWeb(ft.locator('[data-testid="taskflow-import-dialog"]')).toBeVisible({ timeoutMs: 10_000 });

  await ft.locator('[data-testid="taskflow-import-input"]').fill('{ not valid json');
  await ft.locator('[data-testid="taskflow-import-confirm"]').click();

  await waitForToast(ft, '导入失败');

  const labelsAfter = await nodeLabelsJoined(ft);
  if (labelsAfter !== labelsBefore) {
    throw new Error('invalid import must keep the canvas document unchanged');
  }
  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-io-interaction-state:import-invalid');

  return { cases: 5 };
}
