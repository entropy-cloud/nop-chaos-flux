import type { RendererComponentProps, RendererRenderOutput, ScopeRef } from '@nop-chaos/flux-core';
import { isValidElement } from 'react';
import { Button, Badge, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { buildDispatchCtx } from '../dispatch-ctx.js';
import { Bot, ChevronLeft, ChevronRight, User } from 'lucide-react';
import type { ChatMessage, MessageEngine } from '../../engine/types.js';
import { projectAssistantBlocks, toolCallKey, type AssistantBlock } from '../../engine/blocks.js';
import type { AiBranch, AiBubbleSchema } from '../../schemas.js';
import { useAiChatContext } from '../../adapters/ai-chat-context.js';
import {
  BubbleRendererMatchPriority,
  resolveContentSlices,
  type BubbleContentRendererMatch,
  type BubbleToolRendererMatch,
} from './types.js';
import { defaultBubbleContentRenderers } from './renderers/default-renderers.js';
import { ReasoningContentRenderer, reasoningMatcher } from './renderers/reasoning.js';
import { ToolCallCard, toolsMatcher } from './renderers/tools.js';
import { TimestampContentRenderer } from './renderers/timestamp.js';
import { UserMessageActions } from './user-edit.js';
import { AssistantActions } from './assistant-actions.js';

export interface AiBubbleViewProps {
  message: ChatMessage;
  placement?: 'start' | 'end' | 'auto';
  shape?: 'corner' | 'rounded' | 'none';
  showAvatar?: boolean;
  showTimestamp?: boolean;
  contentRenderers?: BubbleContentRendererMatch[];
  /**
   * A-6 per-tool card registry (M2-WI2 closure audit M2): previously reachable
   * only through the message-level `ToolsContentRenderer`; threaded here so
   * the block path resolves host cards too. Omitted → fallback card.
   */
  toolRenderers?: BubbleToolRendererMatch[];
  /**
   * A-5 error wiring: when true, the bubble marks this message as the error
   * carrier (sets `data-error` + `message.metadata.isError` projection so the
   * `ErrorContentRenderer` matcher fires). Defaults to deriving from
   * `message.metadata.isError`.
   */
  isError?: boolean;
  /**
   * bug 166 (plan 472 V2): resolved streaming display signal. `ai-message-list`
   * passes `isProcessing && last message && role==='assistant'` so the cursor
   * and `data-streaming` stay visible during the whole content accumulation
   * window (the engine clears `message.loading` at the first chunk). Omitted →
   * falls back to `message.loading` (standalone bubbles keep their contract).
   * NOT used for the message-level renderer gate — tools/reasoning cards must
   * keep growing during the stream, which the loading gate provides.
   */
  streaming?: boolean;
  /**
   * Plan 472 V2: the chat engine, passed ONLY for the last assistant bubble so
   * `AssistantActions` mounts the retry button there (regenerate truncates to
   * the last user turn — retrying an older bubble would target the wrong
   * turn). Omitted on other bubbles and standalone usage → copy-only bar.
   */
  actionsEngine?: MessageEngine;
  /**
   * bug 166 (plan 472 V2): per-chunk invalidation primitive for the streaming
   * bubble. React Compiler memoizes this component on prop identities; the
   * context-level identity change alone does not re-render it (same mutated
   * `message` object), so the list threads the changing stream signature here
   * — a new primitive prop forces the bubble subtree to re-render and read the
   * accumulated content. Undefined on non-streaming bubbles (stable props).
   */
  streamSignature?: string;
  /**
   * A-16 message branches: the host-managed sibling set this message belongs
   * to. When non-empty and the current message id appears in the set, a
   * prev/next picker renders. Omitted/empty → no picker (Failure Path
   * `branch-no-host-data`). Falls back to the `ai-chat` context.
   */
  branches?: AiBranch[];
  activeBranchId?: string;
  onBranchChange?: (branchId: string) => void;
  /**
   * P2-4 (2026-08-10 multi-audit): HITL approval for the bubble path —
   * forwarded to the message-level tools renderer so a pending tool-call card
   * can approve/reject. Falls back to the ai-chat context.
   */
  onApproval?: (action: 'approve' | 'reject') => void;
  /**
   * D3 (product-spec §3.1): host-provided avatar override. When omitted, the
   * avatar renders a lucide icon dispatched by message role (assistant →
   * `Bot`, user → `User`). Backward compatible — existing callers that never
   * pass it keep the lucide default.
   */
  avatar?: React.ReactNode;
  className?: string;
  testid?: string;
  cid?: number;
}

function resolvePlacement(message: ChatMessage, placement: 'start' | 'end' | 'auto'): 'start' | 'end' {
  if (placement === 'start' || placement === 'end') return placement;
  return message.role === 'user' ? 'end' : 'start';
}

/**
 * Internal bubble view — renders a single `ChatMessage` using the registration
 * system. Used both by the registered `AiBubbleRenderer` (schema-driven) and
 * directly by `ai-message-list` (programmatic).
 *
 * P1: also renders an A-4 timestamp footer and the A-5 error-state renderer
 * (driven by `message.metadata.createdAt` and the message role + error state).
 */
export function AiBubbleView(props: AiBubbleViewProps): React.ReactElement | null {
  const {
    message,
    placement = 'auto',
    shape = 'rounded',
    showAvatar = false,
    showTimestamp = false,
    contentRenderers,
    toolRenderers,
  } = props;
  const renderers = contentRenderers ?? defaultBubbleContentRenderers;
  const effectivePlacement = resolvePlacement(message, placement);
  // bug 166 (plan 472 V2): display-level streaming signal (explicit prop from
  // the message list > engine loading fallback) vs the engine loading gate.
  const isStreaming = props.streaming ?? message.loading === true;
  const isLoading = message.loading === true;
  // A-5 error state: bind to engine error state via the explicit `isError`
  // prop (passed by `ai-message-list` when `requestState==='error'` for the
  // in-flight assistant placeholder), or fall back to a metadata flag already
  // on the message. Presence-only: `data-error` omits when not in error.
  const isError = props.isError ?? message.metadata?.isError === true;
  // Project isError onto a derived message copy (do NOT mutate props) so the
  // `ErrorContentRenderer` matcher — which reads `message.metadata.isError` —
  // fires within the content stream.
  const renderMessage: ChatMessage =
    isError && message.metadata?.isError !== true
      ? { ...message, metadata: { ...message.metadata, isError: true } }
      : message;
  const slices = resolveContentSlices(renderMessage);

  // M2-WI2 block projection (design.md §1, 边界校准): settled assistant
  // messages render from `projectAssistantBlocks` — reasoning / text / tool
  // cards / data-* parts render INLINE in the honest block order
  // `[reasoning?] → [text] → [tool-call×N]` + data parts by array order,
  // replacing the message-level tools/reasoning pass for this path. The
  // slice/message-level two-pass machinery is retained (coexist) for the
  // loading placeholder, user and role:'tool' messages, and host-registered
  // content renderers on those paths. Message-level renderers kept in
  // parallel with the block pass: error carrier + image grid (whole-message
  // inspectors); tools/reasoning are excluded here because the block pass
  // owns them (matched by the shipped matcher identities — a host replacing
  // the shipped tools/reasoning renderers with custom messageLevel entries
  // keeps the old two-pass path by targeting non-assistant roles).
  const useBlockProjection = renderMessage.role === 'assistant' && !isLoading;
  const blocks = useBlockProjection ? projectAssistantBlocks(renderMessage) : [];

  // P1-9 (plan 2026-08-10-1301-2): split the registry into message-level
  // renderers (tools / reasoning / error — matchers inspect message-level
  // fields, run once per message) and slice-level renderers (markdown / image
  // / data-part / text — matched per content slice). The message-level pass
  // runs IN PARALLEL with the slice pass, so a non-empty text slice can no
  // longer shadow tools / reasoning / image / error on mixed messages. While
  // the message is still loading (first chunk pending) the message-level pass
  // is skipped so the LOADING placeholder wins alone (unchanged behavior).
  const messageLevelRenderers = renderers.filter(
    (r) =>
      r.messageLevel === true &&
      (!useBlockProjection || (r.find !== toolsMatcher && r.find !== reasoningMatcher)),
  );
  const sliceLevelRenderers = renderers.filter((r) => r.messageLevel !== true);

  // §4.7 message editing: user messages get an inline edit affordance; while
  // editing the normal content slices are hidden and the editor takes over.
  // Editing state is engine-held (`message.state.editing`), so this derives
  // directly from the engine snapshot rather than a local useState — A-8
  // virtual recycling of this row restores the editor + draft on remount.
  const isUser = renderMessage.role === 'user';
  const isEditing = renderMessage.state?.editing?.active === true;
  // M2-WI3 (design.md §2 呈现半): the engine stamps `metadata.finishReason =
  // 'stopped'` on a retained partial when the turn is aborted (M2-WI1). The
  // bubble surfaces it as a frozen-state badge; the list-level AbortedNote is
  // then suppressed (ai-message-list) so the state renders once.
  const isStopped = !isUser && renderMessage.metadata?.finishReason === 'stopped';

  // A-16 message branches: prefer explicit props, fall back to ai-chat context.
  const ctx = useAiChatContext();
  const branches = props.branches ?? ctx?.branches;
  const activeBranchId = props.activeBranchId ?? ctx?.activeBranchId;
  const onBranchChange = props.onBranchChange ?? ctx?.onBranchChange;
  // P2-4: HITL approval — explicit prop wins, falls back to the ai-chat
  // context (which is threaded from the `ai-chat` schema `onApproval` event).
  const onApproval = props.onApproval ?? ctx?.onApproval;
  const isBranchPoint =
    Array.isArray(branches) &&
    branches.length > 0 &&
    branches.some((b) => b.messageId === renderMessage.id);

  return (
    <article
      className={cn('nop-ai-bubble', props.className)}
      data-slot="ai-bubble"
      data-role={renderMessage.role}
      data-placement={effectivePlacement}
      data-shape={shape}
      data-streaming={isStreaming ? '' : undefined}
      data-error={isError ? '' : undefined}
      data-editing={isUser && isEditing ? '' : undefined}
      data-stopped={isStopped ? '' : undefined}
      data-cid={props.cid || undefined}
      data-testid={props.testid || undefined}
    >
      {showAvatar ? (
        <div data-slot="ai-bubble-avatar" data-role={renderMessage.role} aria-hidden="true">
          {props.avatar ??
            (renderMessage.role === 'user' ? <User aria-hidden="true" /> : <Bot aria-hidden="true" />)}
        </div>
      ) : null}
      <div data-slot="ai-bubble-content" className="flex flex-col gap-2">
        {!(isUser && isEditing) ? (
          useBlockProjection ? (
            <>
              {messageLevelRenderers.map((match) => {
                if (!tryMatch(match, renderMessage, '', -1)) return null;
                const Renderer = match.renderer;
                return (
                  <Renderer
                    key={match.renderer.name}
                    message={renderMessage}
                    content=""
                    contentIndex={-1}
                    onApproval={onApproval}
                    streaming={isStreaming}
                  />
                );
              })}
              <AssistantBlockList
                blocks={blocks}
                message={renderMessage}
                streaming={isStreaming}
                onApproval={onApproval}
                sliceRenderers={sliceLevelRenderers}
                toolRenderers={toolRenderers}
              />
            </>
          ) : (
            <>
              {!isLoading
                ? messageLevelRenderers.map((match) => {
                    if (!tryMatch(match, renderMessage, '', -1)) return null;
                    const Renderer = match.renderer;
                    return (
                      <Renderer
                        key={match.renderer.name}
                        message={renderMessage}
                        content=""
                        contentIndex={-1}
                        onApproval={onApproval}
                      />
                    );
                  })
                : null}
              {slices.map((slice) => {
                const match = pickRenderer(sliceLevelRenderers, renderMessage, slice.content, slice.index);
                if (!match) return null;
                const Renderer = match.renderer;
                return (
                  <Renderer
                    key={slice.index}
                    message={renderMessage}
                    content={slice.content}
                    contentIndex={slice.index}
                    streaming={isStreaming}
                  />
                );
              })}
            </>
          )
        ) : null}
        {!(isUser && isEditing) && showTimestamp ? (
          <TimestampContentRenderer message={renderMessage} content="" contentIndex={-1} />
        ) : null}
        {isBranchPoint ? (
          <BranchPicker
            branches={branches!}
            activeBranchId={activeBranchId}
            onBranchChange={onBranchChange}
          />
        ) : null}
        {isStopped ? (
          <span data-slot="ai-bubble-stopped" className="inline-flex">
            <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
              {t('flux.ai.stoppedBadge')}
            </Badge>
          </span>
        ) : null}
        {isUser ? <UserMessageActions message={renderMessage} /> : null}
        {/* plan 529 Phase 2：role:'tool' 尾随消息不渲染操作栏——copy 语义错位
            （retry 本就因无 engine 未挂载），tool 结果非可重试会话内容。 */}
        {!isUser && renderMessage.role !== 'tool' ? (
          <AssistantActions message={renderMessage} engine={props.actionsEngine} busy={ctx?.isProcessing} />
        ) : null}
      </div>
    </article>
  );
}

/**
 * M2-WI2: render projected assistant blocks inline in block order. Text
 * segments go through the existing markdown renderer (A-11 cursor + streaming
 * throttle threaded via `streaming`), reasoning through the existing
 * collapsible panel, `data-*` parts straight through the host extension seam
 * renderer, and consecutive `tool-call` blocks group into one
 * `ai-bubble-tools` wrapper so the settled-DOM shape matches the previous
 * message-level tools pass. Keys are block-structure-derived (kind + per-kind
 * ordinal / callId), never array indices.
 */
function AssistantBlockList({
  blocks,
  message,
  streaming,
  onApproval,
  sliceRenderers,
  toolRenderers,
}: {
  blocks: AssistantBlock[];
  message: ChatMessage;
  streaming: boolean;
  onApproval?: (action: 'approve' | 'reject') => void;
  /** Slice-level registry — text/data block payloads resolve through it so host `contentRenderers` overrides keep working. */
  sliceRenderers: BubbleContentRendererMatch[];
  /** A-6 per-tool card registry, forwarded so host cards render on the block path. */
  toolRenderers?: BubbleToolRendererMatch[];
}): React.ReactElement {
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let textOrdinal = 0;
  let reasoningOrdinal = 0;
  let dataOrdinal = 0;
  let toolGroupOrdinal = 0;
  while (i < blocks.length) {
    const block = blocks[i];
    if (block.kind === 'tool-call') {
      const callIds: string[] = [];
      while (i < blocks.length && blocks[i].kind === 'tool-call') {
        const entry = blocks[i];
        if (entry.kind === 'tool-call') callIds.push(entry.callId);
        i += 1;
      }
      const firstKey = callIds[0] ?? `group-${toolGroupOrdinal}`;
      nodes.push(
        <div key={`tools-${firstKey}`} data-slot="ai-bubble-tools" className="flex flex-col gap-1">
          {callIds.map((callId) => {
            const call = message.tool_calls?.find((c) => toolCallKey(c) === callId);
            if (!call) return null;
            return (
              <ToolCallCard
                key={callId}
                message={message}
                toolCall={call}
                onApproval={onApproval}
                streaming={streaming}
                toolRenderers={toolRenderers}
              />
            );
          })}
        </div>,
      );
      toolGroupOrdinal += 1;
      continue;
    }
    const key = `${block.kind}-${block.kind === 'text' ? textOrdinal++ : block.kind === 'reasoning' ? reasoningOrdinal++ : dataOrdinal++}`;
    if (block.kind === 'reasoning') {
      nodes.push(
        <ReasoningContentRenderer key={key} message={message} content={block.text} contentIndex={-1} streaming={streaming} />,
      );
    } else {
      // Text and data payloads resolve through the slice-level registry so
      // host-registered content renderers keep their override seam; the
      // shipped defaults land on MarkdownContentRenderer / the text fallback
      // / DataPartContentRenderer exactly as the old slice pass did.
      const payload = block.kind === 'text' ? block.text : block.part;
      const match = pickRenderer(sliceRenderers, message, payload, -1);
      if (match) {
        const Renderer = match.renderer;
        nodes.push(<Renderer key={key} message={message} content={payload} contentIndex={-1} streaming={streaming} />);
      }
    }
    i += 1;
  }
  return <>{nodes}</>;
}

/**
 * A-16 branch picker: prev / counter / next. Renders only when the host
 * provides a non-empty `branches` set the current message belongs to
 * (`branch-no-host-data` → picker omitted by the caller). Switching fires
 * `onBranchChange({ branchId })`; the host loads that branch's messages via
 * `component:setMessages` (or `engine.setMessages`).
 */
function BranchPicker({
  branches,
  activeBranchId,
  onBranchChange,
}: {
  branches: AiBranch[];
  activeBranchId?: string;
  onBranchChange?: (branchId: string) => void;
}): React.ReactElement {
  const count = branches.length;
  const activeIdx = Math.max(
    0,
    branches.findIndex((b) => b.id === activeBranchId),
  );
  const active = branches[activeIdx] ?? branches[0];
  const go = (delta: number): void => {
    const next = branches[(activeIdx + delta + count) % count];
    if (next && next.id !== active?.id) onBranchChange?.(next.id);
  };
  return (
    <div
      data-slot="ai-bubble-branches"
      className="inline-flex items-center gap-1 text-xs text-muted-foreground"
      role="group"
      aria-label={t('flux.ai.branchGroups')}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-slot="ai-bubble-branch-prev"
        aria-label={t('flux.ai.branchPrevious')}
        disabled={count <= 1}
        onClick={() => go(-1)}
        className="h-6 px-1"
      >
        <ChevronLeft className="size-3.5" aria-hidden="true" />
      </Button>
      <span data-slot="ai-bubble-branch-counter">
        {activeIdx + 1}/{count}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-slot="ai-bubble-branch-next"
        aria-label={t('flux.ai.branchNext')}
        disabled={count <= 1}
        onClick={() => go(1)}
        className="h-6 px-1"
      >
        <ChevronRight className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

/**
 * Run a single matcher with the A-9 faulty-matcher guard: a throwing matcher
 * must not break rendering — it is skipped with a console warning so hosts can
 * debug custom matchers.
 */
function tryMatch(
  match: BubbleContentRendererMatch,
  message: ChatMessage,
  content: unknown,
  contentIndex: number,
): boolean {
  try {
    return match.find(message, content, contentIndex);
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.warn('[ai-bubble] custom content matcher threw; skipping', err);
    }
    return false;
  }
}

function pickRenderer(
  renderers: BubbleContentRendererMatch[],
  message: ChatMessage,
  content: unknown,
  contentIndex: number,
): BubbleContentRendererMatch | undefined {
  // Sort by priority ascending (lower wins), then return first match.
  const ordered = [...renderers].sort(
    (a, b) => (a.priority ?? BubbleRendererMatchPriority.NORMAL) - (b.priority ?? BubbleRendererMatchPriority.NORMAL),
  );
  for (const candidate of ordered) {
    if (tryMatch(candidate, message, content, contentIndex)) return candidate;
  }
  return undefined;
}

/** Registered renderer: reads `message` from resolved props. */
export function AiBubbleRenderer(props: RendererComponentProps<AiBubbleSchema>): RendererRenderOutput {
  const resolved = props.props;
  const message = resolved.message as ChatMessage | undefined;
  if (!message) {
    return (
      <article className={cn('nop-ai-bubble', props.meta.className)} data-slot="ai-bubble" data-cid={props.meta.cid || undefined} data-testid={props.meta.testid || undefined}>
        <div data-slot="ai-bubble-content" />
      </article>
    );
  }
  return (
    <AiBubbleView
      message={message}
      placement={resolved.placement ?? 'auto'}
      shape={resolved.shape ?? 'rounded'}
      showAvatar={resolved.showAvatar === true}
      showTimestamp={resolved.showTimestamp === true}
      avatar={isValidElement(resolved.avatar) ? resolved.avatar : undefined}
      branches={Array.isArray(resolved.branches) ? (resolved.branches as unknown as AiBranch[]) : undefined}
      activeBranchId={typeof resolved.activeBranchId === 'string' ? resolved.activeBranchId : undefined}
      onBranchChange={
        props.events?.onBranchChange
          ? (branchId: string) => {
              // C8.1 P1 (bug 83 family convention): the second dispatch arg
              // carries `{ event, evaluationBindings, scope }` so action-args
              // templates can read `${branchId}`.
              const payload = { type: 'ai:branch-change', branchId };
              void props.events.onBranchChange?.(payload, buildDispatchCtx(payload, props.node.scope as ScopeRef | undefined));
            }
          : undefined
      }
      onApproval={
        props.events?.onApproval
          ? (action: 'approve' | 'reject') => {
              // P2-4 (2026-08-10 multi-audit): standalone bubble path HITL
              // dispatch (in an ai-chat subtree the context-wired callback is
              // used instead). Payload mirrors the ai-tool-call renderer.
              const payload = { type: 'ai:tool-call-approval', action };
              void props.events.onApproval?.(payload, buildDispatchCtx(payload, props.node.scope as ScopeRef | undefined));
            }
          : undefined
      }
      toolRenderers={
        Array.isArray(resolved.toolRenderers)
          ? (resolved.toolRenderers as unknown as BubbleToolRendererMatch[])
          : undefined
      }
      className={props.meta.className}
      testid={props.meta.testid}
      cid={props.meta.cid}
    />
  );
}
