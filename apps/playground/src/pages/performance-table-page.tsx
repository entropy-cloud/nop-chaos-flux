import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createActionScope } from '@nop-chaos/flux-runtime';
import type { NopDebuggerController } from '@nop-chaos/nop-debugger';
import { Button } from '@nop-chaos/ui';
import {
  type BatchRunSummary,
  type PerfLineItem,
  type PerfRow,
  type PerformanceMode,
  type RenderMetrics,
  createBatchTransform,
  createLineItems,
  createPerformanceDiagnosticsStore,
  createRows,
  getModeDescription,
  INITIAL_METRICS,
  recordProfilerCommit,
  snapshotProfiler,
  summarizeBatchRun,
  waitForMetricQuiescence,
  PerformanceSchemaStage,
  buildPerformanceData,
  performanceEnv,
  useLocalityDiagnosticsRunners,
  useStructuralLocalityDiagnosticsRunners,
} from './performance-table/index.js';
import { createPerformanceSchema } from './performance-table/schema.js';
import { useConvergenceProfiler } from './performance-table/convergence-profile-install.js';
import { recordM5CommitSample } from './performance-table/m5-bench.js';
import { useM5BenchProfiler } from './performance-table/m5-bench-install.js';
import {
  recordFw9CommitSample,
  useFw9CommitSampleBridge,
} from './performance-table/fw9-commit-profile-install.js';

const TABLE_TARGET_ROW_INDEX = 24;
const TABLE_PREV_SIBLING_ROW_INDEX = 23;
const TABLE_NEXT_SIBLING_ROW_INDEX = 25;
const ARRAY_TARGET_ITEM_INDEX = 7;
const ARRAY_PREV_SIBLING_ITEM_INDEX = 6;
const ARRAY_NEXT_SIBLING_ITEM_INDEX = 8;

interface PerformanceTablePageProps {
  onBack: () => void;
  debuggerController?: NopDebuggerController;
  diagnosticsEnabled?: boolean;
}

