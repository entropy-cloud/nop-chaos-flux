import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RendererComponentProps, RendererRenderOutput } from '@nop-chaos/flux-core';
import type { BubbleToolRendererMatch } from './ai-bubble/types.js';
import { cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { buildDispatchCtx } from './dispatch-ctx.js';
import {
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useHostScope,
  useNamespaceRegistration,
} from '@nop-chaos/flux-react';
import { AiChatProvider, createAiSenderDraftStore, normalizeAiChatTurnError } from '../adapters/ai-chat-context.js';
import { useMessage } from '../adapters/use-message.js';
import { createToolPlugin } from '../engine/plugins/tool-plugin.js';
import { createAiActionProvider } from '../adapters/ai-action-provider.js';
import { createAiComponentHandle } from '../adapters/ai-component-handle.js';
import type { AiConversationController } from '../adapters/ai-conversation-controller.js';
import type { AiConnector, ChatMessage, MessageEngine, RequestState, ToolExecutor } from '../engine/types.js';
import type { AiToolSchema } from '../engine/types.js';
import type { AiBranch, AiSenderExtensionProps } from '../schemas.js';
import { AiMessageListView } from './ai-message-list.js';
import { AiSenderView } from './ai-sender.js';
import { AiChatQuestionCardSlot } from './ai-question-card-slot.js';
import type { AiChatSchema } from '../schemas.js';

/**
 * Duck-type guard: a value is a usable `MessageEngine` when it exposes the
 * `useSyncExternalStore` contract (`subscribe` + `getState`) plus the engine
 * mutation surface (`sendMessage`). Used to validate the host-injected
 * `engine` prop (Failure Path `engine-prop-not-engine`).
 */
function isMessageEngine(value: unknown): value is MessageEngine {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as MessageEngine).subscribe === 'function' &&
    typeof (value as MessageEngine).getState === 'function' &&
    typeof (value as MessageEngine).sendMessage === 'function'
  );
}

/**
 * Decision-A (design.md §3): the host scope projection and event handoffs MUST
 * hand descendants/host independent copies — never the live `engine.messages`
 * reference (mutating a projected array would otherwise pollute the engine's
 * internal state). `structuredClone` is the primary path (deep, faithful to the
 * "host 必须 copy" rule); the shallow fallback covers runtimes without it.
 *
 * P2-5 (2026-08-10 multi-audit): `structuredClone` can also THROW a
 * `DataCloneError` when a host wrote an uncloneable value (function / symbol /
 * DOM node) into `metadata` / `data-*` parts — previously that crashed every
 * boundary render with no degradation. The try/catch below treats a throwing
 * clone exactly like a missing `structuredClone`: degrade to the shallow copy
 * (the boundary no longer crashes; engine self-produced content — always
 * cloneable — keeps the deep-copy path unchanged).
 */
function cloneMessages(messages: ChatMessage[]): ChatMessage[] {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(messages);
    } catch {
      // DataCloneError — fall through to the shallow copy.
    }
  }
  return messages.map((m) => ({ ...m }));
}

function cloneMessage(message: ChatMessage): ChatMessage {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(message);
    } catch {
      // DataCloneError — fall through to the shallow copy.
    }
  }
  return { ...message };
}

/** Terminal `requestState` values — a terminal arrival triggers a projection
 * rebuild (P1-6, 2026-08-10 multi-audit) even without an isProcessing flip. */
function isRequestStateTerminal(state: RequestState): boolean {
  return state === 'completed' || state === 'aborted' || state === 'error';
}

/**
 * FIND-06 (2026-08-11 multi-audit, plan 2026-08-11-0008-1): element-identity
 * fingerprint of the message set tail — last-message id + finishReason +
 * tool_calls length. Catches EQUAL-LENGTH IN-PLACE element replacements that
 * the coarse ref/length signals cannot see (abort-mid-executor
 * strip-keeps-text swaps the trailing assistant element with a stripped copy
 * at the same index: same array ref, same length, tool_calls gone). Kept
 * cheap (O(1), no deep traversal); evaluated only in the idle guard so the
 * streaming no-clone discipline is preserved.
 */
