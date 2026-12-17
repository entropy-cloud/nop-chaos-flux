import { describe, expect, it } from 'vitest';
import {
  extractCompiledRoots,
  createRendererRegistry,
  type RendererDefinition,
  type SlotContractPair,
} from '@nop-chaos/flux-core';
import { createSchemaCompiler } from './index.js';
import { installBindings, bindComponent, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';

const tableColumnsContract: SlotContractPair = {
  shape: {
    kind: 'array',
    item: {
      kind: 'schema-definition',
      fieldRules: {
        label: { kind: 'region', regionKey: 'labelRegionKey' },
        buttons: {
          kind: 'region',
          regionKey: 'buttonsRegionKey',
          params: ['record', 'index'],
          isolate: true,
        },
        cell: {
          kind: 'region',
          regionKey: 'cellRegionKey',
          params: ['record', 'index'],
          isolate: true,
        },
        body: {
          kind: 'region',
          regionKey: 'quickEditBodyRegionKey',
          regionKeySuffix: 'quickEditBody',
        },
      },
    },
  },
  authoring: {
    displayName: 'Columns',
  },
};

function makeTableRenderer(extra: Partial<RendererDefinition> = {}): RendererDefinition {
  return {
    type: 'table',
    ...extra,
    slots: {
      columns: { key: 'columns', kind: 'prop', ...tableColumnsContract },
      ...(extra.slots ?? {}),
    },
  };
}

describe('createSchemaCompiler', () => {
  it('extracts table column label fragments into compiled regions', () => {
    const tableRenderer = makeTableRenderer();
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = installBindings(
      createRendererRegistry(),
      toRendererBindings([
        bindComponent(tableRenderer, () => null),
        bindComponent(textRenderer, () => null),
      ]),
    );
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'table',
      columns: [
        {
          label: { type: 'text', text: 'Member header' },
          name: 'name',
        },
      ],
    });
    const node = extractCompiledRoots(compiled) as any;

    expect(node.regions['columns.0.label']?.node).toBeTruthy();
    expect(node.propsProgram.value.columns[0].label).toBeUndefined();
    expect(node.propsProgram.value.columns[0].labelRegionKey).toBe('columns.0.label');
  });

  it('extracts table column cell fragments into compiled regions', () => {
    const tableRenderer = makeTableRenderer();
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = createRendererRegistry([tableRenderer, textRenderer]);
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'table',
      columns: [
        {
          label: 'Member',
          name: 'name',
          cell: { type: 'text', text: 'User ${$slot.record.name}' },
        },
      ],
    });
    const node = extractCompiledRoots(compiled) as any;

    expect(node.regions['columns.0.cell']?.node).toBeTruthy();
    expect(node.propsProgram.value.columns[0].cell).toBeUndefined();
    expect(node.propsProgram.value.columns[0].cellRegionKey).toBe('columns.0.cell');
  });

  it('extracts table column body fragments into quick edit compiled regions', () => {
    const tableRenderer = makeTableRenderer();
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = createRendererRegistry([tableRenderer, textRenderer]);
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'table',
      columns: [
        {
          label: 'Member',
          name: 'name',
          body: { type: 'text', text: 'Quick edit ${$slot.record.name}' },
        },
      ],
    });
    const node = extractCompiledRoots(compiled) as any;

    expect(node.regions['columns.0.quickEditBody']?.node).toBeTruthy();
    expect(node.propsProgram.value.columns[0].body).toBeUndefined();
    expect(node.propsProgram.value.columns[0].quickEditBodyRegionKey).toBe(
      'columns.0.quickEditBody',
    );
  });

  it('treats table empty as a plain prop or compiled region based on field metadata', () => {
    const tableRenderer = makeTableRenderer({
      slots: {
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
      },
    });
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = createRendererRegistry([tableRenderer, textRenderer]);
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const plainCompiled = compiler.compile({
      type: 'table',
      empty: 'Nothing here',
    });
    const regionCompiled = compiler.compile({
      type: 'text',
      empty: { type: 'text', text: 'No rows' },
    } as any);
    const plainNode = extractCompiledRoots(plainCompiled) as any;
    const regionNode = extractCompiledRoots(regionCompiled) as any;

    expect(plainNode.propsProgram.value.empty).toBe('Nothing here');
    expect(plainNode.regions.empty).toBeUndefined();
    expect(regionNode.propsProgram?.value?.empty).toEqual({ type: 'text', text: 'No rows' });
    expect(regionNode.regions?.empty).toBeUndefined();
  });

  it('does not warn when table cells use bare field names (expanded from record)', () => {
    const tableRenderer = makeTableRenderer();
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = createRendererRegistry([tableRenderer, textRenderer]);
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const diagnostics = compiler.validate?.({
      type: 'table',
      columns: [
        {
          name: 'name',
          cell: { type: 'text', text: 'User ${name}' },
        },
      ],
    });

    // Record fields are now expanded to top level, so bare field names are valid.
    const slotWarnings = diagnostics?.filter((d) => d.code === 'unknown-slot-param') ?? [];
    expect(slotWarnings).toHaveLength(0);
  });

  it('accepts $slot.record in table parameterized slots without slot diagnostics', () => {
    const tableRenderer = makeTableRenderer();
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = createRendererRegistry([tableRenderer, textRenderer]);
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const diagnostics = compiler.validate?.({
      type: 'table',
      columns: [
        {
          name: 'name',
          cell: { type: 'text', text: 'User ${$slot.record.name}' },
        },
      ],
    });

    expect(
      diagnostics?.filter(
        (issue) => issue.code === 'unknown-slot-param' || issue.code === 'slot-used-outside-region',
      ),
    ).toEqual([]);
  });
});
