import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { AiCoverageDemoPage } from './ai-coverage-demo';

afterEach(() => cleanup());

/**
 * M2-WI5 render-level pin: the `/#/ai-coverage` page hosts every M2 surface
 * the ai-capability-m2 e2e suite drives — connector-driven chats (stop /
 * tool-loop / max-tokens / turn-error), the schema-level questionCard region,
 * the ai-tool-call host `body` region and the `data-inherited-history`
 * content part.
 */
describe('AiCoverageDemoPage M2 surfaces', () => {
  it('renders all M2 fixture surfaces', async () => {
    const { container } = render(<AiCoverageDemoPage onBack={() => {}} />);

    // connector-driven M2 chats mount
    for (const testid of [
      'cov-chat-m2-stop',
      'cov-chat-m2-tools',
      'cov-chat-m2-length',
      'cov-chat-m2-error',
      'cov-chat-m2-question',
    ]) {
      await waitFor(
        () => {
          expect(document.querySelector(`[data-testid="${testid}"]`)).not.toBeNull();
        },
        { timeout: 5_000 },
      );
    }

    // questionCard region replaces the composer; requestKey projected into scope
    const questionChat = document.querySelector('[data-testid="cov-chat-m2-question"]');
    expect(questionChat).not.toBeNull();
    await waitFor(() => {
      expect(questionChat!.querySelector('[data-slot="ai-chat-question-card"]')).not.toBeNull();
    });
    expect(questionChat!.querySelector('[data-testid="cov-m2-question-card"]')?.textContent).toContain(
      'm2-req-1',
    );
    expect(questionChat!.querySelector('[data-slot="ai-sender"]')).toBeNull();

    // requestKey toggle: dismiss restores sender; re-show replaces sender with m2-req-2
    const hideBtn = document.querySelector('[data-testid="cov-m2-q-hide"]') as HTMLButtonElement | null;
    const showBtn = document.querySelector('[data-testid="cov-m2-q-show"]') as HTMLButtonElement | null;
    expect(hideBtn).not.toBeNull();
    expect(showBtn).not.toBeNull();
    await act(async () => {
      hideBtn!.click();
    });
    await waitFor(() => {
      expect(questionChat!.querySelector('[data-slot="ai-sender"]')).not.toBeNull();
    });
    expect(questionChat!.querySelector('[data-slot="ai-chat-question-card"]')).toBeNull();
    await act(async () => {
      showBtn!.click();
    });
    await waitFor(() => {
      expect(questionChat!.querySelector('[data-testid="cov-m2-question-card"]')?.textContent).toContain(
        'm2-req-2',
      );
    });
    expect(questionChat!.querySelector('[data-slot="ai-sender"]')).toBeNull();

    // ai-tool-call host body region replaces the built-in args/result expansion
    const hostTool = document.querySelector('[data-testid="cov-tool-body-host"]');
    expect(hostTool).not.toBeNull();
    expect(hostTool!.querySelector('[data-testid="cov-tool-host-body"]')?.textContent).toContain(
      'HOST-BODY-REPLACES-ARGS',
    );
    expect(hostTool!.querySelector('[data-slot="ai-tool-call-args"]')).toBeNull();
    expect(hostTool!.querySelector('[data-slot="ai-tool-call-result"]')).toBeNull();

    // data-inherited-history content part renders the divider row
    const inherited = document.querySelector('[data-testid="cov-bubble-inherited"]');
    expect(inherited).not.toBeNull();
    expect(inherited!.querySelector('[data-slot="ai-bubble-inherited-history"]')).not.toBeNull();
    expect(inherited!.textContent).toContain('content after the inherited divider');

    expect(container).not.toBeNull();
  });
});