function messageSetFingerprint(messages: ChatMessage[]): string {
  const last = messages[messages.length - 1];
  if (!last) return '';
  return `${last.id}|${last.metadata?.finishReason ?? ''}|${last.tool_calls?.length ?? 0}`;
}

/**
 * bug 166 (plan 472 V2): per-chunk invalidation signal for the AI-31 context
 * memo. The engine keeps the `messages` array reference stable while streaming
 * (no-clone discipline), so array-identity deps freeze the context for the
 * whole stream and context consumers bail out until stream end. This
 * fingerprint grows with the three streaming-accumulation surfaces — content,
 * reasoning_content, and tool_call arguments — so each accumulation chunk
 * flips it while idle re-renders (same array, same last message) leave it
 * unchanged. Metadata/finishReason-only chunks intentionally do not flip it:
 * the terminal deps (requestState/isProcessing) already drive that render
 * switch.
 */
function streamFingerprint(messages: ChatMessage[]): string {
  const last = messages[messages.length - 1];
  if (!last) return '';
  const contentLength =
    typeof last.content === 'string'
      ? last.content.length
      : last.content.reduce((sum, part) => sum + (part.type === 'text' ? part.text.length : 0), 0);
  const reasoningLength = last.reasoning_content?.length ?? 0;
  const toolArgsLength = (last.tool_calls ?? []).reduce(
    (sum, call) => sum + call.function.arguments.length,
    0,
  );
  return `${last.id}|${contentLength}|${reasoningLength}|${toolArgsLength}`;
}


/**
 * ai-chat (Layout, P0/P1): the conversation panel root.
 *
 * Creates the message engine from the resolved `connector` expression, wraps
 * its subtree in `AiChatProvider` so child renderers (message-list / sender)
 * share one engine, and renders the header / beforeMessages / messages /
 * afterMessages / sender / footer slots. Marker `nop-ai-chat`; Layout — no
 * hardcoded spacing (schema className drives layout).
 *
 * External engine injection (design.md §11.2/§11.5): when the resolved `engine`
 * prop is a `MessageEngine` (e.g. `useConversation.activeEngine`), `ai-chat`
 * binds it instead of self-creating one — unifying ai-chat with conversation
 * managers / persistence. Failure Paths: `engine-prop-not-engine` (non-engine
 * value → warn + self-built fallback) and `engine-null-switch` (null during a
 * conversation switch → render emptyState).
 *
 * P1 (Layer B): registers the `ai` ActionScope namespace (8 actions, see
 * `createAiActionProvider`) when the host provides an ActionScope, and
 * projects engine state (`isProcessing`, `messages`, `activeConversationId`)
 * into a host scope so descendants can read it reactively. Capability check:
 * when no ActionScope is provided the registration is silently skipped
 * (Failure Path `ai-action-no-scope`).
 */
const DEFAULT_CHAT_PLUGINS = [createToolPlugin()];

