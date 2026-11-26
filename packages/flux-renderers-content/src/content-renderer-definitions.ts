import { defineRendererFamily } from '@nop-chaos/flux-core';
import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { CardRenderer } from './card.js';
import { CardsRenderer } from './cards-renderer.js';
import { EmptyRenderer } from './empty.js';
import { HtmlRenderer } from './html.js';
import { ImageCompareRenderer } from './image-compare.js';
import { ImageRenderer } from './image.js';
import { JsonViewRenderer } from './json-view.js';
import { LinkRenderer } from './link.js';
import { MarkdownRenderer } from './markdown.js';
import { ProgressRenderer } from './progress.js';
import { ResultRenderer } from './result.js';
import { SeparatorRenderer } from './separator.js';
import { SpinnerRenderer } from './spinner.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { CardsSchema } from './schemas.js';
import type { HtmlSchema } from './schemas.js';
import type { MarkdownSchema } from './schemas.js';
import type { JsonViewSchema } from './schemas.js';
import type { ImageSchema } from './schemas.js';
import type { ImageCompareSchema } from './schemas.js';
import type { LinkSchema } from './schemas.js';
import type { CardSchema } from './schemas.js';
import type { ResultSchema } from './schemas.js';
import type { EmptySchema } from './schemas.js';
import type { ProgressSchema } from './schemas.js';
import type { SpinnerSchema } from './schemas.js';
import type { SeparatorSchema } from './schemas.js';
import { contentAuxRendererBindings } from './content-renderer-definitions-aux.js';

const defineContentRenderer = defineRendererFamily({
  sourcePackage: '@nop-chaos/flux-renderers-content',
  defaultSchema: (type) => ({ type }),
});

