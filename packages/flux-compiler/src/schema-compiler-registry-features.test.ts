import { firstCompiledRoot } from '@nop-chaos/flux-core';
import { describe, expect, it } from 'vitest';
import type { RendererDefinition, SlotContractPair } from '@nop-chaos/flux-core';
import { importHostRenderer, createTestCompiler } from './schema-compiler-registry-fixtures.js';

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

const variantFieldVariantsContract: SlotContractPair = {
  shape: {
    kind: 'array',
    item: {
      kind: 'schema-definition',
      fieldRules: {
        content: { kind: 'region', regionKey: 'contentRegionKey' },
        viewer: { kind: 'region', regionKey: 'viewerRegionKey' },
      },
    },
  },
  authoring: {
    displayName: 'Variants',
  },
};

describe('createSchemaCompiler', () => {
  it('preserves xui:imports on compiled schema for runtime registration', () => {
    const compiler = createTestCompiler([importHostRenderer]);

    const compiled = compiler.compile({
      type: 'import-host',
      'xui:imports': [
        {
          from: 'demo-lib',
          as: 'demo',
        },
      ],
    });
    const node = firstCompiledRoot(compiled)!;

    expect(node.schema['xui:imports']).toEqual([{ from: 'demo-lib', as: 'demo' }]);
  });

  it('extracts table operation buttons into compiled regions', () => {
    const tableRenderer: RendererDefinition = {
      type: 'table',
      slots: {
        columns: {
          key: 'columns',
          kind: 'prop',
          ...tableColumnsContract,
        },
      },
    };
    const buttonRenderer: RendererDefinition = {
      type: 'button',
    };
    const compiler = createTestCompiler([tableRenderer, buttonRenderer]);

    const compiled = compiler.compile({
      type: 'table',
      columns: [
        {
          type: 'operation',
          label: 'Actions',
          buttons: [{ type: 'button', label: 'Inspect' }],
        },
      ],
    });
    const node = firstCompiledRoot(compiled)!;

    expect(node.regions['columns.0.buttons']?.node).toBeTruthy();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).columns[0].buttons,
    ).toBeUndefined();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).columns[0].buttonsRegionKey,
    ).toBe('columns.0.buttons');
  });

  it('extracts table column label fragments into compiled regions', () => {
    const tableRenderer: RendererDefinition = {
      type: 'table',
      slots: {
        columns: {
          key: 'columns',
          kind: 'prop',
          ...tableColumnsContract,
        },
      },
    };
    const textRendererLocal: RendererDefinition = {
      type: 'text',
    };
    const compiler = createTestCompiler([tableRenderer, textRendererLocal]);

    const compiled = compiler.compile({
      type: 'table',
      columns: [
        {
          label: { type: 'text', text: 'Member header' },
          name: 'name',
        },
      ],
    });
    const node = firstCompiledRoot(compiled)!;

    expect(node.regions['columns.0.label']?.node).toBeTruthy();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).columns[0].label,
    ).toBeUndefined();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).columns[0].labelRegionKey,
    ).toBe('columns.0.label');
  });

  it('extracts table column cell fragments into compiled regions', () => {
    const tableRenderer: RendererDefinition = {
      type: 'table',
      slots: {
        columns: {
          key: 'columns',
          kind: 'prop',
          ...tableColumnsContract,
        },
      },
    };
    const textRendererLocal: RendererDefinition = {
      type: 'text',
    };
    const compiler = createTestCompiler([tableRenderer, textRendererLocal]);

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
    const node = firstCompiledRoot(compiled)!;

    expect(node.regions['columns.0.cell']?.node).toBeTruthy();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).columns[0].cell,
    ).toBeUndefined();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).columns[0].cellRegionKey,
    ).toBe('columns.0.cell');
  });

  it('extracts deep-field nested regions without requiring a custom normalizer', () => {
    const variantFieldRenderer: RendererDefinition = {
      type: 'variant-field',
      slots: {
        variants: {
          key: 'variants',
          kind: 'prop',
          ...variantFieldVariantsContract,
        },
      },
    };
    const textRendererLocal: RendererDefinition = {
      type: 'text',
    };
    const compiler = createTestCompiler([variantFieldRenderer, textRendererLocal]);

    const compiled = compiler.compile({
      type: 'variant-field',
      variants: [
        {
          key: 'alpha',
          content: { type: 'text', text: 'Alpha editor' },
          viewer: { type: 'text', text: 'Alpha viewer' },
        },
      ],
    });
    const node = firstCompiledRoot(compiled)!;

    expect(node.regions['variants.0.content']?.node).toBeTruthy();
    expect(node.regions['variants.0.viewer']?.node).toBeTruthy();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).variants[0].content,
    ).toBeUndefined();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).variants[0].viewer,
    ).toBeUndefined();
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).variants[0].contentRegionKey,
    ).toBe('variants.0.content');
    expect(
      (
        (
          node.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
            Record<string, unknown>
          >
        ).value as Record<string, any>
      ).variants[0].viewerRegionKey,
    ).toBe('variants.0.viewer');
  });

  it('treats table empty as a plain prop or compiled region based on field metadata', () => {
    const tableRenderer: RendererDefinition = {
      type: 'table',
      slots: {
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
        columns: {
          key: 'columns',
          kind: 'prop',
          ...tableColumnsContract,
        },
      },
    };
    const textRendererLocal: RendererDefinition = {
      type: 'text',
    };
    const compiler = createTestCompiler([tableRenderer, textRendererLocal]);

    const plainCompiled = compiler.compile({
      type: 'table',
      empty: 'Nothing here',
    });
    const regionCompiled = compiler.compile({
      type: 'text',
      empty: { type: 'text', text: 'No rows' },
    });
    const plainNode = firstCompiledRoot(plainCompiled)!;
    const regionNode = firstCompiledRoot(regionCompiled)!;

    expect(
      (
        plainNode.propsProgram as import('@nop-chaos/flux-core').StaticRuntimeValue<
          Record<string, unknown>
        >
      ).value.empty,
    ).toBe('Nothing here');
    expect(plainNode.regions.empty).toBeUndefined();
    expect(
      (
        regionNode.propsProgram as
          | import('@nop-chaos/flux-core').StaticRuntimeValue<Record<string, unknown>>
          | undefined
      )?.value?.empty,
    ).toEqual({ type: 'text', text: 'No rows' });
    expect(regionNode.regions?.empty).toBeUndefined();
  });
});
