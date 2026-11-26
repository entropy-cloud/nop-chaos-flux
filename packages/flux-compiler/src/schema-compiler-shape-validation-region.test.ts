import { describe, expect, it } from 'vitest';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { makeCompiler } from './schema-compiler-shape-validation-test-utils.js';

describe('shape validation region traversal diagnostics', () => {
  it('traverses value-or-region fields during validation', () => {
    const cardRenderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'card',
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'title' },
          regionKey: 'title',
          valueFallback: true,
        },
      },
    };
    const textRenderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'text',
      slots: {
        text: {
          key: 'text',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'text' },
        },
      },
    };
    const compiler = makeCompiler([cardRenderer, textRenderer]);

    expect(
      compiler.validate?.({ type: 'card', title: { type: 'text', unknownProp: 'val' } } as any, {
        validation: { unknownBarePropertyPolicy: 'warn' },
      }),
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown-property' })]));
  });

  it('does not traverse source carriers on allowSource value-or-region fields', () => {
    const renderer: RendererDefinition = {
      type: 'card',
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
    const compiler = makeCompiler([renderer]);

    expect(
      compiler.validate?.({ type: 'card', title: { type: 'source', action: 'loadTitle' } } as any, {
        validation: { unknownBarePropertyPolicy: 'warn' },
      }),
    ).toEqual([]);
  });

  it('rejects any $-prefixed param names on direct regions during validation', () => {
    const renderer: RendererDefinition = {
      type: 'card',
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
          params: ['$record'],
        },
      },
    };
    const compiler = makeCompiler([renderer, { type: 'text' }]);

    expect(compiler.validate?.({ type: 'card', body: { type: 'text' } })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unhandled-compilation-error',
          message: expect.stringContaining(
            'Names starting with "$" are reserved for slot-frame metadata.',
          ),
        }),
      ]),
    );
  });

  it('preserves compile failure cause on owner-facing validation diagnostics', () => {
    const renderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'text',
      slots: {
        text: {
          key: 'text',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'text' },
        },
      },
    };
    const compiler = makeCompiler([renderer]);

    const diagnostics = compiler.validate?.({ type: 'text', text: '${foo + }' });

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unhandled-compilation-error',
          path: '$.text',
          message: expect.stringContaining('Expression compilation failed:'),
          cause: expect.any(Error),
        }),
      ]),
    );
    expect(
      diagnostics?.find((issue) => issue.code === 'unhandled-compilation-error')?.cause,
    ).toBeInstanceOf(Error);
  });

  it('traverses deep extracted table regions during validation', () => {
    const tableRenderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'table',
      slots: {
        columns: {
          key: 'columns',
          kind: 'prop',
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
          authoring: { displayName: 'Columns' },
        },
      },
    };
    const textRenderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'text',
      slots: {
        text: {
          key: 'text',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'text' },
        },
      },
    };
    const compiler = makeCompiler([tableRenderer, textRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'table',
        columns: [
          {
            name: 'name',
            cell: { type: 'text', unknownProp: 'value', text: 'User ${$slot.record.name}' },
          },
        ],
      } as any,
      {
        validation: { unknownBarePropertyPolicy: 'warn' },
      },
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unknown-property',
          path: '/columns/0/cell/unknownProp',
        }),
      ]),
    );
  });
});
