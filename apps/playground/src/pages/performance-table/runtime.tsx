import { memo, Profiler, useCallback, useEffect, useLayoutEffect, useMemo } from 'react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createDefaultRegistry,
  installBindings,
  toRendererBindings,
  type RendererBindingInput,
  createSchemaRenderer,
  useCurrentForm,
  useCurrentPage,
  useRenderScope,
} from '@nop-chaos/flux-react';
import type {
  ExecutableApiRequest,
  FormRuntime,
  PageRuntime,
  RendererComponentProps,
  RendererEnv,
} from '@nop-chaos/flux-core';
import type { NopDebuggerController } from '@nop-chaos/nop-debugger';
import { registerBasicRenderers } from '@nop-chaos/flux-renderers-basic';
import { registerDataRenderers } from '@nop-chaos/flux-renderers-data';
import { registerFormAdvancedRenderers } from '@nop-chaos/flux-renderers-form-advanced';
import { registerFormRenderers } from '@nop-chaos/flux-renderers-form';
import { Button } from '@nop-chaos/ui';
import { armM5ScopeStoreWakeWrapper } from './m5-bench.js';
import type { PerformanceDebuggerSummary } from './diagnostics.js';
import { createPerformanceSchema } from './schema.js';
import type { PerfLineItem, PerfRow, PerformanceMode } from './types.js';

let activeDiagnosticsFormRuntime: FormRuntime | null = null;
let activeDiagnosticsPageRuntime: PageRuntime | null = null;

const SchemaRenderer = createSchemaRenderer();
export const formulaCompiler = createFormulaCompiler();

function PerfPingButtonRenderer(props: RendererComponentProps<any>) {
  const page = useCurrentPage();
  const scope = useRenderScope();

  const handleClick = useCallback(() => {
    const record = props.helpers.evaluate('${$slot.record}', scope) as
      | { id?: string; status?: string }
      | undefined;
    const id = typeof record?.id === 'string' ? record.id : '';
    const status = typeof record?.status === 'string' ? record.status : '';

    void props.helpers.dispatch(
      {
        action: 'setValue',
        args: {
          path: 'perfState.lastAction',
          value: `ping:${id}:${status}`,
        },
      },
      { scope: page?.scope ?? scope },
    );
  }, [page?.scope, props.helpers, scope]);

  return (
    <Button
      variant="default"
      size="sm"
      className={props.meta.className}
      type="button"
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      onClick={handleClick}
      disabled={props.meta.disabled}
    >
      {String(props.props.label ?? 'Ping')}
    </Button>
  );
}

function PerfRenderProbeRenderer(props: RendererComponentProps<any>) {
  const diagnostics = typeof window !== 'undefined' ? window.__NOP_PERF_DIAGNOSTICS__ : undefined;
  const instancePath = JSON.stringify(props.node.instancePath ?? null);
  const probeKey = String(props.props.probeKey ?? 'probe');
  const trackedValue = props.props.trackedValue;

  diagnostics?.recordProbeEvent(probeKey, 'render', {
    cid: props.meta.cid,
    instancePath,
  });

  useEffect(() => {
    diagnostics?.recordProbeEvent(probeKey, 'mount', {
      cid: props.meta.cid,
      instancePath,
    });
    return () => {
      diagnostics?.recordProbeEvent(probeKey, 'unmount', {
        cid: props.meta.cid,
        instancePath,
      });
    };
  }, [diagnostics, instancePath, probeKey, props.meta.cid]);

  return (
    <span
      data-testid={props.meta.testid || undefined}
      data-probe-key={probeKey}
      data-cid={props.meta.cid || undefined}
      data-instance-path={instancePath}
      data-tracked-value={trackedValue == null ? undefined : String(trackedValue)}
      className="sr-only"
    >
      {probeKey}
    </span>
  );
}

function PerfFormRuntimeProbeRenderer() {
  const form = useCurrentForm();
  const page = useCurrentPage();

  useEffect(() => {
    activeDiagnosticsFormRuntime = form ?? null;
    activeDiagnosticsPageRuntime = page ?? null;
    return () => {
      if (activeDiagnosticsFormRuntime === form) {
        activeDiagnosticsFormRuntime = null;
      }
      if (activeDiagnosticsPageRuntime === page) {
        activeDiagnosticsPageRuntime = null;
      }
    };
  }, [form, page]);

  return <span data-testid="perf-form-runtime-probe" className="sr-only" />;
}