export const contentRendererBindings: RendererBinding[] = [
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'separator',
      displayName: 'Separator',
      category: 'content',
      slots: {
        orientation: {
          key: 'orientation',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['horizontal', 'vertical'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Orientation',
            editorType: 'select',
            defaultValue: 'horizontal',
          },
        },
        decorative: {
          key: 'decorative',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Decorative' },
        },
      } satisfies Record<SlotKey<SeparatorSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'region',
          regionKey: 'label',
          valueFallback: true,
        },
      },
    }),
    SeparatorRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'spinner',
      displayName: 'Spinner',
      category: 'content',
      slots: {
        size: {
          key: 'size',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<SlotKey<SpinnerSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'region',
          regionKey: 'label',
          valueFallback: true,
        },
        visible: {
          key: 'visible',
          kind: 'meta',
        },
      },
    }),
    SpinnerRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'progress',
      displayName: 'Progress',
      category: 'content',
      defaultSchema: { type: 'progress', value: 0 },
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        max: {
          key: 'max',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showValue: {
          key: 'showValue',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
      } satisfies Record<SlotKey<ProgressSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'region',
          regionKey: 'label',
          valueFallback: true,
        },
      },
    }),
    ProgressRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'empty',
      displayName: 'Empty',
      category: 'content',
      slots: {
        description: {
          key: 'description',
          kind: 'region',
          regionKey: 'description',
          valueFallback: true,
        },
        image: {
          key: 'image',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        actions: {
          key: 'actions',
          kind: 'region',
          regionKey: 'actions',
        },
      } satisfies Record<SlotKey<EmptySchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    }),
    EmptyRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'result',
      displayName: 'Result',
      category: 'content',
      slots: {
        status: {
          key: 'status',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Status',
            description:
              "Final-state semantics mapping to the default icon and semantic color. Defaults to 'info'; unknown values degrade to info with a dev warning (validated at render, not by the shape gate, so authoring mistakes stay visible).",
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
            description: 'Optional lucide icon name; overrides the status default icon.',
            editorType: 'expression',
          },
        },
        description: {
          key: 'description',
          kind: 'region',
          regionKey: 'description',
          valueFallback: true,
        },
        actions: {
          key: 'actions',
          kind: 'region',
          regionKey: 'actions',
        },
      } satisfies Record<SlotKey<ResultSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    }),
    ResultRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'card',
      displayName: 'Card',
      category: 'layout',
      defaultSchema: { type: 'card', body: [] },
      slots: {
        header: {
          key: 'header',
          kind: 'region',
          regionKey: 'header',
        },
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
          valueFallback: true,
        },
        footer: {
          key: 'footer',
          kind: 'region',
          regionKey: 'footer',
        },
        actions: {
          key: 'actions',
          kind: 'region',
          regionKey: 'actions',
        },
        image: {
          key: 'image',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        imageClassName: {
          key: 'imageClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
        },
      } satisfies Record<SlotKey<CardSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    }),
    CardRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'link',
      displayName: 'Link',
      category: 'content',
      slots: {
        href: {
          key: 'href',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        target: {
          key: 'target',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['_self', '_blank', '_parent', '_top'].map((v) => ({
              kind: 'literal',
              value: v,
            })),
          },
          authoring: {
            displayName: 'Target',
            editorType: 'select',
            defaultValue: '_self',
          },
        },
        rel: {
          key: 'rel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        download: {
          key: 'download',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
        },
      } satisfies Record<SlotKey<LinkSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'region',
          regionKey: 'label',
          valueFallback: true,
        },
      },
    }),
    LinkRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'image-compare',
      displayName: 'Image Compare',
      category: 'content',
      slots: {
        before: {
          key: 'before',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        after: {
          key: 'after',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultPosition: {
          key: 'defaultPosition',
          kind: 'prop',
          shape: { kind: 'number' },
        },
        alt: {
          key: 'alt',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        orientation: {
          key: 'orientation',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'horizontal' },
              { kind: 'literal', value: 'vertical' },
            ],
          },
          authoring: {
            displayName: 'Orientation',
            defaultValue: 'horizontal',
          },
        },
      } satisfies Record<SlotKey<ImageCompareSchema>, Slot>,
    }),
    ImageCompareRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'image',
      displayName: 'Image',
      category: 'content',
      slots: {
        src: {
          key: 'src',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        alt: {
          key: 'alt',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        preview: {
          key: 'preview',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Preview' },
        },
        fit: {
          key: 'fit',
          kind: 'prop',
          shape: { kind: 'unknown' },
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
        lazy: {
          key: 'lazy',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Lazy' },
        },
        fetcher: {
          key: 'fetcher',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
        },
        onLoadError: {
          key: 'onLoadError',
          kind: 'event',
        },
      } satisfies Record<SlotKey<ImageSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
    }),
    ImageRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'json-view',
      displayName: 'JSON View',
      category: 'content',
      slots: {
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        collapsed: {
          key: 'collapsed',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showCopy: {
          key: 'showCopy',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
      } satisfies Record<SlotKey<JsonViewSchema>, Slot>,
    }),
    JsonViewRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'markdown',
      displayName: 'Markdown',
      category: 'content',
      slots: {
        content: {
          key: 'content',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        src: {
          key: 'src',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        allowHtml: {
          key: 'allowHtml',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        codeHighlight: {
          key: 'codeHighlight',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
      } satisfies Record<SlotKey<MarkdownSchema>, Slot>,
    }),
    MarkdownRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      type: 'html',
      displayName: 'HTML',
      category: 'content',
      slots: {
        content: {
          key: 'content',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sanitize: {
          key: 'sanitize',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
      } satisfies Record<SlotKey<HtmlSchema>, Slot>,
    }),
    HtmlRenderer,
  ),
  bindComponent(
    defineContentRenderer({
      unknownPropPolicy: 'closed',

      type: 'cards',
      displayName: 'Cards',
      category: 'data',
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'unknown' } },
          authoring: {
            displayName: 'Items',
            description:
              'The single collection field: the array of records rendered through the card region.',
            editorType: 'expression',
          },
        },
        columns: {
          key: 'columns',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        selectionMode: {
          key: 'selectionMode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'none' },
              { kind: 'literal', value: 'single' },
              { kind: 'literal', value: 'multiple' },
            ],
          },
          authoring: {
            displayName: 'Selection Mode',
            description:
              'Selection ownership is local controlled state. "none" disables selection, "single" is mutually exclusive, "multiple" accumulates.',
            editorType: 'select',
            defaultValue: 'none',
          },
        },
        keyField: {
          key: 'keyField',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Key Field',
            description:
              'Field used to derive a stable per-card key. Falls back to the card index when absent.',
            editorType: 'expression',
            defaultValue: 'id',
          },
        },
        onItemClick: {
          key: 'onItemClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              item: { kind: 'unknown' },
              index: { kind: 'number' },
              key: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Item Click',
            description:
              'Dispatched when a card is clicked. Payload: { item, index, key }. The action scope is the per-card scope, so item/index are also reachable as scope values.',
          },
        },
        onSelectionChange: {
          key: 'onSelectionChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              selectedKeys: { kind: 'array', item: { kind: 'string' } },
              selectionMode: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Selection Change',
            description:
              'Dispatched when the local selection changes. Payload: { selectedKeys, selectionMode }.',
          },
        },
        card: {
          key: 'card',
          kind: 'region',
          params: ['item', 'index'],
          isolate: false,
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
      } satisfies Record<SlotKey<CardsSchema>, Slot>,
    }),
    CardsRenderer,
  ),
  ...contentAuxRendererBindings,
];

export const contentRendererDefinitions: RendererDefinition[] = contentRendererBindings.map(
  (binding) => binding.definition,
);
