import { afterEach, beforeEach } from 'vitest';
import { changeLanguage, initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererEnv, createTestConfig, ensureResizeObserverMock } from './test-support.js';

import type { RendererBindingInput } from '@nop-chaos/flux-react';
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

export const basicTestRendererDefinitions: RendererBindingInput[] = [pageRenderer, textRenderer];
export const formulaCompiler = createFormulaCompiler();

export function installFlowDesignerTestHooks() {
  beforeEach(async () => {
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
    await changeLanguage('en-US');
  });

  afterEach(() => {
    resetFluxI18n();
  });

  ensureResizeObserverMock();
}

export { createRendererEnv, createTestConfig };
