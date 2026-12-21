import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import { KeyboardRenderer } from '../keyboard.js';
import type { KeyboardSchema } from '../schemas.js';


const keyboardRendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'keyboard',
      displayName: 'Keyboard',
      category: 'logic',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'keyboard', bindings: [] },
      slots: {
        bindings: {
          key: 'bindings',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'unknown' } },
          authoring: {
            displayName: 'Bindings',
            description:
              'Keyboard bindings: `keys` (single combo "mod+shift+s" or space-separated chord "g o"), optional `when` (raw expression, no ${}), `allowInInput` (default false), `preventDefault` (default true), `action` (static dispatch track).',
            editorType: 'object-array',
          },
        },
        chordTimeout: {
          key: 'chordTimeout',
          kind: 'prop',
          shape: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
          authoring: {
            displayName: 'Chord Timeout',
            description:
              'Chord window in ms (number, or string digits). A token after the first must arrive within this window to continue a sequence; on timeout the buffer resets (falling back to a complete prefix binding when one exists). Default 1000.',
            editorType: 'number',
          },
        },
        onTrigger: {
          key: 'onTrigger',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              keys: { kind: 'string' },
              index: { kind: 'number' },
              nativeEvent: { kind: 'unknown' },
            },
            optional: ['nativeEvent'],
          },
          authoring: {
            displayName: 'Trigger',
            description: 'Runs on every binding hit, after the static action track.',
          },
        },
      } satisfies Record<SlotKey<KeyboardSchema>, Slot>,
    } satisfies RendererDefinition<KeyboardSchema>;
export const keyboardRendererBinding = bindComponent(keyboardRendererDefinition, KeyboardRenderer);
