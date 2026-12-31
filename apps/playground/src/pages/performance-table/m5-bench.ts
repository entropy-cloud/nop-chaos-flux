import type { RenderMetrics } from './types.js';
import { waitForMetricQuiescence } from './measurement.js';

/**
 * mmr M5-prereq benchmark harness (plan
 * 2026-11-28-mmr-m5-static-analysis-perf-plan.md Phase 1). Independent
 * measurement channel over the existing performance-table page — reuses the
 * single `<Profiler>` commit channel (no second Profiler) and adds:
 *
 * 1. per-commit actualDuration sample ring for per-bracket P95 (metric 1,
 *    commit-time caliber — P8 label: never scheduling wait),
 * 2. scripted scroll rAF-delta capture in virtualized mode (metric 2),
 * 3. page-scope-store subscriber wake counting via a registration-time
 *    subscribe wrapper armed in the layout phase of the commit that mounted
 *    the schema tree, so same-commit passive-phase subscriptions register
 *    through the wrapper (metric 3; surface = direct listeners on the root
 *    page scope store; child-scope forwards count as one listener each).
 *
 * The fixed interaction script mirrors the M4b caliber: filter input ×20 →
 * scope writes ×10 → pagination next ×5, then a virtualized-mode scroll
 * bracket. Contract: docs/architecture/performance-design-requirements.md
 * "M5-prereq Benchmark Contract".
 *
 * P9 default-safe: every app-side entry point is gated on
 * `import.meta.env.DEV`; production builds never arm the wrapper, never
 * record samples, and never install the window API.
 */

export interface M5CommitSample {
  t: number;
  ms: number;
}

export interface M5WakeStats {
  armed: boolean;
  armedAtLayoutPhase: boolean;
  scopeId: string;
  registrations: number;
  woken: number;
}

export interface M5BracketResult {
  label: string;
  steps: number;
  commitsDelta: number;
  /**
   * FW-7 contract metric (plan 2026-12-28-fw7-input-commit-reduction-plan):
   * commitsDelta / steps on the filter-input bracket — commit-count caliber,
   * independent of the P8 actualDuration ms caliber. Threshold ≤2.
   */
  commitsPerKeystroke: number;
  /**
   * R.2 contract metric (plan
   * 2026-12-29-r2-pagination-commit-reduction-plan): commitsDelta / clicks
   * on the pagination-next bracket — commit-count caliber, independent of
   * the P8 actualDuration ms caliber. Threshold ≤2.
   */
  commitsPerClick: number;
  totalCommitMs: number;
  avgCommitMs: number;
  p95CommitMs: number;
  commitSamples: number[];
  schedulingMs: number;
  quiescenceMs: number;
  perStepWake: number[];
  wakeMedian: number;
  wakeMax: number;
}

export interface M5ScrollResult {
  frames: number;
  durationMs: number;
  avgFps: number;
  p95FrameDeltaMs: number;
  maxFrameDeltaMs: number;
  scrolledPx: number;
  rafDeltas: number[];
}

export interface M5ScriptResult {
  runId: string;
  startedAt: number;
  finishedAt: number;
  /** Wake-counter caliber captured in table-only mode before the brackets. */
  wake: M5WakeStats;
  brackets: M5BracketResult[];
  scroll?: M5ScrollResult;
}

export interface M5BenchHost {
  getMetrics(): RenderMetrics;
  getPageRuntime(): {
    scope: { id?: string; store?: unknown; update(path: string, value: unknown): void };
  } | null;
}

export interface M5BenchApi {
  wakeStats(): M5WakeStats;
  runInteractionScript(): Promise<M5ScriptResult>;
  lastScriptResult(): M5ScriptResult | null;
  uninstall(): void;
}

declare global {
  interface Window {
    __NOP_M5_BENCH__?: M5BenchApi;
  }
}

