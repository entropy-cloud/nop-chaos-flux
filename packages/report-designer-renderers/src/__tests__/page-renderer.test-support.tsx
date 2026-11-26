// @vitest-environment happy-dom

import React from 'react';
import { afterEach, beforeEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { changeLanguage, initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createDefaultRegistry,
  createSchemaRenderer,
  useScopeSelector,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createEmptyDocument } from '@nop-chaos/spreadsheet-core';
import {
  createReportTemplateDocument,
  type ReportDesignerConfig,
  type ReportDesignerProfile,
} from '@nop-chaos/report-designer-core';
import { defineReportDesignerPageSchema, registerReportDesignerRenderers } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';

export const env: RendererEnv = {
  fetcher: async <T,>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

export const actionButtonRenderer: RendererBindingInput = {
  type: 'action-button',
  component: (props) => (
    <button type="button" onClick={() => void props.events.onClick?.()}>
      {String(props.props.label ?? 'Action')}
    </button>
  ),
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

export const textRenderer: RendererBindingInput = {
  type: 'text',
  component: (props) => <span>{String(props.props.text ?? '')}</span>,
};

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

function ReportRuntimeDirtyProbe() {
  const dirty = useScopeSelector((data: any) => data.runtime?.dirty);
  return <span data-testid="report-runtime-dirty">{String(Boolean(dirty))}</span>;
}

function ReportTargetKindProbe() {
  const targetKind = useScopeSelector((data: any) => data.selectionTarget?.kind ?? '');
  return <span data-testid="report-target-kind">{String(targetKind)}</span>;
}

export const reportTargetKindProbeRenderer: RendererBindingInput = {
  type: 'report-target-kind-probe',
  component: ReportTargetKindProbe,
};

function ReportStatusProbe() {
  const status = useScopeSelector((data: any) => data.reportStatus);
  return (
    <span data-testid="report-status">
      {status
        ? `${status.kind}:${status.fieldSourceCount}:${status.dirty ? 'dirty' : 'clean'}`
        : ''}
    </span>
  );
}

beforeEach(async () => {
  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  await changeLanguage('en-US');
});

afterEach(() => {
  cleanup();
  resetFluxI18n();
});

export function createRuntimeConfig(
  overrides?: Partial<ReportDesignerConfig>,
): ReportDesignerConfig {
  return {
    kind: 'report-template',
    ...(overrides ?? {}),
  };
}

const reportRuntimeDirtyProbeRenderer: RendererBindingInput = {
  type: 'report-runtime-dirty-probe',
  component: ReportRuntimeDirtyProbe,
};

const reportStatusProbeRenderer: RendererBindingInput = {
  type: 'report-status-probe',
  component: ReportStatusProbe,
};

export function createReportDesignerRegistry(extraRenderers: RendererBindingInput[] = []) {
  // dedupe by type (last wins): extras often re-pass probe inputs that are
  // already in the base list, and toRendererBindings clones definition
  // objects, so same-object idempotence no longer applies.
  const base: RendererBindingInput[] = [
    pageRenderer,
    actionButtonRenderer,
    textRenderer,
    reportRuntimeDirtyProbeRenderer,
    reportTargetKindProbeRenderer,
    reportStatusProbeRenderer,
  ];
  const byType = new Map<string, RendererBindingInput>();
  for (const input of [...base, ...extraRenderers]) {
    byType.set((input as { type: string }).type, input);
  }
  const registry = createDefaultRegistry(toRendererBindings([...byType.values()]));
  registerReportDesignerRenderers(registry);
  return registry;
}

export function renderReportDesignerPage(input: {
  document?: any;
  config?: ReportDesignerConfig;
  profile?: ReportDesignerProfile;
  adapters?: any;
  toolbar?: any;
  inspector?: any;
  registry?: ReturnType<typeof createReportDesignerRegistry>;
  env?: RendererEnv;
}) {
  const spreadsheet = createEmptyDocument('page-renderer-report-designer');
  const document =
    input.document ?? createReportTemplateDocument(spreadsheet, 'Page Renderer Report');
  const schema = defineReportDesignerPageSchema({
    type: 'report-designer-page',
    document,
    config: input.config ?? createRuntimeConfig(),
    profile: input.profile,
    adapters: input.adapters,
    toolbar: input.toolbar,
    inspector: input.inspector,
  });

  const registry = input.registry ?? createReportDesignerRegistry();
  const SchemaRenderer = createSchemaRenderer();

  render(
    <SchemaRenderer
      schemaUrl="test://report/page-renderer"
      schema={schema}
      env={input.env ?? env}
      registry={registry}
      formulaCompiler={createFormulaCompiler()}
      data={{}}
    />,
  );
}
