import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { BadgeRenderer } from './badge.js';
import { ButtonRenderer } from './button.js';
import { ContainerRenderer } from './container.js';
import { FlexRenderer } from './flex.js';
import { FragmentRenderer } from './fragment.js';
import { IconRenderer } from './icon.js';
import { KeyboardRenderer } from './keyboard.js';
import { LoopRenderer } from './loop.js';
import { PageRenderer } from './page.js';
import { RecurseRenderer } from './recurse.js';
import { tabsRendererBinding } from './tabs-renderer-definition.js';
import { TextRenderer } from './text.js';
import {
  commandPaletteRendererBinding,
  dialogRendererBinding,
  drawerRendererBinding,
} from './surface-renderer-definitions.js';
import { bindComponent } from '@nop-chaos/flux-react';
import { auxRendererBindings } from './aux-renderer-definitions.js';
import type { RendererBinding } from '@nop-chaos/flux-react';
import {
  badgeContracts,
  containerContracts,
  flexContracts,
  iconContracts,
  textContracts,
} from './basic-renderer-contracts.js';
import type { KeyboardSchema } from './schemas.js';
import type { BadgeSchema } from './schemas.js';
import type { IconSchema } from './schemas.js';
import type { ButtonSchema } from './schemas.js';
import type { TextSchema } from './schemas.js';
import type { FlexSchema } from './schemas.js';
import type { RecurseSchema } from './schemas.js';
import type { LoopSchema } from './schemas.js';
import type { FragmentSchema } from './schemas.js';
import type { ContainerSchema } from './schemas.js';
import type { PageSchema } from './schemas.js';