export function PerformanceTablePage({
  onBack,
  debuggerController,
  diagnosticsEnabled = false,
}: PerformanceTablePageProps) {
  const [mode, setMode] = useState<PerformanceMode>('table-only');
  const [perfRows, setPerfRows] = useState<PerfRow[]>(() => createRows(1000));
  const [lineItems, setLineItems] = useState<PerfLineItem[]>(() => createLineItems(12));
  const [metrics, setMetrics] = useState<RenderMetrics>(INITIAL_METRICS);
  const [batchSummary, setBatchSummary] = useState<BatchRunSummary | null>(null);
  const [lastValidationPath, setLastValidationPath] = useState<string>('');
  const metricsRef = useRef(metrics);
  const perfRowsRef = useRef(perfRows);
  const lineItemsRef = useRef(lineItems);
  const diagnosticsStoreRef = useRef(createPerformanceDiagnosticsStore());
  useConvergenceProfiler(metricsRef);
  useM5BenchProfiler(metricsRef);
  useFw9CommitSampleBridge();

  const initialRows = useMemo(() => createRows(1000), []);
  const initialLineItems = useMemo(() => createLineItems(12), []);
  const batchTransform = useMemo(() => createBatchTransform(), []);

  useEffect(() => {
    perfRowsRef.current = perfRows;
  }, [perfRows]);

  useEffect(() => {
    lineItemsRef.current = lineItems;
  }, [lineItems]);

  useEffect(() => {
    if (!diagnosticsEnabled) {
      delete window.__NOP_PERF_DIAGNOSTICS__;
      return;
    }

    const store = diagnosticsStoreRef.current;
    window.__NOP_PERF_DIAGNOSTICS__ = store;
    return () => {
      if (window.__NOP_PERF_DIAGNOSTICS__ === store) {
        delete window.__NOP_PERF_DIAGNOSTICS__;
      }
      store.clear();
    };
  }, [diagnosticsEnabled]);

  const tableTargetRowKey = perfRows[TABLE_TARGET_ROW_INDEX]?.id ?? 'user-25';
  const tablePrevSiblingRowKey = perfRows[TABLE_PREV_SIBLING_ROW_INDEX]?.id ?? 'user-24';
  const tableNextSiblingRowKey = perfRows[TABLE_NEXT_SIBLING_ROW_INDEX]?.id ?? 'user-26';
  const arrayTargetItemKey = lineItems[ARRAY_TARGET_ITEM_INDEX]?.itemKey ?? 'line-8';
  const arrayPrevSiblingItemKey = lineItems[ARRAY_PREV_SIBLING_ITEM_INDEX]?.itemKey ?? 'line-7';
  const arrayNextSiblingItemKey = lineItems[ARRAY_NEXT_SIBLING_ITEM_INDEX]?.itemKey ?? 'line-9';

  const probes = useMemo(
    () => ({
      tableTargetRowKey,
      tablePrevSiblingRowKey,
      tableNextSiblingRowKey,
      arrayTargetItemKey,
      arrayPrevSiblingItemKey,
      arrayNextSiblingItemKey,
    }),
    [
      arrayNextSiblingItemKey,
      arrayPrevSiblingItemKey,
      arrayTargetItemKey,
      tableNextSiblingRowKey,
      tablePrevSiblingRowKey,
      tableTargetRowKey,
    ],
  );

  const schema = useMemo(
    () => createPerformanceSchema(mode, { diagnosticsEnabled, probes }),
    [diagnosticsEnabled, mode, probes],
  );

  const env = useMemo<RendererEnv>(() => performanceEnv, []);

  // plan 548 (IS-perf-001): row transforms live on the host — the previous
  // inline object-spread expressions did not compile in the formula engine
  // and the silent raw-literal fallback emptied the table.
  const actionScope = useMemo(() => {
    const scope = createActionScope({ id: 'performance-table-page-action-scope' });
    scope.registerNamespace('perfDemo', {
      kind: 'host',
      listMethods() {
        return ['shuffleScores', 'toggleActiveFlags', 'appendTag'];
      },
      invoke(method) {
        if (method === 'shuffleScores') {
          setPerfRows((rows) =>
            rows.map((row, idx) => {
              const score = ((row.score + idx + 13) % 100) + 1;
              return {
                ...row,
                score,
                scoreBand: (score < 60
                  ? 'low'
                  : score < 85
                    ? 'mid'
                    : 'high') as PerfRow['scoreBand'],
                progress: (row.progress + idx + 17) % 100,
              };
            }),
          );
          return { ok: true };
        }
        if (method === 'toggleActiveFlags') {
          setPerfRows((rows) =>
            rows.map((row, idx) =>
              idx % 3 === 0 ? { ...row, active: !row.active, verified: !row.verified } : row,
            ),
          );
          return { ok: true };
        }
        if (method === 'appendTag') {
          setPerfRows((rows) =>
            rows.map((row, idx) => {
              const tags = [...row.tags, `burst-${idx % 4}`];
              return { ...row, tags, tagsText: tags.join(', ') };
            }),
          );
          return { ok: true };
        }
        return { ok: false, error: new Error(`Unknown perfDemo method: ${method}`) };
      },
    });
    return scope;
  }, []);

  const data = useMemo(
    () =>
      buildPerformanceData({
        perfRows,
        initialRows,
        lineItems,
        initialLineItems,
        diagnosticsEnabled,
      }),
    [diagnosticsEnabled, initialLineItems, initialRows, lineItems, perfRows],
  );

  const handleProfilerCommit = useCallback(
    (actualDuration: number, phase: 'mount' | 'update' | 'nested-update') => {
      if (import.meta.env.DEV) {
        recordM5CommitSample(actualDuration);
        // FW-9: forward the Profiler sample into the diag:commit channel (P8 caliber stamped by the channel)
        recordFw9CommitSample(actualDuration, phase);
      }
      setMetrics((current) => {
        const next = recordProfilerCommit(current, actualDuration, Date.now());
        metricsRef.current = next;
        diagnosticsStoreRef.current.recordProfilerSnapshot(snapshotProfiler(next));
        return next;
      });
    },
    [],
  );

  async function runHostBatch(label: string, steps: number) {
    const before = metricsRef.current;
    const schedulingStartedAt = performance.now();

    setBatchSummary(null);

    for (let step = 0; step < steps; step += 1) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          startTransition(() => {
            setPerfRows((currentRows) => batchTransform(currentRows));
          });
          resolve();
        });
      });
    }

    const schedulingEndedAt = performance.now();
    const after = await waitForMetricQuiescence({ getMetrics: () => metricsRef.current });
    const settledAt = performance.now();

    setBatchSummary(
      summarizeBatchRun({
        label,
        steps,
        before,
        after,
        schedulingStartedAt,
        schedulingEndedAt,
        settledAt,
      }),
    );
  }

  const { runSingleRowDiagnostic, runArrayItemDiagnostic, runDialogEditLocalityDiagnostic } =
    useLocalityDiagnosticsRunners({
      debuggerController,
      mode,
      probes,
      diagnosticsStoreRef,
      perfRowsRef,
      lineItemsRef,
      metricsRef,
      setPerfRows,
      lastValidationPath,
      setLastValidationPath,
    });
  const { runVisibleToggleLocalityDiagnostic, runFieldEditLocalityDiagnostic } =
    useStructuralLocalityDiagnosticsRunners({
      debuggerController,
      mode,
      diagnosticsStoreRef,
      metricsRef,
    });

  const modeDescription = getModeDescription(mode);

  return (
    <main className="min-h-screen grid place-items-center p-4 sm:p-6 overflow-x-hidden">
      <section className="max-w-[1500px] w-full min-w-0 p-5 sm:p-10 rounded-3xl bg-[var(--nop-hero-bg)] border border-[var(--nop-hero-border)] shadow-[var(--nop-hero-shadow)]">
        <Button type="button" variant="outline" className="mb-[18px]" onClick={onBack}>
          Back to Home
        </Button>
        <p className="mb-3 uppercase tracking-[0.16em] text-xs text-[var(--nop-eyebrow)]">
          Performance
        </p>
        <h1 className="m-0 mb-4">Table Performance Playground</h1>
        <p className="text-lg leading-relaxed text-[var(--nop-body-copy)] mb-2">
          Same-environment comparative measurement page for large-table and repeated-scope testing.
          The baseline scenario mounts a 1000-row dataset through a paged table with 10 mixed cell
          renderers.
        </p>
        <p className="text-base leading-relaxed text-[var(--nop-body-copy)]">
          Additional scenarios intentionally add broad aggregate formulas, nested loop rendering,
          scope-owned table state, and many mounted editable controls so you can compare deltas in
          the same runtime. These numbers are not a cross-machine benchmark.
        </p>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
          <div className="rounded-[20px] border border-[var(--nop-playground-stage-border)] bg-[var(--nop-playground-stage-bg)] p-5">
            <p className="mb-2 text-sm font-semibold text-[var(--nop-text-strong)]">
              Scenario Mode
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant={mode === 'table-only' ? 'default' : 'outline'}
                onClick={() => startTransition(() => setMode('table-only'))}
              >
                Table Only
              </Button>
              <Button
                type="button"
                variant={mode === 'virtualized' ? 'default' : 'outline'}
                onClick={() => startTransition(() => setMode('virtualized'))}
              >
                Virtualized
              </Button>
              <Button
                type="button"
                variant={mode === 'virtualized-paginated' ? 'default' : 'outline'}
                onClick={() => startTransition(() => setMode('virtualized-paginated'))}
              >
                Virtualized Paginated
              </Button>
              <Button
                type="button"
                variant={mode === 'scope-read-stress' ? 'default' : 'outline'}
                onClick={() => startTransition(() => setMode('scope-read-stress'))}
              >
                Scope Read Stress
              </Button>
              <Button
                type="button"
                variant={mode === 'full-stress' ? 'default' : 'outline'}
                onClick={() => startTransition(() => setMode('full-stress'))}
              >
                Full Stress
              </Button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[var(--nop-body-copy)]">
              {modeDescription}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => void runHostBatch('Host row mutation benchmark', 20)}
              >
                Run 20 Host Mutations
              </Button>
              {diagnosticsEnabled ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void runSingleRowDiagnostic()}
                  >
                    Run Single Row Locality Diagnostic
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void runArrayItemDiagnostic()}
                  >
                    Run Array Item Locality Diagnostic
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void runDialogEditLocalityDiagnostic()}
                  >
                    Run Dialog Edit Locality Diagnostic
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void runVisibleToggleLocalityDiagnostic()}
                  >
                    Run Visible Toggle Locality Diagnostic
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void runFieldEditLocalityDiagnostic()}
                  >
                    Run Field Edit Locality Diagnostic
                  </Button>
                </>
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPerfRows(initialRows);
                  setLineItems(initialLineItems);
                  metricsRef.current = INITIAL_METRICS;
                  setMetrics(INITIAL_METRICS);
                  setBatchSummary(null);
                  diagnosticsStoreRef.current.clear();
                }}
              >
                Reset Metrics
              </Button>
            </div>
          </div>
          <div className="rounded-[20px] border border-[var(--nop-playground-stage-border)] bg-[var(--nop-playground-stage-bg)] p-5">
            <p className="mb-2 text-sm font-semibold text-[var(--nop-text-strong)]">
              Live Render Metrics
            </p>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-[var(--nop-nav-border)] p-3">
                <div className="text-[var(--nop-body-copy)]">Last commit</div>
                <div className="text-lg font-semibold text-[var(--nop-text-strong)]">
                  {metrics.lastActualDuration.toFixed(1)} ms
                </div>
              </div>
              <div className="rounded-lg border border-[var(--nop-nav-border)] p-3">
                <div className="text-[var(--nop-body-copy)]">Average</div>
                <div className="text-lg font-semibold text-[var(--nop-text-strong)]">
                  {metrics.averageActualDuration.toFixed(1)} ms
                </div>
              </div>
              <div className="rounded-lg border border-[var(--nop-nav-border)] p-3">
                <div className="text-[var(--nop-body-copy)]">Max</div>
                <div className="text-lg font-semibold text-[var(--nop-text-strong)]">
                  {metrics.maxActualDuration.toFixed(1)} ms
                </div>
              </div>
              <div className="rounded-lg border border-[var(--nop-nav-border)] p-3">
                <div className="text-[var(--nop-body-copy)]">Commits</div>
                <div className="text-lg font-semibold text-[var(--nop-text-strong)]">
                  {metrics.commitCount}
                </div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[var(--nop-body-copy)]">
              Trust the synchronized commit count and commit-duration totals for same-page
              comparisons. Scheduling time includes enqueue plus settle delay, so compare it as a
              page-local signal instead of raw render cost.
            </p>
            {diagnosticsEnabled ? (
              <p className="mt-2 text-xs leading-relaxed text-[var(--nop-body-copy)]">
                Diagnostics mode is active through `?diagnostics=1` and exposes structured probe and
                debugger session data on `window.__NOP_PERF_DIAGNOSTICS__`.
              </p>
            ) : null}
            {batchSummary ? (
              <div className="mt-4 rounded-lg border border-[var(--nop-nav-border)] p-3 text-sm">
                <div className="font-semibold text-[var(--nop-text-strong)]">Last Measurement</div>
                <div className="mt-2 text-[var(--nop-body-copy)]">
                  {batchSummary.label}: {batchSummary.steps} updates
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Scheduling + settle: {batchSummary.totalDurationMs.toFixed(1)} ms
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Scheduling only: {batchSummary.schedulingDurationMs.toFixed(1)} ms
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Quiescence wait: {batchSummary.quiescenceWaitMs.toFixed(1)} ms
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Commit count: {batchSummary.commitsDelta}
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Total commit duration: {batchSummary.totalCommitMs.toFixed(1)} ms
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Average commit duration: {batchSummary.avgCommitMs.toFixed(1)} ms
                </div>
                <div className="text-[var(--nop-body-copy)]">
                  Max commit duration seen: {batchSummary.maxCommitMs.toFixed(1)} ms
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-8 p-6 rounded-[20px] bg-[var(--nop-playground-stage-bg)] border border-[var(--nop-playground-stage-border)] overflow-x-auto">
          <PerformanceSchemaStage
            mode={mode}
            schema={schema}
            data={data}
            env={env}
            actionScope={actionScope}
            onProfilerCommit={handleProfilerCommit}
            debuggerController={debuggerController}
            diagnosticsEnabled={diagnosticsEnabled}
          />
        </div>
      </section>
    </main>
  );
}
