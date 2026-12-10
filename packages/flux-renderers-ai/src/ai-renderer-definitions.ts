import type { RendererDefinition } from '@nop-chaos/flux-core';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type {
  AiChatSchema,
  AiMessageListSchema,
  AiBubbleSchema,
  AiSenderSchema,
  AiConversationsSchema,
  AiWelcomeSchema,
  AiPromptsSchema,
  AiFeedbackSchema,
  AiToolCallSchema,
  AiAttachmentsSchema,
} from './schemas.js';
import type {
  AiCitationsSchema,
  AiVoiceInputSchema,
  AiTokenUsageSchema,
  AiSuggestionsSchema,
} from './schemas.js';
import { aiAuxRendererBindings } from './ai-renderer-definitions-aux.js';
import { p0RendererBindings } from './definitions/p0-renderer-bindings.js';
import { p1RendererBindings } from './definitions/p1-renderer-bindings.js';
import { registryRendererBindings } from './definitions/registry-renderer-bindings.js';

/**
 * AI renderer definitions. P0: ai-chat / ai-message-list / ai-bubble /
 * ai-sender. P1: ai-conversations / ai-welcome / ai-prompts / ai-feedback.
 * Fields follow the standard `prop / region / value-or-region / event` kinds
 * (no new RendererDefinition fields, design.md §18.1 #9).
 *
 * Plan 462 (2026-08-23): every union / literal / boolean prop below is
 * registered as a `propContracts` entry so the schema compiler catches
 * typos at compile time (e.g. `mode: "imag"` → `invalid-property-value`
 * listing the 3 valid modes). The contracts mirror the TypeScript
 * union declarations in `schemas.ts` 1:1; new fields added to
 * `schemas.ts` must also be added here.
 */

export const aiRendererBindings: RendererBinding[] = [
  ...p0RendererBindings,
  ...p1RendererBindings,
  ...registryRendererBindings,
  ...aiAuxRendererBindings,
];

export const aiRendererDefinitions: RendererDefinition[] = aiRendererBindings.map(
  (binding) => binding.definition,
);

export type AiRendererSchema =
  | AiChatSchema
  | AiMessageListSchema
  | AiBubbleSchema
  | AiSenderSchema
  | AiConversationsSchema
  | AiWelcomeSchema
  | AiPromptsSchema
  | AiFeedbackSchema
  | AiToolCallSchema
  | AiAttachmentsSchema
  | AiCitationsSchema
  | AiVoiceInputSchema
  | AiTokenUsageSchema
  | AiSuggestionsSchema;