export function AiChatRenderer(props: RendererComponentProps<AiChatSchema>): RendererRenderOutput {
  const resolved = props.props;
  const connector = resolved.connector as AiConnector | undefined;
  const systemPrompt = typeof resolved.systemPrompt === 'string' ? resolved.systemPrompt : undefined;
  const initialMessages = Array.isArray(resolved.initialMessages)
    ? (resolved.initialMessages as unknown as ChatMessage[])
    : undefined;
  const conversationController = (resolved.conversationController as
    | AiConversationController
    | undefined) ?? null;

  // P2 agentic tool loop: forward host-injected tools / executor / round cap
  // (schema expressions resolve to host objects via xui:imports).
  const tools = Array.isArray(resolved.tools) ? (resolved.tools as unknown as AiToolSchema[]) : undefined;
  const toolExecutor = (typeof resolved.toolExecutor === 'function'
    ? (resolved.toolExecutor as ToolExecutor)
    : undefined);
  const maxToolRounds = typeof resolved.maxToolRounds === 'number' ? resolved.maxToolRounds : undefined;

  // ---- External engine injection (design.md §11.2/§11.5) ----
  // When the host binds an external `MessageEngine` (e.g.
  // `useConversation.activeEngine`) via the `engine` prop, `ai-chat` binds it
  // instead of self-creating one — unifying ai-chat with conversation managers
  // / persistence so the same engine (and its stored messages) backs the chat.
  const rawEngine = resolved.engine;
  const externalEngine = isMessageEngine(rawEngine) ? rawEngine : undefined;
  if (rawEngine !== undefined && rawEngine !== null && !externalEngine) {
    // Failure Path `engine-prop-not-engine`: host injected a non-MessageEngine
    // value. Degrade to the self-built path (same level as connector-missing)
    // + console warn, never crash.
    if (typeof console !== 'undefined') {
      console.warn(
        '[ai-chat] `engine` prop resolved to a non-MessageEngine value; falling back to a self-built engine.',
      );
    }
  }
  // Failure Path `engine-null-switch`: the host explicitly injected `null`
  // (e.g. `useConversation.activeEngine` is null during a conversation switch).
  // Hooks still run unconditionally below (rules-of-hooks); we render the
  // emptyState instead of the message list after the hooks resolve.
  const engineNullSwitch = rawEngine === null;

  const view = useMessage({

    engine: externalEngine,
    connector: connector ?? null,
    plugins: DEFAULT_CHAT_PLUGINS,
    systemPrompt,
    initialMessages,
    tools,
    toolExecutor,
    maxToolRounds,
  });
  const { messages, requestState, processingState, isProcessing, sendMessage, abortRequest, engine, snapshot } = view;

  // AI-12/AI-31 (latest-ref): the runtime builds a fresh `props.events`
  // object every render. Read it through a ref so callbacks/effects that need
  // the latest events can keep stable identities (subscribe effect deps
  // `[engine]` only; context-value useMemo not invalidated every render).
  const eventsRef = useRef(props.events);
  useEffect(() => {
    eventsRef.current = props.events;
  });
  // C8.1 P1: node scope via a ref (C7 pull-refresh pattern) so the event
  // dispatch ctx can carry the live scope without destabilizing hook deps.
  const nodeScopeRef = useRef(props.node.scope);
  useEffect(() => {
    nodeScopeRef.current = props.node.scope;
  });

  // ---- Layer B: ActionScope namespace `ai` registration ----
  const actionScope = useCurrentActionScope();
  // R1-F5 (2026-08-11 open-audit): the `ai` ActionScope namespace is NOT
  // instance-isolated — `registerNamespace` replaces an existing provider, so
  // two ai-chat on one page silently route `ai:*` to the LATER-mounted instance
  // and the FIRST-unmounted one unregisters the whole namespace. P2 guard: warn
  // once BEFORE registering when another provider already owns `ai` (layout
  // effects run in declaration order, so this check sees the pre-registration
  // state). Registration/unregistration semantics are unchanged; full
  // per-instance isolation is a structural flux-runtime change (adjudicated
  // out of scope — see design.md §14.2 + engine.md note section).
  useLayoutEffect(() => {
    if (!actionScope) return;
    if (actionScope.listNamespaces().includes('ai')) {
      if (typeof console !== 'undefined') {
        console.warn(
          '[ai-chat] ActionScope namespace "ai" is already registered by another instance; ' +
            '`ai:*` actions now route to the LATER-mounted ai-chat (design.md §14.2). ' +
            'For multi-chat pages use per-instance ActionScopes, the ComponentHandle path ' +
            '(cid-isolated), or wait for the full per-instance isolation solution.',
        );
      }
    }
  }, [actionScope]);
  // AI-31: stabilize the provider so `useNamespaceRegistration` does not
  // re-subscribe on every streaming chunk (it depends on the engine + the
  // conversation controller; both are host-stable references). The renderer
  // rebuilds `props.events` every render, but the provider closes over the
  // engine directly (not events), so its identity is stable across chunks.
  // P2-8 (2026-08-10 multi-audit): during the engineNullSwitch window the
  // provider binds to an explicit NULL engine — `ai:*` engine actions return
  // an explicit rejection instead of writing ghost messages into the hidden
  // self-built engine (whose state evaporates when the external engine B
  // arrives). Conversation actions stay functional (controller-bound).
  const boundEngine = engineNullSwitch ? null : engine;
  const actionProvider = createAiActionProvider({ engine: boundEngine, conversationController });
  // `useNamespaceRegistration` performs the capability check internally
  // (`actionScope` undefined → no-op). Returns the unregister fn on cleanup.
  useNamespaceRegistration(actionScope, 'ai', actionProvider);

  // ---- Layer C: ComponentHandle registration (design.md §11.1/§14.3) ----
  // Register an imperative handle so schema actions like
  // `{ action:'component:sendMessage', componentId, args:{ text } }` can drive
  // this chat from sibling components. Dispatch is via the live
  // `ComponentCapabilities.invoke(method, payload, ctx)` model (NOT flat
  // methods). Capability check: when no `componentRegistry` is provided the
  // registration is silently skipped (Failure Path `component-handle-no-registry`).
  const componentRegistry = useCurrentComponentRegistry();
  const componentIdResolved = (resolved.componentId as string | undefined) || props.meta.testid || props.id;
  const componentNameResolved = (resolved.componentName as string | undefined) ?? 'ai-chat';
  // D4 (plan 2026-08-24-2317-1): per-chat sender draft external store backing
  // `component:setSenderDraft`. The store object reference is stable for the
  // renderer lifetime (created once), so the handle closure and the context
  // value below are not invalidated by draft writes (AI-31 discipline: the
  // context value must not rebuild per keystroke / per external write).
  // P2-5 adjudication (plan 2026-08-25-0440-1): KEEP-WITH-REASON — the store
  // identity feeds the componentHandle register-effect deps and the
  // Provider-bound context value consumed by ai-sender; React Compiler only
  // covers the playground vite build (workspace-alias src), while the package
  // dist build (plain tsc) and vitest run uncompiled, so removing this memo
  // would recreate the store per render there and lose draft text.
  const senderDraftStore = createAiSenderDraftStore();
  // AI-31: stabilize the handle so the register effect deps
  // `[componentRegistry, props.meta.cid, componentHandle]` do not change every
  // render → register/unregister only fires when the engine or id changes.
  // P2-8: same null-engine binding as the action provider above — the handle
  // stays resolvable during the switch window but dispatch rejects explicitly.
  const componentHandle = createAiComponentHandle({
        engine: boundEngine,
        id: componentIdResolved,
        name: componentNameResolved,
        senderDraft: senderDraftStore,
      });
  useEffect(() => {
    if (!componentRegistry) return;
    return componentRegistry.register(componentHandle, { cid: props.meta.cid });
  }, [componentRegistry, props.meta.cid, componentHandle]);

  // ---- Host scope projection: `$ai`-equivalent reactive state for descendants ----
  // Projected under scopeLabel 'ai' so descendants read via `useScopeSelector`
  // (e.g. `${isProcessing}`). The literal `${$ai.xxx}` schema-expression
  // form additionally requires the host to alias this scope via `xui:imports`
  // (renderer publishes the data; host configures the alias). Region renders
  // are explicitly given this scope so schema fragments inside header /
  // beforeMessages / afterMessages / footer / emptyState see the projection.
  const activeConversationId = (resolved.activeConversationId as string | null | undefined) ?? null;
  // A-16: host-managed branch set + active id, projected into context so each
  // bubble can render a prev/next picker for branch-point messages.
  const branches = Array.isArray(resolved.branches) ? (resolved.branches as unknown as AiBranch[]) : undefined;
  const toolRenderers = Array.isArray(resolved.toolRenderers)
    ? (resolved.toolRenderers as unknown as BubbleToolRendererMatch[])
    : undefined;
  const activeBranchId = typeof resolved.activeBranchId === 'string' ? resolved.activeBranchId : undefined;
  // AI-31: stable identity for the context value. Reads the latest handler via
  // eventsRef so the callback (and thus the context value) is not rebuilt every
  // render. No-ops when the host never wires `onBranchChange`; consumers invoke
  // it via optional chaining so an always-defined stable no-op is equivalent.
  const onBranchChange = (branchId: string) => {
    const payload = { type: 'ai:branch-change', branchId };
    void eventsRef.current.onBranchChange?.(payload, buildDispatchCtx(payload, nodeScopeRef.current));
  };
  // P2-4 (2026-08-10 multi-audit): HITL approval for the bubble path — the
  // message-level tools renderer (and host-registered tool cards) dispatch
  // through this context callback. Mirrors the onBranchChange pattern
  // (stable identity, latest events via eventsRef).
  const onApproval = (action: 'approve' | 'reject') => {
    const payload = { type: 'ai:tool-call-approval', action };
    void eventsRef.current.onApproval?.(payload, buildDispatchCtx(payload, nodeScopeRef.current));
  };
  // Decision-A (AI-02): project a SNAPSHOT of the engine messages, not the
  // live internal array. Descendants that read `${messages}` (via
  // `useScopeSelector`) receive an independent copy, so a host/descendant that
  // mutates the projected array cannot pollute the engine's domain state.
  //
  // P1#2 — clone frequency is gated to TURN BOUNDARIES. The snapshot is rebuilt
  // only when a turn ends, detected as the `isProcessing` true→false flip (the
  // engine always pairs this with a terminal `requestState`). During streaming
  // the projection holds the previous turn-boundary snapshot (a point-in-time
  // copy, not a live feed), avoiding a per-chunk `structuredClone` whose cost
  // grows with conversation length; hosts needing the current full set call
  // `component:getMessages`. The actual message list still renders from the
  // live `messages` via `AiChatProvider` (this projection only feeds the
  // header / beforeMessages / afterMessages / footer / emptyState regions).
  //
  //   P1-6 (2026-08-10 multi-audit): the turn-boundary flip alone leaves
  //   message-replacement surfaces stale — engine swap (double idle), `clear()`
  //   and `setMessages` rehydration all replace `messages` without any
  //   isProcessing flip, so `${messages}` regions would show the previous
  //   conversation indefinitely. The rebuild triggers are now:
  //     1. `isProcessing` flip (turn boundary — existing behavior);
  //     2. `requestState` entering a terminal state (completed/aborted/error);
  //     3. the engine's `messages` ARRAY REFERENCE changing (engine swap /
  //        `clear`/`setMessages` replace the array inside the mutate recipe) —
  //        evaluated UNCONDITIONALLY, so a swap onto a background-streaming
  //        session rebuilds immediately (FIND-06 blind spot B);
  //     4. while idle, the messages array LENGTH changing — the engine mutates
  //        in place (state-adapter `recipe(this.state)`), so an aborted-turn
  //        residue drop (`commitOrDropResidue` splice) keeps the same array
  //        ref; without the length signal the P2-14 vacuous-ghost captured at
  //        the abort boundary flip would persist in the projection;
  //     5. while idle, the message-set element-identity FINGERPRINT changing
  //        (last-message id + finishReason + tool_calls length) — an
  //        equal-length in-place element swap (`cleanDanglingAssistantAt`
  //        strip-keeps-text / partial-pair filter after abort-mid-executor)
  //        keeps ref AND length but removes `tool_calls`; without the
  //        fingerprint the pre-strip ghost survives until the next turn
  //        boundary (FIND-06 blind spot A).
  //   The streaming discipline is preserved: chunks do not clone — during
  //   streaming the array ref is stable (only elements/content mutate in
  //   place) and the fingerprint/length checks are idle-gated. The
  //   `snapSourceRef`/`snapLength`/`snapFingerprint` bookkeeping always
  //   converges to the LIVE message-set identity on every render (accepted
  //   without cloning), so the guard never re-fires mid-stream; a clone
  //   happens only when the set identity changed (or at a boundary / terminal
  //   arrival).
  //
  //   Implemented via the React "adjusting state during render" pattern (not a
  //   ref), so it satisfies `react-hooks/refs`. It converges: after the update
  //   all tracked signals equal their previous values, so the guard is false on
  //   the next render.
  const [projection, setProjection] = useState<{
    prevIsProcessing: boolean;
    prevRequestState: RequestState;
    snapSourceRef: ChatMessage[];
    snapLength: number;
    snapFingerprint: string;
    snap: ChatMessage[];
  }>(() => ({
    prevIsProcessing: isProcessing,
    prevRequestState: requestState,
    snapSourceRef: messages,
    snapLength: messages.length,
    snapFingerprint: messageSetFingerprint(messages),
    snap: cloneMessages(messages),
  }));
  if (
    projection.prevIsProcessing !== isProcessing ||
    projection.prevRequestState !== requestState ||
    projection.snapSourceRef !== messages ||
    projection.snapLength !== messages.length ||
    projection.snapFingerprint !== messageSetFingerprint(messages)
  ) {
    const crossedBoundary = projection.prevIsProcessing && !isProcessing;
    const terminalCrossed = isRequestStateTerminal(requestState) && !isRequestStateTerminal(projection.prevRequestState);
    // FIND-06 blind spot B: engine-identity swap (array reference change) is
    // unconditional — a swap onto a background-streaming session (idle→
    // processing) must rebuild immediately instead of waiting for the
    // `!isProcessing` idle gate or a processing→idle flip.
    const engineIdentitySwap = projection.snapSourceRef !== messages;
    const idleMessageReplacement =
      !isProcessing &&
      (projection.snapLength !== messages.length ||
        projection.snapFingerprint !== messageSetFingerprint(messages));
    const shouldClone = crossedBoundary || terminalCrossed || engineIdentitySwap || idleMessageReplacement;
    setProjection({
      prevIsProcessing: isProcessing,
      prevRequestState: requestState,
      snapSourceRef: messages,
      snapLength: messages.length,
      snapFingerprint: messageSetFingerprint(messages),
      snap: shouldClone ? cloneMessages(messages) : projection.snap,
    });
  }
  const projectedMessages = projection.snap;
  // AI-31: stabilize the projected scope data so `useHostScope` does not
  // `scope.replace` on every streaming chunk. The snapshot is already gated
  // to turn boundaries (above), so `projectedMessages` identity only changes
  // across turn boundaries; bundle it with `isProcessing` and
  // `activeConversationId` (both host-stable primitives) into a memoized bag.
  const hostScopeData = ({
      isProcessing,
      messages: projectedMessages,
      activeConversationId,
      // M2-WI4: host-content parameter for the questionCard region (NOT
      // engine-driven) — templates inside the region read `${requestKey}`.
      requestKey: resolved.requestKey,
    });
  const hostScope = useHostScope(hostScopeData, props.path, 'ai');

  // AI-12 (subscribe stability): the `requestState` subscription below depends
  // only on `[engine]`. It reads the latest events through `eventsRef` (declared
  // above) so it is not re-subscribed on every render's fresh events object — a
  // mid-transition re-subscribe could otherwise drop a `processing→completed`
  // transition (Failure Path `subscribe-transition-not-dropped`).

  // Fire schema events on turn transitions via a subscribe callback. The
  // previous state is tracked in a closure local (no ref read during render,
  // keeping this React-Compiler friendly).
  useEffect(() => {
    let prev: RequestState = engine.getState().requestState;
    const unsubscribe = engine.subscribe('requestState', (state) => {
      const current = state.requestState;
      if (prev === 'processing' && current !== 'processing') {
        const events = eventsRef.current;
        if (current === 'completed' && events.onResponseComplete) {
          const latest = engine.getState().messages;
          const last = latest[latest.length - 1];
          // AI-09: hand off a snapshot so a host that mutates the delivered
          // message (e.g. on a later regenerate) cannot write back into the
          // engine's internal message object.
          const payload = { message: last ? cloneMessage(last) : last };
          void events.onResponseComplete(payload, buildDispatchCtx(payload, nodeScopeRef.current));
        } else if (current === 'error' && events.onError) {
          // AI-19/F1.5: surface the engine's real error cause (written to
          // `state.lastError` by the engine-half, Plan {1} Phase 4) instead of
          // a placeholder. Non-Error causes are wrapped with `{ cause }`.
          const cause = state.lastError;
          const error =
            cause instanceof Error ? cause : new Error(String(cause ?? 'AI request failed'), { cause: cause });
          const payload = { error };
          void events.onError(payload, buildDispatchCtx(payload, nodeScopeRef.current));
        } else if (current === 'aborted' && events.onAbort) {
          const payload = {};
          void events.onAbort(payload, buildDispatchCtx(payload, nodeScopeRef.current));
        }
      }
      prev = current;
    });
    return unsubscribe;
  }, [engine]);

  // P1 (C8.1): fire `onConversationChange({ conversationId })` when the resolved
  // `activeConversationId` prop changes (host-driven conversation switch via
  // page data / sidebar selection). Silent on initial mount; fires on every
  // transition, including a clear to `null` (conversation deselection). Reads
  // the latest handler through `eventsRef` so the effect deps stay minimal.
  const normalizedConversationId = activeConversationId ?? null;
  const prevConversationRef = useRef(normalizedConversationId);
  useEffect(() => {
    const prev = prevConversationRef.current;
    prevConversationRef.current = normalizedConversationId;
    if (prev !== normalizedConversationId) {
      const payload = { conversationId: normalizedConversationId };
      void eventsRef.current.onConversationChange?.(payload, buildDispatchCtx(payload, nodeScopeRef.current));
    }
  }, [normalizedConversationId]);

  const headerNode = props.regions.header ? (props.regions.header.render({ scope: hostScope }) as React.ReactNode) : null;
  const beforeNode = props.regions.beforeMessages ? (props.regions.beforeMessages.render({ scope: hostScope }) as React.ReactNode) : null;
  const afterNode = props.regions.afterMessages ? (props.regions.afterMessages.render({ scope: hostScope }) as React.ReactNode) : null;
  const footerNode = props.regions.footer ? (props.regions.footer.render({ scope: hostScope }) as React.ReactNode) : null;
  const emptyNode = props.regions.emptyState ? (props.regions.emptyState.render({ scope: hostScope }) as React.ReactNode) : undefined;
  // M2-WI4 (design.md §6): questionCard region render. Activation contract:
  // present AND non-null ⇒ REPLACE the sender; absent or null ⇒ fall back to
  // AiSenderView (a host rendering empty must never strip the composer).
  const questionNode = props.regions.questionCard ? (props.regions.questionCard.render({ scope: hostScope }) as React.ReactNode) : null;

  // AI-31 (context value stability): the AiChatProvider value crosses a
  // Provider boundary, so React Compiler cannot memoize the inline object
  // literal for context consumers. Stabilize the reference with useMemo so
  // context consumers do not re-render on each parent render. (Documented
  // exception to the "prefer plain derivation" guidance: solves a concrete
  // re-render problem across the Provider boundary.) Declared before the early
  // returns so the hook order is unconditional (rules-of-hooks).
  // bug 166 (plan 472 V2): the memo dep is the ENGINE SNAPSHOT IDENTITY — a
  // useSyncExternalStore-produced value the compiler treats as reactive — not
  // the fingerprint itself. Computing the fingerprint during render would be
  // frozen by React Compiler's pure-input memoization (same stable `messages`
  // reference → skipped recompute), which is exactly the bug-166 freeze it is
  // meant to break. Inside the callback it re-runs per chunk and AI-31's
  // between-chunks stability guarantee is unchanged.
  const chatContextValue = ({ engine, messages, streamSignature: streamFingerprint(messages), requestState, processingState, isProcessing, sendMessage, abortRequest, senderDraft: senderDraftStore, branches, activeBranchId, onBranchChange, onApproval, toolRenderers, chatDisabled: props.meta.disabled === true, lastError: normalizeAiChatTurnError(snapshot.lastError) });

  // engine-null-switch: the host injected `null` (activeEngine is null during
  // a conversation switch / before the first selection). Render the emptyState
  // (or a default prompt) instead of the message list; recover automatically
  // once a new engine arrives (Failure Path `engine-null-switch`). Checked
  // before connector-missing: a null engine is a deliberate "switching" signal,
  // not a misconfiguration.
  if (engineNullSwitch) {
    return (
      <section
        className={cn('nop-ai-chat', props.meta.className)}
        data-slot="ai-chat-root"
        data-state="empty"
        data-cid={props.meta.cid || undefined}
        data-testid={props.meta.testid || undefined}
      >
        {emptyNode ? (
          <div data-slot="ai-chat-empty">{emptyNode}</div>
        ) : (
          <div data-slot="ai-chat-empty">
            {t('flux.ai.selectConversation')}
          </div>
        )}
      </section>
    );
  }

  // connector-missing: fatal only when no engine backs the chat. An external
  // engine (e.g. useConversation.activeEngine) already owns its connector, so
  // requiring one here would false-positive on persistence / conversation
  // demos (Failure Path `connector-missing`).
  if (!externalEngine && !connector) {
    return (
      <section
        className={cn('nop-ai-chat', props.meta.className)}
        data-slot="ai-chat-root"
        data-state="error"
        data-cid={props.meta.cid || undefined}
        data-testid={props.meta.testid || undefined}
      >
        <div data-slot="ai-chat-error">
          {t('flux.ai.connectorMissing')}
        </div>
      </section>
    );
  }

  return (
    <AiChatProvider value={chatContextValue}>
      <section
        className={cn('nop-ai-chat', props.meta.className)}
        data-slot="ai-chat-root"
        data-state={requestState}
        data-cid={props.meta.cid || undefined}
        data-testid={props.meta.testid || undefined}
      >
        {headerNode ? <header data-slot="ai-chat-header">{headerNode}</header> : null}
        {beforeNode ? <div data-slot="ai-chat-before">{beforeNode}</div> : null}
        <AiMessageListView
          emptyNode={emptyNode}
          showTimestamp={resolved.showTimestamp === true}
          showAvatar={resolved.showAvatar === true}
        />
        {afterNode ? <div data-slot="ai-chat-after">{afterNode}</div> : null}
        {questionNode != null && questionNode !== false ? (
          // M2-WI4 (design.md §6): activation contract lives in the slot —
          // non-null region render ⇒ replaces the sender; null/empty ⇒ the
          // built-in AiSenderView fallback.
          <AiChatQuestionCardSlot
            key={
              resolved.requestKey === undefined || resolved.requestKey === null
                ? '__none__'
                : String(resolved.requestKey)
            }
            node={questionNode}
            fallback={
              <AiSenderView
                placeholder={resolved.placeholder}
                submitType={resolved.submitType}
                maxLength={resolved.maxLength}
                showWordLimit={resolved.showWordLimit}
                disabled={props.meta.disabled === true}
                extensionComponent={
                  (resolved.senderExtensions as React.ComponentType<AiSenderExtensionProps> | undefined | null) ?? null
                }
              />
            }
          />
        ) : (
          <AiSenderView
            placeholder={resolved.placeholder}
            submitType={resolved.submitType}
            maxLength={resolved.maxLength}
            showWordLimit={resolved.showWordLimit}
            disabled={props.meta.disabled === true}
            extensionComponent={
              (resolved.senderExtensions as React.ComponentType<AiSenderExtensionProps> | undefined | null) ?? null
            }
          />
        )}
        {footerNode ? <footer data-slot="ai-chat-footer">{footerNode}</footer> : null}
      </section>
    </AiChatProvider>
  );
}
