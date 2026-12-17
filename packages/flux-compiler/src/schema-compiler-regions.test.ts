import { describe, expect, it } from 'vitest';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createRendererRegistry, validateRegionParams } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from './index.js';
import { installBindings, bindComponent, toRendererBindings } from '@nop-chaos/flux-react-bindings';

describe('schema-compiler regions', () => {
  it('rejects any $-prefixed region param name', () => {
    expect(() => validateRegionParams(['$record'], '$.body')).toThrow(
      'Names starting with "$" are reserved for slot-frame metadata.',
    );
  });

  it('rejects any $-prefixed nested fieldRules region param name through the unified pipeline', () => {
    const tabsFixture: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'tabs-fixture',
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                title: {
                  kind: 'region',
                  regionKey: 'titleRegionKey',
                  params: ['$item'],
                },
              },
            },
          },
          authoring: { displayName: 'Items' },
        },
      },
    };
    const textRenderer: RendererDefinition = {
      type: 'text',
    };
    const registry = installBindings(
      createRendererRegistry(),
      toRendererBindings([
        bindComponent(tabsFixture, () => null),
        bindComponent(textRenderer, () => null),
      ]),
    );
    const compiler = createSchemaCompiler({
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    expect(() =>
      compiler.compile({
        type: 'tabs-fixture',
        items: [{ title: { type: 'text', text: 'Hello' } }],
      }),
    ).toThrow('Names starting with "$" are reserved for slot-frame metadata.');
  });
});
