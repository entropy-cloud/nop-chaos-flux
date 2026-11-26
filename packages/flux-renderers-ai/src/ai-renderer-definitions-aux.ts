import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { AiCitationsRenderer } from './renderers/ai-citations.js';
import { AiVoiceInputRenderer } from './renderers/ai-voice-input.js';
import { AiTokenUsageRenderer } from './renderers/ai-token-usage.js';
import { AiSuggestionsRenderer } from './renderers/ai-suggestions.js';
import type {
  AiCitationsSchema,
  AiVoiceInputSchema,
  AiTokenUsageSchema,
  AiSuggestionsSchema,
} from './schemas.js';

export const ATTACHMENTS_MODE_LITERALS = ['image', 'card', 'auto'] as const;
const CITATIONS_MODE_LITERALS = ['inline', 'list'] as const;
const SUGGESTIONS_OVERFLOW_LITERALS = ['expand', 'scroll', 'popover'] as const;

export const booleanContract = (displayName: string) => ({
  displayName,
  shape: { kind: 'boolean' as const },
  editorType: 'switch',
});

export const aiAuxRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-citations',
      displayName: 'AI Citations',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-citations' },
      slots: {
        message: {
          key: 'message',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sources: {
          key: 'sources',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        mode: {
          key: 'mode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: CITATIONS_MODE_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Mode',
            editorType: 'select',
            defaultValue: 'inline',
          },
        },
        onSourceClick: {
          key: 'onSourceClick',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiCitationsSchema>, Slot>,
    },
    AiCitationsRenderer,
  ),
  bindComponent(
    {
      type: 'ai-voice-input',
      displayName: 'AI Voice Input',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-voice-input' },
      slots: {
        lang: {
          key: 'lang',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        continuous: {
          key: 'continuous',
          kind: 'prop',
          ...booleanContract('Continuous'),
        },
        interimResults: {
          key: 'interimResults',
          kind: 'prop',
          ...booleanContract('Interim Results'),
        },
        onResult: {
          key: 'onResult',
          kind: 'event',
        },
        onError: {
          key: 'onError',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiVoiceInputSchema>, Slot>,
    },
    AiVoiceInputRenderer,
  ),
  bindComponent(
    {
      type: 'ai-token-usage',
      displayName: 'AI Token Usage',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-token-usage' },
      slots: {
        message: {
          key: 'message',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        usage: {
          key: 'usage',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        contextLimit: {
          key: 'contextLimit',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showCost: {
          key: 'showCost',
          kind: 'prop',
          ...booleanContract('Show Cost'),
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiTokenUsageSchema>, Slot>,
    },
    AiTokenUsageRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-suggestions',
      displayName: 'AI Suggestions',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-suggestions' },
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        overflowMode: {
          key: 'overflowMode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: SUGGESTIONS_OVERFLOW_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Overflow Mode',
            editorType: 'select',
            defaultValue: 'expand',
          },
        },
        maxVisible: {
          key: 'maxVisible',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onSelect: {
          key: 'onSelect',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiSuggestionsSchema>, Slot>,
    },
    AiSuggestionsRenderer,
  ),
];
