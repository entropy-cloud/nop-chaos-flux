import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { defineRendererFamily } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { AlertRenderer } from './alert-renderer.js';
import { AmountInWordsRenderer } from './amount-in-words.js';
import { AudioRenderer } from './audio.js';
import { CarouselRenderer } from './carousel.js';
import { MappingRenderer } from './mapping.js';
import { QrCodeRenderer } from './qrcode.js';
import { StatusRenderer } from './status.js';
import { VideoRenderer } from './video.js';
import type {
  AlertSchema,
  AmountInWordsSchema,
  AudioSchema,
  CarouselSchema,
  MappingSchema,
  QrCodeSchema,
  StatusSchema,
  VideoSchema,
} from './schemas.js';
import { diffViewRendererBinding } from './diff-view/diff-view-definition.js';

const defineContentRenderer = defineRendererFamily({
  sourcePackage: '@nop-chaos/flux-renderers-content',
  defaultSchema: (type) => ({ type }),
});

export const contentAuxRendererBindings: RendererBinding[] = [
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'alert',
      displayName: 'Alert',
      category: 'content',
      slots: {
        level: {
          key: 'level',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'info' },
              { kind: 'literal', value: 'success' },
              { kind: 'literal', value: 'warning' },
              { kind: 'literal', value: 'error' },
              { kind: 'literal', value: 'danger' },
            ],
          },
          authoring: {
            displayName: 'Level',
            description:
              'Feedback level mapping to visual variant + default icon. "danger" is an alias normalized to the "error" visual state (widget-vocabulary §4). Defaults to "info".',
            editorType: 'select',
            defaultValue: 'info',
          },
        },
        icon: {
          key: 'icon',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Icon',
            description: 'Optional lucide icon name; overrides the level-default icon.',
            editorType: 'expression',
          },
        },
        closable: {
          key: 'closable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Closable',
            description:
              'When true, renders a close button that fires onClose and hides the alert.',
            editorType: 'switch',
            defaultValue: false,
          },
        },
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
          valueFallback: true,
        },
        actions: {
          key: 'actions',
          kind: 'region',
          regionKey: 'actions',
        },
        onClose: {
          key: 'onClose',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'alert:close' },
              level: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Close',
            description:
              "Dispatched when the close button is clicked (closable=true). Payload: { type: 'alert:close', level }.",
          },
        },
      } satisfies Record<SlotKey<AlertSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    }),
    AlertRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'mapping',
      displayName: 'Mapping',
      category: 'content',
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Value',
            description:
              'The input value to map. Looked up against the map table (key coerced to string).',
            editorType: 'expression',
          },
        },
        map: {
          key: 'map',
          kind: 'prop',
          shape: { kind: 'record', value: { kind: 'unknown' } },
          authoring: {
            displayName: 'Map',
            description:
              'Lookup table: keys are string-coerced values, values are the rendered result (text/badge fragment).',
            editorType: 'expression',
          },
        },
        defaultLabel: {
          key: 'defaultLabel',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Default Label',
            description:
              'Shown when the value is present but misses the map; takes precedence over placeholder on miss.',
            editorType: 'expression',
          },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Placeholder',
            description:
              'Shown when the value is empty (null/undefined), or when missing with no defaultLabel.',
            editorType: 'expression',
          },
        },
        source: {
          key: 'source',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        item: {
          key: 'item',
          kind: 'region',
          regionKey: 'item',
        },
      } satisfies Record<SlotKey<MappingSchema>, Slot>,
    }),
    MappingRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'status',
      displayName: 'Status',
      category: 'content',
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Value',
            description:
              'The business status value to project onto a labelled, level-colored Badge.',
            editorType: 'expression',
          },
        },
        labelMap: {
          key: 'labelMap',
          kind: 'prop',
          shape: { kind: 'record', value: { kind: 'unknown' } },
          authoring: {
            displayName: 'Label Map',
            description:
              'Value→display label table. A value not present here is treated as a miss (placeholder fallback).',
            editorType: 'expression',
          },
        },
        levelMap: {
          key: 'levelMap',
          kind: 'prop',
          shape: { kind: 'record', value: { kind: 'unknown' } },
          authoring: {
            displayName: 'Level Map',
            description:
              'Value→semantic level table (success/warning/error/info/default/processing/pending/inactive). Projects to Badge color.',
            editorType: 'expression',
          },
        },
        iconMap: {
          key: 'iconMap',
          kind: 'prop',
          shape: { kind: 'record', value: { kind: 'unknown' } },
          authoring: {
            displayName: 'Icon Map',
            description:
              'Value→lucide icon name table. Optional; missing keys render without an icon.',
            editorType: 'expression',
          },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Placeholder',
            description: 'Shown when the value is empty or misses the labelMap.',
            editorType: 'expression',
          },
        },
      } satisfies Record<SlotKey<StatusSchema>, Slot>,
    }),
    StatusRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'amount-in-words',
      displayName: 'Amount In Words',
      category: 'content',
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Value',
            description:
              'Amount to convert to zh-CN financial uppercase words (number or numeric string).',
            editorType: 'expression',
          },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Placeholder',
            description: 'Shown when the value is empty or not convertible to a finite number.',
            editorType: 'expression',
          },
        },
      } satisfies Record<SlotKey<AmountInWordsSchema>, Slot>,
    }),
    AmountInWordsRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'audio',
      displayName: 'Audio',
      category: 'content',
      slots: {
        src: {
          key: 'src',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        poster: {
          key: 'poster',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        autoPlay: {
          key: 'autoPlay',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        loop: {
          key: 'loop',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        controls: {
          key: 'controls',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        onLoadError: {
          key: 'onLoadError',
          kind: 'event',
        },
        // interface-truth completion (M1b Phase 2): the renderer consumes
        // `tracks` (chapters/metadata) but the legacy fields never declared
        // it — under the closed policy authors got a spurious
        // unknown-property diagnostic for a consumed prop.
        tracks: {
          key: 'tracks',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'unknown' } },
        },
      } satisfies Record<SlotKey<AudioSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    }),
    AudioRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'video',
      displayName: 'Video',
      category: 'content',
      slots: {
        src: {
          key: 'src',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        poster: {
          key: 'poster',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        autoPlay: {
          key: 'autoPlay',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        loop: {
          key: 'loop',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        controls: {
          key: 'controls',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        muted: {
          key: 'muted',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        width: {
          key: 'width',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        height: {
          key: 'height',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onLoadError: {
          key: 'onLoadError',
          kind: 'event',
        },
        // interface-truth completion (M1b Phase 2): the renderer consumes
        // `tracks` (subtitles/chapters) but the legacy fields never declared
        // it — under the closed policy authors got a spurious
        // unknown-property diagnostic for a consumed prop.
        tracks: {
          key: 'tracks',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'unknown' } },
        },
      } satisfies Record<SlotKey<VideoSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    }),
    VideoRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'carousel',
      displayName: 'Carousel',
      category: 'content',
      // plan 836: compile-time target typing for component:next/prev/setValue —
      // mirrors the invoke switch / hasMethod list in carousel.tsx.
      componentCapabilityContracts: [
        {
          id: 'next',
          displayName: 'Next',
          description: 'Scroll to the next slide; result carries the new index.',
        },
        {
          id: 'prev',
          displayName: 'Prev',
          description: 'Scroll to the previous slide; result carries the new index.',
        },
        {
          id: 'setValue',
          displayName: 'Set Value',
          description: 'Scroll to the slide at the given numeric index (clamped).',
          args: { kind: 'object', fields: { value: { kind: 'number' } } },
        },
      ],
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'unknown' } },
          authoring: {
            displayName: 'Items',
            description: 'The slide collection: each item may carry image/title/caption.',
            editorType: 'expression',
          },
        },
        autoPlay: {
          key: 'autoPlay',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        interval: {
          key: 'interval',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loop: {
          key: 'loop',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        controls: {
          key: 'controls',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        indicators: {
          key: 'indicators',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'carousel:change' },
              activeIndex: { kind: 'number' },
              item: { kind: 'unknown' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              "Dispatched when the active slide changes (embla select/autoplay/indicators/handle). Payload: { type: 'carousel:change', activeIndex, item } — a single canonical activeIndex key aligned with the schema/state field name.",
          },
        },
      } satisfies Record<SlotKey<CarouselSchema>, Slot>,
    }),
    CarouselRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'qrcode',
      displayName: 'QR Code',
      category: 'content',
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        size: {
          key: 'size',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        level: {
          key: 'level',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        foreground: {
          key: 'foreground',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        background: {
          key: 'background',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onLoadError: {
          key: 'onLoadError',
          kind: 'event',
        },
      } satisfies Record<SlotKey<QrCodeSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'region',
          regionKey: 'label',
          valueFallback: true,
        },
      },
    }),
    QrCodeRenderer,
  ),
  diffViewRendererBinding,
];
