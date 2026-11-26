import React, { useEffect } from 'react';
import { Button } from '@nop-chaos/ui';
import type { ActionContext, RendererComponentProps, RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import {
  createDefaultEnv,
  createSchemaRenderer,
  useCurrentComponentRegistry,
  useRenderScope,
  useScopeSelector,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
export type { RendererBindingInput } from '@nop-chaos/flux-react';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { dataRendererBindings } from './index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';

// Plan 594 (CX-15): hand-written env stub → shared createDefaultEnv. The i18n
// init used to run at module-evaluation time (WA-content-009 pattern, plan
// 594 G5) — a singleton reset+write on import froze the language for any test
// file imported later. Explicit reset+init inside the createDataSchemaRenderer
// factory (form/form-advanced factory precedent) keeps the forced en-US
// semantics without the import-order side effect.
export const env: RendererEnv = createDefaultEnv();

export const pageRenderer: RendererBindingInput = {
  type: 'page',
  component: (props) => <section>{props.regions.body?.render() as React.ReactNode}</section>,
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

export const textRenderer: RendererBindingInput = {
  type: 'text',
  component: (props) => <span>{String(props.props.text ?? '')}</span>,
  // Mirrors the real `text` definition's declared fields (basic-renderer-definitions);
  // without the declaration the fixtures' `text` prop is an unknown-property diagnostic.
  slots: {
    text: {
      key: 'text',
      kind: 'prop',
      shape: { kind: 'unknown' },
      allowSource: true,
    },
  },
};

export const iconRenderer: RendererBindingInput = {
  type: 'icon',
  component: (props) => (
    <span data-testid={props.meta.testid ?? undefined}>{String(props.props.icon ?? '')}</span>
  ),
  slots: {
    icon: {
      key: 'icon',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

export const nodeInstanceProbeRenderer: RendererBindingInput = {
  type: 'node-instance-probe',
  component: (props) => (
    <span data-testid="node-instance-probe">{JSON.stringify(props.node.instancePath ?? null)}</span>
  ),
};

function RowScopeIdProbeRenderer() {
  const scope = useRenderScope();
  return <span data-testid="row-scope-id-probe">{scope.id}</span>;
}

export const rowScopeIdProbeRenderer: RendererBindingInput = {
  type: 'row-scope-id-probe',
  component: RowScopeIdProbeRenderer,
};

function RowRecordNameProbeRenderer() {
  const name = useScopeSelector((scope: { $slot?: { record?: { name?: unknown } } }) =>
    String(scope.$slot?.record?.name ?? ''),
  );
  return <span data-testid="row-record-name-probe">{name}</span>;
}

export const rowRecordNameProbeRenderer: RendererBindingInput = {
  type: 'row-record-name-probe',
  component: RowRecordNameProbeRenderer,
};

function ResolvedNameProbeRenderer(props: RendererComponentProps) {
  return <span data-testid="resolved-name-probe">{String(props.props.name ?? '')}</span>;
}

export const resolvedNameProbeRenderer: RendererBindingInput = {
  type: 'resolved-name-probe',
  component: ResolvedNameProbeRenderer,
};

function DispatchProbeRenderer(props: RendererComponentProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      data-testid="dispatch-probe"
      onClick={() => void props.helpers.dispatch({ action: 'probe:recordLocator' } as never)}
    >
      Dispatch probe
    </Button>
  );
}

export const dispatchProbeRenderer: RendererBindingInput = {
  type: 'dispatch-probe',
  component: DispatchProbeRenderer,
};

function TestButtonRenderer(props: RendererComponentProps) {
  const componentRegistry = useCurrentComponentRegistry();

  useEffect(() => {
    if (!componentRegistry || props.meta.cid === undefined) {
      return;
    }

    const cid: number = props.meta.cid;

    componentRegistry.setHandleDebugData?.(cid, {
      nodeId: props.node.templateNode.id,
      path: props.node.templateNode.templatePath,
      rendererType: props.node.templateNode.rendererType,
      nodeInstance: props.node,
      resolvedMeta: props.meta,
      resolvedProps: props.props,
      updatedAt: Date.now(),
    });

    const unregister = componentRegistry.register(
      {
        type: 'button',
        capabilities: {
          invoke() {
            return { ok: true };
          },
        },
      },
      { cid },
    );

    return () => {
      componentRegistry.setHandleDebugData?.(cid, undefined);
      unregister();
    };
  }, [componentRegistry, props.meta, props.node, props.props]);

  return (
    <Button
      variant="ghost"
      size="sm"
      data-cid={props.meta.cid}
      onClick={() => void props.events.onClick?.()}
    >
      {String(props.props.label ?? 'Button')}
    </Button>
  );
}

export const buttonRenderer: RendererBindingInput = {
  type: 'button',
  component: TestButtonRenderer,
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

export function createDataSchemaRenderer(extra: RendererBindingInput[] = []) {
  // 加载默认 locale（en-US），使 data i18n 键在测试中断言真实文案（plan 594 G5：
  // 自模块求值期移入工厂，WA-content-009 模式；form 工厂先例）。
  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  return createSchemaRenderer(
    toRendererBindings([
      pageRenderer,
      textRenderer,
      ...formRendererBindings,
      ...extra,
      ...dataRendererBindings,
    ]),
  );
}

export const formulaCompiler = createFormulaCompiler();

export function registerProbeNamespace(observedLocators: unknown[]) {
  return (actionScope: any) => {
    if (!actionScope) {
      return;
    }

    actionScope.registerNamespace('probe', {
      kind: 'host',
      invoke(method: string, _payload: Record<string, unknown> | undefined, ctx: ActionContext) {
        if (method === 'recordLocator') {
          observedLocators.push({ instancePath: ctx.instancePath });
          return { ok: true, data: ctx.instancePath };
        }

        return { ok: false, error: new Error(`Unsupported method: ${method}`) };
      },
    });
  };
}
