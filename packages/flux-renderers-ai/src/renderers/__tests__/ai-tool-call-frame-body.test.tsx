/**
 * M2-WI4 Phase 1 单测：共享 ToolCallRowFrame + `body` region + 结构化
 * `resultSummary` 折叠摘要（design.md §3）。
 */

import { afterEach, describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { AiToolCallView } from '../ai-tool-call.js';
import { ToolCallRowFrame } from '../ai-tool-call-frame.js';
import type { ChatToolCall, ChatToolCallUIState, ToolResultSummary } from '../../engine/types.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

const toolCall: ChatToolCall = {
  index: 0,
  id: 'call_frame',
  type: 'function',
  function: { name: 'run_patch', arguments: '{"file":"a.ts"}' },
};

function stateWith(overrides: Partial<ChatToolCallUIState> = {}): ChatToolCallUIState {
  return { status: 'success', ...overrides };
}

// ---------------------------------------------------------------------------
// schema-prop-coverage pins: the declared slot keys (`ai-tool-call.body`,
// `ai-chat.questionCard`, `ai-chat.requestKey`) MUST be referenced from a test
// file or the coverage gate goes red.
// ---------------------------------------------------------------------------
export const M2WI4_SLOT_COVERAGE_PINS = {
  aiToolCallBody: { type: 'ai-tool-call', body: { type: 'ai-welcome' } },
  aiChatQuestionCard: {
    type: 'ai-chat',
    questionCard: { type: 'ai-welcome' },
    requestKey: 'q-1',
  },
};

describe('M2-WI4 — ToolCallRowFrame body region', () => {
  it('C-9: all statuses keep the neutral border-border frame (status lives in the icon, not the border)', () => {
    for (const status of ['running', 'success', 'failed'] as const) {
      const { container, unmount } = render(<AiToolCallView toolCall={toolCall} state={stateWith({ status })} />);
      const cls = container.querySelector(`[data-tool-status="${status}"]`)!.className;
      expect(cls).toMatch(/border-border/);
      expect(cls).not.toMatch(/border-success|border-destructive/);
      unmount();
    }
  });

  it('body node replaces the built-in args/result expansion while the row frame persists', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ result: 'patched' })}
        defaultOpen
        body={<div data-testid="host-body">HOST BODY</div>}
      />,
    );
    // Host body mounted inside the frame's body slot.
    expect(container.querySelector('[data-slot="ai-tool-call-body"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="host-body"]')!.textContent).toBe('HOST BODY');
    // Built-in expansion absent.
    expect(container.querySelector('[data-slot="ai-tool-call-args"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call-result"]')).toBeNull();
    // Row frame chrome persists: toggle + name + status + collapsed marker contract.
    expect(container.querySelector('[data-slot="ai-tool-call-toggle"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call"]')!.getAttribute('data-tool-status')).toBe('success');
    expect(container.textContent).toContain('run_patch');
  });

  it('absent body → built-in args + result fallback JSX (zero regression)', () => {
    const { container } = render(
      <AiToolCallView toolCall={toolCall} state={stateWith({ result: 'patched' })} defaultOpen />,
    );
    expect(container.querySelector('[data-slot="ai-tool-call-args"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call-result"]')!.textContent).toContain('patched');
    expect(container.querySelector('[data-slot="ai-tool-call-body"]')).toBeNull();
  });

  it('closed card does not render the body node', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith()}
        body={<div data-testid="host-body">HOST BODY</div>}
      />,
    );
    expect(container.querySelector('[data-testid="host-body"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call-body"]')).toBeNull();
  });

  it('FallbackToolCallCard and the renderer share the same frame component', () => {
    // Contract pin: the view delegates to ToolCallRowFrame — same chrome for
    // the schema path and the bubble fallback path.
    const { container } = render(
      <ToolCallRowFrame
        toolCall={toolCall}
        state={stateWith({ approval: 'pending' })}
        onApproval={() => undefined}
      />,
    );
    expect(container.querySelector('[data-slot="ai-tool-call-approval"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call-approve"]')).not.toBeNull();
  });

  it('running approval card announces the tool name exactly once (shimmer copy stays presentational)', () => {
    // P2 fix (DSH approval takeover "run_commandrun_command"): the shimmer's
    // decorative copy must stay inside the aria-hidden overlay — only the base
    // span carries the announced/visible name.
    const { container } = render(
      <ToolCallRowFrame
        toolCall={toolCall}
        state={stateWith({ status: 'running', approval: 'pending' })}
        onApproval={() => undefined}
      />,
    );
    const announced = Array.from(container.querySelectorAll('*')).filter(
      (el) =>
        !el.closest('[aria-hidden="true"]') &&
        el.children.length === 0 &&
        el.textContent === 'run_patch',
    );
    expect(announced).toHaveLength(1);
    const overlay = container.querySelector('[data-slot="ai-text-shimmer-overlay"]');
    expect(overlay?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shimmer overlay CSS is scoped to the standalone tool-call root (not only nop-ai-bubble)', () => {
    // CSS pin: without a `.nop-ai-tool-call` scope the overlay degrades to
    // position:static outside a bubble ancestor and paints the copy inline —
    // the exact duplicate-name regression.
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    expect(css).toContain(".nop-ai-tool-call [data-slot='ai-text-shimmer'] > [data-slot='ai-text-shimmer-overlay']");
    expect(css).toContain(".nop-ai-tool-call [data-slot='ai-text-shimmer'] {");
  });
});

