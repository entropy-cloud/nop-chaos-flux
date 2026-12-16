import { useCallback } from 'react';
import type { RefObject } from 'react';
import type { NopDebuggerController } from '@nop-chaos/nop-debugger';
import {
  computeProbeDeltas,
  diffProfiler,
  snapshotProfiler,
  type PerformanceDiagnosticsApi,
} from './diagnostics.js';
import { waitForMetricQuiescence } from './measurement.js';
import {
  createSessionId,
  getActiveDiagnosticsPageRuntime,
  hasDiagnosticsProbe,
  readDebuggerSessionSummary,
} from './runtime.js';
import {
  markRunnerStart,
  readProbeTrackedValue,
  scheduleScopeUpdate,
  typeIntoDiagnosticsInput,
  waitForProbeMaterialized,
  waitForProbeTrackedValue,
  waitForProbeUnmounted,
} from './locality-probe-helpers.js';
import type { RenderMetrics } from './types.js';

export interface StructuralLocalityDiagnosticsRunnersInput {
  debuggerController?: NopDebuggerController;
  mode: string;
  diagnosticsStoreRef: RefObject<PerformanceDiagnosticsApi>;
  metricsRef: RefObject<RenderMetrics>;
}

export function useStructuralLocalityDiagnosticsRunners(input: StructuralLocalityDiagnosticsRunnersInput) {
  const { debuggerController, mode, diagnosticsStoreRef, metricsRef } = input;

  const runVisibleToggleLocalityDiagnostic = useCallback(async () => {
    const diagnostics = diagnosticsStoreRef.current;
    const sessionId = createSessionId('visible-toggle-locality');
    const startedAt = Date.now();
    const togglePath = 'perfState.visibleOn';
    const draftPath = 'perfState.visibleDraft';
    const hiddenWindowDraft = 'visible-toggle-diag';

    const beforeProfiler = snapshotProfiler(metricsRef.current);
    markRunnerStart({ sessionId, scenario: 'visible-toggle-locality', at: startedAt });
    diagnostics.startSession({
      id: sessionId,
      scenario: 'visible-toggle-locality',
      profilerBefore: beforeProfiler,
    });

    const diagnosticsPage = getActiveDiagnosticsPageRuntime();
    if (!diagnosticsPage) {
      diagnostics.failSession(sessionId, 'Diagnostics page runtime is not mounted.');
      return;
    }
    if (!hasDiagnosticsProbe('[data-testid="visible-target-probe"]')) {
      diagnostics.failSession(sessionId, 'Visible target probe is not mounted while visibleOn is true.');
      return;
    }

    // Warm cycle BEFORE the measured baseline: a click can land in the
    // "rendered but passive effects not flushed" window, where hiding the
    // target discards its mount+unmount as a phantom cycle (no recorded
    // events). One throwaway hide/reshow guarantees the visibility owner
    // subtree is mounted with its probe effects recorded, so the measured
    // deltas below contain only the toggle lifecycle.
    await scheduleScopeUpdate(diagnosticsPage.scope, togglePath, false);
    const warmedHidden = await waitForProbeUnmounted('visible-target-probe');
    if (!warmedHidden) {
      diagnostics.failSession(sessionId, 'Warm-up hide did not unmount the visible target probe.');
      return;
    }
    await scheduleScopeUpdate(diagnosticsPage.scope, togglePath, true);
    const warmedReshown = await waitForProbeMaterialized('visible-target-probe');
    if (!warmedReshown) {
      diagnostics.failSession(sessionId, 'Warm-up reshow did not remount the visible target probe.');
      return;
    }

    const beforeProbeCountersMeasured = diagnostics.getProbeCounters();
    const targetBefore = readProbeTrackedValue('visible-target-probe');
    const subscriberBefore = readProbeTrackedValue('visible-subscriber-probe');
    const siblingBefore = readProbeTrackedValue('visible-sibling-probe');
    if (subscriberBefore === undefined || siblingBefore === undefined) {
      diagnostics.failSession(sessionId, 'Page-level visible toggle locality probes are not mounted.');
      return;
    }

    await scheduleScopeUpdate(diagnosticsPage.scope, togglePath, false);
    const hidden = await waitForProbeUnmounted('visible-target-probe');
    if (!hidden) {
      diagnostics.failSession(sessionId, 'Visible target probe did not unmount after hiding.');
      return;
    }

    await scheduleScopeUpdate(diagnosticsPage.scope, draftPath, hiddenWindowDraft);

    await scheduleScopeUpdate(diagnosticsPage.scope, togglePath, true);
    const reshowed = await waitForProbeMaterialized('visible-target-probe');
    const draftReflected = await waitForProbeTrackedValue('visible-target-probe', hiddenWindowDraft);
    if (!reshowed || !draftReflected) {
      diagnostics.failSession(
        sessionId,
        'Visible target probe did not remount with the draft written while hidden.',
      );
      return;
    }

    const debuggerSummary = readDebuggerSessionSummary({
      debuggerController,
      sessionId,
      startedAt,
      probeSelector: '[data-testid="visible-subscriber-probe"]',
      expectedSchemaUrl: `playground://pages/performance-table/${mode}?diagnostics=1`,
      expectedProbeKey: 'visible-subscriber',
    });

    await waitForMetricQuiescence({ getMetrics: () => metricsRef.current });

    const afterProbeCounters = diagnostics.getProbeCounters();
    const probeDeltas = computeProbeDeltas({
      before: beforeProbeCountersMeasured,
      after: afterProbeCounters,
      probeKeys: ['visible-target', 'visible-subscriber', 'visible-sibling'],
    });
    const profilerAfter = snapshotProfiler(metricsRef.current);

    const lifecycleCheck = {
      hidden: hidden && (probeDeltas['visible-target']?.unmount ?? 0) >= 1,
      reshown: reshowed && (probeDeltas['visible-target']?.mount ?? 0) >= 1,
    };

    diagnostics.completeSession(sessionId, {
      status:
        debuggerSummary.covered &&
        debuggerSummary.failureCount === 0 &&
        debuggerSummary.errorCount === 0 &&
        lifecycleCheck.hidden &&
        lifecycleCheck.reshown &&
        draftReflected
          ? 'completed'
          : 'failed',
      profilerAfter,
      profilerDelta: diffProfiler(beforeProfiler, profilerAfter),
      probeDeltas,
      debuggerSummary,
      visibleTargetProbeDelta: probeDeltas['visible-target'],
      visibleSubscriberProbeDelta: probeDeltas['visible-subscriber'],
      visibleSiblingProbeDelta: probeDeltas['visible-sibling'],
      visibleLifecycleCheck: lifecycleCheck,
      visibleFieldWriteCheck: {
        path: draftPath,
        before: targetBefore ?? '',
        after: hiddenWindowDraft,
        writtenWhileHidden: hidden,
      },
      visibleSnapshot: {
        // target = the visibility owner probe (unmounted/remounted by the
        // toggle): its tracked value must pick up the draft written during the
        // hidden window. siblingPrev = the page-level SUBSCRIBER probe (tracks
        // visibleOn itself): it must rerender mid-lifecycle (see its probe
        // delta) but END at its original value across the full hide/reshow
        // round trip. siblingNext = the unrelated sibling probe: identical
        // across the whole lifecycle.
        targetValueBefore: targetBefore ?? '',
        targetValueAfter: readProbeTrackedValue('visible-target-probe'),
        siblingPrevValueBefore: subscriberBefore,
        siblingPrevValueAfter: readProbeTrackedValue('visible-subscriber-probe'),
        siblingNextValueBefore: siblingBefore,
        siblingNextValueAfter: readProbeTrackedValue('visible-sibling-probe'),
      },
    });
  }, [debuggerController, diagnosticsStoreRef, metricsRef, mode]);

  const runFieldEditLocalityDiagnostic = useCallback(async () => {
    const diagnostics = diagnosticsStoreRef.current;
    const sessionId = createSessionId('field-edit-page-locality');
    const startedAt = Date.now();
    const draftPath = 'perfState.fieldEditDraft';
    const typedValue = 'field-edit-diag';

    const beforeProbeCounters = diagnostics.getProbeCounters();
    const beforeProfiler = snapshotProfiler(metricsRef.current);
    markRunnerStart({ sessionId, scenario: 'field-edit-page-locality', at: startedAt });
    diagnostics.startSession({
      id: sessionId,
      scenario: 'field-edit-page-locality',
      profilerBefore: beforeProfiler,
    });

    const subscriberBefore = readProbeTrackedValue('field-edit-subscriber-probe');
    const siblingBefore = readProbeTrackedValue('field-edit-sibling-probe');
    if (subscriberBefore === undefined || siblingBefore === undefined) {
      diagnostics.failSession(sessionId, 'Page-level field edit locality probes are not mounted.');
      return;
    }
    if (subscriberBefore !== '') {
      diagnostics.failSession(sessionId, 'Field edit draft has a pre-existing value.');
      return;
    }

    const typed = typeIntoDiagnosticsInput('Field Edit Draft', typedValue);
    if (!typed) {
      diagnostics.failSession(sessionId, 'Field edit input was not found or did not accept the keystroke.');
      return;
    }

    const subscriberReflected = await waitForProbeTrackedValue('field-edit-subscriber-probe', typedValue);
    if (!subscriberReflected) {
      diagnostics.failSession(sessionId, 'Field edit subscriber probe did not observe the typed value.');
      return;
    }

    const debuggerSummary = readDebuggerSessionSummary({
      debuggerController,
      sessionId,
      startedAt,
      probeSelector: '[data-testid="field-edit-subscriber-probe"]',
      expectedSchemaUrl: `playground://pages/performance-table/${mode}?diagnostics=1`,
      expectedProbeKey: 'field-edit-subscriber',
    });

    await waitForMetricQuiescence({ getMetrics: () => metricsRef.current });

    const afterProbeCounters = diagnostics.getProbeCounters();
    const probeDeltas = computeProbeDeltas({
      before: beforeProbeCounters,
      after: afterProbeCounters,
      probeKeys: ['field-edit-subscriber', 'field-edit-sibling'],
    });
    const profilerAfter = snapshotProfiler(metricsRef.current);

    diagnostics.completeSession(sessionId, {
      status:
        debuggerSummary.covered &&
        debuggerSummary.failureCount === 0 &&
        debuggerSummary.errorCount === 0 &&
        subscriberReflected &&
        (probeDeltas['field-edit-subscriber']?.render ?? 0) > 0
          ? 'completed'
          : 'failed',
      profilerAfter,
      profilerDelta: diffProfiler(beforeProfiler, profilerAfter),
      probeDeltas,
      debuggerSummary,
      fieldEditSubscriberProbeDelta: probeDeltas['field-edit-subscriber'],
      fieldEditSiblingProbeDelta: probeDeltas['field-edit-sibling'],
      fieldEditWriteCheck: {
        path: draftPath,
        before: subscriberBefore,
        after: typedValue,
        viaUserInput: typed,
      },
      visibleSnapshot: {
        targetValueBefore: subscriberBefore,
        targetValueAfter: readProbeTrackedValue('field-edit-subscriber-probe'),
        siblingPrevValueBefore: siblingBefore,
        siblingPrevValueAfter: readProbeTrackedValue('field-edit-sibling-probe'),
      },
    });
  }, [debuggerController, diagnosticsStoreRef, metricsRef, mode]);

  return {
    runVisibleToggleLocalityDiagnostic,
    runFieldEditLocalityDiagnostic,
  };
}
