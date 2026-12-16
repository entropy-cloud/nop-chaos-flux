import type { ChatMessage, ChatToolCall, ChatToolCallUIState } from '../../../engine/types.js';
import { toolCallKey } from '../../../engine/blocks.js';
import type { BubbleContentRendererProps } from '../types.js';
import { resolveToolRenderer, type BubbleToolRendererMatch } from '../types.js';
import { FallbackToolCallCard } from '../../ai-tool-call.js';

/**
 * `tools` bubble content renderer (design.md §3.3). Matches assistant
 * messages carrying `tool_calls` and renders each as a tool card via the A-6
 * `BubbleToolRendererMatch` registry. Hosts register dedicated cards (e.g. a
 * weather widget) via `xui:imports`; unmatched tools fall back to the generic
 * `AiToolCallRenderer`.
 *
 * Registered at `CONTENT` priority so it does not get shadowed by markdown.
 */
export interface ToolsContentRendererProps extends BubbleContentRendererProps {
  /** Host-injected per-tool card registrations (A-6). */
  toolRenderers?: BubbleToolRendererMatch[];
}

export function ToolsContentRenderer(props: ToolsContentRendererProps): React.ReactElement | null {
  const { message } = props;
  const calls = message.tool_calls;
  if (!calls || calls.length === 0) return null;
  return (
    <div data-slot="ai-bubble-tools" className="flex flex-col gap-1">
      {calls.map((call) => (
        <ToolCallCard
          key={toolCallKey(call)}
          message={message}
          toolCall={call}
          toolRenderers={props.toolRenderers}
          onApproval={props.onApproval}
          streaming={props.streaming}
        />
      ))}
    </div>
  );
}

/**
 * One tool card, resolved through the A-6 registry (host-registered card wins,
 * `*` fallback → `FallbackToolCallCard`). M2-WI2: extracted from
 * `ToolsContentRenderer` so the block-projection path
 * (`projectAssistantBlocks` + `AiBubbleView`) can render a single `tool-call`
 * block inline at its block position, with the same HITL `onApproval`
 * threading.
 */
export function ToolCallCard(props: {
  message: ChatMessage;
  toolCall: ChatToolCall;
  toolRenderers?: BubbleToolRendererMatch[];
  onApproval?: (action: 'approve' | 'reject') => void;
  streaming?: boolean;
}): React.ReactElement {
  const { message, toolCall } = props;
  const key = toolCallKey(toolCall);
  const state = resolveToolState(message, key);
  const match = resolveToolRenderer(props.toolRenderers, toolCall);
  if (match) {
    const Renderer = match.renderer;
    return (
      <Renderer
        message={message}
        toolCall={toolCall}
        state={state}
        toolCallKey={key}
        onApproval={props.onApproval}
        streaming={props.streaming}
      />
    );
  }
  return (
    <FallbackToolCallCard
      message={message}
      toolCall={toolCall}
      state={state}
      toolCallKey={key}
      onApproval={props.onApproval}
      streaming={props.streaming}
    />
  );
}

function resolveToolState(message: ChatMessage, key: string): ChatToolCallUIState {
  const map = message.state?.toolCall;
  if (map && map[key]) return map[key];
  // P1-7 (2026-08-10 multi-audit): do NOT pin `open: false` — an absent
  // `open` lets the card's local expand state engage (`?? internalOpen`);
  // a pinned false would short-circuit it (dead expand chevron).
  return { status: 'running' };
}

/** Match predicate: assistant message with at least one tool_call. */
export function toolsMatcher(message: ChatMessage): boolean {
  return message.role === 'assistant' && Array.isArray(message.tool_calls) && message.tool_calls.length > 0;
}

export type { ChatToolCall };
