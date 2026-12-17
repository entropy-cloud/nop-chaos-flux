import type {
  AiToolSchema,
  ChatMessage,
  ChatToolCall,
  MessageEnginePlugin,
} from '../types.js';

/**
 * toolPlugin — observes streamed `tool_calls` on the assistant message and
 * projects per-call UI state onto `message.state.toolCall[id]` (status /
 * result). The FIRST NAMED delta creates the entry as `preparing` (M2-WI1,
 * design.md §3 DSH parity — unnamed leading deltas are skipped); the engine's
 * tool-execution loop (`executeToolCalls`) flips `preparing→running` at entry
 * and overwrites it with `success`/`failed` based on the host executor
 * outcome. This plugin no longer unconditionally marks calls `success` on
 * `onAfterRequest`.
 *
 * P1-7 (2026-08-10 multi-audit): the plugin never writes `open` — the expand
 * state stays undefined-absent so the renderer's local expand state
 * (`state?.open !== undefined ? state.open : internalOpen`) is never
 * short-circuited by a write-once-false field.
 *
 * `onBeforeRequest` aggregates host-provided `tools` schemas onto
 * `request.tools` so the model is told what it may call (engine.md §8.3).
 *
 * Framework-agnostic: no `react`/DOM references.
 *
 * Options:
 *  - `tools`: static tool schemas to forward on every request.
 */
export interface CreateToolPluginOptions {
  tools?: AiToolSchema[];
}

export function createToolPlugin(options: CreateToolPluginOptions = {}): MessageEnginePlugin {
  const hostTools = options.tools;
  return {
    name: 'tool',
    onBeforeRequest(ctx) {
      resolveTools(ctx, hostTools);
    },
    onCompletionChunk(_ctx, _chunk, assistantMessage: ChatMessage) {
      const calls = assistantMessage.tool_calls;
      if (!calls || calls.length === 0) return;
      if (!assistantMessage.state) assistantMessage.state = {};
      const toolCallState = assistantMessage.state.toolCall ?? {};
      for (const call of calls) {
        // M2-WI1 (design.md §3 DSH parity): only a NAMED delta creates the
        // call entry — an unnamed leading delta (args streaming before
        // id/name arrive) is skipped entirely. The first named delta lands as
        // 'preparing' (args still streaming); `executeToolCalls` flips it to
        // 'running' when execution starts.
        if (!call.function.name) continue;
        const key = resolveToolCallKey(call);
        if (!toolCallState[key]) {
          toolCallState[key] = { status: 'preparing' };
        }
      }
      assistantMessage.state.toolCall = toolCallState;
    },
    onAfterRequest(_ctx, assistantMessage: ChatMessage) {
      // Status is now driven by the engine's `executeToolCalls` (success /
      // failed). If no executor ran (e.g. tool_calls finish without an
      // executor, or this message had no tool_calls), leave status as-is so
      // streaming-time `running` is preserved only when truly pending.
      const calls = assistantMessage.tool_calls;
      if (!calls || calls.length === 0) return;
      if (!assistantMessage.state) assistantMessage.state = {};
      const toolCallState = assistantMessage.state.toolCall ?? {};
      for (const call of calls) {
        // Same NAMED-only rule as streaming (M2-WI1): an unnamed call never
        // becomes a UI-state entry. Only ensure the entry exists; do not
        // override engine-written status.
        if (!call.function.name) continue;
        const key = resolveToolCallKey(call);
        if (!toolCallState[key]) {
          toolCallState[key] = { status: 'running' };
        }
      }
      assistantMessage.state.toolCall = toolCallState;
    },
  };
}

/**
 * Aggregate host-provided tool schemas onto `request.tools`. Merges any
 * tools already present on the request (e.g. extra params) with the plugin's
 * static list, de-duplicating by function name (request value wins).
 */
function resolveTools(
  ctx: Parameters<NonNullable<MessageEnginePlugin['onBeforeRequest']>>[0],
  hostTools: AiToolSchema[] | undefined,
): void {
  if (!hostTools || hostTools.length === 0) return;
  const existing = (ctx.request.tools ?? []) as AiToolSchema[];
  const byName = new Map<string, AiToolSchema>();
  for (const t of hostTools) byName.set(t.function.name, t);
  for (const t of existing) byName.set(t.function.name, t);
  ctx.request.tools = Array.from(byName.values());
}

function resolveToolCallKey(call: ChatToolCall): string {
  return call.id ?? `idx-${call.index}`;
}