const MAX_COMMIT_SAMPLES = 8192;
const FILTER_INPUT_STEPS = 20;
const SCOPE_WRITE_STEPS = 10;
const PAGINATION_STEP_CLICKS = 5;
const SCROLL_FRAMES = 120;
const SCROLL_STEP_PX = 40;
const FILTER_TARGET_ROW_INDEX = 24;
const FILTER_TEXT_CANDIDATES = [
  'user_1',
  'user_2',
  'user_3',
  'user_4',
  'user_5',
  'user_10',
  'user_25',
  'user_50',
];
const FILTER_INPUT_SELECTOR = '[data-testid="perf-filter-input"] input';

interface WakeArmState {
  armedStore: object | null;
  armedAtLayoutPhase: boolean;
  scopeId: string;
  registrations: number;
  woken: number;
}

const wakeArm: WakeArmState = {
  armedStore: null,
  armedAtLayoutPhase: false,
  scopeId: '',
  registrations: 0,
  woken: 0,
};

const armedStores = new WeakSet<object>();

const commitSamples: M5CommitSample[] = [];

export function recordM5CommitSample(actualDuration: number): void {
  commitSamples.push({ t: Date.now(), ms: actualDuration });
  if (commitSamples.length > MAX_COMMIT_SAMPLES) {
    commitSamples.splice(0, commitSamples.length - MAX_COMMIT_SAMPLES);
  }
}

/**
 * Wraps `subscribe` on the root page scope store so every listener
 * registered afterwards is counted when invoked. Idempotent per store
 * instance. Re-arming on a fresh store (mode-switch remount) resets the
 * counters — the measurement population is always "listeners of the current
 * store registered after arm".
 */
export function armM5ScopeStoreWakeWrapper(input: {
  store: unknown;
  scopeId: string;
  atLayoutPhase: boolean;
}): boolean {
  const store = input.store as
    | { subscribe?: (listener: (change: unknown) => void) => () => void }
    | null
    | undefined;
  if (!store || typeof store.subscribe !== 'function') {
    return false;
  }
  if (armedStores.has(store)) {
    if (input.atLayoutPhase) {
      wakeArm.armedAtLayoutPhase = true;
    }
    return true;
  }

  const original = store.subscribe;
  const boundOriginal = original.bind(store);
  store.subscribe = (listener: (change: unknown) => void) => {
    wakeArm.registrations += 1;
    const wrapped = (change: unknown) => {
      wakeArm.woken += 1;
      return listener(change);
    };
    return boundOriginal(wrapped);
  };

  armedStores.add(store);
  wakeArm.armedStore = store;
  wakeArm.armedAtLayoutPhase = input.atLayoutPhase;
  wakeArm.scopeId = input.scopeId;
  wakeArm.registrations = 0;
  wakeArm.woken = 0;
  return true;
}

export function getM5WakeStats(): M5WakeStats {
  return {
    armed: wakeArm.armedStore !== null,
    armedAtLayoutPhase: wakeArm.armedAtLayoutPhase,
    scopeId: wakeArm.scopeId,
    registrations: wakeArm.registrations,
    woken: wakeArm.woken,
  };
}

function percentile95(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[index] ?? 0;
}

function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function collectCommitSamplesInRange(from: number, to: number): number[] {
  return commitSamples.filter((sample) => sample.t >= from && sample.t <= to).map((s) => s.ms);
}

function rafFrame(step: () => void): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      step();
      resolve();
    });
  });
}

