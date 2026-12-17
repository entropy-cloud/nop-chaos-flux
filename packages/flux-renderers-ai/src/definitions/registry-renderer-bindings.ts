import { ATTACHMENTS_MODE_LITERALS, booleanContract } from '../ai-renderer-definitions-aux.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { AiToolCallRenderer } from '../renderers/ai-tool-call.js';
import { AiAttachmentsRenderer } from '../renderers/ai-attachments.js';
import type { AiToolCallSchema, AiAttachmentsSchema } from '../schemas.js';

export const registryRendererBindings: RendererBinding[] = [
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
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
          valueFallback: true,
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
];
