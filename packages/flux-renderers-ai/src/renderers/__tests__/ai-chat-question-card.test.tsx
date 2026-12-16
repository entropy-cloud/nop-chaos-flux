/**
 * M2-WI4 Phase 2 单测：`ai-chat.questionCard` region 激活契约（design.md §6）
 * —— region 存在且渲染非 null ⇒ 替换 AiSenderView；缺席或渲染 null ⇒ 回落。
 * `requestKey` 为宿主内容参数（非 engine 驱动）。
 */

import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, waitFor, act } from '@testing-library/react';
import {
  aiFormulaCompiler,
  aiMockEnv,
  createAiSchemaRenderer,
  mockStreamConnector,
} from '../../__tests__/ai-test-support.js';
import type { RendererBindingInput } from '@nop-chaos/flux-react';

/** Region content that renders real DOM — the replacement path. */
const visibleCard: RendererBindingInput = {
  type: 'q-visible-card',
  component: () => <div data-testid="q-card-content">QUESTION</div>,
};

/** Region content that renders null — the fallback path of the contract. */
const nullCard: RendererBindingInput = {
  type: 'q-null-card',
  component: () => null,
};

const SchemaRenderer = createAiSchemaRenderer([visibleCard, nullCard]);

const connector = () => mockStreamConnector([]) as never;

afterEach(() => {
  cleanup();
});

function chatSchema(questionCard?: unknown) {
  return {
    type: 'page',
    body: [
      {
        type: 'ai-chat',
        testid: 'chat-qc',
        connector: connector(),
        ...(questionCard !== undefined ? { questionCard: questionCard as never } : {}),
      },
    ],
  } as never;
}

describe('M2-WI4 — ai-chat questionCard activation contract', () => {
  it('region present and non-null ⇒ question card REPLACES the sender', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://ai/question-card-replace"
        schema={chatSchema({ type: 'q-visible-card' } as never)}
        env={aiMockEnv()}
        formulaCompiler={aiFormulaCompiler}
      />,
    );
    await waitFor(() => {
      expect(document.querySelector('[data-testid="q-card-content"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-chat-question-card"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="ai-sender"]')).toBeNull();
  });

  it('region renders null ⇒ falls back to AiSenderView', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://ai/question-card-null"
        schema={chatSchema({ type: 'q-null-card' } as never)}
        env={aiMockEnv()}
        formulaCompiler={aiFormulaCompiler}
      />,
    );
    await waitFor(() => {
      expect(document.querySelector('.nop-ai-chat')).not.toBeNull();
    });
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-sender"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-chat-question-card"]')).toBeNull();
    expect(document.querySelector('[data-testid="q-card-content"]')).toBeNull();
  });

  it('region absent ⇒ falls back to AiSenderView (zero regression)', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://ai/question-card-absent"
        schema={chatSchema()}
        env={aiMockEnv()}
        formulaCompiler={aiFormulaCompiler}
      />,
    );
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-sender"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-chat-question-card"]')).toBeNull();
  });

  it('host question card can drive a reply via component:sendMessage', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://ai/question-card-reply"
        // plan 595 opt-out: `component:sendMessage` target registered at runtime.
        strictValidation={false}
        schema={{
          type: 'page',
          body: [
            {
              type: 'ai-chat',
              testid: 'chat-qc-reply',
              connector: connector(),
              componentId: 'q-chat',
              requestKey: 'req-1',
              questionCard: {
                type: 'test-button',
                testid: 'q-reply',
                label: 'Reply',
                onClick: {
                  action: 'component:sendMessage',
                  componentId: 'q-chat',
                  args: { text: 'from-question-card' },
                },
              },
            },
          ],
        }}
        env={aiMockEnv()}
        formulaCompiler={aiFormulaCompiler}
      />,
    );
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-chat-question-card"]')).not.toBeNull();
    });
    const button = document.querySelector('[data-testid="q-reply"]') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    await act(async () => {
      button!.click();
    });
    await waitFor(() => {
      const userBubble = document.querySelector('[data-slot="ai-bubble"][data-role="user"]');
      expect(userBubble?.textContent).toContain('from-question-card');
    });
  });

  it('requestKey toggle re-arms the slot: empty → active → empty → active', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://ai/question-card-toggle"
        schema={{
          type: 'page',
          body: [
            {
              type: 'test-button',
              testid: 'toggle-open-1',
              label: 'Open 1',
              onClick: { action: 'setValue', args: { path: 'qk', value: 'req-1' } },
            },
            {
              type: 'test-button',
              testid: 'toggle-close',
              label: 'Close',
              onClick: { action: 'setValue', args: { path: 'qk', value: '' } },
            },
            {
              type: 'test-button',
              testid: 'toggle-open-2',
              label: 'Open 2',
              onClick: { action: 'setValue', args: { path: 'qk', value: 'req-2' } },
            },
            {
              type: 'ai-chat',
              testid: 'chat-qc-toggle',
              connector: connector(),
              requestKey: '${qk}',
              questionCard: {
                type: 'q-visible-card',
                visible: '${requestKey ? true : false}',
              },
            },
          ],
        }}
        data={{ qk: '' }}
        env={aiMockEnv()}
        formulaCompiler={aiFormulaCompiler}
      />,
    );

    // Starts empty ⇒ falls back to AiSenderView
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-sender"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-chat-question-card"]')).toBeNull();

    // Open req-1 ⇒ replaces sender
    await act(async () => {
      (document.querySelector('[data-testid="toggle-open-1"]') as HTMLButtonElement).click();
    });
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-chat-question-card"]')).not.toBeNull();
      expect(document.querySelector('[data-testid="q-card-content"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-sender"]')).toBeNull();

    // Close ⇒ falls back to sender again
    await act(async () => {
      (document.querySelector('[data-testid="toggle-close"]') as HTMLButtonElement).click();
    });
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-sender"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-chat-question-card"]')).toBeNull();

    // Re-open req-2 ⇒ replaces sender again
    await act(async () => {
      (document.querySelector('[data-testid="toggle-open-2"]') as HTMLButtonElement).click();
    });
    await waitFor(() => {
      expect(document.querySelector('[data-slot="ai-chat-question-card"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-slot="ai-sender"]')).toBeNull();
  });
});