function setInputValue(selector: string, nextValue: string): boolean {
  const input = document.querySelector(selector) as HTMLInputElement | null;
  if (!input) {
    return false;
  }
  const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(input, nextValue);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

function clickPaginationNext(): boolean {
  const pager = document.querySelector('[data-slot="table-pagination"]');
  if (!pager) {
    return false;
  }
  const controls = pager.querySelectorAll('button, a');
  const last = controls[controls.length - 1] as HTMLElement | undefined;
  if (!last) {
    return false;
  }
  last.click();
  return true;
}

function clickButtonByLabel(label: string): boolean {
  const buttons = Array.from(document.querySelectorAll('button'));
  const target = buttons.find((button) => button.textContent?.trim() === label);
  if (!target) {
    return false;
  }
  target.click();
  return true;
}

function findVirtualScrollContainer(): HTMLElement | null {
  const row = document.querySelector('table tbody tr');
  let el = row?.parentElement ?? null;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 10
    ) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

async function runScrollBracket(host: M5BenchHost): Promise<M5ScrollResult> {
  const container = findVirtualScrollContainer();
  if (!container) {
    throw new Error('m5-bench: virtual scroll container not found after virtualized-mode remount');
  }
  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });

  const maxScroll = container.scrollHeight - container.clientHeight;
  const deltas: number[] = [];
  let last = performance.now();
  let frame = 0;
  let scrolledPx = 0;
  const startedAt = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const now = performance.now();
      deltas.push(now - last);
      last = now;
      frame += 1;
      if (frame >= SCROLL_FRAMES) {
        resolve();
        return;
      }
      const before = container.scrollTop;
      container.scrollTop = Math.min(before + SCROLL_STEP_PX, maxScroll);
      scrolledPx += container.scrollTop - before;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const durationMs = performance.now() - startedAt;
  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });

  return {
    frames: deltas.length,
    durationMs,
    avgFps: durationMs > 0 ? (deltas.length / durationMs) * 1000 : 0,
    p95FrameDeltaMs: percentile95(deltas),
    maxFrameDeltaMs: deltas.length > 0 ? Math.max(...deltas) : 0,
    scrolledPx,
    rafDeltas: deltas.map((delta) => Math.round(delta * 100) / 100),
  };
}

async function runBracket(input: {
  host: M5BenchHost;
  label: string;
  steps: number;
  runStep: (stepIndex: number) => void;
  collectPerStepWake: boolean;
}): Promise<M5BracketResult> {
  const metricsBefore = input.host.getMetrics();
  const bracketStartedAt = Date.now();
  const schedulingStartedAt = performance.now();
  const perStepWake: number[] = [];

  for (let stepIndex = 0; stepIndex < input.steps; stepIndex += 1) {
    const wakeBefore = wakeArm.woken;
    await rafFrame(() => input.runStep(stepIndex));
    if (input.collectPerStepWake) {
      perStepWake.push(wakeArm.woken - wakeBefore);
    }
  }

  const schedulingEndedAt = performance.now();
  const metricsAfter = await waitForMetricQuiescence({ getMetrics: () => input.host.getMetrics() });
  const settledAt = performance.now();
  const bracketEndedAt = Date.now();

  const samples = collectCommitSamplesInRange(bracketStartedAt, bracketEndedAt);
  const commitsDelta = Math.max(0, metricsAfter.commitCount - metricsBefore.commitCount);
  const totalCommitMs = Math.max(
    0,
    metricsAfter.totalActualDuration - metricsBefore.totalActualDuration,
  );

  return {
    label: input.label,
    steps: input.steps,
    commitsDelta,
    commitsPerKeystroke: input.steps > 0 ? Math.round((commitsDelta / input.steps) * 100) / 100 : 0,
    commitsPerClick: input.steps > 0 ? Math.round((commitsDelta / input.steps) * 100) / 100 : 0,
    totalCommitMs,
    avgCommitMs: commitsDelta > 0 ? totalCommitMs / commitsDelta : 0,
    p95CommitMs: percentile95(samples),
    commitSamples: samples.map((ms) => Math.round(ms * 100) / 100),
    schedulingMs: Math.max(0, schedulingEndedAt - schedulingStartedAt),
    quiescenceMs: Math.max(0, settledAt - schedulingEndedAt),
    perStepWake,
    wakeMedian: median(perStepWake),
    wakeMax: perStepWake.length > 0 ? Math.max(...perStepWake) : 0,
  };
}

let lastScript: M5ScriptResult | null = null;

