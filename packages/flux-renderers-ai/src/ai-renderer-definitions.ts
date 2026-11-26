import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { AiChatRenderer } from './renderers/ai-chat.js';
import { AiMessageListRenderer } from './renderers/ai-message-list.js';
import { AiBubbleRenderer } from './renderers/ai-bubble/index.js';
import { AiSenderRenderer } from './renderers/ai-sender.js';
import { AiConversationsRenderer } from './renderers/ai-conversations.js';
import { AiWelcomeRenderer } from './renderers/ai-welcome.js';
import { AiPromptsRenderer } from './renderers/ai-prompts.js';
import { AiFeedbackRenderer } from './renderers/ai-feedback.js';
import { AiToolCallRenderer } from './renderers/ai-tool-call.js';
import { AiAttachmentsRenderer } from './renderers/ai-attachments.js';
import { bindComponent } from '@nop-chaos/flux-react';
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
import {
  ATTACHMENTS_MODE_LITERALS,
  booleanContract,
  aiAuxRendererBindings,
} from './ai-renderer-definitions-aux.js';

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

const SUBMIT_TYPE_LITERALS = ['enter', 'ctrlEnter', 'shiftEnter'] as const;
const BUBBLE_PLACEMENT_LITERALS = ['start', 'end', 'auto'] as const;
const BUBBLE_SHAPE_LITERALS = ['corner', 'rounded', 'none'] as const;
const WELCOME_ALIGN_LITERALS = ['left', 'center', 'right'] as const;
const PROMPTS_LAYOUT_LITERALS = ['vertical', 'horizontal', 'wrap'] as const;
const PROMPTS_SIZE_LITERALS = ['sm', 'md', 'lg'] as const;
const FEEDBACK_ACTION_LITERALS = ['copy', 'refresh', 'like', 'dislike', 'sources'] as const;

const submitTypeContract = {
  displayName: 'Submit Type',
  shape: {
    kind: 'union' as const,
    anyOf: SUBMIT_TYPE_LITERALS.map((v) => ({ kind: 'literal' as const, value: v })),
  },
  editorType: 'select',
  defaultValue: 'enter',
};

