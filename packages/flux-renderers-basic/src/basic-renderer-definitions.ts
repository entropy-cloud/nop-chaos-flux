import type { RendererDefinition } from '@nop-chaos/flux-core';
import { BadgeRenderer } from './badge.js';
import { ButtonRenderer } from './button.js';
import { ContainerRenderer } from './container.js';
import { DynamicRenderer } from './dynamic-renderer.js';
import { FlexRenderer } from './flex.js';
import { FragmentRenderer } from './fragment.js';
import { IconRenderer } from './icon.js';
import { KeyboardRenderer } from './keyboard.js';
import { LoopRenderer } from './loop.js';
import { PageRenderer } from './page.js';
import { ReactionRenderer } from './reaction.js';
import { RecurseRenderer } from './recurse.js';
import { ScopeDebugRenderer } from './scope-debug.js';
import { tabsRendererBinding } from './tabs-renderer-definition.js';
import { TextRenderer } from './text.js';
import {
  commandPaletteRendererBinding,
  dialogRendererBinding,
  drawerRendererBinding,
} from './surface-renderer-definitions.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import {
  badgeContracts,
  containerContracts,
  flexContracts,
  iconContracts,
  textContracts,
} from './basic-renderer-contracts.js';

export const basicRendererBindings: RendererBinding[] = [  bindComponent({unknownPropPolicy: 'closed',
    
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
    fields: [
      { key: 'title', kind: 'region', valueFallback: true, regionKey: 'title' },
      { key: 'body', kind: 'region', regionKey: 'body' },
      { key: 'header', kind: 'region', regionKey: 'header' },
      { key: 'footer', kind: 'region', regionKey: 'footer' },
      { key: 'aside', kind: 'region', regionKey: 'aside' },
      { key: 'extra', kind: 'region', regionKey: 'extra' },
      {
        key: 'breadcrumb',
        kind: 'prop',
        contract: {
          shape: { kind: 'array', item: { kind: 'unknown' } },
          displayName: 'Breadcrumb',
          description:
            'Page-header breadcrumb entries ({ label, href? }); accepts an array or an expression resolving to one. Rendered above the title row; malformed entries are skipped.',
          editorType: 'expression',
        },
      },
      { key: 'data', kind: 'prop' },
      { key: 'subTitle', kind: 'prop' },
      { key: 'remark', kind: 'prop' },
      { key: 'asidePosition', kind: 'prop' },
      { key: 'asideResizable', kind: 'prop', valueType: 'boolean' },
      { key: 'asideMinWidth', kind: 'prop' },
      { key: 'asideMaxWidth', kind: 'prop' },
      { key: 'asideSticky', kind: 'prop', valueType: 'boolean' },
      { key: 'modalContainer', kind: 'prop' },
      { key: 'statusPath', kind: 'prop' },
      { key: 'asideClassName', kind: 'prop' },
      { key: 'bodyClassName', kind: 'prop' },
      { key: 'headerClassName', kind: 'prop' },
      { key: 'footerClassName', kind: 'prop' },
      { key: 'toolbarClassName', kind: 'prop' },
      { key: 'footerFixed', kind: 'prop', valueType: 'boolean' },
    ],
    validationDefaults: {
      collectDescendantValidation: true,
    },
  }, PageRenderer),
  bindComponent({
    unknownPropPolicy: 'closed',
    type: 'container',
    displayName: 'Container',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'container', body: [] },
        fields: [
      { key: 'body', kind: 'region', regionKey: 'body' },
      { key: 'header', kind: 'region', regionKey: 'header' },
      { key: 'footer', kind: 'region', regionKey: 'footer' },
      { key: 'direction', kind: 'prop', contract: containerContracts.direction },
      { key: 'wrap', kind: 'prop', valueType: 'boolean', contract: containerContracts.wrap },
      { key: 'align', kind: 'prop', contract: containerContracts.align },
      { key: 'gap', kind: 'prop' },
      { key: 'responsiveDirection', kind: 'prop' },
      { key: 'responsiveWrap', kind: 'prop' },
      { key: 'bodyClassName', kind: 'prop' },
      { key: 'headerClassName', kind: 'prop' },
      { key: 'footerClassName', kind: 'prop' },
      {
        key: 'onClick',
        kind: 'event',
        contract: {
          displayName: 'Click',
          description: 'Runs when the container root is activated.',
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
        },
      },
    ],
    staticCapable: true,
  }, ContainerRenderer),
  bindComponent({
    type: 'fragment',
    displayName: 'Fragment',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'fragment', body: [] },
        fields: [
      { key: 'body', kind: 'region', regionKey: 'body' },
      { key: 'data', kind: 'prop' },
      { key: 'isolate', kind: 'prop' },
    ],
    staticCapable: true,
  }, FragmentRenderer),
  bindComponent({
    type: 'loop',
    displayName: 'Loop',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'loop', body: [] },
        fields: [
      { key: 'empty', kind: 'region', regionKey: 'empty' },
      { key: 'items', kind: 'prop' },
      { key: 'itemName', kind: 'prop' },
      { key: 'indexName', kind: 'prop' },
      { key: 'keyName', kind: 'prop' },
      { key: 'itemData', kind: 'prop', lazyEval: true, params: ['item', 'index', 'key'] },
      { key: 'keyBy', kind: 'prop' },
      { key: 'body', kind: 'region', params: ['item', 'index'] },
    ],
  }, LoopRenderer),
  bindComponent({
    type: 'recurse',
    displayName: 'Recurse',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'recurse', items: [] },
        fields: [
      { key: 'items', kind: 'prop' },
      { key: 'itemName', kind: 'prop' },
      { key: 'indexName', kind: 'prop' },
      { key: 'keyName', kind: 'prop' },
      { key: 'itemData', kind: 'prop', lazyEval: true, params: ['item', 'index', 'key'] },
      { key: 'keyBy', kind: 'prop' },
      { key: 'maxDepth', kind: 'prop' },
    ],
  }, RecurseRenderer),
  bindComponent({
    unknownPropPolicy: 'closed',
    type: 'flex',
    displayName: 'Flex',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'flex', body: [] },
        fields: [
      { key: 'body', kind: 'region', regionKey: 'body' },
      { key: 'items', kind: 'region', regionKey: 'items' },
      { key: 'direction', kind: 'prop', contract: flexContracts.direction },
      { key: 'wrap', kind: 'prop', valueType: 'boolean', contract: flexContracts.wrap },
      { key: 'align', kind: 'prop', contract: flexContracts.align },
      { key: 'justify', kind: 'prop', contract: flexContracts.justify },
      { key: 'alignContent', kind: 'prop', contract: flexContracts.alignContent },
      { key: 'gap', kind: 'prop' },
      { key: 'responsiveDirection', kind: 'prop' },
      { key: 'responsiveWrap', kind: 'prop' },
      {
        key: 'onClick',
        kind: 'event',
        contract: {
          displayName: 'Click',
          description: 'Runs when the flex root is activated.',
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
        },
      },
    ],
    staticCapable: true,
  }, FlexRenderer),
  bindComponent({
    unknownPropPolicy: 'closed',
    type: 'text',
    displayName: 'Text',
    category: 'content',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'text', text: 'Text' },
        fields: [
      { key: 'name', kind: 'prop' },
      { key: 'text', kind: 'prop', allowSource: true },
      { key: 'body', kind: 'prop' },
      { key: 'tag', kind: 'prop', contract: textContracts.tag },
      { key: 'copyable', kind: 'prop', valueType: 'boolean', contract: textContracts.copyable },
      { key: 'maxLine', kind: 'prop' },
      { key: 'maxLineToggle', kind: 'prop', valueType: 'boolean', contract: textContracts.maxLineToggle },
      { key: 'label', kind: 'prop' },
      { key: 'required', kind: 'meta', valueType: 'boolean' },
      { key: 'readOnly', kind: 'meta', valueType: 'boolean' },
    ],
    staticCapable: true,
  }, TextRenderer),
  bindComponent({unknownPropPolicy: 'closed',
    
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
    fields: [
      {
        key: 'label',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Label',
          description: 'Button text content.',
          editorType: 'text',
          defaultValue: 'Button',
        },
      },
      {
        key: 'variant',
        kind: 'prop',
        contract: {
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
          displayName: 'Variant',
          editorType: 'select',
          defaultValue: 'default',
        },
      },
      {
        key: 'size',
        kind: 'prop',
        contract: {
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
          displayName: 'Size',
          editorType: 'select',
          defaultValue: 'default',
        },
      },
      { key: 'disabled', kind: 'meta' },
      {
        key: 'loading',
        kind: 'prop',
        valueType: 'boolean',
        contract: {
          shape: { kind: 'boolean' },
          displayName: 'Loading',
          description:
            'Shows a spinner and forces disabled. Accepts an expression string (subsumes amis loadingOn).',
          editorType: 'switch',
        },
      },
      {
        key: 'onClick',
        kind: 'event',
        contract: {
          displayName: 'Click',
          description: 'Runs when the user activates the button.',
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
        },
      },
      {
        key: 'icon',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Icon',
          description: 'Lucide icon name rendered before the label.',
          editorType: 'text',
        },
      },
      {
        key: 'rightIcon',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Right Icon',
          description: 'Lucide icon name rendered after the label.',
          editorType: 'text',
        },
      },
      {
        key: 'tooltip',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Tooltip',
          description: 'Hover tooltip text shown when the button is enabled.',
          editorType: 'text',
        },
      },
      {
        key: 'disabledTip',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Disabled Tip',
          description: 'Tooltip text shown when the button is disabled (overrides tooltip).',
          editorType: 'text',
        },
      },
      { key: 'tooltipPlacement', kind: 'prop' },
      { key: 'countDown', kind: 'prop' },
      { key: 'countDownTpl', kind: 'prop' },
      { key: 'countDownStorage', kind: 'prop' },
      { key: 'href', kind: 'prop' },
      { key: 'target', kind: 'prop' },
      { key: 'rel', kind: 'prop' },
      {
        key: 'block',
        kind: 'prop',
        valueType: 'boolean',
        contract: {
          shape: { kind: 'boolean' },
          displayName: 'Block',
          description: 'Renders the button at full width.',
          editorType: 'switch',
        },
      },
      {
        key: 'active',
        kind: 'prop',
        valueType: 'boolean',
        contract: {
          shape: { kind: 'boolean' },
          displayName: 'Active',
          description: 'Toggle/pressed state. Adds data-active and aria-pressed.',
          editorType: 'switch',
        },
      },
      {
        key: 'disabled',
        kind: 'prop',
        contract: {
          shape: { kind: 'boolean' },
          displayName: 'Disabled',
          description: 'Disables user interaction when true.',
          editorType: 'switch',
        },
      },
    ],
  }, ButtonRenderer),
  bindComponent({
    unknownPropPolicy: 'closed',
    type: 'icon',
    displayName: 'Icon',
    category: 'content',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'icon', icon: 'star' },
        fields: [
      { key: 'icon', kind: 'prop', contract: iconContracts.icon },
      { key: 'size', kind: 'prop', contract: iconContracts.size },
      { key: 'color', kind: 'prop' },
    ],
    staticCapable: true,
  }, IconRenderer),
  bindComponent({
    unknownPropPolicy: 'closed',
    type: 'badge',
    displayName: 'Badge',
    category: 'content',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'badge', text: 'Badge' },
        fields: [
      { key: 'text', kind: 'prop' },
      { key: 'level', kind: 'prop', contract: badgeContracts.level },
    ],
    staticCapable: true,
  }, BadgeRenderer),
  bindComponent({
    type: 'scope-debug',
    displayName: 'Scope Debug',
    category: 'advanced',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'scope-debug', title: 'Scope Debug', defaultExpand: false },
        fields: [
      { key: 'title', kind: 'prop' },
      { key: 'defaultExpand', kind: 'prop' },
      { key: 'dataPaths', kind: 'prop' },
    ],
  }, ScopeDebugRenderer),
  bindComponent({
    type: 'dynamic-renderer',
    displayName: 'Dynamic Renderer',
    category: 'advanced',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'dynamic-renderer', autoLoad: true },
        schemaValidator({ schema, emit }) {
      const loadAction = schema.loadAction;
      if (loadAction === undefined) {
        return;
      }

      if (!loadAction || typeof loadAction !== 'object' || Array.isArray(loadAction)) {
        emit({
          code: 'invalid-action-shape',
          path: '/loadAction',
          message: 'Action entries must be objects.',
        });
        return;
      }

      const action = loadAction as Record<string, unknown>;
      if (typeof action.action !== 'string' || action.action.length === 0) {
        emit({
          code: 'invalid-action-shape',
          path: '/loadAction/action',
          message: 'Action objects require a non-empty action field.',
        });
      }

      if (
        action.args !== undefined &&
        (!action.args || typeof action.args !== 'object' || Array.isArray(action.args))
      ) {
        emit({
          code: 'invalid-action-shape',
          path: '/loadAction/args',
          message: 'Action args must be an object when provided.',
        });
      }
    },
    componentCapabilityContracts: [
      {
        id: 'refresh',
        displayName: 'Refresh',
        description:
          'Re-evaluate loadAction and reload the dynamic schema. Aborts any in-flight request and returns {ok:true} on success or {ok:false, error} when loadAction is missing or evaluation throws.',
      },
    ],
    fields: [
      // NOTE: `loadAction` is intentionally NOT declared as `kind:'event'`. It is a
      // prop whose `${}` templates the compiler pre-compiles into the node's
      // propsProgram (compile-once). The renderer consumes the reactively-resolved
      // value from `props.props.loadAction` and dispatches it itself (with a custom
      // AbortSignal + reload change-detection). Declaring it as an event would be a
      // "lying contract" (compiles an unused RendererEventHandler) and would hide
      // the resolved-action change-detection the renderer relies on for reload
      // reactivity. Its shape is validated by the schemaValidator above.
      { key: 'loadAction', kind: 'prop' },
      { key: 'autoLoad', kind: 'prop', valueType: 'boolean' },
      { key: 'body', kind: 'region', regionKey: 'body' },
    ],
  }, DynamicRenderer),
  bindComponent({
    type: 'reaction',
    displayName: 'Reaction',
    category: 'logic',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'reaction', watch: '', actions: [] },
        compilation: {
      artifacts: ['reaction'],
    },
    fields: [
      { key: 'watch', kind: 'prop' },
      { key: 'when', kind: 'prop' },
      { key: 'dependsOn', kind: 'prop' },
      { key: 'immediate', kind: 'prop' },
      { key: 'debounce', kind: 'prop' },
      { key: 'once', kind: 'prop' },
      { key: 'actions', kind: 'prop' },
    ],
  }, ReactionRenderer),
  bindComponent({unknownPropPolicy: 'closed',
    
    type: 'keyboard',
    displayName: 'Keyboard',
    category: 'logic',
    sourcePackage: '@nop-chaos/flux-renderers-basic',
    defaultSchema: { type: 'keyboard', bindings: [] },
        fields: [
      {
        key: 'bindings',
        kind: 'prop',
        contract: {
          shape: { kind: 'array', item: { kind: 'unknown' } },
          displayName: 'Bindings',
          description:
            'Keyboard bindings: `keys` (single combo "mod+shift+s" or space-separated chord "g o"), optional `when` (raw expression, no ${}), `allowInInput` (default false), `preventDefault` (default true), `action` (static dispatch track).',
          editorType: 'object-array',
        },
      },
      {
        key: 'chordTimeout',
        kind: 'prop',
        contract: {
          shape: { kind: 'number' },
          displayName: 'Chord Timeout',
          description:
            'Chord window in ms. A token after the first must arrive within this window to continue a sequence; on timeout the buffer resets (falling back to a complete prefix binding when one exists). Default 1000.',
          editorType: 'number',
        },
      },
      {
        key: 'onTrigger',
        kind: 'event',
        contract: {
          displayName: 'Trigger',
          description: 'Runs on every binding hit, after the static action track.',
          payload: {
            kind: 'object',
            fields: {
              keys: { kind: 'string' },
              index: { kind: 'number' },
              nativeEvent: { kind: 'unknown' },
            },
            optional: ['nativeEvent'],
          },
        },
      },
    ],
  }, KeyboardRenderer),
dialogRendererBinding,
drawerRendererBinding,
commandPaletteRendererBinding,
tabsRendererBinding,
];

export const basicRendererDefinitions: RendererDefinition[] = basicRendererBindings.map((binding) => binding.definition);
