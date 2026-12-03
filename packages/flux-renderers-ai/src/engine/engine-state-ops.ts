import type {
  AiConnector,
  ChatMessage,
  ChatMessageEditingState,
  MessageEnginePlugin,
  MessageStateAdapter,
} from './types.js';

/**
 * Basic engine state operations (connector / plugin registry / message list
 * mutations / editing flags / hard reset). Extracted from `create-engine.ts`;
 * they share only the state adapter and the plugin registry, no turn
 * lifecycle, so they form a cohesive standalone unit.
 */
export function createEngineStateOps(
  adapter: MessageStateAdapter,
  plugins: MessageEnginePlugin[],
) {
  function setConnector(connector: AiConnector): void {
    // Idempotent: skip when the same connector reference is re-assigned (avoids
    // a spurious notify when the host effect re-runs on mount).
    if (adapter.getConnector() === connector) {
      return;
    }
    adapter.mutate('full', (draft) => {
      draft.connector = connector;
    });
  }

  function registerPlugin(plugin: MessageEnginePlugin): () => void {
    plugins.push(plugin);
    return () => {
      const idx = plugins.indexOf(plugin);
      if (idx >= 0) plugins.splice(idx, 1);
    };
  }

  function getMessages(): ChatMessage[] {
    // Return a per-message shallow-isolated copy (O-2): top-level fields are
    // isolated from the engine's internal state, but nested objects
    // (metadata / tool_calls / state) still share refs — and DURING
    // streaming the engine DOES mutate them in place: `applyChunk` →
    // `combineDeltaData` merges the in-flight assistant in place, and after
    // the first per-chunk `commitAssistant` the draft is rebound to the live
    // state element (open P2-6). Benign at per-chunk commit granularity, but
    // snapshot readers must not hold a nested reference across turns. Only
    // invoked at turn boundaries (onResponseComplete / saveMessages), so
    // O(n) per turn is acceptable.
    return adapter.getState().messages.map((m) => ({ ...m }));
  }

  function setMessages(messages: ChatMessage[]): void {
    // Reject replacement while a turn is in-flight: callers should `abort()`
    // first (mirrors `clear`'s guard). Avoids racing the streaming accumulator.
    if (adapter.getState().isProcessing) {
      return;
    }
    adapter.mutate('full', (draft) => {
      draft.messages = messages.map((m) => ({ ...m }));
      draft.requestState = 'idle';
      draft.isProcessing = false;
      draft.processingState = undefined;
    });
  }

  function setMessageEditing(
    messageId: string,
    editing: ChatMessageEditingState | null,
  ): void {
    // Renderer-driven editing state (design.md §11.5). Shallow-copy the
    // message + its state so the snapshot returned by `getMessages()` (which
    // shares nested state refs) cannot be written through. No-op when the
    // messageId is unknown (Failure Path `edit-unknown-message`).
    adapter.mutate('messages', (draft) => {
      const idx = draft.messages.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      const current = draft.messages[idx];
      // Rebind the array ref — ai-chat keys its context on the array identity.
      draft.messages = draft.messages.slice();
      draft.messages[idx] = {
        ...current,
        state: { ...current.state, editing: editing ?? undefined },
      };
    });
  }

  function clear(): void {
    // Reject clear while a turn is in-flight: callers should `abort()` first.
    // This matches the design (`ai:clear` is a hard reset; clearing mid-stream
    // would race the streaming accumulator).
    if (adapter.getState().isProcessing) {
      return;
    }
    adapter.mutate('full', (draft) => {
      draft.messages = [];
      draft.requestState = 'idle';
      draft.isProcessing = false;
      draft.processingState = undefined;
    });
  }

  return {
    setConnector,
    registerPlugin,
    getMessages,
    setMessages,
    setMessageEditing,
    clear,
  };
}
