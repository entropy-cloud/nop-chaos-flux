import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTableSelection, type UseTableSelectionOptions } from '../table-renderer/use-table-selection.js';
import { buildTableRowEntries } from '../table-renderer/table-data.js';

vi.mock('@nop-chaos/flux-react', async () => {
  const { withItemScopeExtension } = await import('./item-scope-fixture.js');
  const mockedRowOwnerScopeHolder = { scope: null as import('@nop-chaos/flux-core').ScopeRef | null };
  return {
  // M1a Phase 2 install-channel stubs: definition modules imported through
  // the mock chain construct bindings; these tests never render via install.
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
    asReactNode: (value: unknown) => value as object,
  useRenderScope: () => mockedRowOwnerScopeHolder.scope ?? (mockedRowOwnerScopeHolder.scope = withItemScopeExtension({ update: vi.fn() })),
  useScopeSelector: () => undefined,

  // RM-11 plan 613: ownership hooks delegate to the shared primitive —
  // emulate its inactive/local read as undefined (matches this file's scope emulation).
  useOwnershipScopeValue: () => undefined,
  };
});

function createSpyHelpers() {
  const created: string[] = [];
  const disposed: string[] = [];
  let scopeCounter = 0;
  const helpers = {
    createScope: vi.fn((patch: Record<string, unknown>) => {
      const id = `checkable-scope-${scopeCounter++}`;
      created.push(id);
      return {
        id,
        get(key: string) {
          return (patch as Record<string, unknown>)[key];
        },
        has(key: string) {
          return key in patch;
        },
      };
    }),
    disposeScope: vi.fn((id: string) => {
      disposed.push(id);
    }),
    evaluate: vi.fn((target: unknown, scope: { get: (key: string) => unknown }) => {
      const wrapped = String(target);
      const inner = wrapped.startsWith('${') ? wrapped.slice(2, -1).trim() : wrapped;
      return scope.get(inner);
    }),
  };
  return { created, disposed, helpers };
}

function SelectionProbe(props: {
  schemaProps: any;
  source: Array<Record<string, any>>;
  helpers?: any;
  resolveRowScope?: UseTableSelectionOptions['resolveRowScope'];
  onReady: (value: any) => void;
}) {
  const rows = buildTableRowEntries(props.source, props.schemaProps.rowKey);
  const api = useTableSelection(
    props.schemaProps,
    rows,
    undefined,
    props.helpers,
    props.resolveRowScope ? { resolveRowScope: props.resolveRowScope } : undefined,
  );
  React.useEffect(() => {
    props.onReady(api);
  });
  return null;
}

afterEach(() => {
  cleanup();
});

describe('useTableSelection checkableWhen — persistent scope reuse', () => {
  it('evaluates against resolved row scopes without create/dispose (perf P11)', () => {
    const { created, disposed, helpers } = createSpyHelpers();
    let api: any;

    const persistentScopes = new Map<string, { id: string; get: (key: string) => unknown }>();
    const resolveRowScope = (cacheKey: string) => {
      let scope = persistentScopes.get(cacheKey);
      if (!scope) {
        scope = {
          id: `persistent-${cacheKey}`,
          get: (key: string) => (key === 'enabled' ? cacheKey !== 'r2' : undefined),
        };
        persistentScopes.set(cacheKey, scope);
      }
      return scope;
    };

    render(
      <SelectionProbe
        schemaProps={{
          rowSelection: {
            type: 'checkbox',
            checkableWhen: 'enabled',
          },
        }}
        source={[
          { id: 'r1', enabled: true },
          { id: 'r2', enabled: false },
        ]}
        helpers={helpers as any}
        resolveRowScope={resolveRowScope as UseTableSelectionOptions['resolveRowScope']}
        onReady={(value) => {
          api = value;
        }}
      />,
    );

    expect(api.isRowCheckable('r1')).toBe(true);
    expect(api.isRowCheckable('r2')).toBe(false);
    // Persistent scopes answered every row — no throwaway scope churn.
    expect(created.length).toBe(0);
    expect(disposed.length).toBe(0);
  });

  // WA-data-009: checkableWhen evaluation failures previously degraded to
  // not-checkable with zero observable trace — pin the dev warn-once.
  it('surfaces a warn-once when checkableWhen evaluation throws (WA-data-009)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let api: any;
    const throwingHelpers = {
      createScope: vi.fn((patch: Record<string, unknown>) => ({
        id: 'throwing-scope',
        get: (key: string) => (patch as Record<string, unknown>)[key],
        has: (key: string) => key in patch,
      })),
      disposeScope: vi.fn(),
      evaluate: vi.fn(() => {
        throw new Error('boom');
      }),
    };
    render(
      <SelectionProbe
        schemaProps={{
          rowSelection: {
            type: 'checkbox',
            checkableWhen: 'enabled',
          },
        }}
        source={[{ id: 'r1' }, { id: 'r2' }]}
        helpers={throwingHelpers as any}
        resolveRowScope={
          ((cacheKey: string) => ({
            id: `persistent-${cacheKey}`,
            get: () => true,
          })) as unknown as UseTableSelectionOptions['resolveRowScope']
        }
        onReady={(value) => {
          api = value;
        }}
      />,
    );

    expect(api.isRowCheckable('r1')).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('checkableWhen'));
    warn.mockRestore();
  });

  it('falls back to create/dispose for rows the resolver does not cover', () => {
    const { created, disposed, helpers } = createSpyHelpers();
    let api: any;

    render(
      <SelectionProbe
        schemaProps={{
          rowSelection: {
            type: 'checkbox',
            checkableWhen: 'enabled',
          },
        }}
        source={[{ id: 'r1', enabled: true }]}
        helpers={helpers as any}
        resolveRowScope={() => undefined}
        onReady={(value) => {
          api = value;
        }}
      />,
    );

    expect(api.isRowCheckable('r1')).toBe(true);
    expect(created.length).toBe(1);
    expect(disposed).toEqual(created);
  });
});

describe('useTableSelection checkableWhen — one-shot scope pairing', () => {
  it('creates and disposes one scope per row while evaluating checkableWhen (09-01)', () => {
    const { created, disposed, helpers } = createSpyHelpers();
    let api: any;

    render(
      <SelectionProbe
        schemaProps={{
          rowSelection: {
            type: 'checkbox',
            checkableWhen: 'enabled',
          },
        }}
        source={[
          { id: 'r1', enabled: true },
          { id: 'r2', enabled: false },
        ]}
        helpers={helpers as any}
        onReady={(value) => {
          api = value;
        }}
      />,
    );

    expect(api.isRowCheckable('r1')).toBe(true);
    expect(api.isRowCheckable('r2')).toBe(false);
    expect(api.isRowCheckable('missing')).toBe(false);

    expect(created.length).toBe(2);
    expect(disposed).toEqual(created);
  });

  it('does not create any scope when checkableWhen is absent', () => {
    const { created, helpers } = createSpyHelpers();
    let api: any;

    render(
      <SelectionProbe
        schemaProps={{
          rowSelection: { type: 'checkbox' },
        }}
        source={[{ id: 'r1' }]}
        helpers={helpers as any}
        onReady={(value) => {
          api = value;
        }}
      />,
    );

    expect(api.isRowCheckable('r1')).toBe(true);
    expect(created.length).toBe(0);
  });
});
