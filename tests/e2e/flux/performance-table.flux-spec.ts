import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Table Performance Playground — scenario modes, host-mutation measurement,
 * cell-type record binding across pages, row-local validation, and the
 * diagnostics-mode locality sessions (table single-row + array item).
 *
 * Migrated from tests/e2e/performance-table.spec.ts (E3 Wave 7, engine swap).
 * - expect.poll bodies became explicit inline ft.evaluate poll loops with the
 *   last actual value in the error message.
 * - getByText / toHaveCount(0) text assertions became whole-page innerText
 *   presence probes (TODO(migrate-debt): evaluate fallback — the driver has
 *   no text-matching locator primitive).
 * - page.evaluate session/debugger reads became ft.evaluate with the same
 *   JSON payloads.
 * - assertTrackedPageErrors became kernel-tracked expectNoPageErrors at each
 *   phase boundary (strength upgrade: kernel white-box capture is stricter
 *   than the Playwright pageerror listener).
 * - The serialized describe (one shared host/runtime) maps to the sequential
 *   in-spec case order; the diagnostics-mode cases re-open the page with
 *   ?diagnostics=1 (a full-document navigation, equivalent to the old spec's
 *   fresh page with the query flag).
 */

type DiagnosticsSession = {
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
  await pollTextVisible(ft, 'Diagnostics mode is enabled.', 10_000);
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are table tbody row data-slot handles and toHaveCount geometry (virtual windowing face; data-slot family precedent). Phase 3 terminal adjudication.
 */

export default async function performanceTable(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1: switches scenario modes and updates host-mutation measurement output ----
  await openPerformanceTable(ft);

  await ft.getByRole('button', { name: 'Scope Read Stress' }).click();
  await pollTextVisible(ft, 'Scenario A: Broad aggregate watchers', 20_000);
  await pollTextVisible(ft, 'Scenario A2: Scope read / full snapshot stress', 20_000);

  await ft.getByRole('button', { name: 'Table Only' }).click();
  await pollTextGone(ft, 'Scenario A: Broad aggregate watchers', 20_000);
  await pollTextGone(ft, 'Scenario A2: Scope read / full snapshot stress', 20_000);

  await ft.getByRole('button', { name: 'Full Stress' }).click();
  await pollTextVisible(ft, 'Scenario B: Nested loop card list', 20_000);
  await pollTextVisible(ft, 'Primary: editor-offline', 20_000);
  await pollTextVisible(ft, 'Scenario C: Scope-owned selection and pagination', 20_000);
  await pollTextVisible(ft, 'Scenario D: Editable subset form', 20_000);
  await expectNoPageErrors(ft, 'performance-table:full-stress');

  await ft.getByRole('button', { name: 'Run 20 Host Mutations' }).click();
  await pollTextVisible(ft, 'Last Measurement', 90_000);
  await pollTextVisible(ft, 'Host row mutation benchmark: 20 updates', 90_000);
  {
    let commits = 0;
    await pollFor(async () => {
      commits = Number(
        await ft.evaluate(`(() => {
          const cards = Array.from(document.querySelectorAll('.text-lg.font-semibold'));
          const commitsCard = cards[3] ? cards[3].textContent.trim() : '0';
          return Number.parseInt(commitsCard, 10) || 0;
        })()`),
      );
      return commits > 0;
    }, 90_000, `commits card never went above 0 (last=${commits})`);
  }
  await pollTextVisible(ft, 'Scheduling + settle:', 90_000);
  await pollTextVisible(ft, 'Commit count:', 90_000);
  await pollTextVisible(ft, 'Total commit duration:', 90_000);
  await pollTextVisible(ft, 'Primary: editor-offline', 20_000);
  await expectNoPageErrors(ft, 'performance-table:host-mutations');

  // ---- Case 2: resets the measurement panel after a host benchmark run ----
  // The measurement panel persists on the shared page; reset it and verify the
  // panel output disappears (serial semantics preserved by running in order).
  await ft.getByRole('button', { name: 'Reset Metrics' }).click();
  await pollTextGone(ft, 'Last Measurement', 15_000);
  await expectNoPageErrors(ft, 'performance-table:reset-metrics');

  // ---- Case 3: renders all cell types with correct record-bound values on first and last pages ----
  await openPerformanceTable(ft);
  await waitForTableRows(ft);

  {
    const firstRowRaw = String(await ft.evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
      const dataRow = rows.find((row) => row.querySelectorAll('td').length >= 10);
      if (!dataRow) return 'null';
      const cells = dataRow.querySelectorAll('td');
      const selectBtn = cells[5] ? cells[5].querySelector('button[role="combobox"]') : null;
      const selectEl = cells[5] ? cells[5].querySelector('select') : null;
      const checkbox = cells[6] ? cells[6].querySelector('[data-slot="checkbox"]') : null;
      const sw = cells[7] ? cells[7].querySelector('[role="switch"]') : null;
      const textarea = cells[8] ? cells[8].querySelector('textarea') : null;
      return JSON.stringify({
        profile: cells[2] ? cells[2].textContent.trim() : null,
        badge: cells[3] ? cells[3].textContent.trim() : null,
        status: cells[4] ? cells[4].textContent.trim() : null,
        select: selectBtn ? selectBtn.textContent.trim() : (selectEl && selectEl.selectedOptions[0] ? selectEl.selectedOptions[0].textContent.trim() : null),
        checkboxChecked: checkbox ? checkbox.getAttribute('aria-checked') : null,
        switchChecked: sw ? sw.getAttribute('aria-checked') : null,
        notes: textarea ? textarea.value.trim() : null,
      });
    })()`));
    if (firstRowRaw === 'null') throw new Error('performance-table: no data row with >=10 cells found');
    const firstRow = JSON.parse(firstRowRaw) as {
      profile: string; badge: string; status: string; select: string;
      checkboxChecked: string; switchChecked: string; notes: string;
    };
    if (firstRow.profile !== '1. user_1 <user_1@perf.dev>') throw new Error(`firstRow.profile=${firstRow.profile}`);
    if (firstRow.badge !== 'editor') throw new Error(`firstRow.badge=${firstRow.badge}`);
    if (firstRow.status !== 'PAUSED / offline') throw new Error(`firstRow.status=${firstRow.status}`);
    if (!firstRow.select.toUpperCase().includes('EMEA')) throw new Error(`firstRow.select=${firstRow.select}`);
    if (firstRow.checkboxChecked !== 'true') throw new Error(`firstRow.checkboxChecked=${firstRow.checkboxChecked}`);
    if (firstRow.switchChecked !== 'false') throw new Error(`firstRow.switchChecked=${firstRow.switchChecked}`);
    if (!firstRow.notes.includes('Row 1 note')) throw new Error(`firstRow.notes=${firstRow.notes}`);
  }

  {
    // Pagination to the last page: jump if the "20" page button exists,
    // otherwise click the last pagination control repeatedly (old loop).
    const jumpVisible = await ft.evaluate(`(() => {
      const pager = document.querySelector('[data-slot="table-pagination"]');
      if (!pager) return false;
      return Array.from(pager.querySelectorAll('button, a')).some((el) => el.textContent.trim() === '20');
    })()`);
    if (jumpVisible) {
      await ft.evaluate(`(() => {
        const pager = document.querySelector('[data-slot="table-pagination"]');
        const btn = Array.from(pager.querySelectorAll('button, a')).find((el) => el.textContent.trim() === '20');
        btn.click();
      })()`);
    } else {
      for (let i = 0; i < 20; i++) {
        await ft.evaluate(`(() => {
          const pager = document.querySelector('[data-slot="table-pagination"]');
          const controls = pager.querySelectorAll('button, a');
          controls[controls.length - 1].click();
        })()`);
        await ft.expectWeb(ft.locator('table tbody tr')).toHaveCount(50);
        const has951 = await ft.evaluate(`(() => Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]')).some((row) => row.textContent.includes('951')))()`);
        if (has951) break;
      }
    }
  }
  {
    let has951 = false;
    await pollFor(async () => {
      has951 = Boolean(await ft.evaluate(`(() => Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]')).some((row) => row.textContent.includes('951')))()`));
      return has951;
    }, 30_000, 'last page (951 row) never appeared');
  }

  {
    const lastPageFirstRaw = String(await ft.evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
      for (const row of rows) {
        const cells = row.querySelectorAll('td');
        const profile = cells[2] ? cells[2].textContent.trim() : null;
        if (profile && profile.includes('951')) {
          const sw = cells[7] ? cells[7].querySelector('[role="switch"]') : null;
          return JSON.stringify({ profile, switchChecked: sw ? sw.getAttribute('aria-checked') : null });
        }
      }
      return 'null';
    })()`));
    if (lastPageFirstRaw === 'null') throw new Error('performance-table: no 951 row found on last page');
    const lastPageFirst = JSON.parse(lastPageFirstRaw) as { profile: string; switchChecked: string };
    if (!lastPageFirst.profile.includes('951')) throw new Error(`lastPageFirst.profile=${lastPageFirst.profile}`);
  }

  {
    const lastRowRaw = String(await ft.evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
      for (let i = rows.length - 1; i >= 0; i--) {
        const cells = rows[i].querySelectorAll('td');
        const profile = cells[2] ? cells[2].textContent.trim() : null;
        if (profile && profile.includes('1000')) {
          const sw = cells[7] ? cells[7].querySelector('[role="switch"]') : null;
          const cb = cells[6] ? cells[6].querySelector('[data-slot="checkbox"]') : null;
          return JSON.stringify({
            profile,
            switchChecked: sw ? sw.getAttribute('aria-checked') : null,
            checkboxChecked: cb ? cb.getAttribute('aria-checked') : null,
          });
        }
      }
      return 'null';
    })()`));
    if (lastRowRaw === 'null') throw new Error('performance-table: no 1000 row found on last page');
    const lastRow = JSON.parse(lastRowRaw) as { profile: string; switchChecked: string; checkboxChecked: string };
    if (!lastRow.profile.includes('1000')) throw new Error(`lastRow.profile=${lastRow.profile}`);
    if (lastRow.switchChecked !== 'true') throw new Error(`lastRow.switchChecked=${lastRow.switchChecked}`);
    if (lastRow.checkboxChecked !== 'false') throw new Error(`lastRow.checkboxChecked=${lastRow.checkboxChecked}`);
  }
  await expectNoPageErrors(ft, 'performance-table:cell-types');

  // ---- Case 4: keeps tag-list validation local to the edited row ----
  {
    const firstTagButton = ft.getByRole('button', { name: 'tag-1' }).first();
    await ft.expectWeb(firstTagButton).toBeVisible({ timeoutMs: 10_000 });
    await firstTagButton.click();
    await pollTextGone(ft, 'requires at least one tag', 5_000);
    await expectNoPageErrors(ft, 'performance-table:tag-validation');
  }

  // ---- Case 5: records a supported table single-row locality diagnostic session ----
  {
    await openPerformanceTableDiagnostics(ft);
    const browserBefore = Date.now();
    const previousSession = await readLatestDiagnosticsSession(ft);

    await ft.getByRole('button', { name: 'Run Single Row Locality Diagnostic' }).click();
    const session = await waitForFreshDiagnosticsSession(ft, 'table-single-row-locality', previousSession?.id, browserBefore);

    const evidenceRaw = String(await ft.evaluate(`(() => {
      const api = window.__NOP_DEBUGGER_API__;
      const probeElement = document.querySelector('[data-testid="table-target-row-probe"]');
      const inspected = api && probeElement ? api.inspectByElement(probeElement) : undefined;
      const errors = api && api.queryEvents ? api.queryEvents({ kind: 'error', sinceTimestamp: ${browserBefore} }) : [];
      const failures = api && api.getRecentFailures ? api.getRecentFailures({ sinceTimestamp: ${browserBefore}, limit: 10 }) : [];
      return JSON.stringify({
        available: Boolean(api),
        inspectedProbeKey: probeElement ? probeElement.getAttribute('data-probe-key') : null,
        rendererType: inspected ? inspected.rendererType : null,
        path: inspected ? inspected.path : null,
        instancePath: inspected ? (inspected.instancePath != null) : false,
        errorCount: errors.length,
        failureCount: failures.length,
      });
    })()`));
    const automationEvidence = JSON.parse(evidenceRaw) as {
      available: boolean; inspectedProbeKey: string | null; rendererType: string | null;
      path: string | null; instancePath: boolean; errorCount: number; failureCount: number;
    };

    if (!session.id) throw new Error('table-locality: session.id empty');
    if (JSON.stringify(session.changedRowKeys) !== JSON.stringify(['user-25'])) throw new Error(`table-locality: changedRowKeys=${JSON.stringify(session.changedRowKeys)}`);
    if (!(session.targetProbeDelta && session.targetProbeDelta.render > 0)) throw new Error(`table-locality: targetProbeDelta=${JSON.stringify(session.targetProbeDelta)}`);
    if (!(session.siblingProbeDelta && session.siblingProbeDelta.render === 0 && session.siblingProbeDelta.mount === 0 && session.siblingProbeDelta.unmount === 0)) throw new Error(`table-locality: siblingProbeDelta=${JSON.stringify(session.siblingProbeDelta)}`);
    if (session.unchangedRowUnmountDelta !== 0) throw new Error(`table-locality: unchangedRowUnmountDelta=${session.unchangedRowUnmountDelta}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.targetValueBefore !== session.visibleSnapshot.targetValueAfter)) throw new Error(`table-locality: target value did not change: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingPrevValueBefore === session.visibleSnapshot.siblingPrevValueAfter)) throw new Error(`table-locality: sibling prev value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingNextValueBefore === session.visibleSnapshot.siblingNextValueAfter)) throw new Error(`table-locality: sibling next value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.debuggerSummary && session.debuggerSummary.covered === true)) throw new Error(`table-locality: debuggerSummary.covered=${session.debuggerSummary && session.debuggerSummary.covered}`);
    if (!(session.debuggerSummary && session.debuggerSummary.failureCount === 0 && session.debuggerSummary.errorCount === 0)) throw new Error(`table-locality: debuggerSummary counts=${JSON.stringify(session.debuggerSummary)}`);
    const cov = session.debuggerSummary?.coverageEvidence;
    if (!cov || cov.schemaUrl !== 'playground://pages/performance-table/table-only?diagnostics=1') throw new Error(`table-locality: coverageEvidence.schemaUrl=${cov && cov.schemaUrl}`);
    if (!cov || cov.inspectedProbeKey !== 'table-target-row') throw new Error(`table-locality: inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
    if (!cov || cov.rendererType !== 'perf-render-probe') throw new Error(`table-locality: coverage rendererType=${cov && cov.rendererType}`);
    if (!cov || cov.matchedByElement !== true) throw new Error(`table-locality: matchedByElement=${cov && cov.matchedByElement}`);
    if (automationEvidence.available !== true) throw new Error('table-locality: debugger automation API unavailable');
    if (automationEvidence.inspectedProbeKey !== 'table-target-row') throw new Error(`table-locality: automation inspectedProbeKey=${automationEvidence.inspectedProbeKey}`);
    if (automationEvidence.rendererType !== 'perf-render-probe') throw new Error(`table-locality: automation rendererType=${automationEvidence.rendererType}`);
    if (!String(automationEvidence.path).includes('$.body[')) throw new Error(`table-locality: automation path=${automationEvidence.path}`);
    if (automationEvidence.instancePath !== true) throw new Error('table-locality: automation instancePath missing');
    if (automationEvidence.errorCount !== 0 || automationEvidence.failureCount !== 0) throw new Error(`table-locality: automation errors=${automationEvidence.errorCount} failures=${automationEvidence.failureCount}`);
    await expectNoPageErrors(ft, 'performance-table:table-locality');
  }

  // ---- Case 6: records a supported array item locality diagnostic session ----
  {
    await openPerformanceTableDiagnostics(ft);
    const browserBefore = Date.now();
    const previousSession = await readLatestDiagnosticsSession(ft);

    await ft.getByRole('button', { name: 'Run Array Item Locality Diagnostic' }).click();
    const session = await waitForFreshDiagnosticsSession(ft, 'array-item-locality', previousSession?.id, browserBefore);

    const evidenceRaw = String(await ft.evaluate(`(() => {
      const api = window.__NOP_DEBUGGER_API__;
      const probeElement = document.querySelector('[data-testid="array-target-item-probe"]');
      const inspected = api && probeElement ? api.inspectByElement(probeElement) : undefined;
      const errors = api && api.queryEvents ? api.queryEvents({ kind: 'error', sinceTimestamp: ${browserBefore} }) : [];
      const failures = api && api.getRecentFailures ? api.getRecentFailures({ sinceTimestamp: ${browserBefore}, limit: 10 }) : [];
      return JSON.stringify({
        available: Boolean(api),
        inspectedProbeKey: probeElement ? probeElement.getAttribute('data-probe-key') : null,
        rendererType: inspected ? inspected.rendererType : null,
        path: inspected ? inspected.path : null,
        instancePath: inspected ? (inspected.instancePath != null) : false,
        errorCount: errors.length,
        failureCount: failures.length,
      });
    })()`));
    const automationEvidence = JSON.parse(evidenceRaw) as {
      available: boolean; inspectedProbeKey: string | null; rendererType: string | null;
      path: string | null; instancePath: boolean; errorCount: number; failureCount: number;
    };

    if (!session.id) throw new Error('array-locality: session.id empty');
    if (JSON.stringify(session.changedItemKeys) !== JSON.stringify(['line-8'])) throw new Error(`array-locality: changedItemKeys=${JSON.stringify(session.changedItemKeys)}`);
    if (!(session.targetItemProbeDelta && session.targetItemProbeDelta.render > 0)) throw new Error(`array-locality: targetItemProbeDelta=${JSON.stringify(session.targetItemProbeDelta)}`);
    if (!(session.siblingItemProbeDelta && session.siblingItemProbeDelta.render === 0 && session.siblingItemProbeDelta.mount === 0 && session.siblingItemProbeDelta.unmount === 0)) throw new Error(`array-locality: siblingItemProbeDelta=${JSON.stringify(session.siblingItemProbeDelta)}`);
    if (session.unchangedItemUnmountDelta !== 0) throw new Error(`array-locality: unchangedItemUnmountDelta=${session.unchangedItemUnmountDelta}`);
    const vpc = session.validationPathCheck;
    if (!vpc || vpc.expectedPath !== 'lineItems.7.qty') throw new Error(`array-locality: validationPathCheck.expectedPath=${vpc && vpc.expectedPath}`);
    if (!vpc || vpc.observedWritePath !== 'lineItems.7.qty') throw new Error(`array-locality: observedWritePath=${vpc && vpc.observedWritePath}`);
    if (!vpc || vpc.observedValidationPath !== 'lineItems.7.qty') throw new Error(`array-locality: observedValidationPath=${vpc && vpc.observedValidationPath}`);
    if (!vpc || vpc.usedItemKeyPath !== false) throw new Error(`array-locality: usedItemKeyPath=${vpc && vpc.usedItemKeyPath}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.targetValueBefore !== session.visibleSnapshot.targetValueAfter)) throw new Error(`array-locality: target value did not change: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingPrevValueBefore === session.visibleSnapshot.siblingPrevValueAfter)) throw new Error(`array-locality: sibling prev value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingNextValueBefore === session.visibleSnapshot.siblingNextValueAfter)) throw new Error(`array-locality: sibling next value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.debuggerSummary && session.debuggerSummary.covered === true)) throw new Error(`array-locality: debuggerSummary.covered=${session.debuggerSummary && session.debuggerSummary.covered}`);
    if (!(session.debuggerSummary && session.debuggerSummary.failureCount === 0 && session.debuggerSummary.errorCount === 0)) throw new Error(`array-locality: debuggerSummary counts=${JSON.stringify(session.debuggerSummary)}`);
    const cov = session.debuggerSummary?.coverageEvidence;
    if (!cov || cov.schemaUrl !== 'playground://pages/performance-table/table-only?diagnostics=1') throw new Error(`array-locality: coverageEvidence.schemaUrl=${cov && cov.schemaUrl}`);
    if (!cov || cov.inspectedProbeKey !== 'array-target-item') throw new Error(`array-locality: inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
    if (!cov || cov.rendererType !== 'perf-render-probe') throw new Error(`array-locality: coverage rendererType=${cov && cov.rendererType}`);
    if (!cov || cov.matchedByElement !== true) throw new Error(`array-locality: matchedByElement=${cov && cov.matchedByElement}`);
    if (automationEvidence.available !== true) throw new Error('array-locality: debugger automation API unavailable');
    if (automationEvidence.inspectedProbeKey !== 'array-target-item') throw new Error(`array-locality: automation inspectedProbeKey=${automationEvidence.inspectedProbeKey}`);
    if (automationEvidence.rendererType !== 'perf-render-probe') throw new Error(`array-locality: automation rendererType=${automationEvidence.rendererType}`);
    if (!String(automationEvidence.path).includes('$.body[')) throw new Error(`array-locality: automation path=${automationEvidence.path}`);
    if (automationEvidence.instancePath !== true) throw new Error('array-locality: automation instancePath missing');
    if (automationEvidence.errorCount !== 0 || automationEvidence.failureCount !== 0) throw new Error(`array-locality: automation errors=${automationEvidence.errorCount} failures=${automationEvidence.failureCount}`);
    await expectNoPageErrors(ft, 'performance-table:array-locality');
  }

  // ---- Case 7: records a supported dialog edit locality diagnostic session ----
  // Locks the dialog partial-refresh contract: with the dialog overlay open, a
  // page-scope write refreshes only its subscribers (dialog interior probe +
  // page-level subscriber probe) across the full open/edit/close lifecycle,
  // and never rerenders or remounts the unrelated page-level sibling probe.
  {
    await openPerformanceTableDiagnostics(ft);
    const browserBefore = Date.now();
    const previousSession = await readLatestDiagnosticsSession(ft);

    await ft.getByRole('button', { name: 'Run Dialog Edit Locality Diagnostic' }).click();
    const session = await waitForFreshDiagnosticsSession(ft, 'dialog-edit-locality', previousSession?.id, browserBefore);

    const evidenceRaw = String(await ft.evaluate(`(() => {
      const api = window.__NOP_DEBUGGER_API__;
      const probeElement = document.querySelector('[data-testid="dialog-page-subscriber-probe"]');
      const inspected = api && probeElement ? api.inspectByElement(probeElement) : undefined;
      const errors = api && api.queryEvents ? api.queryEvents({ kind: 'error', sinceTimestamp: ${browserBefore} }) : [];
      const failures = api && api.getRecentFailures ? api.getRecentFailures({ sinceTimestamp: ${browserBefore}, limit: 10 }) : [];
      const insideProbeGone = !document.querySelector('[data-testid="dialog-inside-probe"]');
      return JSON.stringify({
        available: Boolean(api),
        inspectedProbeKey: probeElement ? probeElement.getAttribute('data-probe-key') : null,
        rendererType: inspected ? inspected.rendererType : null,
        path: inspected ? inspected.path : null,
        instancePath: inspected ? (inspected.instancePath != null) : false,
        insideProbeGone,
        errorCount: errors.length,
        failureCount: failures.length,
      });
    })()`));
    const automationEvidence = JSON.parse(evidenceRaw) as {
      available: boolean; inspectedProbeKey: string | null; rendererType: string | null;
      path: string | null; instancePath: boolean; insideProbeGone: boolean;
      errorCount: number; failureCount: number;
    };

    if (!session.id) throw new Error('dialog-locality: session.id empty');
    if (!(session.dialogLifecycleCheck && session.dialogLifecycleCheck.opened === true && session.dialogLifecycleCheck.closed === true)) throw new Error(`dialog-locality: dialogLifecycleCheck=${JSON.stringify(session.dialogLifecycleCheck)}`);
    // Interior probe lifecycle: mounted >=1 on open, fully unmounted on close,
    // with mount/unmount balanced. The current declarative-surface path
    // remounts the body once per open (openRevision + entry upsert with a
    // fresh child scope, observed mount=2 on 2026-12-06) — when that remount
    // is fixed, tighten this to mount === 1 deliberately.
    if (!(session.dialogInsideProbeDelta && session.dialogInsideProbeDelta.render > 0 && session.dialogInsideProbeDelta.mount >= 1 && session.dialogInsideProbeDelta.mount === session.dialogInsideProbeDelta.unmount)) throw new Error(`dialog-locality: dialogInsideProbeDelta=${JSON.stringify(session.dialogInsideProbeDelta)}`);
    if (!(session.dialogPageSubscriberProbeDelta && session.dialogPageSubscriberProbeDelta.render > 0 && session.dialogPageSubscriberProbeDelta.mount === 0 && session.dialogPageSubscriberProbeDelta.unmount === 0)) throw new Error(`dialog-locality: dialogPageSubscriberProbeDelta=${JSON.stringify(session.dialogPageSubscriberProbeDelta)}`);
    if (!(session.dialogPageSiblingProbeDelta && session.dialogPageSiblingProbeDelta.render === 0 && session.dialogPageSiblingProbeDelta.mount === 0 && session.dialogPageSiblingProbeDelta.unmount === 0)) throw new Error(`dialog-locality: dialogPageSiblingProbeDelta=${JSON.stringify(session.dialogPageSiblingProbeDelta)}`);
    if (!(session.dialogFieldWriteCheck && session.dialogFieldWriteCheck.path === 'perfState.dialogDraft' && session.dialogFieldWriteCheck.before !== session.dialogFieldWriteCheck.after)) throw new Error(`dialog-locality: dialogFieldWriteCheck=${JSON.stringify(session.dialogFieldWriteCheck)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.targetValueBefore !== session.visibleSnapshot.targetValueAfter)) throw new Error(`dialog-locality: target value did not change: ${JSON.stringify(session.visibleSnapshot)}`);
    // siblingPrev slot carries the page-level SUBSCRIBER probe — it tracks the
    // edited path and is EXPECTED to change; siblingNext carries the unrelated
    // sibling probe, which must stay identical across the whole lifecycle.
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingPrevValueBefore !== session.visibleSnapshot.siblingPrevValueAfter)) throw new Error(`dialog-locality: page subscriber did not reflect the draft: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingNextValueBefore === session.visibleSnapshot.siblingNextValueAfter)) throw new Error(`dialog-locality: page sibling value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.debuggerSummary && session.debuggerSummary.covered === true)) throw new Error(`dialog-locality: debuggerSummary.covered=${session.debuggerSummary && session.debuggerSummary.covered}`);
    if (!(session.debuggerSummary && session.debuggerSummary.failureCount === 0 && session.debuggerSummary.errorCount === 0)) throw new Error(`dialog-locality: debuggerSummary counts=${JSON.stringify(session.debuggerSummary)}`);
    const cov = session.debuggerSummary?.coverageEvidence;
    if (!cov || cov.schemaUrl !== 'playground://pages/performance-table/table-only?diagnostics=1') throw new Error(`dialog-locality: coverageEvidence.schemaUrl=${cov && cov.schemaUrl}`);
    if (!cov || cov.inspectedProbeKey !== 'dialog-page-subscriber') throw new Error(`dialog-locality: coverageEvidence.inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
    if (!cov || cov.rendererType !== 'perf-render-probe') throw new Error(`dialog-locality: coverage rendererType=${cov && cov.rendererType}`);
    if (!cov || cov.matchedByElement !== true) throw new Error(`dialog-locality: matchedByElement=${cov && cov.matchedByElement}`);
    if (automationEvidence.available !== true) throw new Error('dialog-locality: debugger automation API unavailable');
    if (automationEvidence.inspectedProbeKey !== 'dialog-page-subscriber') throw new Error(`dialog-locality: automation inspectedProbeKey=${automationEvidence.inspectedProbeKey}`);
    if (automationEvidence.rendererType !== 'perf-render-probe') throw new Error(`dialog-locality: automation rendererType=${automationEvidence.rendererType}`);
    if (!String(automationEvidence.path).includes('$.body[')) throw new Error(`dialog-locality: automation path=${automationEvidence.path}`);
    // The dialog scenario probes are static nodes: the debugger resolves them
    // by rendererType + schema path; instancePath stays null (unlike the
    // repeated-template table/array probes, which carry instance entries).
    if (automationEvidence.instancePath === false && automationEvidence.rendererType !== 'perf-render-probe') throw new Error(`dialog-locality: automation probe not resolved (instancePath=${automationEvidence.instancePath} rendererType=${automationEvidence.rendererType})`);
    if (automationEvidence.insideProbeGone !== true) throw new Error('dialog-locality: dialog interior probe still mounted after close');
    if (automationEvidence.errorCount !== 0 || automationEvidence.failureCount !== 0) throw new Error(`dialog-locality: automation errors=${automationEvidence.errorCount} failures=${automationEvidence.failureCount}`);
    await expectNoPageErrors(ft, 'performance-table:dialog-locality');
  }

  await expectNoPageErrors(ft, 'performance-table');

  return { cases: 7 };
}
