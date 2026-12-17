import type { ChatMessage, ChatMessageContentPart, ChatToolCallUIState } from './types.js';

/**
 * M2-WI2 block projection (design.md §1, 边界校准). A settled `ChatMessage`
 * carries no arrival history — `combineDeltaData` aggregates all deltas into a
 * single content string — so the recoverable block order is the HONEST
 * contract:
 *
 *   [reasoning?] → [text] → [tool-call×N]
 *
 * `data-*` content parts (engine/types.ts `ChatMessageContentPart`) are the
 * ONLY true interleaving seam: when content is the array form, they are
 * emitted inline by array order, splitting the text parts into contiguous
 * text segments. String-content text→tool→text interleaving is NOT
 * recoverable and is explicitly out of contract (arrival-order interleaving
 * needs streaming block vocabulary or host snapshot correction — Deferred,
 * plan flux-ai-m2-wi2 "Deferred But Adjudicated").
 *
 * Visibility is append-only within the projection: a text segment becomes
 * visible at its first non-whitespace character and is never retracted
 * (leading-whitespace trimming cannot remove an earlier visible block). Pure
 * function: no side effects, no storage, same input → same output.
 */

/**
 * One projected block of an assistant message. `text`/`reasoning` blocks carry
 * the block text (with `streaming` set only while `message.loading` is true);
 * `tool-call` blocks carry the call identity (resolved by the renderer against
 * `message.tool_calls` + tool state); `data` blocks carry the raw `data-*`
 * part for the host extension seam.
 */
export type AssistantBlock =
  | { kind: 'text'; text: string; streaming?: boolean }
  | { kind: 'reasoning'; text: string; streaming?: boolean }
  | { kind: 'tool-call'; callId: string }
  | { kind: 'data'; part: ChatMessageContentPart };

/** Stable key for a tool call — `id` when named, else the index fallback the tool plugin renders against. */
export function toolCallKey(call: { id?: string; index: number }): string {
  return call.id ?? `idx-${call.index}`;
}

function isTextPart(part: ChatMessageContentPart): part is { type: 'text'; text: string } {
  return part.type === 'text';
}

function isDataPart(part: ChatMessageContentPart): boolean {
  return typeof part.type === 'string' && part.type.startsWith('data-');
}

/**
 * Project a settled message into ordered assistant blocks.
 *
 * @param message the message to project (read-only; never mutated)
 * @param toolStates optional override for the per-call UI-state map (defaults
 *   to `message.state?.toolCall`). Consulted ONLY for the append-only tool
 *   visibility rule below — never for ordering.
 *
 * Tool visibility (append-only, DSH parity): while the message is still
 * `loading`, a tool-call block is emitted only for calls whose key already has
 * a state entry (the tool plugin creates it at the first NAMED delta —
 * design.md §3 preparing semantics); once settled (`loading !== true`) every
 * `message.tool_calls` entry is emitted.
 *
 * NOTE (M2-WI2 closure audit M1): the ai-bubble renderer gates the projection
 * on `!isLoading`, so the `loading === true` branch is currently reached only
 * by direct callers/tests — it is future-proofing for a streaming block
 * vocabulary rather than a live render path. Do not describe it as an active
 * streaming behavior. `blocks.test.ts` pins the rule at the pure-function
 * level; `ai-bubble-block-projection.test.tsx` pins which renderer path a
 * `loading:true` message takes.
 */
export function projectAssistantBlocks(
  message: ChatMessage,
  toolStates?: Record<string, ChatToolCallUIState>,
): AssistantBlock[] {
  const blocks: AssistantBlock[] = [];
  const streaming = message.loading === true;

  const reasoning = message.reasoning_content;
  if (typeof reasoning === 'string' && reasoning.length > 0) {
    blocks.push(streaming ? { kind: 'reasoning', text: reasoning, streaming: true } : { kind: 'reasoning', text: reasoning });
  }

  const content = message.content;
  if (typeof content === 'string') {
    pushText(blocks, content, streaming);
  } else if (Array.isArray(content)) {
    // Array form: data-* parts inline by array order (the only true
    // interleaving seam); contiguous text parts group into text segments.
    let segment = '';
    for (const part of content) {
      if (isTextPart(part)) {
        segment += part.text;
        continue;
      }
      pushText(blocks, segment, streaming);
      segment = '';
      if (isDataPart(part)) {
        blocks.push({ kind: 'data', part });
      }
    }
    pushText(blocks, segment, streaming);
  }

  const states = toolStates ?? message.state?.toolCall;
  const calls = message.tool_calls;
  if (Array.isArray(calls)) {
    for (const call of calls) {
      const key = toolCallKey(call);
      // Append-only visibility: during loading only a call the tool plugin
      // has already registered (named delta) is visible; settled shows all.
      if (streaming && (!states || !states[key])) continue;
      blocks.push({ kind: 'tool-call', callId: key });
    }
  }

  return blocks;
}

function pushText(blocks: AssistantBlock[], text: string, streaming: boolean): void {
  // First-non-whitespace-visible: whitespace-only text renders no block, and
  // once visible (non-whitespace present) the block never retracts.
  if (text.trim().length === 0) return;
  blocks.push(streaming ? { kind: 'text', text, streaming: true } : { kind: 'text', text });
}