export const aiRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'ai-chat',
      displayName: 'AI Chat',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-chat' },
      // P1-MA9.2-001: capability declarations NOT added for ai-chat — the handle
      // uses invoke-based model (createAiComponentHandle), not flat method
      // registration. Adding standard componentCapabilityContracts caused a
      // component-handle.test.tsx regression (invoke model incompatible with
      // flat contract validation). Declarations for ai-chat need a dedicated
      // invoke-model contract pattern (R3.x/MV follow-up).
      slots: {
        connector: {
          key: 'connector',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        systemPrompt: {
          key: 'systemPrompt',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        submitType: {
          key: 'submitType',
          kind: 'prop',
          ...submitTypeContract,
        },
        maxLength: {
          key: 'maxLength',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showWordLimit: {
          key: 'showWordLimit',
          kind: 'prop',
          ...booleanContract('Show Word Limit'),
        },
        showTimestamp: {
          key: 'showTimestamp',
          kind: 'prop',
          ...booleanContract('Show Timestamp'),
        },
        showAvatar: {
          key: 'showAvatar',
          kind: 'prop',
          ...booleanContract('Show Avatar'),
        },
        initialMessages: {
          key: 'initialMessages',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        senderExtensions: {
          key: 'senderExtensions',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        conversationController: {
          key: 'conversationController',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        activeConversationId: {
          key: 'activeConversationId',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        engine: {
          key: 'engine',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        tools: {
          key: 'tools',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        toolExecutor: {
          key: 'toolExecutor',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        maxToolRounds: {
          key: 'maxToolRounds',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        componentId: {
          key: 'componentId',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        componentName: {
          key: 'componentName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        header: {
          key: 'header',
          kind: 'region',
          regionKey: 'header',
        },
        beforeMessages: {
          key: 'beforeMessages',
          kind: 'region',
          regionKey: 'beforeMessages',
          valueFallback: true,
        },
        afterMessages: {
          key: 'afterMessages',
          kind: 'region',
          regionKey: 'afterMessages',
          valueFallback: true,
        },
        emptyState: {
          key: 'emptyState',
          kind: 'region',
          regionKey: 'emptyState',
          valueFallback: true,
        },
        footer: {
          key: 'footer',
          kind: 'region',
          regionKey: 'footer',
          valueFallback: true,
        },
        onResponseComplete: {
          key: 'onResponseComplete',
          kind: 'event',
        },
        onError: {
          key: 'onError',
          kind: 'event',
        },
        onAbort: {
          key: 'onAbort',
          kind: 'event',
        },
        onConversationChange: {
          key: 'onConversationChange',
          kind: 'event',
        },
        branches: {
          key: 'branches',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        activeBranchId: {
          key: 'activeBranchId',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onBranchChange: {
          key: 'onBranchChange',
          kind: 'event',
        },
        onApproval: {
          key: 'onApproval',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiChatSchema>, Slot>,
    },
    AiChatRenderer,
  ),
  bindComponent(
    {
      type: 'ai-message-list',
      displayName: 'AI Message List',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-message-list' },
      slots: {
        autoScroll: {
          key: 'autoScroll',
          kind: 'prop',
          ...booleanContract('Auto Scroll'),
        },
        showTimestamp: {
          key: 'showTimestamp',
          kind: 'prop',
          ...booleanContract('Show Timestamp'),
        },
        showAvatar: {
          key: 'showAvatar',
          kind: 'prop',
          ...booleanContract('Show Avatar'),
        },
        emptyRegion: {
          key: 'emptyRegion',
          kind: 'region',
          regionKey: 'emptyRegion',
          valueFallback: true,
        },
      } satisfies Record<SlotKey<AiMessageListSchema>, Slot>,
    },
    AiMessageListRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-bubble',
      displayName: 'AI Bubble',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-bubble' },
      slots: {
        message: {
          key: 'message',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placement: {
          key: 'placement',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: BUBBLE_PLACEMENT_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Placement',
            editorType: 'select',
            defaultValue: 'auto',
          },
        },
        shape: {
          key: 'shape',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: BUBBLE_SHAPE_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Shape',
            editorType: 'select',
            defaultValue: 'corner',
          },
        },
        showAvatar: {
          key: 'showAvatar',
          kind: 'prop',
          ...booleanContract('Show Avatar'),
        },
        showTimestamp: {
          key: 'showTimestamp',
          kind: 'prop',
          ...booleanContract('Show Timestamp'),
        },
        avatar: {
          key: 'avatar',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        branches: {
          key: 'branches',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        activeBranchId: {
          key: 'activeBranchId',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onBranchChange: {
          key: 'onBranchChange',
          kind: 'event',
        },
        onApproval: {
          key: 'onApproval',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiBubbleSchema>, Slot>,
    },
    AiBubbleRenderer,
  ),
  bindComponent(
    {
      type: 'ai-sender',
      displayName: 'AI Sender',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-sender' },
      slots: {
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loading: {
          key: 'loading',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        maxLength: {
          key: 'maxLength',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showWordLimit: {
          key: 'showWordLimit',
          kind: 'prop',
          ...booleanContract('Show Word Limit'),
        },
        submitType: {
          key: 'submitType',
          kind: 'prop',
          ...submitTypeContract,
        },
        clearOnSubmit: {
          key: 'clearOnSubmit',
          kind: 'prop',
          ...booleanContract('Clear On Submit'),
        },
        senderExtensions: {
          key: 'senderExtensions',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onSubmit: {
          key: 'onSubmit',
          kind: 'event',
        },
        onCancel: {
          key: 'onCancel',
          kind: 'event',
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiSenderSchema>, Slot>,
    },
    AiSenderRenderer,
  ),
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
            defaultValue: ['copy', 'refresh', 'like', 'dislike', 'sources'],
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
  bindComponent(
    {
      type: 'ai-tool-call',
      displayName: 'AI Tool Call',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-tool-call' },
      slots: {
        toolCall: {
          key: 'toolCall',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        state: {
          key: 'state',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultOpen: {
          key: 'defaultOpen',
          kind: 'prop',
          ...booleanContract('Default Open'),
        },
        onApproval: {
          key: 'onApproval',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiToolCallSchema>, Slot>,
    },
    AiToolCallRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'ai-attachments',
      displayName: 'AI Attachments',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-attachments' },
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        mode: {
          key: 'mode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ATTACHMENTS_MODE_LITERALS.map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Mode',
            editorType: 'select',
            defaultValue: 'auto',
          },
        },
        accept: {
          key: 'accept',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        multiple: {
          key: 'multiple',
          kind: 'prop',
          ...booleanContract('Multiple'),
        },
        maxSize: {
          key: 'maxSize',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        maxFiles: {
          key: 'maxFiles',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        enableDrop: {
          key: 'enableDrop',
          kind: 'prop',
          ...booleanContract('Enable Drop'),
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
        },
        onError: {
          key: 'onError',
          kind: 'event',
        },
        onUpload: {
          key: 'onUpload',
          kind: 'event',
        },
      } satisfies Record<SlotKey<AiAttachmentsSchema>, Slot>,
    },
    AiAttachmentsRenderer,
  ),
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
