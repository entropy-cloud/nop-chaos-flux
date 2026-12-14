import { describe, expect, it } from 'vitest';
import {
  extractCompiledRoots,
  createRendererRegistry,
  getCompiledCidState,
  type RendererDefinition,
  type TemplateNode,
} from '@nop-chaos/flux-core';
import {
  textRenderer,
  pageRenderer,
  cardRenderer,
  actionButtonRenderer,
  formRenderer,
  inputRenderer,
  createTestCompiler,
} from './schema-compiler-registry-fixtures.js';
import { createSchemaCompiler } from './index.js';
import { installBindings, bindComponent, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';

function createSimplePageSchema() {
  return {
    type: 'page',
    id: 'page-root',
    body: [
      { type: 'form', id: 'user-form' },
      { type: 'action-button', id: 'save-button' },
    ],
  } as const;
}

type CompiledNode = TemplateNode & {
  propsProgram: { kind: 'static'; value: Record<string, unknown> };
};

describe('createSchemaCompiler', () => {
  it('compiles regions and dynamic props', () => {
    const compiler = createTestCompiler([pageRenderer, textRenderer]);

    const compiled = compiler.compile({
      type: 'page',
      body: [{ type: 'text', text: '${message}' }],
    });

    expect(Array.isArray(compiled)).toBe(false);
    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.regions.body.node).toBeTruthy();
  });

  it('treats value-or-region fields as plain props when given plain values', () => {
    const compiler = createTestCompiler([cardRenderer, textRenderer]);

    const compiled = compiler.compile({
      type: 'card',
      title: 'Profile',
      body: [{ type: 'text', text: 'body' }],
    });
    const node = extractCompiledRoots(compiled) as CompiledNode;

    expect(node.regions.title).toBeUndefined();
    expect(node.propsProgram.kind).toBe('static');
    expect(node.propsProgram.value.title).toBe('Profile');
  });

  it('treats value-or-region fields as compiled regions when given schema input', () => {
    const compiler = createTestCompiler([cardRenderer, textRenderer]);

    const compiled = compiler.compile({
      type: 'card',
      title: { type: 'text', text: 'Profile' },
      body: [{ type: 'text', text: 'body' }],
    } as any);
    const node = extractCompiledRoots(compiled) as CompiledNode;

    expect(node.regions.title.node).toBeTruthy();
    expect(node.propsProgram.kind).toBe('static');
    expect(node.propsProgram.value.title).toBeUndefined();
  });

  it('delivers name through normalized props channel, not meta', () => {
    const compiler = createTestCompiler([inputRenderer]);

    const compiled = compiler.compile({
      type: 'input-text',
      name: 'user.email',
    });
    const node = extractCompiledRoots(compiled) as CompiledNode;

    expect(node.propsProgram.value.name).toBe('user.email');
    expect((node.metaProgram as Record<string, unknown>).name).toBeUndefined();
  });

  it('tracks event fields separately from normal props and regions', () => {
    const compiler = createTestCompiler([actionButtonRenderer]);

    const compiled = compiler.compile({
      type: 'action-button',
      onClick: {
        action: 'setValue',
        args: {
          path: 'message',
          value: 'clicked',
        },
      },
    });
    const node = extractCompiledRoots(compiled) as CompiledNode;

    expect(node.regions.onClick).toBeUndefined();
    expect(node.propsProgram.value.onClick).toBeUndefined();
    expect(node.eventPlans.onClick).toMatchObject({
      isFullyStatic: true,
      nodes: [
        expect.objectContaining({
          action: 'setValue',
          payload: expect.objectContaining({
            args: expect.objectContaining({
              isStatic: true,
              value: expect.objectContaining({
                path: 'message',
                value: 'clicked',
              }),
            }),
          }),
        }),
      ],
    });
  });

  it('compiles lifecycle actions outside eventActions', () => {
    const compiler = createTestCompiler([textRenderer]);

    const compiled = compiler.compile({
      type: 'text',
      text: 'Lifecycle text',
      onMount: { action: 'probe:mount' },
      onUnmount: { action: 'probe:unmount' },
    });
    const node = extractCompiledRoots(compiled) as TemplateNode;

    expect(node.lifecycleActions).toEqual({
      onMount: {
        isFullyStatic: true,
        nodes: [expect.objectContaining({ action: 'probe:mount' })],
      },
      onUnmount: {
        isFullyStatic: true,
        nodes: [expect.objectContaining({ action: 'probe:unmount' })],
      },
    });
    expect(node.eventPlans.onMount).toBeUndefined();
    expect(node.eventPlans.onUnmount).toBeUndefined();
  });

  it('applies renderer authoringTransform before compilation', () => {
    const transformedRenderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'transform-probe',
      authoringTransform: ({ schema }) => {
        const next = { ...schema } as Record<string, unknown>;
        if (next.legacyLabel !== undefined && next.label === undefined) {
          next.label = next.legacyLabel;
          delete next.legacyLabel;
        }
        return next as any;
      },
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: { displayName: 'Label' },
        },
      },
    };

    const compiler = createTestCompiler([transformedRenderer]);

    const compiled = compiler.compile({
      type: 'transform-probe',
      legacyLabel: 'hello',
    });
    const node = extractCompiledRoots(compiled) as CompiledNode;

    expect(node.schema.label).toBe('hello');
    expect(node.schema.legacyLabel).toBeUndefined();
    expect(node.propsProgram.value.label).toBe('hello');
  });

  it('uses field-level compile when present and leaves other props on default compilation', () => {
    const customCompileRenderer: RendererDefinition = {
      type: 'custom-compile-probe',
      slots: {
        config: {
          key: 'config',
          kind: 'prop',
          shape: { kind: 'unknown' },
          compile(value, context) {
            const record = value as Record<string, unknown>;
            return {
              staticSchema: record.schema,
              compiledTitle: context.compileValue(record.title, `${context.sourcePath}.title`),
            };
          },
        },
      },
      genericSlots: {
        title: {
          key: 'title',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
    };

    const compiler = createTestCompiler([customCompileRenderer]);
    const compiled = compiler.compile({
      type: 'custom-compile-probe',
      title: '${pageTitle}',
      config: {
        schema: { type: 'text', text: '${label}' },
        title: '${configTitle}',
      },
    });
    const node = extractCompiledRoots(compiled) as TemplateNode;

    expect(node.propsProgram.kind).toBe('dynamic');
    const propsNode = node.propsProgram.node;
    expect(propsNode.kind).toBe('object-node');

    if (propsNode.kind !== 'object-node') {
      throw new Error('Expected object-node props program');
    }

    const titleNode = propsNode.entries.title;
    expect(titleNode.kind).toBe('expression-node');

    const configNode = propsNode.entries.config;
    expect(configNode.kind).toBe('object-node');

    if (configNode.kind !== 'object-node') {
      throw new Error('Expected object-node config entry');
    }

    const staticSchemaNode = configNode.entries.staticSchema;
    expect(staticSchemaNode.kind).toBe('static-node');
    expect((staticSchemaNode as { value: unknown }).value).toEqual({
      type: 'text',
      text: '${label}',
    });

    const compiledTitleNode = configNode.entries.compiledTitle;
    expect(compiledTitleNode.kind).toBe('expression-node');
  });

  it('keeps componentId targets selector-based during compile even when the id is unique', () => {
    const compiler = createTestCompiler([pageRenderer, formRenderer, actionButtonRenderer]);

    const compiled = compiler.compile({
      type: 'page',
      body: [
        { type: 'form', id: 'user-form', name: 'userForm' },
        {
          type: 'action-button',
          onClick: {
            action: 'component:validate',
            componentId: 'user-form',
          },
        },
      ],
    });
    const root = extractCompiledRoots(compiled) as TemplateNode;

    const bodyNodes = Array.isArray(root.regions.body.node)
      ? root.regions.body.node
      : [root.regions.body.node];
    const formNode = bodyNodes[0];
    const buttonNode = bodyNodes[1];
    const clickNode = buttonNode.eventPlans.onClick.nodes[0];
    expect(typeof formNode.templateNodeId).toBe('number');
    expect(clickNode.targeting.componentId).toBe('user-form');
    expect(clickNode.targeting._targetCid).toBeUndefined();
  });

  it('keeps allowSource value-or-region source carriers on the value channel', () => {
    const sourceAwareRenderer: RendererDefinition = {
      type: 'source-title-probe',
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
          allowSource: true,
        },
      },
    };

    const compiler = createTestCompiler([sourceAwareRenderer]);
    const compiled = compiler.compile({
      type: 'source-title-probe',
      title: { type: 'source', action: 'loadTitle' },
    } as any);
    const node = extractCompiledRoots(compiled) as TemplateNode;

    expect(node.regions.title).toBeUndefined();
    expect(node.sourcePropKeys).toContain('title');
  });

  it('lets field compile hooks override the compileValue symbolTable', () => {
    const renderer: RendererDefinition = {
      type: 'symbol-table-probe',
      slots: {
        config: {
          key: 'config',
          kind: 'prop',
          shape: { kind: 'unknown' },
          compile(value, context) {
            return context.compileValue(value, context.sourcePath, {
              symbolTable: context.symbolTable.push({
                id: `${context.sourcePath}:locals`,
                kind: 'region',
                symbols: {
                  localValue: { name: 'localValue', kind: 'ambient' },
                },
              }),
            });
          },
        },
      },
    };

    const compiler = createSchemaCompiler({
      registry: installBindings(
        createRendererRegistry(),
        toRendererBindings([bindComponent(renderer, () => null)]),
      ),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'symbol-table-probe',
      config: '${localValue}',
    });
    const node = extractCompiledRoots(compiled) as TemplateNode;

    expect(node.propsProgram.kind).toBe('dynamic');
  });

  it('assigns template node identity to compiled nodes', () => {
    const registry = createRendererRegistry([pageRenderer, formRenderer, actionButtonRenderer]);
    const compiler = createSchemaCompiler({ registry });
    const compiled = compiler.compile({
      type: 'page',
      body: {
        type: 'form',
        id: 'user-form',
        actions: [
          {
            type: 'action-button',
            onClick: { action: 'component:validate', componentId: 'user-form' },
          },
        ],
      },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const formNode = root.regions.body.node as TemplateNode;
    const buttonNode = (formNode.regions.actions.node as readonly TemplateNode[])[0];

    expect(typeof root.templateNodeId).toBe('number');
    expect(typeof formNode.templateNodeId).toBe('number');
    expect(typeof buttonNode.templateNodeId).toBe('number');
  });

  it('does not pre-resolve componentName targets during compile', () => {
    const compiler = createTestCompiler([pageRenderer, formRenderer, actionButtonRenderer]);

    const compiled = compiler.compile({
      type: 'page',
      body: [
        { type: 'form', id: 'user-form', name: 'userForm' },
        {
          type: 'action-button',
          onClick: {
            action: 'component:validate',
            componentName: 'userForm',
          },
        },
      ],
    });
    const root = extractCompiledRoots(compiled) as TemplateNode;

    const bodyNodes = Array.isArray(root.regions.body.node)
      ? root.regions.body.node
      : [root.regions.body.node];
    const buttonNode = bodyNodes[1];
    expect(buttonNode.eventPlans.onClick.nodes[0].targeting._targetCid).toBeUndefined();
  });

  it('does not rewrite componentId targets during compile when duplicate ids exist', () => {
    const compiler = createTestCompiler([pageRenderer, formRenderer, actionButtonRenderer]);

    const compiled = compiler.compile({
      type: 'page',
      body: [
        { type: 'form', id: 'dup-form' },
        { type: 'form', id: 'dup-form' },
        {
          type: 'action-button',
          onClick: {
            action: 'component:validate',
            componentId: 'dup-form',
          },
        },
      ],
    });
    const root = extractCompiledRoots(compiled) as TemplateNode;

    const bodyNodes = Array.isArray(root.regions.body.node)
      ? root.regions.body.node
      : [root.regions.body.node];
    const buttonNode = bodyNodes[2];

    expect(buttonNode.eventPlans.onClick.nodes[0].targeting.componentId).toBe('dup-form');
    expect(buttonNode.eventPlans.onClick.nodes[0].targeting._targetCid).toBeUndefined();
  });

  it('populates compiled cid lookup state from unique schema ids', () => {
    const compiler = createTestCompiler([pageRenderer, formRenderer, actionButtonRenderer]);

    const compiled = compiler.compile({
      type: 'page',
      id: 'page-root',
      body: [
        { type: 'form', id: 'user-form' },
        { type: 'action-button', id: 'save-button' },
      ],
    });
    const root = extractCompiledRoots(compiled) as TemplateNode;
    const cidState = getCompiledCidState(root);

    expect(cidState?.byId.get('page-root')).toBe(root.templateNodeId);
    expect(cidState?.idPaths.get('page-root')).toEqual(['$']);
    expect(cidState?.duplicateIds.size).toBe(0);

    const bodyNodes = Array.isArray(root.regions.body.node)
      ? root.regions.body.node
      : [root.regions.body.node];

    expect(cidState?.byId.get('user-form')).toBe(bodyNodes[0].templateNodeId);
    expect(cidState?.idPaths.get('user-form')).toEqual(['$.body[0]']);
    expect(cidState?.byId.get('save-button')).toBe(bodyNodes[1].templateNodeId);
    expect(cidState?.idPaths.get('save-button')).toEqual(['$.body[1]']);
  });

  it('tracks duplicate schema ids and emits diagnostics during compile', () => {
    const compiler = createTestCompiler([pageRenderer, formRenderer]);

    const compiled = compiler.compile(
      {
        type: 'page',
        body: [
          { type: 'form', id: 'dup-form' },
          { type: 'form', id: 'dup-form' },
        ],
      },
      { diagnostics: { enabled: true } },
    );
    const root = extractCompiledRoots(compiled) as TemplateNode;
    const cidState = getCompiledCidState(root);

    expect(cidState?.byId.get('dup-form')).toBe(
      (root.regions.body.node as readonly TemplateNode[])[0].templateNodeId,
    );
    expect(cidState?.idPaths.get('dup-form')).toEqual(['$.body[0]', '$.body[1]']);
    expect(cidState?.duplicateIds.has('dup-form')).toBe(true);

    const diagnostics = compiler.validate?.(
      {
        type: 'page',
        body: [
          { type: 'form', id: 'dup-form' },
          { type: 'form', id: 'dup-form' },
        ],
      },
      { diagnostics: { enabled: true } },
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'duplicate-schema-id',
          severity: 'warning',
          path: '$.body[1]',
          message: expect.stringContaining('dup-form'),
        }),
      ]),
    );
  });

  it('keeps repeated compile deterministic without mutating prior cid state', () => {
    const compiler = createTestCompiler([pageRenderer, formRenderer, actionButtonRenderer]);

    const first = compiler.compile(createSimplePageSchema());
    const second = compiler.compile(createSimplePageSchema());

    const firstRoot = extractCompiledRoots(first) as TemplateNode;
    const secondRoot = extractCompiledRoots(second) as TemplateNode;
    const firstBody = firstRoot.regions.body.node as readonly TemplateNode[];
    const secondBody = secondRoot.regions.body.node as readonly TemplateNode[];

    expect(firstRoot.templateNodeId).toBe(secondRoot.templateNodeId);
    expect(firstBody[0].templateNodeId).toBe(secondBody[0].templateNodeId);
    expect(firstBody[1].templateNodeId).toBe(secondBody[1].templateNodeId);

    const firstCidState = getCompiledCidState(firstRoot);
    const secondCidState = getCompiledCidState(secondRoot);

    expect(firstCidState?.nextTemplateNodeId).toBe(secondCidState?.nextTemplateNodeId);
    expect(firstCidState?.idPaths.get('user-form')).toEqual(['$.body[0]']);
    expect(secondCidState?.idPaths.get('user-form')).toEqual(['$.body[0]']);
  });
});
