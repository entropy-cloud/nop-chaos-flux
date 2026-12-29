import { describe, expect, it } from 'vitest';
import { attachScopeDebugToSchema } from './scope-debug';

describe('attachScopeDebugToSchema', () => {
  it('injects scope-debug into the first top-level form body before falling back to page body', () => {
    const schema = {
      type: 'page',
      body: [
        {
          type: 'form',
          body: [
            {
              type: 'detail-view',
              name: 'summary',
            },
          ],
        },
      ],
    } as const;

    const result = attachScopeDebugToSchema(schema as any, 'Current Scope') as any;

    expect(result.body).toHaveLength(1);
    expect(result.body[0].type).toBe('form');
    expect(result.body[0].body).toHaveLength(2);
    expect(result.body[0].body[1]).toMatchObject({
      type: 'scope-debug',
      title: 'Current Scope',
    });
  });

  it('injects scope-debug directly into form schemas', () => {
    const schema = {
      type: 'form',
      body: [
        {
          type: 'input-text',
          name: 'title',
        },
      ],
    } as const;

    const result = attachScopeDebugToSchema(schema as any, 'Form Scope') as any;

    expect(result.body).toHaveLength(2);
    expect(result.body[1]).toMatchObject({
      type: 'scope-debug',
      title: 'Form Scope',
    });
  });
});

describe('attachScopeDebugToSchema with registry', () => {
  it('skips body injection when the definition has no body region slot', () => {
    const schema = {
      type: 'kanban',
      columnsConfig: [],
    };
    const registry = {
      get: (type: string) =>
        type === 'kanban'
          ? { slots: { data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } } } }
          : undefined,
    } as any;

    const result = attachScopeDebugToSchema(schema as any, 'Board Scope', registry) as any;

    expect(result.body).toBeUndefined();
  });

  it('still injects when the definition declares a body region', () => {
    const schema = {
      type: 'page',
      body: [{ type: 'input-text' }],
    };
    const registry = {
      get: () => ({ slots: { body: { key: 'body', kind: 'region', regionKey: 'body' } } }),
    } as any;

    const result = attachScopeDebugToSchema(schema as any, 'Page Scope', registry) as any;

    expect(result.body).toHaveLength(2);
    expect(result.body[1]).toMatchObject({ type: 'scope-debug', title: 'Page Scope' });
  });
});
