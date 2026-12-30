import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { containerContracts, flexContracts } from '../basic-renderer-contracts.js';
import type { PageSchema, ContainerSchema, FragmentSchema, LoopSchema, RecurseSchema, FlexSchema } from '../schemas.js';
import { PageRenderer } from '../page.js';
import { ContainerRenderer } from '../container.js';
import { FragmentRenderer } from '../fragment.js';
import { LoopRenderer } from '../loop.js';
import { RecurseRenderer } from '../recurse.js';
import { FlexRenderer } from '../flex.js';


const pageRendererDefinition =     {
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
        portalHostLayer: { key: 'portalHostLayer', kind: 'prop', shape: { kind: 'unknown' } },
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
    } satisfies RendererDefinition<PageSchema>;
const pageRendererBinding = bindComponent(pageRendererDefinition, PageRenderer);


const containerRendererDefinition =     {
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
    } satisfies RendererDefinition<ContainerSchema>;
const containerRendererBinding = bindComponent(containerRendererDefinition, ContainerRenderer);


const fragmentRendererDefinition =     {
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
    } satisfies RendererDefinition<FragmentSchema>;
const fragmentRendererBinding = bindComponent(fragmentRendererDefinition, FragmentRenderer);


const loopRendererDefinition =     {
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
          paramsAmbient: true,
        },
        keyBy: { key: 'keyBy', kind: 'prop', shape: { kind: 'unknown' } },
        body: {
          key: 'body',
          kind: 'region',
          params: ['item', 'index'],
          paramsAmbient: true,
        },
      } satisfies Record<SlotKey<LoopSchema>, Slot>,
    } satisfies RendererDefinition<LoopSchema>;
const loopRendererBinding = bindComponent(loopRendererDefinition, LoopRenderer);


const recurseRendererDefinition =     {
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
          paramsAmbient: true,
        },
        keyBy: { key: 'keyBy', kind: 'prop', shape: { kind: 'unknown' } },
        maxDepth: { key: 'maxDepth', kind: 'prop', shape: { kind: 'unknown' } },
      } satisfies Record<SlotKey<RecurseSchema>, Slot>,
    } satisfies RendererDefinition<RecurseSchema>;
const recurseRendererBinding = bindComponent(recurseRendererDefinition, RecurseRenderer);


const flexRendererDefinition =     {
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
    } satisfies RendererDefinition<FlexSchema>;
const flexRendererBinding = bindComponent(flexRendererDefinition, FlexRenderer);

export const layoutRendererBindings: RendererBinding[] = [
  pageRendererBinding,
  containerRendererBinding,
  fragmentRendererBinding,
  loopRendererBinding,
  recurseRendererBinding,
  flexRendererBinding,
];
