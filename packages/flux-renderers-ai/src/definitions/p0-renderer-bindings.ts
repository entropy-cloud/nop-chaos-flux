import {
  BUBBLE_PLACEMENT_LITERALS,
  BUBBLE_SHAPE_LITERALS,
  submitTypeContract,
} from './shared-contracts.js';
import { booleanContract } from '../ai-renderer-definitions-aux.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { AiChatRenderer } from '../renderers/ai-chat.js';
import { AiMessageListRenderer } from '../renderers/ai-message-list.js';
import { AiBubbleRenderer } from '../renderers/ai-bubble/index.js';
import { AiSenderRenderer } from '../renderers/ai-sender.js';
import type {
  AiChatSchema,
  AiMessageListSchema,
  AiBubbleSchema,
  AiSenderSchema,
} from '../schemas.js';

export const p0RendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'ai-chat',
      displayName: 'AI Chat',
      category: 'ai',
      sourcePackage: '@nop-chaos/flux-renderers-ai',
      defaultSchema: { type: 'ai-chat' },
      // P1-MA9.2-001 (arm9 R1): capability declarations aligned with
      // AI_COMPONENT_METHODS (ai-component-handle.ts). The handle keeps its
      // invoke-based dispatch; the contracts are a validation overlay only
      // (runtime action-adapter.ts payload/result check + compile-time
      // action-selector-validation.ts args check). Guarded by the drift pin
      // in definitions/__tests__/ai-chat-capability-drift.test.ts.
      componentCapabilityContracts: [
        {
          id: 'sendMessage',
          displayName: 'Send Message',
          description: 'Send a text ({ text }) or multimodal ({ parts }) user message.',
          args: {
            kind: 'object',
            fields: {
              text: { kind: 'string' },
              parts: { kind: 'array', item: { kind: 'unknown' } },
            },
            optional: ['text', 'parts'],
          },
        },
        {
          id: 'abort',
          displayName: 'Abort',
          description: 'Abort the in-flight AI request.',
        },
        {
          id: 'clear',
          displayName: 'Clear',
          description: 'Clear all messages in the conversation.',
        },
        {
          id: 'getMessages',
          displayName: 'Get Messages',
          description: 'Return a read-only snapshot of the current messages.',
          result: { kind: 'array', item: { kind: 'unknown' } },
        },
        {
          id: 'setMessages',
          displayName: 'Set Messages',
          description: 'Replace the message list with { messages: ChatMessage[] }.',
          args: {
            kind: 'object',
            fields: {
              messages: { kind: 'array', item: { kind: 'unknown' } },
            },
          },
        },
        {
          id: 'regenerate',
          displayName: 'Regenerate',
          description: 'Regenerate the last assistant reply, optionally at { branchId }.',
          args: {
            kind: 'object',
            fields: {
              branchId: { kind: 'string' },
            },
            optional: ['branchId'],
          },
        },
        {
          id: 'setSenderDraft',
          displayName: 'Set Sender Draft',
          description: 'Write the sender draft with { text, mode?: "append" | "replace" }.',
          args: {
            kind: 'object',
            fields: {
              text: { kind: 'string' },
              mode: {
                kind: 'union',
                anyOf: ['append', 'replace'].map((v) => ({ kind: 'literal', value: v })),
              },
            },
            optional: ['mode'],
          },
        },
      ],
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
        questionCard: {
          key: 'questionCard',
          kind: 'region',
          regionKey: 'questionCard',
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
        toolRenderers: {
          key: 'toolRenderers',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        requestKey: {
          key: 'requestKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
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
            defaultValue: 'rounded',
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
        toolRenderers: {
          key: 'toolRenderers',
          kind: 'prop',
          shape: { kind: 'unknown' },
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
];
