import {
  ActionScopeContext,
  ClassAliasesContext,
  ComponentRegistryContext,
  FormContext,
  NodeMetaContext,
  PageContext,
  PickerRuntimeContext,
  RuntimeContext,
  ScopeContext,
  SurfaceContext,
  ValidationContext,
} from '@nop-chaos/flux-react';
import type { RenderMetrics } from './types.js';
import { waitForMetricQuiescence } from './measurement.js';
import { getActiveDiagnosticsPageRuntime } from './runtime.js';

/**
 * mmr M4b Phase 1 convergence profiling channel (plan
 * 2026-11-28-mmr-m4b-context-convergence-plan). Extends the existing
 * performance-table measurement/diagnostics surface with:
 *
 * 1. per-interaction bracket granularity over the existing `<Profiler>` metric
 *    channel (fixed-script begin/end segmentation; commit time only —
 *    scheduling/wait is reported separately, P8 labeling duty),
 * 2. NodeRendererResolved instance counts plus per-context provider fiber
 *    counts (per-node provider basis = providerPlan conditional wraps plus the
 *    unconditional 4-provider tail stack, iter1 m-3) and a provider value
 *    identity ledger for the six ambient channel candidates.
 *
 * P9 default-safe: this module is only dynamically imported under
 * `import.meta.env.DEV` (see performance-table-page.tsx); production builds
 * never load it and the window API stays absent. The fiber walk runs only at
 * explicit bracket boundaries — zero per-render cost while idle.
 */

interface FiberLike {
  tag: number;
  type: unknown;
  return?: FiberLike | null;
  child?: FiberLike | null;
  sibling?: FiberLike | null;
  memoizedProps?: Record<string, unknown> | null;
}

export interface ProviderSample {
  count: number;
  valueIds: string[];
}

export interface FiberSample {
  sampledAt: number;
  nodeRendererResolvedCount: number;
  totalProviderFibers: number;
  providers: Record<string, ProviderSample>;
}

export interface ChannelIdentityDelta {
  addedValueIds: number;
  removedValueIds: number;
  identityChanged: boolean;
}

export interface BracketResult {
  label: string;
  steps: number;
  commitsDelta: number;
  totalCommitMs: number;
  maxCommitMs: number;
  avgCommitMs: number;
  schedulingMs: number;
  quiescenceMs: number;
  nrrCountBefore: number;
  nrrCountAfter: number;
  totalProviderFibersBefore: number;
  totalProviderFibersAfter: number;
  providerCountDelta: Record<string, number>;
  channelIdentityChanges: Record<string, ChannelIdentityDelta>;
}

export interface InteractionScriptResult {
  runId: string;
  startedAt: number;
  finishedAt: number;
  brackets: BracketResult[];
}

export interface ConvergenceProfileApi {
  sampleFiber(): FiberSample;
  runInteractionScript(): Promise<InteractionScriptResult>;
  runModeSwitchProbe(targetLabel: string): Promise<BracketResult>;
  lastScriptResult(): InteractionScriptResult | null;
}

declare global {
  interface Window {
    __NOP_PERF_CONVERGENCE__?: ConvergenceProfileApi;
  }
}

export interface ConvergenceProfileHost {
  getMetrics(): RenderMetrics;
}

const TRACKED_CONTEXTS: { label: string; context: unknown }[] = [
  { label: 'runtime', context: RuntimeContext },
  { label: 'form', context: FormContext },
  { label: 'page', context: PageContext },
  { label: 'surfaceRuntime', context: SurfaceContext },
  { label: 'pickerRuntime', context: PickerRuntimeContext },
  { label: 'validationScope', context: ValidationContext },
  { label: 'actionScope', context: ActionScopeContext },
  { label: 'componentRegistry', context: ComponentRegistryContext },
  { label: 'classAliases', context: ClassAliasesContext },
  { label: 'nodeMeta', context: NodeMetaContext },
  { label: 'scope', context: ScopeContext },
];

const AGGREGATE_CANDIDATE_LABELS = [
  'runtime',
  'form',
  'page',
  'surfaceRuntime',
  'pickerRuntime',
  'validationScope',
];

const CONTEXT_BY_OBJECT = new Map<unknown, string>();
for (const entry of TRACKED_CONTEXTS) {
  CONTEXT_BY_OBJECT.set(entry.context, entry.label);
}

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
const FILTER_TARGET_ROW_INDEX = 24;
const PAGINATION_STEP_CLICKS = 5;
const SCOPE_WRITE_STEPS = 10;
const FILTER_INPUT_STEPS = 20;

const objectValueIds = new WeakMap<object, number>();
let nextObjectValueId = 1;
const primitiveValueIds = new Map<string, number>();

