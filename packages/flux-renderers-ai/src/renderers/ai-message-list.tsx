import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown } from 'lucide-react';
import type { RendererComponentProps, RendererRenderOutput } from '@nop-chaos/flux-core';
import { Button, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { useAiChatContext } from '../adapters/ai-chat-context.js';
import { useAutoScroll } from '../adapters/use-auto-scroll.js';
import { measureMessageTextLength } from './message-text.js';
import { useEngineContentTick } from '../adapters/use-engine-view.js';
import type { ChatMessage } from '../engine/types.js';
import { AiBubbleView } from './ai-bubble/index.js';
import { ListErrorBanner } from './ai-bubble/renderers/error.js';
import { MaxTokensRow, TurnErrorRow } from './ai-status-rows.js';
import type { AiMessageListSchema } from '../schemas.js';

export interface AiMessageListViewProps {
  autoScroll?: boolean;
  className?: string;
  emptyNode?: React.ReactNode;
  testid?: string;
  cid?: number;
  /** A-4: forward to every bubble so `metadata.createdAt` renders as a time footer. */
  showTimestamp?: boolean;
  /** D3: forward to every bubble so the role-dispatched lucide avatar renders. */
  showAvatar?: boolean;
  /**
   * P2-4 (2026-08-10 multi-audit): HITL approval for the bubble path —
   * forwarded from the ai-chat context to every bubble so a pending tool-call
   * card can approve/reject.
   */
  onApproval?: (action: 'approve' | 'reject') => void;
}

/** A-8: message count above which windowed virtual rendering kicks in. */
const VIRTUAL_SCROLL_THRESHOLD = 200;

/**
 * R1-F1 (2026-08-11): tool-loop-max termination note. Rendered when the LAST
 * assistant message carries `metadata.toolLoopMaxReached` — the engine wrote
 * the marker onto the assistant that triggered the loop-limit break (NOT the
 * `role:'tool'` tail). Non-error state, no action bar: the paired tool cards
 * above keep their committed terminal status and stay user-visible.
 */
function LoopLimitNote(): React.ReactElement {
  return (
    <div
      data-slot="ai-message-list-loop-limit"
      className="flex items-center gap-2 px-1 pb-1 text-xs text-muted-foreground"
      role="status"
    >
      {t('flux.ai.toolLoopMaxReached')}
    </div>
  );
}

/**
 * G5-R2-视角3-01 (plan 485 Phase 2): aborted turns get a user-visible terminal
 * state — previously the request silently dropped back to idle visuals with no
 * indication that generation was stopped. Token-driven muted styling, same
 * family as LoopLimitNote.
 */
function AbortedNote(): React.ReactElement {
  return (
    <div
      data-slot="ai-message-list-aborted"
      className="flex items-center gap-2 px-1 pb-1 text-xs text-muted-foreground"
      role="status"
    >
      {t('flux.ai.requestAborted')}
    </div>
  );
}

/** Internal message-list view — reads engine + messages from ai-chat context. */
export function AiMessageListView(props: AiMessageListViewProps): React.ReactElement | null {
  const ctx = useAiChatContext();
  const messages = ctx?.messages ?? [];
  const autoScrollEnabled = props.autoScroll !== false;
  const inError = ctx?.requestState === 'error';
  // G5-R2-视角3-01: aborted is a distinct terminal state with its own note.
  const inAborted = ctx?.requestState === 'aborted';
  // bug 166 (plan 472 V2): display-level streaming window = engine processing
  // && the bubble is the last message && it is the assistant reply being
  // accumulated. Drives bubble `data-streaming` + the markdown cursor through
  // the whole accumulation window (message.loading clears at the first chunk).
  const inStreamingTurn = ctx?.isProcessing === true;
  // bug 166 (plan 472 V2): the tick is READ in render output (the streaming
  // bubble's streamSignature prop), which keeps it in the React Compiler memo
  // cache keys — the list re-renders per chunk under compiled builds.
  const streamTick = useEngineContentTick(ctx?.engine ?? undefined);
  const cid = props.cid;

  const lastMessage = messages[messages.length - 1];
  // R1-F1: the loop-max marker is consumed at message-list level — the marker
  // carrier is the LAST ASSISTANT (the engine skips the trailing role:'tool'
  // messages executeToolCalls appended, and so does the consumer), and it
  // drives the termination note.
  let carrierIdx = messages.length - 1;
  while (carrierIdx >= 0 && messages[carrierIdx].role === 'tool') {
    carrierIdx -= 1;
  }
  const markerCarrier = carrierIdx >= 0 ? messages[carrierIdx] : undefined;
  const loopLimitReached =
    markerCarrier?.role === 'assistant' && markerCarrier.metadata?.toolLoopMaxReached === true;
  // M2-WI3 (design.md §2 呈现半): mutual exclusion with the bubble-level
  // stopped badge. The engine stamps `finishReason='stopped'` on a retained
  // partial; the bubble then renders its own badge, so the list note (still
  // `flux.ai.requestAborted`) is only the FALLBACK for aborted turns whose
  // residue was dropped (zero-chunk → no assistant tail to carry the badge).
  const stoppedOnBubble =
    lastMessage?.role === 'assistant' && lastMessage.metadata?.finishReason === 'stopped';
  const showAbortedNote = inAborted && !stoppedOnBubble;
  // FIND-03 (A-5): a failed turn whose assistant residue was dropped (invariant
  // ⑩ — zero-chunk / auth / pre-first-byte / onBeforeRequest failures) leaves
  // the user message as the tail; the bubble-level error renderer (bound to a
  // trailing assistant) can never fire, so the list-level error banner takes
  // over as the A-5 error carrier.
  const showListErrorBanner =
    inError && messages.length > 0 && lastMessage?.role !== 'assistant';
  // M2-WI4 (design.md §4): compact turn-error status row — driven by the
  // normalized `ctx.lastError` projection (engine clears it at the start of
  // the next turn, so the row clears). Suppressed where the list banner is
  // already the error carrier (zero-residue failed turn) to avoid duplicates.
  const turnError = inError ? ctx?.lastError : undefined;
  const showTurnErrorRow = turnError != null && !showListErrorBanner;
  // M2-WI4 (design.md §4): max-tokens row — OpenAI-compatible 'length'
  // finishReason on the last assistant (provider caveat lives on the row).
  const maxTokensReached =
    lastMessage?.role === 'assistant' && lastMessage.metadata?.finishReason === 'length';
  const trigger = `${messages.length}:${lastMessage ? measureMessageTextLength(lastMessage) : 0}:${loopLimitReached ? 1 : 0}`;
  const { containerRef, onScroll, scrollToBottom, pinned } = useAutoScroll(autoScrollEnabled ? trigger : null);

  const enableVirtual = messages.length > VIRTUAL_SCROLL_THRESHOLD;
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns non-memoizable functions; React Compiler auto-skips this component
  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => 120,
    overscan: 6,
    enabled: enableVirtual,
  });

  // WA-ai-004: the virtual and non-virtual branches previously hand-duplicated
  // the whole bubble props bag (the last-assistant predicate inline ×8, and one
  // prop addition already had to be made twice for stream signals) — both
  // branches render through this one local function now.
  const renderBubble = (message: ChatMessage, index: number) => (
    <AiBubbleView
      key={message.id}
      message={message}
      isError={inError && index === messages.length - 1 && message.role === 'assistant'}
      streaming={inStreamingTurn && index === messages.length - 1 && message.role === 'assistant'}
      streamSignature={
        inStreamingTurn && index === messages.length - 1 && message.role === 'assistant'
          ? `tick:${streamTick}`
          : undefined
      }
      actionsEngine={index === messages.length - 1 && message.role === 'assistant' ? ctx?.engine : undefined}
      showTimestamp={props.showTimestamp}
      showAvatar={props.showAvatar}
      branches={ctx?.branches}
      activeBranchId={ctx?.activeBranchId}
      onBranchChange={ctx?.onBranchChange}
      onApproval={ctx?.onApproval}
      toolRenderers={ctx?.toolRenderers}
    />
  );

  if (messages.length === 0) {
    return (
      <div
        className={cn('nop-ai-message-list', props.className)}
        data-slot="ai-message-list"
        data-empty=""
        data-cid={cid || undefined}
        data-testid={props.testid || undefined}
        role="log"
        aria-live="polite"
        aria-busy={ctx?.isProcessing ? 'true' : undefined}
      >
        {props.emptyNode ?? null}
      </div>
    );
  }

  // Plan 472 V2: relative wrapper hosts the scroll-to-bottom affordance
  // (absolutely positioned over the scrollport); the scroll container itself
  // keeps the ai-message-list contract slot.
  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-slot="ai-message-list-wrap">
    <div
      ref={containerRef}
      className={cn('nop-ai-message-list', props.className)}
      data-slot="ai-message-list"
      data-virtual={enableVirtual ? '' : undefined}
      data-cid={cid || undefined}
      data-testid={props.testid || undefined}
      role="log"
      aria-live="polite"
      aria-busy={ctx?.isProcessing ? 'true' : undefined}
      onScroll={onScroll}
    >
      {enableVirtual ? (
        <>
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
            {virtualizer.getVirtualItems().map((vi) => {
              const message = messages[vi.index];
              return (
                <div
                  key={message.id}
                  data-index={vi.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${vi.start}px)`,
                  }}
                >
                  {renderBubble(message, vi.index)}
                </div>
              );
            })}
          </div>
          {loopLimitReached ? <LoopLimitNote /> : null}
          {showAbortedNote ? <AbortedNote /> : null}
          {showTurnErrorRow && turnError ? <TurnErrorRow error={turnError} /> : null}
          {maxTokensReached ? <MaxTokensRow /> : null}
          {showListErrorBanner ? <ListErrorBanner messages={messages} engine={ctx?.engine} /> : null}
        </>
      ) : (
        <>
          {messages.map((message, idx) => renderBubble(message, idx))}
          {loopLimitReached ? <LoopLimitNote /> : null}
          {showAbortedNote ? <AbortedNote /> : null}
          {showTurnErrorRow && turnError ? <TurnErrorRow error={turnError} /> : null}
          {maxTokensReached ? <MaxTokensRow /> : null}
          {showListErrorBanner ? <ListErrorBanner messages={messages} engine={ctx?.engine} /> : null}
        </>
      )}
    </div>
      {!pinned ? (
        <Button
          variant="outline"
          size="icon"
          data-slot="ai-scroll-to-bottom"
          aria-label={t('flux.ai.scrollToBottom')}
          onClick={scrollToBottom}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

/** Registered renderer: reads config from props, delegates to the list view. */
export function AiMessageListRenderer(props: RendererComponentProps<AiMessageListSchema>): RendererRenderOutput {
  const resolved = props.props;
  const emptyNode = props.regions.emptyRegion ? (props.regions.emptyRegion.render() as React.ReactNode) : undefined;

  return (
    <AiMessageListView
      autoScroll={resolved.autoScroll}
      className={props.meta.className}
      emptyNode={emptyNode}
      testid={props.meta.testid}
      cid={props.meta.cid}
      showTimestamp={resolved.showTimestamp === true}
      showAvatar={resolved.showAvatar === true}
    />
  );
}
