import { createContext, useContext } from 'react';
import type { ChatMessageContentPart } from '../engine/types.js';
import type { BubbleToolRendererMatch } from '../renderers/ai-bubble/types.js';
import type { ChatMessage, MessageEngine, RequestProcessingState, RequestState } from '../engine/types.js';
import type { AiBranch } from '../schemas.js';

/**
 * D4 (plan 2026-08-24-2317-1, Decision D-handle): the per-chat sender draft
 * external channel. Sender typing goes through `setLocal` (write-through —
 * updates the stored value WITHOUT notifying subscribers, preventing
 * feedback loops); external writes (`component:setSenderDraft`) go through
 * `apply(text, mode)` which computes on the CURRENT value (including
 * user-typed text) and then notifies:
 *
 * - `append` (default): empty base writes `text` directly (no newline);
 *   non-empty base appends `\n` + `text` (user text preserved). A repeat of
 *   the same write whose result is still the current draft is skipped
 *   (dedupe).
 * - `replace`: overwrites the whole draft.
 */
export interface AiSenderDraftStore {
  get(): string;
  setLocal(text: string): void;
  apply(text: string, mode?: 'append' | 'replace'): void;
  subscribe(listener: () => void): () => void;
}

export function createAiSenderDraftStore(): AiSenderDraftStore {
  let value = '';
  let lastApply: { text: string; result: string } | undefined;
  const listeners = new Set<() => void>();
  function notify() {
    for (const listener of listeners) listener();
  }
  return {
    get() {
      return value;
    },
    setLocal(text) {
      value = text;
    },
    apply(text, mode = 'append') {
      if (mode === 'replace') {
        value = text;
        lastApply = { text, result: text };
        notify();
        return;
      }
      // Dedupe: the same write landing on an unchanged draft is a repeat
      // click — skip it instead of appending a duplicate.
      if (lastApply && lastApply.text === text && value === lastApply.result) {
        return;
      }
      value = value === '' ? text : `${value}\n${text}`;
      lastApply = { text, result: value };
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export interface AiChatContextValue {
  engine: MessageEngine;
  messages: ChatMessage[];
  /**
   * bug 166 (plan 472 V2): streaming accumulation fingerprint of `messages`.
   * Changes per content/reasoning/tool-args chunk during a stream and stays
   * stable otherwise — consumers may key effects on it; the memo dep that
   * invalidates the context value per chunk is the same signal. Optional:
   * test fixtures that hand-build a context value omit it.
   */
  streamSignature?: string;
  requestState: RequestState;
  processingState?: RequestProcessingState;
  isProcessing: boolean;
  sendMessage: (content: string | ChatMessageContentPart[]) => Promise<void>;
  abortRequest: () => Promise<void>;
  /**
   * D4: the per-chat sender draft channel (created by `ai-chat`). External
   * writes (e.g. `component:setSenderDraft`) go through `apply`; the sender
   * merges notifications into its local draft state. Optional so standalone
   * consumers (no `ai-chat` wrapper) stay backward compatible.
   */
  senderDraft?: AiSenderDraftStore;
  /**
   * A-16 message branches: host-managed branch set + active id, projected from
   * the `ai-chat` schema. Each `ai-bubble` whose message id is a branch point
   * renders a prev/next picker. `onBranchChange` is the host hook to load the
   * selected branch's messages.
   */
  branches?: AiBranch[];
  activeBranchId?: string;
  onBranchChange?: (branchId: string) => void;
  /**
   * P2-4 (2026-08-10 multi-audit): HITL approval dispatch for the bubble path.
   * `ai-chat` threads its schema `onApproval` event through the context so a
   * pending tool-call card rendered inside a bubble (via the message-level
   * tools renderer) can approve/reject. Omitted → the `hitl-no-handler` guard
   * disables the buttons (unchanged standalone behavior).
   */
  onApproval?: (action: 'approve' | 'reject') => void;
  /**
   * A-6 per-tool card registry (M2-WI2 closure re-audit B1): projected from the
   * `ai-chat` schema so bubbles rendered inside a chat resolve host tool cards
   * on the block path. Omitted → the generic fallback card.
   */
  toolRenderers?: BubbleToolRendererMatch[];
  /**
   * M2-WI4: normalized engine `lastError` projection (`{ message, code? }`).
   * `undefined` while no error is outstanding (the engine clears `lastError`
   * at the start of each turn, so consumers re-render the turn-error status
   * row away on the next turn). Additive optional — standalone consumers that
   * hand-build a context value omit it.
   */
  lastError?: AiChatTurnError;
  /**
   * V12e 族1 (G5-R4-视角3-01): the chat-level `meta.disabled` gate. `ai-chat`
   * projects it here so every interaction surface inside the chat — including
   * the user-message edit affordance, which is NOT the embedded sender — can
   * gate its write channel. Standalone bubbles (no `ai-chat` wrapper) keep
   * their own disabled contract (undefined → not gated).
   */
  chatDisabled?: boolean;
}

export interface AiChatTurnError {
  message: string;
  code?: string;
}

/**
 * M2-WI4: normalize the engine's `lastError` (unknown — Error / string /
 * object) into the `{ message, code? }` shape the turn-error status row
 * consumes. `undefined`/null → no error. Known HTTP-ish `code` fields (or an
 * Error `code` property) are surfaced when they are strings.
 */
export function normalizeAiChatTurnError(lastError: unknown): AiChatTurnError | undefined {
  if (lastError == null) return undefined;
  if (lastError instanceof Error) {
    const code = typeof (lastError as Error & { code?: unknown }).code === 'string' ? (lastError as Error & { code: string }).code : undefined;
    return code ? { message: lastError.message, code } : { message: lastError.message };
  }
  if (typeof lastError === 'string') {
    return lastError.length > 0 ? { message: lastError } : undefined;
  }
  if (typeof lastError === 'object') {
    const record = lastError as { message?: unknown; code?: unknown; status?: unknown };
    const message =
      typeof record.message === 'string' && record.message.length > 0
        ? record.message
        : typeof record.status === 'string' || typeof record.status === 'number'
          ? String(record.status)
          : undefined;
    if (!message) return undefined;
    const code = typeof record.code === 'string' ? record.code : undefined;
    return code ? { message, code } : { message };
  }
  return { message: String(lastError) };
}

const AiChatContext = createContext<AiChatContextValue | null>(null);

export function AiChatProvider(props: { value: AiChatContextValue; children: React.ReactNode }) {
  return <AiChatContext value={props.value}>{props.children}</AiChatContext>;
}

/**
 * Read the `ai-chat` engine context. Returns `null` outside an `ai-chat`
 * (so `ai-bubble` can render standalone in non-conversation scenarios,
 * design.md §10.2).
 */
export function useAiChatContext(): AiChatContextValue | null {
  return useContext(AiChatContext);
}
