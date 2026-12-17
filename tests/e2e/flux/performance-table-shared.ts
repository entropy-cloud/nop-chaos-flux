/**
 * Shared helpers for the performance-table flux specs (page behaviors +
 * diagnostics locality sessions). Extracted 2026-12-07 when the combined spec
 * was split to respect the oversized-file hard gate.
 */
import type { FtGlobal } from '@nop-chaos/flux-test-driver';

export type DiagnosticsSession = {
  id: string;
  scenario: string;
  status: string;
  startedAt: number;
  endedAt?: number;
  changedRowKeys?: string[];
  changedItemKeys?: string[];
  targetProbeDelta?: { render: number; mount: number; unmount: number };
  siblingProbeDelta?: { render: number; mount: number; unmount: number };
  targetItemProbeDelta?: { render: number; mount: number; unmount: number };
  siblingItemProbeDelta?: { render: number; mount: number; unmount: number };
  unchangedRowUnmountDelta?: number;
  unchangedItemUnmountDelta?: number;
  validationPathCheck?: {
    expectedPath?: string;
    observedWritePath?: string;
    observedValidationPath?: string;
    usedItemKeyPath?: boolean;
  };
  debuggerSummary?: {
    covered: boolean;
    failureCount: number;
    errorCount: number;
    coverageEvidence?: {
      schemaUrl?: string;
      inspectedProbeKey?: string;
      rendererType?: string;
      matchedByElement?: boolean;
    };
  };
  visibleSnapshot?: {
    targetValueBefore?: string;
    targetValueAfter?: string;
    siblingPrevValueBefore?: string;
    siblingPrevValueAfter?: string;
    siblingNextValueBefore?: string;
    siblingNextValueAfter?: string;
  };
  dialogInsideProbeDelta?: { render: number; mount: number; unmount: number };
  dialogPageSubscriberProbeDelta?: { render: number; mount: number; unmount: number };
  dialogPageSiblingProbeDelta?: { render: number; mount: number; unmount: number };
  dialogLifecycleCheck?: { opened: boolean; closed: boolean };
  dialogFieldWriteCheck?: { path: string; before?: string; after?: string };
  visibleTargetProbeDelta?: { render: number; mount: number; unmount: number };
  visibleSubscriberProbeDelta?: { render: number; mount: number; unmount: number };
  visibleSiblingProbeDelta?: { render: number; mount: number; unmount: number };
  visibleLifecycleCheck?: { hidden: boolean; reshown: boolean };
  visibleFieldWriteCheck?: { path: string; before?: string; after?: string; writtenWhileHidden?: boolean };
  fieldEditSubscriberProbeDelta?: { render: number; mount: number; unmount: number };
  fieldEditSiblingProbeDelta?: { render: number; mount: number; unmount: number };
  fieldEditWriteCheck?: { path: string; before?: string; after?: string; viaUserInput?: boolean };
};

