import type { RendererComponentProps, RendererRenderOutput, ScopeRef } from '@nop-chaos/flux-core';
import { cn } from '@nop-chaos/ui';
import { buildDispatchCtx } from './dispatch-ctx.js';
import type { ChatToolCall, ChatToolCallUIState } from '../engine/types.js';
import type { BubbleToolRendererProps } from './ai-bubble/types.js';
import { ToolCallRowFrame } from './ai-tool-call-frame.js';
export { highlightJson } from './ai-tool-call-highlight.js';
import type { AiToolCallSchema } from '../schemas.js';

/**
 * ai-tool-call (Widget, P2): renders a single LLM tool invocation card.
 *
 * M2-WI4 (design.md §3): the stable row chrome (status icon, tool name,
 * status label, collapsed summary, approval footer) lives in the shared
 * `ToolCallRowFrame` (`./ai-tool-call-frame.js`); `AiToolCallRenderer` and
 * `FallbackToolCallCard` both render through it. The expanded body is a slot:
 * the schema `body` region replaces the built-in args + result `<pre>` block
 * when provided (absent ⇒ zero-regression fallback).
 *
 * - Status icon + A-12 status color (running=muted, success=green, failed=red,
 *   cancelled=amber), Tailwind only — zero CSS asset.
 * - Expand / collapse the `function.arguments` JSON; `jsonrepair` fixes
 *   truncated streamed JSON (Failure Path `tool-args-truncated`).
 * - P3 HITL (A-14): pending approval footer with focus trap; decided states
 *   render a status badge. The engine does NOT mutate `approval`.
 * - Root `aria-label` (roadmap P1 a11y, deferred from A2).
 *
 * Marker `nop-ai-tool-call`; `data-tool-status` exposes the status to host CSS;
 * `data-requires-approval` is presence-only when approval is pending.
 */
export function AiToolCallView(props: {
  toolCall: ChatToolCall;
  state?: ChatToolCallUIState;
  defaultOpen?: boolean;
  className?: string;
  onToggle?: (open: boolean) => void;
  onApproval?: (action: 'approve' | 'reject') => void;
  disabled?: boolean;
  cid?: number;
  testid?: string;
  /** M2-WI4: host `body` region node replacing the built-in expansion. */
  body?: React.ReactNode;
}): React.ReactElement | null {
  return <ToolCallRowFrame {...props} />;
}

/** Registered renderer: schema-driven entry. */
export function AiToolCallRenderer(props: RendererComponentProps<AiToolCallSchema>): RendererRenderOutput {
  const resolved = props.props;
  const toolCall = resolved.toolCall as ChatToolCall | undefined;
  if (!toolCall) {
    return (
      <div
        className={cn('nop-ai-tool-call', props.meta.className)}
        data-slot="ai-tool-call"
        data-cid={props.meta.cid || undefined}
        data-testid={props.meta.testid || undefined}
      />
    );
  }
  // M2-WI4: the compiled `body` region render — absent ⇒ built-in fallback.
  const bodyNode = props.regions.body ? (props.regions.body.render() as React.ReactNode) : undefined;
  return (
    <AiToolCallView
      toolCall={toolCall}
      state={resolved.state as ChatToolCallUIState | undefined}
      defaultOpen={resolved.defaultOpen}
      className={props.meta.className}
      cid={props.meta.cid}
      testid={props.meta.testid}
      disabled={props.meta.disabled === true}
      body={bodyNode}
      onApproval={
        props.events?.onApproval
          ? (action) => {
              // C8.1 P1 (bug 83 family convention): the second dispatch arg
              // carries `{ event, evaluationBindings, scope }` so action-args
              // templates can read `${action}` / `${toolCallId}`.
              const payload = {
                type: 'ai:tool-call-approval',
                action,
                toolCall,
                toolCallId: toolCall.id,
              };
              void props.events.onApproval?.(payload, buildDispatchCtx(payload, props.node.scope as ScopeRef | undefined));
            }
          : undefined
      }
    />
  );
}

/**
 * Generic fallback used by the bubble `tools` content renderer when no host
 * tool-card registration matches (A-6 `*` fallback). Implements the
 * `BubbleToolRendererProps` contract. Renders through the shared
 * `ToolCallRowFrame` (M2-WI4) — same row chrome as the schema-driven renderer.
 */
export function FallbackToolCallCard(props: BubbleToolRendererProps): React.ReactElement {
  return (
    <AiToolCallView
      toolCall={props.toolCall}
      state={props.state}
      defaultOpen={props.state?.open}
      onApproval={props.onApproval}
    />
  );
}
