import {
  WELCOME_ALIGN_LITERALS,
  PROMPTS_LAYOUT_LITERALS,
  PROMPTS_SIZE_LITERALS,
  FEEDBACK_ACTION_LITERALS,
} from './shared-contracts.js';
import { booleanContract } from '../ai-renderer-definitions-aux.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { AiConversationsRenderer } from '../renderers/ai-conversations.js';
import { AiWelcomeRenderer } from '../renderers/ai-welcome.js';
import { AiPromptsRenderer } from '../renderers/ai-prompts.js';
import { AiFeedbackRenderer } from '../renderers/ai-feedback.js';
import type {
  AiConversationsSchema,
  AiWelcomeSchema,
  AiPromptsSchema,
  AiFeedbackSchema,
} from '../schemas.js';

export const p1RendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'ai-conversations',
      displayName: 'AI Conversations',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-conversations' },
      slots: {
        conversations: {
          key: 'conversations',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        activeId: {
          key: 'activeId',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showRenameControls: {
          key: 'showRenameControls',
          kind: 'prop',
          ...booleanContract('Show Rename Controls'),
        },
        onItemClick: {
          key: 'onItemClick',
          kind: 'event',
        },
        onItemRename: {
          key: 'onItemRename',
          kind: 'event',
        },
        onItemDelete: {
          key: 'onItemDelete',
          kind: 'event',
        },
        onCreate: {
          key: 'onCreate',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiConversationsSchema>, Slot>,
    },
    AiConversationsRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-welcome',
      displayName: 'AI Welcome',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-welcome' },
      slots: {
        description: {
          key: 'description',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        icon: {
          key: 'icon',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        iconLucide: {
          key: 'iconLucide',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        align: {
          key: 'align',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: WELCOME_ALIGN_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Align',
            editorType: 'select',
            defaultValue: 'center',
          },
        },
        footer: {
          key: 'footer',
          kind: 'region',
          regionKey: 'footer',
          valueFallback: true,
        },
      } satisfies Record<SlotKey<AiWelcomeSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
    },
    AiWelcomeRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-prompts',
      displayName: 'AI Prompts',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-prompts' },
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        layout: {
          key: 'layout',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: PROMPTS_LAYOUT_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Layout',
            editorType: 'select',
            defaultValue: 'vertical',
          },
        },
        size: {
          key: 'size',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: PROMPTS_SIZE_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Size',
            editorType: 'select',
            defaultValue: 'md',
          },
        },
        onSelect: {
          key: 'onSelect',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiPromptsSchema>, Slot>,
    },
    AiPromptsRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-feedback',
      displayName: 'AI Feedback',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-feedback' },
      slots: {
        message: {
          key: 'message',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        actions: {
          key: 'actions',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'union',
              anyOf: FEEDBACK_ACTION_LITERALS.map((v) => ({ kind: 'literal', value: v })),
            },
          },
          authoring: {
            displayName: 'Actions',
            editorType: 'multi-select',
            defaultValue: ['copy', 'refresh'],
            description: 'Defaults to [copy, refresh]; the full selectable set is copy, refresh, like, dislike, sources.',
          },
        },
        onAction: {
          key: 'onAction',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiFeedbackSchema>, Slot>,
    },
    AiFeedbackRenderer,
  ),
];
