import { describe, expect, it } from 'vitest';
import type {
  RendererDefinition,
  TemplateNode,
  CompiledValidationNode,
  SchemaValue,
} from '@nop-chaos/flux-core';
import { extractCompiledRoots, createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from './index.js';
import { installBindings, toRendererBindings, bindComponent } from '@nop-chaos/flux-react';
import { collectValidationModel } from './schema-compiler/validation-collection.js';

const formRenderer: RendererDefinition = {
  type: 'form',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  scopePolicy: 'form',
  validation: {
    kind: 'container',
  },
  validationDefaults: {
    defaultChildContractMode: 'ignore',
  },
};

const inputRenderer: RendererDefinition = {
  type: 'input-text',
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
};

const arrayInputRenderer: RendererDefinition = {
  type: 'array-input',
  validation: {
    kind: 'field',
    valueKind: 'array',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix() {
      return undefined;
    },
  },
};

const objectInputRenderer: RendererDefinition = {
  type: 'object-input',
  validation: {
    kind: 'field',
    valueKind: 'object',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
};

const blockingInputRenderer: RendererDefinition = {
  type: 'blocking-input',
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix() {
      return false;
    },
  },
};

const childPrefixRenderer: RendererDefinition = {
  type: 'prefix-input',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix() {
      return 'items';
    },
  },
};

const containerRenderer: RendererDefinition = {
  type: 'container',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  validation: {
    kind: 'container',
  },
};

function createContainerBranch(depth: number, breadth: number, prefix: string): SchemaValue {
  if (depth === 0) {
    return {
      type: 'input-text',
      name: `${prefix}.value`,
    };
  }

  return {
    type: 'container',
    body: Array.from({ length: breadth }, (_, index) =>
      createContainerBranch(depth - 1, breadth, `${prefix}.${index}`),
    ),
  };
}

const pageRendererCollector: RendererDefinition = {
  type: 'page',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  validationDefaults: {
    collectDescendantValidation: true,
  },
};