function valueId(value: unknown): string {
  if (value === null || value === undefined) {
    return `#void:${String(value)}`;
  }
  if (typeof value === 'symbol') {
    return `#symbol:${String(value)}`;
  }
  if (typeof value === 'object' || typeof value === 'function') {
    const objectValue = value as object;
    let id = objectValueIds.get(objectValue);
    if (id === undefined) {
      id = nextObjectValueId;
      nextObjectValueId += 1;
      objectValueIds.set(objectValue, id);
    }
    return `#obj:${id}`;
  }
  const key = `#${typeof value}:${String(value)}`;
  let id = primitiveValueIds.get(key);
  if (id === undefined) {
    id = primitiveValueIds.size + 1;
    primitiveValueIds.set(key, id);
  }
  return `#prim:${id}`;
}

function isContextProviderFiber(fiber: FiberLike): boolean {
  const fiberType = fiber.type;
  return (
    fiberType !== null &&
    typeof fiberType === 'object' &&
    (fiberType as { $$typeof?: unknown }).$$typeof === Symbol.for('react.context')
  );
}

function fiberComponentName(fiber: FiberLike): string | null {
  const fiberType = fiber.type as
    | ((...args: unknown[]) => unknown)
    | { type?: unknown; displayName?: unknown }
    | null;
  if (typeof fiberType === 'function') {
    const named = fiberType as { displayName?: unknown; name?: string };
    if (typeof named.displayName === 'string' && named.displayName) {
      return named.displayName;
    }
    return typeof named.name === 'string' ? named.name : null;
  }
  if (fiberType && typeof fiberType === 'object') {
    const memoBox = fiberType as { type?: unknown };
    if (typeof memoBox.type === 'function') {
      const inner = memoBox.type as { displayName?: unknown; name?: string };
      if (typeof inner.displayName === 'string' && inner.displayName) {
        return inner.displayName;
      }
      return typeof inner.name === 'string' ? inner.name : null;
    }
  }
  return null;
}

function findSchemaRootFiber(): FiberLike | null {
  const host = document.querySelector('[data-runtime-id]');
  if (!host) {
    return null;
  }
  const fiberKey = Object.getOwnPropertyNames(host).find((name) =>
    name.startsWith('__reactFiber$'),
  );
  if (!fiberKey) {
    return null;
  }
  let fiber = (host as unknown as Record<string, FiberLike | undefined>)[fiberKey];
  if (!fiber) {
    return null;
  }
  while (fiber.return) {
    fiber = fiber.return;
  }
  return fiber;
}

function walkFiberTree(root: FiberLike, visit: (fiber: FiberLike) => void): void {
  const stack: FiberLike[] = [root];
  while (stack.length > 0) {
    const fiber = stack.pop() as FiberLike;
    visit(fiber);
    if (fiber.child) {
      stack.push(fiber.child);
    }
    if (fiber.sibling) {
      stack.push(fiber.sibling);
    }
  }
}

export function sampleFiber(): FiberSample {
  const providers: Record<string, ProviderSample> = {};
  for (const entry of TRACKED_CONTEXTS) {
    providers[entry.label] = { count: 0, valueIds: [] };
  }
  let nodeRendererResolvedCount = 0;
  let totalProviderFibers = 0;

  const root = findSchemaRootFiber();
  if (root) {
    walkFiberTree(root, (fiber) => {
      if (fiberComponentName(fiber) === 'NodeRendererResolved') {
        nodeRendererResolvedCount += 1;
      }
      if (isContextProviderFiber(fiber)) {
        const label = CONTEXT_BY_OBJECT.get(fiber.type);
        if (label) {
          const bucket = providers[label];
          bucket.count += 1;
          bucket.valueIds.push(valueId(fiber.memoizedProps?.value));
          totalProviderFibers += 1;
        }
      }
    });
  }

  for (const entry of TRACKED_CONTEXTS) {
    providers[entry.label].valueIds.sort();
  }

  return {
    sampledAt: Date.now(),
    nodeRendererResolvedCount,
    totalProviderFibers,
    providers,
  };
}

function diffChannelIdentity(
  before: FiberSample,
  after: FiberSample,
): Record<string, ChannelIdentityDelta> {
  const deltas: Record<string, ChannelIdentityDelta> = {};
  for (const label of AGGREGATE_CANDIDATE_LABELS) {
    const beforeIds = new Set(before.providers[label]?.valueIds ?? []);
    const afterIds = new Set(after.providers[label]?.valueIds ?? []);
    let added = 0;
    let removed = 0;
    for (const id of afterIds) {
      if (!beforeIds.has(id)) {
        added += 1;
      }
    }
    for (const id of beforeIds) {
      if (!afterIds.has(id)) {
        removed += 1;
      }
    }
    deltas[label] = { addedValueIds: added, removedValueIds: removed, identityChanged: added + removed > 0 };
  }
  return deltas;
}

function providerCountDelta(before: FiberSample, after: FiberSample): Record<string, number> {
  const delta: Record<string, number> = {};
  for (const entry of TRACKED_CONTEXTS) {
    delta[entry.label] =
      (after.providers[entry.label]?.count ?? 0) - (before.providers[entry.label]?.count ?? 0);
  }
  return delta;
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
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  );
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