function PerfM5BenchProbeRenderer() {
  const scope = useRenderScope();

  // mmr M5-prereq metric 3: the wake wrapper must be armed before any
  // passive-phase subscription of this commit registers, so the arm runs in
  // the layout phase (all layout effects precede all passive effects of the
  // same commit — zero-leak for the store created during this commit's
  // render). Re-arming on a mode-switch remount covers the fresh store.
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }
    let root = scope;
    while (root.parent) {
      root = root.parent;
    }
    armM5ScopeStoreWakeWrapper({ store: root.store, scopeId: root.id, atLayoutPhase: true });
  }, [scope]);

  return <span data-testid="perf-m5-bench-probe" className="sr-only" />;
}

const perfPingButtonRendererDefinition: RendererBindingInput = {
  type: 'perf-ping-button',
  displayName: 'Performance Ping Button',
  category: 'basic',
  component: PerfPingButtonRenderer,
  slots: {
    size: {
      key: 'size',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
  genericSlots: {
    label: {
      key: 'label',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

const perfRenderProbeRendererDefinition: RendererBindingInput = {
  type: 'perf-render-probe',
  displayName: 'Performance Render Probe',
  category: 'basic',
  component: PerfRenderProbeRenderer,
  slots: {
    probeKey: {
      key: 'probeKey',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    trackedValue: {
      key: 'trackedValue',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

const perfFormRuntimeProbeRendererDefinition: RendererBindingInput = {
  type: 'perf-form-runtime-probe',
  displayName: 'Performance Form Runtime Probe',
  category: 'basic',
  component: PerfFormRuntimeProbeRenderer,
};

const perfM5BenchProbeRendererDefinition: RendererBindingInput = {
  type: 'perf-m5-bench-probe',
  displayName: 'Performance M5 Bench Probe',
  category: 'basic',
  component: PerfM5BenchProbeRenderer,
};

const registry = createDefaultRegistry();
registerBasicRenderers(registry);
registerFormRenderers(registry);
registerFormAdvancedRenderers(registry);
registerDataRenderers(registry);
installBindings(
  registry,
  toRendererBindings([
    perfPingButtonRendererDefinition,
    perfRenderProbeRendererDefinition,
    perfFormRuntimeProbeRendererDefinition,
    perfM5BenchProbeRendererDefinition,
  ]),
);

export interface PerformanceSchemaStageProps {
  mode: PerformanceMode;
  schema: ReturnType<typeof createPerformanceSchema>;
  data: Record<string, unknown>;
  env: RendererEnv;
  actionScope?: Parameters<typeof SchemaRenderer>[0]['actionScope'];
  onProfilerCommit: (actualDuration: number, phase: 'mount' | 'update' | 'nested-update') => void;
  debuggerController?: NopDebuggerController;
  diagnosticsEnabled: boolean;
}

export const PerformanceSchemaStage = memo(function PerformanceSchemaStage({
  mode,
  schema,
  data,
  env,
  actionScope,
  onProfilerCommit,
  debuggerController,
  diagnosticsEnabled,
}: PerformanceSchemaStageProps) {
  const handleProfilerRender = (
    _id: string,
    phase: 'mount' | 'update' | 'nested-update',
    actualDuration: number,
  ) => {
    onProfilerCommit(actualDuration, phase);
  };

  const decoratedEnv =
    diagnosticsEnabled && debuggerController ? debuggerController.decorateEnv(env) : env;
  // CF-1 rework (WI7 owner, 2026-12-25): the inline array handed `plugins` a
  // fresh identity on EVERY stage render, so any stage re-render (e.g. the
  // locality write's `data` churn) invalidated SchemaRenderer's `creation`
  // memo → full runtime recreation mid-session → tree remount cascade →
  // sibling probe locality violations. Memoize it on the controller identity.
  const plugins = useMemo(
    () => (diagnosticsEnabled && debuggerController ? [debuggerController.plugin] : undefined),
    [diagnosticsEnabled, debuggerController],
  );

  return (
    <Profiler id="performance-table-page" onRender={handleProfilerRender}>
      <SchemaRenderer
        key={`${mode}:${diagnosticsEnabled ? 'diagnostics' : 'default'}`}
        schemaUrl={`playground://pages/performance-table/${mode}${diagnosticsEnabled ? '?diagnostics=1' : ''}`}
        schema={schema}
        data={data}
        env={decoratedEnv}
        registry={registry}
        formulaCompiler={formulaCompiler}
        actionScope={actionScope}
        plugins={plugins}
        onRuntimeChange={
          diagnosticsEnabled && debuggerController
            ? (runtime) => debuggerController.setRuntime(runtime)
            : undefined
        }
        onComponentRegistryChange={
          diagnosticsEnabled && debuggerController
            ? (componentRegistry) => debuggerController.setComponentRegistry(componentRegistry)
            : undefined
        }
        onActionScopeChange={
          diagnosticsEnabled && debuggerController
            ? (actionScope) => debuggerController.setActionScope(actionScope)
            : undefined
        }
        onActionError={
          diagnosticsEnabled && debuggerController ? debuggerController.onActionError : undefined
        }
      />
    </Profiler>
  );
});

export function createSessionId(scenario: string): string {
  return `${scenario}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
}

export function getVisibleRowProfile(rowKey: string): string | undefined {
  const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
  const row = rows.find((entry) => entry.textContent?.includes(rowKey.replace('user-', '')));
  return row?.querySelectorAll('td')[2]?.textContent?.trim();
}

export function readDiagnosticsProbe(selector: string) {
  return document.querySelector(selector) as HTMLElement | null;
}

export function hasDiagnosticsProbe(selector: string): boolean {
  return Boolean(readDiagnosticsProbe(selector));
}

export function readDebuggerSessionSummary(input: {
  debuggerController?: NopDebuggerController;
  sessionId: string;
  startedAt: number;
  probeSelector: string;
  expectedSchemaUrl: string;
  expectedProbeKey: string;
}): PerformanceDebuggerSummary {
  const controller = input.debuggerController;
  if (!controller) {
    return {
      covered: false,
      limitation: 'Debugger controller is not wired for this page.',
      failureCount: 0,
      errorCount: 0,
    };
  }

  const automation = controller.automation;
  const probeElement = readDiagnosticsProbe(input.probeSelector);
  const inspected = probeElement ? automation.inspectByElement(probeElement) : undefined;
  const errors = automation.queryEvents({
    kind: 'error',
    interactionId: input.sessionId,
    sinceTimestamp: input.startedAt,
  });
  const failures = automation.getRecentFailures({ sinceTimestamp: input.startedAt, limit: 10 });
  const runtimeId = inspected
    ? (controller.getComponentTree()[0]?.path ?? 'performance-table-runtime')
    : undefined;
  // buildInspectByElement already guards physical membership via
  // isWithinRuntimeRoot, so coverage = a successful inspect of the probe node
  // plus the expected probe key. (The previous path-contains-/instancePath
  // clause only held for repeated-template probes; static probes have an
  // empty instancePath and a `$.body[...]` path.)
  const covered =
    Boolean(inspected?.rendererType) &&
    Boolean(probeElement?.getAttribute('data-probe-key') === input.expectedProbeKey);

  return {
    covered,
    limitation: covered ? undefined : 'Probe node was not inspectable through debugger automation.',
    coverageEvidence: inspected
      ? {
          schemaUrl: input.expectedSchemaUrl,
          runtimeId,
          inspectedProbeKey: probeElement?.getAttribute('data-probe-key') ?? undefined,
          inspectedCid: inspected.cid,
          rendererType: inspected.rendererType,
          instancePath: JSON.stringify(inspected.instancePath ?? null),
          matchedByElement: true,
        }
      : undefined,
    failureCount: failures.length,
    errorCount: errors.length,
  };
}

export const performanceEnv: RendererEnv = {
  async fetcher<T>(_api: ExecutableApiRequest) {
    void _api;
    return { status: 0, data: null as T };
  },
  notify(level, message) {
    console.info(`[performance-table-page] ${level}: ${message}`);
  },
};

export function buildPerformanceData(input: {
  perfRows: PerfRow[];
  initialRows: PerfRow[];
  lineItems: PerfLineItem[];
  initialLineItems: PerfLineItem[];
  diagnosticsEnabled: boolean;
}) {
  return {
    perfRows: input.perfRows,
    initialPerfRows: input.initialRows,
    perfState: {
      selectedKeys: [],
      pagination: {
        currentPage: 1,
        pageSize: 50,
      },
      lastAction: '',
      dialogOpen: false,
      dialogDraft: '',
      visibleOn: true,
      visibleDraft: '',
      fieldEditDraft: '',
    },
    lineItems: input.lineItems,
    initialLineItems: input.initialLineItems,
    diagnosticsMeta: { enabled: input.diagnosticsEnabled },
  };
}

export function getActiveDiagnosticsFormRuntime() {
  return activeDiagnosticsFormRuntime;
}

export function getActiveDiagnosticsPageRuntime() {
  return activeDiagnosticsPageRuntime;
}