const containerWithoutCollect: RendererDefinition = {
  type: 'container',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

describe('collectValidationModel', () => {
  it('returns undefined for null input', () => {
    expect(collectValidationModel(null)).toBeUndefined();
  });

  it('returns undefined for undefined input', () => {
    expect(collectValidationModel(undefined)).toBeUndefined();
  });

  it('R2.26: page with collectDescendantValidation produces validation plan for child inputs', () => {
    const compiler = createSchemaCompiler({
      registry: installBindings(
        createRendererRegistry(),
        toRendererBindings([
          bindComponent(pageRendererCollector, () => null),
          bindComponent(inputRenderer, () => null),
        ]),
      ),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'page',
      body: { type: 'input-text', name: 'email' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.validationPlan).toBeDefined();
    expect(root.validationOwnerPlan).toBeUndefined();
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;
    expect(nodes['email']).toBeDefined();
    expect(nodes['email'].kind).toBe('field');
  });

  it('R2.26: container without collectDescendantValidation does NOT produce validation plan when scopePolicy is not form', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([containerWithoutCollect, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'container',
      body: { type: 'input-text', name: 'email' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.validationPlan).toBeUndefined();
  });

  it('builds root form node with default behavior', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: { type: 'input-text', name: 'email' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.validationPlan).toBeDefined();
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['']).toBeDefined();
    expect(nodes[''].kind).toBe('form');
    expect(nodes[''].path).toBe('');
    expect(nodes['email']).toBeDefined();
    expect(nodes['email'].kind).toBe('field');
    expect(nodes['email'].path).toBe('email');
    expect(nodes[''].children).toContain('email');
    expect(root.validationOwnerPlan).toEqual({
      boundary: 'create-owner',
      childContractMode: 'ignore',
    });
  });

  it('records explicit child owner metadata for non-form create-owner renderers', () => {
    const detailRenderer: RendererDefinition = {
      type: 'detail-view',
      slots: {
        content: {
          key: 'content',
          kind: 'region',
          regionKey: 'content',
        },
      },
      scopePolicy: 'form',
      validation: {
        kind: 'container',
        ownerResolution: 'create-owner',
        childContractMode: 'summary-gate',
      },
    };

    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, detailRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: {
        type: 'detail-view',
        content: { type: 'input-text', name: 'title', required: true },
      },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const detailNode = root.regions.body.node as TemplateNode;

    expect(detailNode.validationOwnerPlan).toEqual({
      boundary: 'create-owner',
      childContractMode: 'summary-gate',
    });
    expect(detailNode.validationPlan).toBeDefined();
  });

  it('collects validation rules from schema', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: { type: 'input-text', name: 'email', required: true, minLength: 5 },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['email'].rules).toHaveLength(2);
    expect(nodes['email'].rules.map((r) => r.rule.kind)).toEqual(['required', 'minLength']);
  });

  it('uses array valueKind for array validation nodes', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, arrayInputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: { type: 'array-input', name: 'items' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['items'].kind).toBe('array');
  });

  it('uses object valueKind for object validation nodes', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, objectInputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: { type: 'object-input', name: 'address' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['address'].kind).toBe('object');
  });

  it('extracts label from schema', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: { type: 'input-text', name: 'email', label: 'Email Address' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['email'].label).toBe('Email Address');
  });

  it('handles form with single field and no rules', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: { type: 'input-text', name: 'email' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.validationPlan).toBeDefined();
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;
    expect(nodes['']).toBeDefined();
    expect(nodes[''].kind).toBe('form');
    expect(nodes['email']).toBeDefined();
    expect(nodes['email'].rules).toEqual([]);
  });

  it('handles nested field paths with dot notation', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [
        { type: 'input-text', name: 'address.street' },
        { type: 'input-text', name: 'address.city' },
      ],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['address.street']).toBeDefined();
    expect(nodes['address.street'].parent).toBe('address');
    expect(nodes['address.street'].kind).toBe('field');
    expect(nodes['address.city']).toBeDefined();
    expect(nodes['address.city'].parent).toBe('address');
    expect(nodes['address.city'].kind).toBe('field');
  });

  it('stops traversal when getChildFieldPathPrefix returns false', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, blockingInputRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [
        { type: 'blocking-input', name: 'blocked' },
        { type: 'input-text', name: 'visible' },
      ],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['blocked']).toBeDefined();
    expect(nodes['visible']).toBeDefined();
  });

  it('uses childFieldPathPrefix for nested validation', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, childPrefixRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: {
        type: 'prefix-input',
        name: 'container',
        body: { type: 'input-text', name: 'field1' },
      },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['container']).toBeDefined();
    expect(nodes['items.field1']).toBeDefined();
    expect(nodes['items.field1'].parent).toBe('items');
  });

  it('respects form-level validateOn and showErrorOn', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      validateOn: ['change'],
      showErrorOn: ['dirty'],
      body: { type: 'input-text', name: 'email' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.validationPlan).toBeDefined();
    expect(root.validationPlan!.behavior.triggers).toEqual(['change']);
    expect(root.validationPlan!.behavior.showErrorOn).toEqual(['dirty']);
  });

  it('handles form hiddenFieldPolicy', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      hiddenFieldPolicy: { validateWhenHidden: true },
      body: { type: 'input-text', name: 'email' },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    expect(root.validationPlan?.defaultHiddenFieldPolicy).toEqual({ validateWhenHidden: true });
  });

  it('handles array of template nodes at root', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [
        { type: 'input-text', name: 'a' },
        { type: 'input-text', name: 'b' },
      ],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['a']).toBeDefined();
    expect(nodes['b']).toBeDefined();
    expect(nodes[''].children).toContain('a');
    expect(nodes[''].children).toContain('b');
  });

  it('uses field-level validateOn overrides', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      validateOn: ['change'],
      body: { type: 'input-text', name: 'email', validateOn: ['blur'] },
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['email']!.behavior!.triggers).toEqual(['blur']);
  });

  it('handles non-field renderer without getFieldPath', () => {
    const nonFieldRenderer: RendererDefinition = {
      type: 'display',
      validation: {
        kind: 'container',
      },
    };

    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, nonFieldRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [{ type: 'display' }, { type: 'input-text', name: 'email' }],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['email']).toBeDefined();
    expect(nodes[''].children).toContain('email');
  });

  it('stops validation collection at create-owner boundaries', () => {
    const nestedFormRenderer: RendererDefinition = {
      type: 'nested-form',
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
      },
      scopePolicy: 'form',
      validation: {
        kind: 'container',
      },
    };

    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, nestedFormRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [
        { type: 'input-text', name: 'parentField' },
        {
          type: 'nested-form',
          body: [
            { type: 'input-text', name: 'childField1' },
            { type: 'input-text', name: 'childField2' },
          ],
        },
        { type: 'input-text', name: 'afterNested' },
      ],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['parentField']).toBeDefined();
    expect(nodes['afterNested']).toBeDefined();
    expect(nodes['childField1']).toBeUndefined();
    expect(nodes['childField2']).toBeUndefined();
  });

  it('stops validation collection at detail-view create-owner boundary', () => {
    const detailRenderer: RendererDefinition = {
      type: 'detail-view',
      slots: {
        content: {
          key: 'content',
          kind: 'region',
          regionKey: 'content',
        },
      },
      scopePolicy: 'form',
      validation: {
        kind: 'container',
        ownerResolution: 'create-owner',
        childContractMode: 'summary-gate',
      },
    };

    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, detailRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [
        { type: 'input-text', name: 'name' },
        {
          type: 'detail-view',
          content: { type: 'input-text', name: 'draftTitle', required: true },
        },
      ],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['name']).toBeDefined();
    expect(nodes['draftTitle']).toBeUndefined();

    const detailNode = (root.regions.body.node as TemplateNode[])[1] as TemplateNode;
    expect(detailNode.validationPlan).toBeDefined();
    const detailNodes = detailNode.validationPlan!.nodes as Record<string, CompiledValidationNode>;
    expect(detailNodes['draftTitle']).toBeDefined();
  });

  it('pools identical behaviors', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: [
        { type: 'input-text', name: 'a' },
        { type: 'input-text', name: 'b' },
      ],
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const nodes = root.validationPlan!.nodes as Record<string, CompiledValidationNode>;

    expect(nodes['a'].behavior).toBe(nodes['b'].behavior);
  });

  it('does not regress to shift/unshift queue traversal on large root inputs', () => {
    const compiler = createSchemaCompiler({
      registry: createRendererRegistry([formRenderer, containerRenderer, inputRenderer]),
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiled = compiler.compile({
      type: 'form',
      body: Array.from({ length: 40 }, (_, index) =>
        createContainerBranch(2, 3, `section${index}`),
      ),
    });

    const root = extractCompiledRoots(compiled) as TemplateNode;
    const rootInput = (
      Array.isArray(root.regions.body.node) ? root.regions.body.node : [root.regions.body.node]
    )
      .filter((node): node is TemplateNode => Boolean(node))
      .map((node) => [node]);

    let shiftCalls = 0;
    let unshiftCalls = 0;
    const originalShift = Array.prototype.shift;
    const originalUnshift = Array.prototype.unshift;

    Object.defineProperty(Array.prototype, 'shift', {
      configurable: true,
      value: function patchedShift(this: unknown[]) {
        shiftCalls += 1;
        return originalShift.call(this);
      },
    });

    Object.defineProperty(Array.prototype, 'unshift', {
      configurable: true,
      value: function patchedUnshift(this: unknown[], ...items: unknown[]) {
        unshiftCalls += 1;
        return originalUnshift.apply(this, items);
      },
    });

    try {
      const model = collectValidationModel(rootInput);
      expect(Object.keys(model?.nodes ?? {})).toHaveLength(1 + 40 * 9);
      expect(shiftCalls).toBe(0);
      expect(unshiftCalls).toBe(0);
    } finally {
      Object.defineProperty(Array.prototype, 'shift', {
        configurable: true,
        value: originalShift,
      });
      Object.defineProperty(Array.prototype, 'unshift', {
        configurable: true,
        value: originalUnshift,
      });
    }
  });
});