export const basicRendererBindings: RendererBinding[] = [
  ...auxRendererBindings,
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'page',
      displayName: 'Page',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'page', body: [] },
      injectedLocals: {
        $page: {
          kind: 'injected-local',
        },
      },
      slots: {
        body: { key: 'body', kind: 'region', regionKey: 'body' },
        header: { key: 'header', kind: 'region', regionKey: 'header' },
        footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
        aside: { key: 'aside', kind: 'region', regionKey: 'aside' },
        extra: { key: 'extra', kind: 'region', regionKey: 'extra' },
        breadcrumb: {
          key: 'breadcrumb',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'unknown' } },
          authoring: {
            displayName: 'Breadcrumb',
            description:
              'Page-header breadcrumb entries ({ label, href? }); accepts an array or an expression resolving to one. Rendered above the title row; malformed entries are skipped.',
            editorType: 'expression',
          },
        },
        data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
        subTitle: { key: 'subTitle', kind: 'prop', shape: { kind: 'unknown' } },
        remark: { key: 'remark', kind: 'prop', shape: { kind: 'unknown' } },
        asidePosition: { key: 'asidePosition', kind: 'prop', shape: { kind: 'unknown' } },
        asideResizable: { key: 'asideResizable', kind: 'prop', shape: { kind: 'boolean' } },
        asideMinWidth: { key: 'asideMinWidth', kind: 'prop', shape: { kind: 'unknown' } },
        asideMaxWidth: { key: 'asideMaxWidth', kind: 'prop', shape: { kind: 'unknown' } },
        asideSticky: { key: 'asideSticky', kind: 'prop', shape: { kind: 'boolean' } },
        modalContainer: { key: 'modalContainer', kind: 'prop', shape: { kind: 'unknown' } },
        statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
        asideClassName: { key: 'asideClassName', kind: 'prop', shape: { kind: 'unknown' } },
        bodyClassName: { key: 'bodyClassName', kind: 'prop', shape: { kind: 'unknown' } },
        headerClassName: { key: 'headerClassName', kind: 'prop', shape: { kind: 'unknown' } },
        footerClassName: { key: 'footerClassName', kind: 'prop', shape: { kind: 'unknown' } },
        toolbarClassName: { key: 'toolbarClassName', kind: 'prop', shape: { kind: 'unknown' } },
        footerFixed: { key: 'footerFixed', kind: 'prop', shape: { kind: 'boolean' } },
      } satisfies Record<SlotKey<PageSchema>, Slot>,
      genericSlots: {
        title: { key: 'title', kind: 'region', regionKey: 'title', valueFallback: true },
      },
      validationDefaults: {
        collectDescendantValidation: true,
      },
    },
    PageRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'container',
      displayName: 'Container',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'container', body: [] },
      slots: {
        body: { key: 'body', kind: 'region', regionKey: 'body' },
        header: { key: 'header', kind: 'region', regionKey: 'header' },
        footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
        direction: {
          key: 'direction',
          kind: 'prop',
          ...containerContracts.direction,
        },
        wrap: {
          key: 'wrap',
          kind: 'prop',
          ...containerContracts.wrap,
        },
        align: {
          key: 'align',
          kind: 'prop',
          ...containerContracts.align,
        },
        gap: { key: 'gap', kind: 'prop', shape: { kind: 'unknown' } },
        responsiveDirection: {
          key: 'responsiveDirection',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        responsiveWrap: { key: 'responsiveWrap', kind: 'prop', shape: { kind: 'unknown' } },
        bodyClassName: { key: 'bodyClassName', kind: 'prop', shape: { kind: 'unknown' } },
        headerClassName: { key: 'headerClassName', kind: 'prop', shape: { kind: 'unknown' } },
        footerClassName: { key: 'footerClassName', kind: 'prop', shape: { kind: 'unknown' } },
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              nativeEvent: { kind: 'unknown' },
              currentTarget: { kind: 'unknown' },
              target: { kind: 'unknown' },
            },
            optional: ['nativeEvent', 'currentTarget', 'target'],
          },
          authoring: {
            displayName: 'Click',
            description: 'Runs when the container root is activated.',
          },
        },
      } satisfies Record<SlotKey<ContainerSchema>, Slot>,
      staticCapable: true,
    },
    ContainerRenderer,
  ),
  bindComponent(
    {
      type: 'fragment',
      displayName: 'Fragment',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'fragment', body: [] },
      slots: {
        body: { key: 'body', kind: 'region', regionKey: 'body' },
        data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
        isolate: { key: 'isolate', kind: 'prop', shape: { kind: 'unknown' } },
      } satisfies Record<SlotKey<FragmentSchema>, Slot>,
      staticCapable: true,
    },
    FragmentRenderer,
  ),
  bindComponent(
    {
      type: 'loop',
      displayName: 'Loop',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'loop', body: [] },
      slots: {
        empty: { key: 'empty', kind: 'region', regionKey: 'empty' },
        items: { key: 'items', kind: 'prop', shape: { kind: 'unknown' } },
        itemName: { key: 'itemName', kind: 'prop', shape: { kind: 'unknown' } },
        indexName: { key: 'indexName', kind: 'prop', shape: { kind: 'unknown' } },
        keyName: { key: 'keyName', kind: 'prop', shape: { kind: 'unknown' } },
        itemData: {
          key: 'itemData',
          kind: 'prop',
          shape: { kind: 'unknown' },
          lazyEval: true,
          params: ['item', 'index', 'key'],
        },
        keyBy: { key: 'keyBy', kind: 'prop', shape: { kind: 'unknown' } },
        body: {
          key: 'body',
          kind: 'region',
          params: ['item', 'index'],
        },
      } satisfies Record<SlotKey<LoopSchema>, Slot>,
    },
    LoopRenderer,
  ),
  bindComponent(
    {
      type: 'recurse',
      displayName: 'Recurse',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'recurse', items: [] },
      slots: {
        items: { key: 'items', kind: 'prop', shape: { kind: 'unknown' } },
        itemName: { key: 'itemName', kind: 'prop', shape: { kind: 'unknown' } },
        indexName: { key: 'indexName', kind: 'prop', shape: { kind: 'unknown' } },
        keyName: { key: 'keyName', kind: 'prop', shape: { kind: 'unknown' } },
        itemData: {
          key: 'itemData',
          kind: 'prop',
          shape: { kind: 'unknown' },
          lazyEval: true,
          params: ['item', 'index', 'key'],
        },
        keyBy: { key: 'keyBy', kind: 'prop', shape: { kind: 'unknown' } },
        maxDepth: { key: 'maxDepth', kind: 'prop', shape: { kind: 'unknown' } },
      } satisfies Record<SlotKey<RecurseSchema>, Slot>,
    },
    RecurseRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'flex',
      displayName: 'Flex',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'flex', body: [] },
      slots: {
        body: { key: 'body', kind: 'region', regionKey: 'body' },
        items: { key: 'items', kind: 'region', regionKey: 'items' },
        direction: {
          key: 'direction',
          kind: 'prop',
          ...flexContracts.direction,
        },
        wrap: {
          key: 'wrap',
          kind: 'prop',
          ...flexContracts.wrap,
        },
        align: {
          key: 'align',
          kind: 'prop',
          ...flexContracts.align,
        },
        justify: {
          key: 'justify',
          kind: 'prop',
          ...flexContracts.justify,
        },
        alignContent: {
          key: 'alignContent',
          kind: 'prop',
          ...flexContracts.alignContent,
        },
        gap: { key: 'gap', kind: 'prop', shape: { kind: 'unknown' } },
        responsiveDirection: {
          key: 'responsiveDirection',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        responsiveWrap: { key: 'responsiveWrap', kind: 'prop', shape: { kind: 'unknown' } },
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              nativeEvent: { kind: 'unknown' },
              currentTarget: { kind: 'unknown' },
              target: { kind: 'unknown' },
            },
            optional: ['nativeEvent', 'currentTarget', 'target'],
          },
          authoring: {
            displayName: 'Click',
            description: 'Runs when the flex root is activated.',
          },
        },
      } satisfies Record<SlotKey<FlexSchema>, Slot>,
      staticCapable: true,
    },
    FlexRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'text',
      displayName: 'Text',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'text', text: 'Text' },
      slots: {
        text: { key: 'text', kind: 'prop', shape: { kind: 'unknown' }, allowSource: true },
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
    },
    TextRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'button',
      displayName: 'Button',
      category: 'actions',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'button', label: 'Button' },
      rendererClass: 'instance-renderer',
      rendererTraits: ['trigger'],
      componentCapabilityContracts: [
        {
          id: 'focus',
          displayName: 'Focus',
          description: 'Focus the button element.',
        },
      ],
      slots: {
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'primary' },
              { kind: 'literal', value: 'destructive' },
              { kind: 'literal', value: 'outline' },
              { kind: 'literal', value: 'secondary' },
              { kind: 'literal', value: 'ghost' },
              { kind: 'literal', value: 'link' },
              { kind: 'literal', value: 'info' },
              { kind: 'literal', value: 'success' },
              { kind: 'literal', value: 'warning' },
              { kind: 'literal', value: 'danger' },
              { kind: 'literal', value: 'light' },
              { kind: 'literal', value: 'dark' },
            ],
          },
          authoring: {
            displayName: 'Variant',
            editorType: 'select',
            defaultValue: 'default',
          },
        },
        size: {
          key: 'size',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'xs' },
              { kind: 'literal', value: 'sm' },
              { kind: 'literal', value: 'lg' },
              { kind: 'literal', value: 'icon' },
              { kind: 'literal', value: 'icon-xs' },
              { kind: 'literal', value: 'icon-sm' },
              { kind: 'literal', value: 'icon-lg' },
            ],
          },
          authoring: {
            displayName: 'Size',
            editorType: 'select',
            defaultValue: 'default',
          },
        },
        loading: {
          key: 'loading',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Loading',
            description:
              'Shows a spinner and forces disabled. Accepts an expression string (subsumes amis loadingOn).',
            editorType: 'switch',
          },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              nativeEvent: { kind: 'unknown' },
              currentTarget: { kind: 'unknown' },
              target: { kind: 'unknown' },
            },
            optional: ['nativeEvent', 'currentTarget', 'target'],
          },
          authoring: {
            displayName: 'Click',
            description: 'Runs when the user activates the button.',
          },
        },
        icon: {
          key: 'icon',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Icon',
            description: 'Lucide icon name rendered before the label.',
            editorType: 'text',
          },
        },
        rightIcon: {
          key: 'rightIcon',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Right Icon',
            description: 'Lucide icon name rendered after the label.',
            editorType: 'text',
          },
        },
        tooltip: {
          key: 'tooltip',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Tooltip',
            description: 'Hover tooltip text shown when the button is enabled.',
            editorType: 'text',
          },
        },
        disabledTip: {
          key: 'disabledTip',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Disabled Tip',
            description: 'Tooltip text shown when the button is disabled (overrides tooltip).',
            editorType: 'text',
          },
        },
        tooltipPlacement: { key: 'tooltipPlacement', kind: 'prop', shape: { kind: 'unknown' } },
        countDown: { key: 'countDown', kind: 'prop', shape: { kind: 'unknown' } },
        countDownTpl: { key: 'countDownTpl', kind: 'prop', shape: { kind: 'unknown' } },
        countDownStorage: { key: 'countDownStorage', kind: 'prop', shape: { kind: 'unknown' } },
        href: { key: 'href', kind: 'prop', shape: { kind: 'unknown' } },
        target: { key: 'target', kind: 'prop', shape: { kind: 'unknown' } },
        rel: { key: 'rel', kind: 'prop', shape: { kind: 'unknown' } },
        block: {
          key: 'block',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Block',
            description: 'Renders the button at full width.',
            editorType: 'switch',
          },
        },
        active: {
          key: 'active',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Active',
            description: 'Toggle/pressed state. Adds data-active and aria-pressed.',
            editorType: 'switch',
          },
        },
      } satisfies Record<SlotKey<ButtonSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Label',
            description: 'Button text content.',
            editorType: 'text',
            defaultValue: 'Button',
          },
        },
        disabled: {
          key: 'disabled',
          kind: 'meta',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Disabled',
            description: 'Disables user interaction when true.',
            editorType: 'switch',
          },
        },
      },
    },
    ButtonRenderer,
  ),
  bindComponent(
    {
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
    },
    IconRenderer,
  ),
  bindComponent(
    {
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
    },
    BadgeRenderer,
  ),
  bindComponent(
    {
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
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Chord Timeout',
            description:
              'Chord window in ms. A token after the first must arrive within this window to continue a sequence; on timeout the buffer resets (falling back to a complete prefix binding when one exists). Default 1000.',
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
    },
    KeyboardRenderer,
  ),
  dialogRendererBinding,
  drawerRendererBinding,
  commandPaletteRendererBinding,
  tabsRendererBinding,
];

export const basicRendererDefinitions: RendererDefinition[] = basicRendererBindings.map(
  (binding) => binding.definition,
);