async function pollFor(fn: () => Promise<boolean>, timeoutMs: number, message: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;
  for (;;) {
    try {
      if (await fn()) return;
    } catch (error) {
      lastError = error;
    }
    if (Date.now() > deadline) {
      throw new Error(`performance-table: ${message} (lastError=${String(lastError)})`);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

async function pageText(ft: FtGlobal): Promise<string> {
  return String(await ft.evaluate(`document.body.innerText`));
}

async function pollTextVisible(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  let last = '';
  await pollFor(async () => {
    last = await pageText(ft);
    return last.includes(text);
  }, timeoutMs, `text not visible: "${text}"`);
}

async function pollTextGone(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  let last = '';
  await pollFor(async () => {
    last = await pageText(ft);
    return !last.includes(text);
  }, timeoutMs, `text still present: "${text}"`);
}

const READ_LATEST_SESSION_JS = `(() => {
  const diagnostics = window.__NOP_PERF_DIAGNOSTICS__;
  const session = diagnostics && diagnostics.getLatestSession ? diagnostics.getLatestSession() : null;
  const lastRun = window.__NOP_PERF_LAST_RUN__ || null;
  return JSON.stringify({ session, lastRun });
})()`;

async function readLatestDiagnosticsRun(
  ft: FtGlobal,
): Promise<{ session: DiagnosticsSession | null; lastRun: { sessionId: string; scenario: string; at: number } | null }> {
  const raw = String(await ft.evaluate(READ_LATEST_SESSION_JS));
  const parsed = JSON.parse(raw) as {
    session: DiagnosticsSession | null;
    lastRun: { sessionId: string; scenario: string; at: number } | null;
  };
  return parsed;
}

async function readLatestDiagnosticsSession(ft: FtGlobal): Promise<DiagnosticsSession | null> {
  return (await readLatestDiagnosticsRun(ft)).session;
}

async function waitForFreshDiagnosticsSession(
  ft: FtGlobal,
  scenario: string,
  previousId: string | undefined,
  startedAfter: number,
): Promise<DiagnosticsSession> {
  let lastSessionDump = 'null';
  let lastRunDump = 'null';
  await pollFor(async () => {
    const run = await readLatestDiagnosticsRun(ft);
    const latest = run.session;
    lastSessionDump = latest ? JSON.stringify(latest) : 'null';
    lastRunDump = run.lastRun ? JSON.stringify(run.lastRun) : 'null';
    return Boolean(
      latest &&
      latest.id !== previousId &&
      latest.scenario === scenario &&
      latest.status === 'completed' &&
      latest.startedAt >= startedAfter &&
      typeof latest.endedAt === 'number' &&
      latest.endedAt >= latest.startedAt,
    );
  }, 45_000, `expected fresh diagnostics session for ${scenario} (lastSession=${lastSessionDump} lastRun=${lastRunDump})`);
  return (await readLatestDiagnosticsSession(ft)) as DiagnosticsSession;
}

async function waitForTableRows(ft: FtGlobal): Promise<void> {
  await ft.expectWeb(ft.locator('table tbody tr[data-slot="table-row"]').first()).toBeVisible({ timeoutMs: 45_000 });
}

async function openPerformanceTable(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/performance-table');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Table Performance Playground', level: 1 })).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.getByRole('button', { name: 'Run 20 Host Mutations' })).toBeVisible({ timeoutMs: 15_000 });
}

async function openPerformanceTableDiagnostics(ft: FtGlobal): Promise<void> {
  // TODO(migrate-debt): driver gap — a cross-document navigation
  // ('/?diagnostics=1#/performance-table') destroys the runner's CDP
  // evaluation context ("Inspected target navigated or closed"), so the
  // diagnostics flag is enabled in-page via history.replaceState + a hash
  // bounce remount (App reads location.search on every route render — the
  // same mechanism app.test.tsx uses).
  // In-page hash bounce (NOT ft.goto('/#/')): when the current query is
  // already '?diagnostics=1' (second diagnostics case), a goto to '/#/'
  // resolves to a different full URL and triggers a real cross-document
  // navigation that kills the CDP evaluation context.
  await ft.evaluate(`window.location.hash = '#/'`);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // The replaceState itself changes the hash ('#/' -> '#/performance-table'),
  // firing hashchange so the app remounts the route with diagnostics enabled.
  // A follow-up goto('/#/performance-table') must NOT be issued here: the
  // current query is '?diagnostics=1', so that goto would resolve to a
  // different full URL and cause a real cross-document navigation (kills the
  // CDP evaluation context).
  await ft.evaluate(`history.replaceState({}, '', '/?diagnostics=1#/performance-table')`);
  await ft.expectWeb(ft.getByRole('heading', { name: 'Table Performance Playground', level: 1 })).toBeVisible({ timeoutMs: 45_000 });
  // The remount keeps the module-level scenario mode (old spec relied on a
  // fresh page defaulting to table-only) — reset it explicitly, the
  // diagnostics sessions assert a table-only schemaUrl.
  await ft.getByRole('button', { name: 'Table Only' }).click();
  await pollTextGone(ft, 'Scenario B: Nested loop card list', 20_000);
  await ft.expectWeb(ft.getByRole('button', { name: 'Run Single Row Locality Diagnostic' })).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByRole('button', { name: 'Run Array Item Locality Diagnostic' })).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByRole('button', { name: 'Run Dialog Edit Locality Diagnostic' })).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByRole('button', { name: 'Run Visible Toggle Locality Diagnostic' })).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByRole('button', { name: 'Run Field Edit Locality Diagnostic' })).toBeVisible({ timeoutMs: 15_000 });
  await pollTextVisible(ft, 'Diagnostics mode is enabled.', 10_000);
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are table tbody row data-slot handles and toHaveCount geometry (virtual windowing face; data-slot family precedent). Phase 3 terminal adjudication.
 */

export {
  pollFor,
  pageText,
  pollTextVisible,
  pollTextGone,
  readLatestDiagnosticsSession,
  waitForFreshDiagnosticsSession,
  waitForTableRows,
  openPerformanceTable,
  openPerformanceTableDiagnostics,
};