function summarizeBracket(input: {
  label: string;
  steps: number;
  metricsBefore: RenderMetrics;
  metricsAfter: RenderMetrics;
  schedulingStartedAt: number;
  schedulingEndedAt: number;
  settledAt: number;
  fiberBefore: FiberSample;
  fiberAfter: FiberSample;
}): BracketResult {
  const commitsDelta = Math.max(0, input.metricsAfter.commitCount - input.metricsBefore.commitCount);
  const totalCommitMs = Math.max(
    0,
    input.metricsAfter.totalActualDuration - input.metricsBefore.totalActualDuration,
  );
  return {
    label: input.label,
    steps: input.steps,
    commitsDelta,
    totalCommitMs,
    maxCommitMs: input.metricsAfter.maxActualDuration,
    avgCommitMs: commitsDelta > 0 ? totalCommitMs / commitsDelta : 0,
    schedulingMs: Math.max(0, input.schedulingEndedAt - input.schedulingStartedAt),
    quiescenceMs: Math.max(0, input.settledAt - input.schedulingEndedAt),
    nrrCountBefore: input.fiberBefore.nodeRendererResolvedCount,
    nrrCountAfter: input.fiberAfter.nodeRendererResolvedCount,
    totalProviderFibersBefore: input.fiberBefore.totalProviderFibers,
    totalProviderFibersAfter: input.fiberAfter.totalProviderFibers,
    providerCountDelta: providerCountDelta(input.fiberBefore, input.fiberAfter),
    channelIdentityChanges: diffChannelIdentity(input.fiberBefore, input.fiberAfter),
  };
}

async function runBracket(
  host: ConvergenceProfileHost,
  label: string,
  steps: number,
  runStep: (stepIndex: number) => void,
): Promise<BracketResult> {
  const metricsBefore = host.getMetrics();
  const fiberBefore = sampleFiber();
  const schedulingStartedAt = performance.now();

  for (let stepIndex = 0; stepIndex < steps; stepIndex += 1) {
    await rafFrame(() => runStep(stepIndex));
  }

  const schedulingEndedAt = performance.now();
  const metricsAfter = await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });
  const settledAt = performance.now();
  const fiberAfter = sampleFiber();

  return summarizeBracket({
    label,
    steps,
    metricsBefore,
    metricsAfter,
    schedulingStartedAt,
    schedulingEndedAt,
    settledAt,
    fiberBefore,
    fiberAfter,
  });
}

let lastScript: InteractionScriptResult | null = null;

async function runInteractionScript(host: ConvergenceProfileHost): Promise<InteractionScriptResult> {
  const startedAt = Date.now();
  const brackets: BracketResult[] = [];

  // Clean baseline before the first bracket: let the initial mount settle so
  // bracket deltas only cover scripted interactions.
  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });

  brackets.push(
    await runBracket(host, 'filter-input', FILTER_INPUT_STEPS, (stepIndex) => {
      setInputValue(FILTER_INPUT_SELECTOR, FILTER_TEXT_CANDIDATES[stepIndex % FILTER_TEXT_CANDIDATES.length]);
    }),
  );

  // Unbracketed reset between brackets so each bracket measures only its own
  // interaction family.
  await rafFrame(() => setInputValue(FILTER_INPUT_SELECTOR, ''));
  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });

  brackets.push(
    await runBracket(host, 'scope-write', SCOPE_WRITE_STEPS, (stepIndex) => {
      const pageRuntime = getActiveDiagnosticsPageRuntime();
      pageRuntime?.scope.update(
        `perfRows.${FILTER_TARGET_ROW_INDEX}.username`,
        `user_25_scope_${stepIndex}`,
      );
    }),
  );

  brackets.push(
    await runBracket(host, 'pagination-next', PAGINATION_STEP_CLICKS, () => {
      clickPaginationNext();
    }),
  );

  const result: InteractionScriptResult = {
    runId: `convergence-script:${startedAt}`,
    startedAt,
    finishedAt: Date.now(),
    brackets,
  };
  lastScript = result;
  return result;
}

async function runModeSwitchProbe(
  host: ConvergenceProfileHost,
  targetLabel: string,
): Promise<BracketResult> {
  await waitForMetricQuiescence({ getMetrics: () => host.getMetrics() });
  return runBracket(host, `mode-switch:${targetLabel}`, 1, () => {
    clickButtonByLabel(targetLabel);
  });
}

export function installConvergenceProfile(host: ConvergenceProfileHost): void {
  const api: ConvergenceProfileApi = {
    sampleFiber,
    runInteractionScript: () => runInteractionScript(host),
    runModeSwitchProbe: (targetLabel: string) => runModeSwitchProbe(host, targetLabel),
    lastScriptResult: () => lastScript,
  };
  window.__NOP_PERF_CONVERGENCE__ = api;
}

export function uninstallConvergenceProfile(): void {
  delete window.__NOP_PERF_CONVERGENCE__;
}
