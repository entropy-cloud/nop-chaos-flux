import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import { textContracts, iconContracts, badgeContracts } from '../basic-renderer-contracts.js';
import type { TextSchema, IconSchema, BadgeSchema } from '../schemas.js';
import { TextRenderer } from '../text.js';
import { IconRenderer } from '../icon.js';
import { BadgeRenderer } from '../badge.js';


const textRendererDefinition =     {
      unknownPropPolicy: 'closed',
      type: 'text',
      displayName: 'Text',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'text', text: 'Text' },
      slots: {
        text: { key: 'text', kind: 'prop', shape: { kind: 'unknown' }, allowSource: true },
        value: { key: 'value', kind: 'prop', shape: { kind: 'unknown' }, allowSource: true },
        body: { key: 'body', kind: 'prop', shape: { kind: 'unknown' } },
        tag: {
          key: 'tag',
          kind: 'prop',
          ...textContracts.tag,
        },
        copyable: {
          key: 'copyable',
          kind: 'prop',
          ...textContracts.copyable,
        },
        maxLine: { key: 'maxLine', kind: 'prop', shape: { kind: 'unknown' } },
        maxLineToggle: {
          key: 'maxLineToggle',
          kind: 'prop',
          ...textContracts.maxLineToggle,
        },
        required: { key: 'required', kind: 'meta' },
        readOnly: { key: 'readOnly', kind: 'meta' },
      } satisfies Record<SlotKey<TextSchema>, Slot>,
      genericSlots: {
        name: { key: 'name', kind: 'prop', shape: { kind: 'unknown' } },
        label: { key: 'label', kind: 'prop', shape: { kind: 'unknown' } },
      },
      staticCapable: true,
    } satisfies RendererDefinition<TextSchema>;
export const textRendererBinding = bindComponent(textRendererDefinition, TextRenderer);


const iconRendererDefinition =     {
      unknownPropPolicy: 'closed',
      type: 'icon',
      displayName: 'Icon',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'icon', icon: 'star' },
      slots: {
        icon: {
          key: 'icon',
          kind: 'prop',
          ...iconContracts.icon,
        },
        size: {
          key: 'size',
          kind: 'prop',
          ...iconContracts.size,
        },
        color: { key: 'color', kind: 'prop', shape: { kind: 'unknown' } },
      } satisfies Record<SlotKey<IconSchema>, Slot>,
      staticCapable: true,
    } satisfies RendererDefinition<IconSchema>;
export const iconRendererBinding = bindComponent(iconRendererDefinition, IconRenderer);


const badgeRendererDefinition =     {
      unknownPropPolicy: 'closed',
      type: 'badge',
      displayName: 'Badge',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'badge', text: 'Badge' },
      slots: {
        text: { key: 'text', kind: 'prop', shape: { kind: 'unknown' } },
        level: {
          key: 'level',
          kind: 'prop',
          ...badgeContracts.level,
        },
      } satisfies Record<SlotKey<BadgeSchema>, Slot>,
      staticCapable: true,
    } satisfies RendererDefinition<BadgeSchema>;
export const badgeRendererBinding = bindComponent(badgeRendererDefinition, BadgeRenderer);
