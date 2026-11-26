/**
 * Test-only support harness for the ai renderer suites (WA-ai-006, plan 571):
 * lives under `__tests__/` so the module-eval side effects below (global i18n
 * reset + re-anchor to en-US, test renderer registration) can never be reached
 * from a production import path. Do not import from src proper.
 */
import React, { useEffect } from 'react';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createSchemaRenderer,
  useCurrentActionScope,
  useScopeSelector,
  toRendererBindings,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
export type { RendererBindingInput } from '@nop-chaos/flux-react';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import type { AiConnector, AiConnectorChunk, AiConnectorRequest } from '../engine/types.js';
import { createStreamBasedAiConnector } from '../adapters/ai-connector-factory.js';
import { aiRendererBindings } from '../ai-renderer-definitions.js';

resetFluxI18n();
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

const pageRenderer: RendererBindingInput = {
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

const textRenderer: RendererBindingInput = {
  type: 'text',
  component: (props) => <span>{String(props.props.text ?? '')}</span>,
};

const buttonRenderer: RendererBindingInput = {
  type: 'test-button',
  component: (props) => (
    <button
      type="button"
      data-testid={props.meta.testid ?? 'test-button'}
      onClick={() => void props.events.onClick?.()}
    >
      {String(props.props.label ?? 'Button')}
    </button>
  ),
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

/**
 * Probe that captures the current ActionScope on mount and reads back the
 * reactive `ai` host scope projection (`isProcessing` / `activeConversationId`).
 */
function AiScopeProbe() {
  const actionScope = useCurrentActionScope();
  const aiState = useScopeSelector<{
    isProcessing?: boolean;
    activeConversationId?: string | null;
  }>((data) => ({
    isProcessing: (data as { isProcessing?: boolean }).isProcessing,
    activeConversationId: (data as { activeConversationId?: string | null }).activeConversationId,
  }));
  useEffect(() => {
    capturedScopeHolder.current = actionScope;
  }, [actionScope]);
  return (
    <div data-testid="ai-scope-probe">
      <span data-testid="ai-probe-processing">{String(aiState.isProcessing ?? false)}</span>
      <span data-testid="ai-probe-active-id">{String(aiState.activeConversationId ?? '')}</span>
    </div>
  );
}

/** Holder for the last ActionScope observed by a mounted `ai-scope-probe` (test-only). */
const capturedScopeHolder: { current: import('@nop-chaos/flux-core').ActionScope | undefined } = {
  current: undefined,
};

// Package-private (knip: the probe renderer is consumed only by
// createAiSchemaRenderer below; the holder accessors had zero consumers and
// were removed with the WA-ai-006 relocation).
const aiScopeProbeRenderer: RendererBindingInput = {
  type: 'ai-scope-probe',
  component: AiScopeProbe,
};

export function createAiSchemaRenderer(extra: RendererBindingInput[] = []) {
  return createSchemaRenderer(
    toRendererBindings([
      pageRenderer,
      textRenderer,
      buttonRenderer,
      aiScopeProbeRenderer,
      ...extra,
      ...aiRendererBindings,
    ]),
  );
}

export function mockStreamConnector(chunks: AiConnectorChunk[], delayMs = 0): AiConnector {
  const env: RendererEnv = {
    fetcher: (async () => ({ status: 0, data: null })) as RendererEnv['fetcher'],
    notify: () => undefined,
    stream: async () =>
      ({
        response: { status: 200, headers: {} },
        chunks: (async function* gen() {
          for (const c of chunks) {
            if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
            yield c;
          }
        })(),
      }) as never,
  };
  return createStreamBasedAiConnector({
    env,
    buildRequest: (req: AiConnectorRequest) => ({
      url: 'mock://ai/chat',
      method: 'POST',
      data: { messages: req.messages, stream: true } as never,
    }),
  });
}

export function aiMockEnv(): RendererEnv {
  return {
    fetcher: (async () => ({ status: 0, data: null })) as RendererEnv['fetcher'],
    notify: () => undefined,
    stream: async () =>
      ({
        response: { status: 200, headers: {} },
        chunks: (async function* empty() {})(),
      }) as never,
  };
}

export const aiFormulaCompiler = createFormulaCompiler();
