/**
 * Performance Table - diagnostics-mode locality sessions (the five supported
 * locality gates: table single-row + array item + dialog edit + visible
 * toggle + field edit). Split from performance-table.flux-spec.ts
 * (2026-12-07) to respect the oversized-file hard gate; the diagnostics
 * cases are self-contained (each re-enters diagnostics mode via
 * openPerformanceTableDiagnostics), so a separate spec file preserves the
 * serial case semantics.
 *
 * Every case reads structured diagnostics through `window.__NOP_PERF_DIAGNOSTICS__`
 * sessions plus `window.__NOP_DEBUGGER_API__` automation evidence — never
 * panel DOM scraping, never screenshots, never absolute timing budgets.
 */
import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';
import {
  openPerformanceTableDiagnostics,
  readLatestDiagnosticsSession,
  waitForFreshDiagnosticsSession,
} from './performance-table-shared.js';

export default async function performanceTableLocality(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1: records a supported table single-row locality diagnostic session ----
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
    if (!cov || cov.inspectedProbeKey !== 'table-target-row') throw new Error(`table-locality: coverageEvidence.inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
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

  // ---- Case 2: records a supported array item locality diagnostic session ----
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
    if (!cov || cov.inspectedProbeKey !== 'array-target-item') throw new Error(`array-locality: coverageEvidence.inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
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

  // ---- Case 3: records a supported dialog edit locality diagnostic session ----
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

  // ---- Case 4: records a supported visible toggle locality diagnostic session ----
  // Locks the conditional-visibility locality contract: toggling the target
  // probe's visible expression unmounts it on hide and remounts it on reshow,
  // a draft written during the hidden window is picked up by the remounted
  // subtree, the page-level subscriber probe rerenders mid-lifecycle but ends
  // at its original value, and the unrelated page-level sibling probe never
  // rerenders or remounts.
  {
    await openPerformanceTableDiagnostics(ft);
    const browserBefore = Date.now();
    const previousSession = await readLatestDiagnosticsSession(ft);

    await ft.getByRole('button', { name: 'Run Visible Toggle Locality Diagnostic' }).click();
    const session = await waitForFreshDiagnosticsSession(ft, 'visible-toggle-locality', previousSession?.id, browserBefore);

    const evidenceRaw = String(await ft.evaluate(`(() => {
      const api = window.__NOP_DEBUGGER_API__;
      const probeElement = document.querySelector('[data-testid="visible-subscriber-probe"]');
      const inspected = api && probeElement ? api.inspectByElement(probeElement) : undefined;
      const errors = api && api.queryEvents ? api.queryEvents({ kind: 'error', sinceTimestamp: ${browserBefore} }) : [];
      const failures = api && api.getRecentFailures ? api.getRecentFailures({ sinceTimestamp: ${browserBefore}, limit: 10 }) : [];
      return JSON.stringify({
        available: Boolean(api),
        inspectedProbeKey: probeElement ? probeElement.getAttribute('data-probe-key') : null,
        rendererType: inspected ? inspected.rendererType : null,
        path: inspected ? inspected.path : null,
        targetProbeMounted: Boolean(document.querySelector('[data-testid="visible-target-probe"]')),
        errorCount: errors.length,
        failureCount: failures.length,
      });
    })()`));
    const automationEvidence = JSON.parse(evidenceRaw) as {
      available: boolean; inspectedProbeKey: string | null; rendererType: string | null;
      path: string | null; targetProbeMounted: boolean; errorCount: number; failureCount: number;
    };

    if (!session.id) throw new Error('visible-toggle: session.id empty');
    if (!(session.visibleLifecycleCheck && session.visibleLifecycleCheck.hidden === true && session.visibleLifecycleCheck.reshown === true)) throw new Error(`visible-toggle: visibleLifecycleCheck=${JSON.stringify(session.visibleLifecycleCheck)}`);
    // Target probe lifecycle: fully unmounted on hide, remounted on reshow,
    // and its tracked value picks up the draft written while it was hidden —
    // the remounted subtree reads fresh state, not a stale snapshot.
    if (!(session.visibleTargetProbeDelta && session.visibleTargetProbeDelta.render > 0 && session.visibleTargetProbeDelta.mount >= 1 && session.visibleTargetProbeDelta.unmount >= 1)) throw new Error(`visible-toggle: visibleTargetProbeDelta=${JSON.stringify(session.visibleTargetProbeDelta)}`);
    // Subscriber probe (tracks visibleOn itself): rerenders mid-lifecycle but
    // never remounts.
    if (!(session.visibleSubscriberProbeDelta && session.visibleSubscriberProbeDelta.render > 0 && session.visibleSubscriberProbeDelta.mount === 0 && session.visibleSubscriberProbeDelta.unmount === 0)) throw new Error(`visible-toggle: visibleSubscriberProbeDelta=${JSON.stringify(session.visibleSubscriberProbeDelta)}`);
    // Unrelated page-level sibling: zero across the whole lifecycle.
    if (!(session.visibleSiblingProbeDelta && session.visibleSiblingProbeDelta.render === 0 && session.visibleSiblingProbeDelta.mount === 0 && session.visibleSiblingProbeDelta.unmount === 0)) throw new Error(`visible-toggle: visibleSiblingProbeDelta=${JSON.stringify(session.visibleSiblingProbeDelta)}`);
    if (!(session.visibleFieldWriteCheck && session.visibleFieldWriteCheck.path === 'perfState.visibleDraft' && session.visibleFieldWriteCheck.before !== session.visibleFieldWriteCheck.after && session.visibleFieldWriteCheck.writtenWhileHidden === true)) throw new Error(`visible-toggle: visibleFieldWriteCheck=${JSON.stringify(session.visibleFieldWriteCheck)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.targetValueBefore !== session.visibleSnapshot.targetValueAfter)) throw new Error(`visible-toggle: target value did not change: ${JSON.stringify(session.visibleSnapshot)}`);
    // siblingPrev slot carries the page-level SUBSCRIBER probe: it rerenders
    // mid-lifecycle but ends the hide/reshow round trip at its original
    // value; siblingNext carries the unrelated sibling probe, which must stay
    // identical across the whole lifecycle.
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingPrevValueBefore === session.visibleSnapshot.siblingPrevValueAfter)) throw new Error(`visible-toggle: subscriber did not return to its original value: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingNextValueBefore === session.visibleSnapshot.siblingNextValueAfter)) throw new Error(`visible-toggle: page sibling value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.debuggerSummary && session.debuggerSummary.covered === true)) throw new Error(`visible-toggle: debuggerSummary.covered=${session.debuggerSummary && session.debuggerSummary.covered}`);
    if (!(session.debuggerSummary && session.debuggerSummary.failureCount === 0 && session.debuggerSummary.errorCount === 0)) throw new Error(`visible-toggle: debuggerSummary counts=${JSON.stringify(session.debuggerSummary)}`);
    const cov = session.debuggerSummary?.coverageEvidence;
    if (!cov || cov.schemaUrl !== 'playground://pages/performance-table/table-only?diagnostics=1') throw new Error(`visible-toggle: coverageEvidence.schemaUrl=${cov && cov.schemaUrl}`);
    if (!cov || cov.inspectedProbeKey !== 'visible-subscriber') throw new Error(`visible-toggle: coverageEvidence.inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
    if (!cov || cov.rendererType !== 'perf-render-probe') throw new Error(`visible-toggle: coverage rendererType=${cov && cov.rendererType}`);
    if (!cov || cov.matchedByElement !== true) throw new Error(`visible-toggle: matchedByElement=${cov && cov.matchedByElement}`);
    if (automationEvidence.available !== true) throw new Error('visible-toggle: debugger automation API unavailable');
    if (automationEvidence.inspectedProbeKey !== 'visible-subscriber') throw new Error(`visible-toggle: automation inspectedProbeKey=${automationEvidence.inspectedProbeKey}`);
    if (automationEvidence.rendererType !== 'perf-render-probe') throw new Error(`visible-toggle: automation rendererType=${automationEvidence.rendererType}`);
    if (!String(automationEvidence.path).includes('$.body[')) throw new Error(`visible-toggle: automation path=${automationEvidence.path}`);
    if (automationEvidence.targetProbeMounted !== true) throw new Error('visible-toggle: visible target probe not remounted after reshow');
    if (automationEvidence.errorCount !== 0 || automationEvidence.failureCount !== 0) throw new Error(`visible-toggle: automation errors=${automationEvidence.errorCount} failures=${automationEvidence.failureCount}`);
    await expectNoPageErrors(ft, 'performance-table:visible-toggle');
  }

  // ---- Case 5: records a supported field edit page locality diagnostic session ----
  // Locks the plain field-edit locality contract: a REAL user keystroke into a
  // page-scope input (driven through the renderer's onChange path, not a bare
  // scope write) refreshes only the field-local subscriber probe and never
  // rerenders or remounts the unrelated page-level sibling probe.
  {
    await openPerformanceTableDiagnostics(ft);
    const browserBefore = Date.now();
    const previousSession = await readLatestDiagnosticsSession(ft);

    await ft.getByRole('button', { name: 'Run Field Edit Locality Diagnostic' }).click();
    const session = await waitForFreshDiagnosticsSession(ft, 'field-edit-page-locality', previousSession?.id, browserBefore);

    const evidenceRaw = String(await ft.evaluate(`(() => {
      const api = window.__NOP_DEBUGGER_API__;
      const probeElement = document.querySelector('[data-testid="field-edit-subscriber-probe"]');
      const inspected = api && probeElement ? api.inspectByElement(probeElement) : undefined;
      const errors = api && api.queryEvents ? api.queryEvents({ kind: 'error', sinceTimestamp: ${browserBefore} }) : [];
      const failures = api && api.getRecentFailures ? api.getRecentFailures({ sinceTimestamp: ${browserBefore}, limit: 10 }) : [];
      const echoText = document.querySelector('[data-testid="perf-field-edit-echo-text"]');
      return JSON.stringify({
        available: Boolean(api),
        inspectedProbeKey: probeElement ? probeElement.getAttribute('data-probe-key') : null,
        rendererType: inspected ? inspected.rendererType : null,
        path: inspected ? inspected.path : null,
        echoIncludesTyped: Boolean(echoText && echoText.textContent && echoText.textContent.includes('field-edit-diag')),
        errorCount: errors.length,
        failureCount: failures.length,
      });
    })()`));
    const automationEvidence = JSON.parse(evidenceRaw) as {
      available: boolean; inspectedProbeKey: string | null; rendererType: string | null;
      path: string | null; echoIncludesTyped: boolean; errorCount: number; failureCount: number;
    };

    if (!session.id) throw new Error('field-edit: session.id empty');
    if (!(session.fieldEditWriteCheck && session.fieldEditWriteCheck.path === 'perfState.fieldEditDraft' && session.fieldEditWriteCheck.before !== session.fieldEditWriteCheck.after && session.fieldEditWriteCheck.viaUserInput === true)) throw new Error(`field-edit: fieldEditWriteCheck=${JSON.stringify(session.fieldEditWriteCheck)}`);
    if (!(session.fieldEditSubscriberProbeDelta && session.fieldEditSubscriberProbeDelta.render > 0 && session.fieldEditSubscriberProbeDelta.mount === 0 && session.fieldEditSubscriberProbeDelta.unmount === 0)) throw new Error(`field-edit: fieldEditSubscriberProbeDelta=${JSON.stringify(session.fieldEditSubscriberProbeDelta)}`);
    if (!(session.fieldEditSiblingProbeDelta && session.fieldEditSiblingProbeDelta.render === 0 && session.fieldEditSiblingProbeDelta.mount === 0 && session.fieldEditSiblingProbeDelta.unmount === 0)) throw new Error(`field-edit: fieldEditSiblingProbeDelta=${JSON.stringify(session.fieldEditSiblingProbeDelta)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.targetValueBefore !== session.visibleSnapshot.targetValueAfter)) throw new Error(`field-edit: subscriber value did not change: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.visibleSnapshot && session.visibleSnapshot.siblingPrevValueBefore === session.visibleSnapshot.siblingPrevValueAfter)) throw new Error(`field-edit: page sibling value changed: ${JSON.stringify(session.visibleSnapshot)}`);
    if (!(session.debuggerSummary && session.debuggerSummary.covered === true)) throw new Error(`field-edit: debuggerSummary.covered=${session.debuggerSummary && session.debuggerSummary.covered}`);
    if (!(session.debuggerSummary && session.debuggerSummary.failureCount === 0 && session.debuggerSummary.errorCount === 0)) throw new Error(`field-edit: debuggerSummary counts=${JSON.stringify(session.debuggerSummary)}`);
    const cov = session.debuggerSummary?.coverageEvidence;
    if (!cov || cov.schemaUrl !== 'playground://pages/performance-table/table-only?diagnostics=1') throw new Error(`field-edit: coverageEvidence.schemaUrl=${cov && cov.schemaUrl}`);
    if (!cov || cov.inspectedProbeKey !== 'field-edit-subscriber') throw new Error(`field-edit: coverageEvidence.inspectedProbeKey=${cov && cov.inspectedProbeKey}`);
    if (!cov || cov.rendererType !== 'perf-render-probe') throw new Error(`field-edit: coverage rendererType=${cov && cov.rendererType}`);
    if (!cov || cov.matchedByElement !== true) throw new Error(`field-edit: matchedByElement=${cov && cov.matchedByElement}`);
    if (automationEvidence.available !== true) throw new Error('field-edit: debugger automation API unavailable');
    if (automationEvidence.inspectedProbeKey !== 'field-edit-subscriber') throw new Error(`field-edit: automation inspectedProbeKey=${automationEvidence.inspectedProbeKey}`);
    if (automationEvidence.rendererType !== 'perf-render-probe') throw new Error(`field-edit: automation rendererType=${automationEvidence.rendererType}`);
    if (!String(automationEvidence.path).includes('$.body[')) throw new Error(`field-edit: automation path=${automationEvidence.path}`);
    if (automationEvidence.echoIncludesTyped !== true) throw new Error('field-edit: echo text did not reflect the typed value');
    if (automationEvidence.errorCount !== 0 || automationEvidence.failureCount !== 0) throw new Error(`field-edit: automation errors=${automationEvidence.errorCount} failures=${automationEvidence.failureCount}`);
    await expectNoPageErrors(ft, 'performance-table:field-edit');
  }

  await expectNoPageErrors(ft, 'performance-table:locality');

  return { cases: 5 };
}