describe('M2-WI4 — resultSummary collapsed line', () => {
  it('exit-code kind renders an exit badge (non-zero destructive)', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ result: 'stderr...', resultSummary: { kind: 'exit-code', code: 3 } })}
      />,
    );
    const summary = container.querySelector('[data-slot="ai-tool-call-result-summary"]');
    expect(summary?.getAttribute('data-summary-kind')).toBe('exit-code');
    expect(summary!.textContent).toContain('Exit code 3');
  });

  it('diff-totals kind renders added/removed counts (M3-WI3 D-9: inline ASCII pair, inherits color)', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ resultSummary: { kind: 'diff-totals', added: 12, removed: 3 } })}
      />,
    );
    const summary = container.querySelector('[data-slot="ai-tool-call-result-summary"]');
    expect(summary?.getAttribute('data-summary-kind')).toBe('diff-totals');
    expect(container.querySelector('[data-diff-added]')!.textContent).toContain('+12');
    expect(container.querySelector('[data-diff-removed]')!.textContent).toContain('-3');
    // ASCII hyphen (not the U+2212 minus sign) per D-9.
    expect(container.querySelector('[data-diff-removed]')!.textContent).not.toContain('−');
    // Collapsed state inherits the summary row color — no per-sign coloring.
    expect(container.querySelector('[data-diff-added]')!.className).not.toContain('text-success');
    expect(container.querySelector('[data-diff-removed]')!.className).not.toContain('text-destructive');
  });

  it('text kind renders the single line', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ result: 'full\nmulti\nline', resultSummary: { kind: 'text', line: 'built in 2.1s' } })}
      />,
    );
    const summary = container.querySelector('[data-slot="ai-tool-call-result-summary"]');
    expect(summary?.getAttribute('data-summary-kind')).toBe('text');
    expect(summary!.textContent).toBe('built in 2.1s');
  });

  it('unknown kind falls back to the result first-line truncation', () => {
    const summary: ToolResultSummary = { kind: 'mystery' } as unknown as ToolResultSummary;
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ result: 'first line\nsecond line', resultSummary: summary })}
      />,
    );
    const node = container.querySelector('[data-slot="ai-tool-call-result-summary"]');
    expect(node?.getAttribute('data-summary-kind')).toBeNull();
    expect(node!.textContent).toBe('first line');
  });

  it('absent summary keeps the existing result truncation', () => {
    const { container } = render(
      <AiToolCallView toolCall={toolCall} state={stateWith({ result: 'only line\nhidden' })} />,
    );
    expect(container.querySelector('[data-slot="ai-tool-call-result-summary"]')!.textContent).toBe('only line');
  });
});

// ---------------------------------------------------------------------------
// M3-WI1 regression pins (plan flux-ai-m3-wi1-message-flow-parity-plan):
// pure-style DSH parity tweaks on the tool-call frame — failure-only exit
// capsule (C-11/D-2) and neutral frame border (C-9). Contract/semantics
// unchanged (data-tool-status, aria, summary kinds).
// ---------------------------------------------------------------------------
describe('M3-WI1 — DSH parity style pins (exit capsule + neutral frame)', () => {
  it('C-11: exit-code 0 renders no summary line (success exit badge removed)', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ result: 'ok', resultSummary: { kind: 'exit-code', code: 0 } })}
      />,
    );
    expect(container.querySelector('[data-slot="ai-tool-call-result-summary"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call-exit-badge"]')).toBeNull();
  });

  it('C-11: non-zero exit code renders a neutral capsule + red dot (no colored outline badge)', () => {
    const { container } = render(
      <AiToolCallView
        toolCall={toolCall}
        state={stateWith({ result: 'stderr...', resultSummary: { kind: 'exit-code', code: 127 } })}
      />,
    );
    const summary = container.querySelector('[data-slot="ai-tool-call-result-summary"]');
    expect(summary?.getAttribute('data-summary-kind')).toBe('exit-code');
    const badge = container.querySelector('[data-slot="ai-tool-call-exit-badge"]');
    expect(badge).not.toBeNull();
    expect(badge!.className).toContain('rounded-full');
    expect(badge!.className).toContain('text-muted-foreground');
    // neutral capsule: no success/destructive tint on the badge itself
    expect(badge!.className).not.toContain('text-success');
    expect(badge!.className).not.toContain('text-destructive');
    // red dot marker present
    const dot = badge!.querySelector('[data-exit-dot]');
    expect(dot).not.toBeNull();
    expect(dot!.className).toContain('bg-destructive');
    expect(summary!.textContent).toContain('Exit code 127');
  });

  it('C-9: the row frame border is neutral across statuses (status carried by glyph/summary)', () => {
    for (const status of ['preparing', 'running', 'success', 'failed', 'cancelled'] as const) {
      const { container, unmount } = render(
        <ToolCallRowFrame toolCall={toolCall} state={stateWith({ status })} />,
      );
      const root = container.querySelector('[data-slot="ai-tool-call"]');
      expect(root?.getAttribute('data-tool-status')).toBe(status);
      expect(root!.className).toContain('border-border');
      expect(root!.className).not.toContain('border-success');
      expect(root!.className).not.toContain('border-destructive');
      expect(root!.className).not.toContain('border-warning');
      unmount();
    }
  });
});