async function runInteractionScript(host: M5BenchHost): Promise<M5ScriptResult> {
  const startedAt = Date.now();

  if (!wakeArm.armedStore) {
    const pageRuntime = host.getPageRuntime();
    armM5ScopeStoreWakeWrapper({
      store: pageRuntime?.scope.store,
      scopeId: pageRuntime?.scope.id ?? '',
      atLayoutPhase: false,
    });
  }

  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });

  // Metric-3 caliber snapshot: taken in table-only mode before the brackets,
  // so the result does not describe the post-remount virtualized store.
  const wakeAtScriptStart = getM5WakeStats();

  const brackets: M5BracketResult[] = [];

  brackets.push(
    await runBracket({
      host,
      label: 'filter-input',
      steps: FILTER_INPUT_STEPS,
      collectPerStepWake: true,
      runStep: (stepIndex) => {
        setInputValue(
          FILTER_INPUT_SELECTOR,
          FILTER_TEXT_CANDIDATES[stepIndex % FILTER_TEXT_CANDIDATES.length] ?? 'user_1',
        );
      },
    }),
  );

  await rafFrame(() => setInputValue(FILTER_INPUT_SELECTOR, ''));
  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });

  brackets.push(
    await runBracket({
      host,
      label: 'scope-write',
      steps: SCOPE_WRITE_STEPS,
      collectPerStepWake: true,
      runStep: (stepIndex) => {
        const pageRuntime = host.getPageRuntime();
        pageRuntime?.scope.update(
          `perfRows.${FILTER_TARGET_ROW_INDEX}.username`,
          `user_25_scope_${stepIndex}`,
        );
      },
    }),
  );

  brackets.push(
    await runBracket({
      host,
      label: 'pagination-next',
      steps: PAGINATION_STEP_CLICKS,
      collectPerStepWake: true,
      runStep: () => {
        clickPaginationNext();
      },
    }),
  );

  // R.4 target bracket: the same pagination-next script over the
  // virtualized-paginated mode (opt-in virtualThreshold × pagination) —
  // registered as its own bracket label so p95 (P8 commit-time caliber) and
  // commits/click (count caliber) are reported separately, never merged with
  // the non-virtual pager bracket.
  await rafFrame(() => {
    clickButtonByLabel('Virtualized Paginated');
  });
  const virtualizedPaginatedReady = await waitForVirtualizedReady(host);
  if (!virtualizedPaginatedReady) {
    throw new Error(
      'm5-bench: virtualized-paginated mode did not become ready (probe not re-armed)',
    );
  }

  brackets.push(
    await runBracket({
      host,
      label: 'pagination-next-virtualized',
      steps: PAGINATION_STEP_CLICKS,
      collectPerStepWake: true,
      runStep: () => {
        clickPaginationNext();
      },
    }),
  );

  await rafFrame(() => {
    clickButtonByLabel('Virtualized');
  });
  const virtualizedReady = await waitForVirtualizedReady(host);
  if (!virtualizedReady) {
    throw new Error('m5-bench: virtualized mode did not become ready (probe not re-armed)');
  }

  const scroll = await runScrollBracket(host);

  const result: M5ScriptResult = {
    runId: `m5-script:${startedAt}`,
    startedAt,
    finishedAt: Date.now(),
    wake: wakeAtScriptStart,
    brackets,
    scroll,
  };
  lastScript = result;
  return result;
}

async function waitForVirtualizedReady(host: M5BenchHost): Promise<boolean> {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const storeChanged = wakeArm.armedStore !== null && wakeArm.registrations > 0;
    const hasContainer = findVirtualScrollContainer() !== null;
    await waitForMetricQuiescence({ getMetrics: () => host.getMetrics(), timeoutMs: 800 });
    if (storeChanged && hasContainer) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

export function installM5Bench(host: M5BenchHost): void {
  const api: M5BenchApi = {
    wakeStats: getM5WakeStats,
    runInteractionScript: () => runInteractionScript(host),
    lastScriptResult: () => lastScript,
    uninstall: uninstallM5Bench,
  };
  window.__NOP_M5_BENCH__ = api;
}

export function uninstallM5Bench(): void {
  delete window.__NOP_M5_BENCH__;
}
