import { describe, expect, it } from 'vitest';
import type { TemplateNode } from '@nop-chaos/flux-core';
import { extractCompiledRoots, createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from './index.js';
import { collectValidationModel } from './schema-compiler/validation-collection.js';
import {
  containerRenderer,
  createContainerBranch,
  formRenderer,
  inputRenderer,
} from './validation-collection-fixtures.js';

describe('collectValidationModel queue traversal', () => {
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
