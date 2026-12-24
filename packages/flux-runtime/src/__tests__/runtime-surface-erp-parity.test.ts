/**
 * WI6 Phase 3 — ERP pattern parity scenarios (design §2.6, surface-owner.md
 * §Scope And Data Initialization). Scenario-level characterization for the
 * three measured ERP patterns:
 *
 * - `args.data → 内层 queryForm filter_<key>` (35 处): data lands as the
 *   surface scope init patch; an inner (queryForm stand-in) scope reads it
 *   through the lexical chain; close→reopen takes the NEW data (one-shot,
 *   non-rebinding).
 * - `args.name: main` aside form → `crud-grid` (42 处): the surface form
 *   registration chain (`setSurfaceForm` / `getSurfaceForm`) resolves the
 *   surface id through the `$surface` locals channel (the renderer-helpers
 *   dispatch merge reads exactly this way).
 * - `${id}` row-scope inheritance (861 处 red-line): a drawer opened from an
 *   isolated row scope inherits row fields by default (no isolate);
 *   `isolate: true` cuts the chain.
 */
import { describe, expect, it } from 'vitest';
import { createRendererRegistry, type ScopeRef } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '../index.js';
import { pageRenderer, textRenderer, env } from './test-fixtures.js';
import { createItemScope } from '../state-kernel/item-scope.js';

function setup(pageData: Record<string, unknown> = {}) {
  const registry = createRendererRegistry([pageRenderer, textRenderer]);
  const runtime = createRendererRuntime({
    registry,
    env,
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
  const page = runtime.createPageRuntime(pageData);
  const surfaceRuntime = runtime.createSurfaceRuntime();
  return { runtime, page, surfaceRuntime };
}

/** The renderer-helpers dispatch merge resolution (renderer-helpers.ts). */
function resolveSurfaceIdFromHelpersChain(scope: ScopeRef): string | undefined {
  const surfaceLocals = scope.readVisible()?.$surface as
    | { dialogId?: unknown; drawerId?: unknown }
    | undefined;
  return typeof surfaceLocals?.dialogId === 'string'
    ? surfaceLocals.dialogId
    : typeof surfaceLocals?.drawerId === 'string'
      ? surfaceLocals.drawerId
      : undefined;
}

describe('WI6 ERP parity — args.data → 内层 queryForm filter_<key> (35 处 pattern)', () => {
  it('data lands as the surface init patch and the inner queryForm scope reads filter_<key>', async () => {
    const { runtime, page, surfaceRuntime } = setup();
    await runtime.dispatch(
      {
        action: 'openDialog',
        args: {
          title: 'Query dialog',
          data: { filter_orderNo: 'A-1', filter_status: 'open' },
          body: [{ type: 'text', text: 'Body' }],
        },
      },
      { runtime, scope: page.scope, page, surfaceRuntime },
    );

    const surfaceScope = surfaceRuntime.store.getState().entries[0]!.scope;
    // init patch semantics: data keys are the surface scope's own fields.
    expect(surfaceScope.readOwn()).toEqual({ filter_orderNo: 'A-1', filter_status: 'open' });

    // inner queryForm stand-in scope derived from the surface scope.
    const queryFormScope = runtime.createChildScope(surfaceScope, {});
    expect(queryFormScope.get('filter_orderNo')).toBe('A-1');
    expect(queryFormScope.materializeVisible().filter_status).toBe('open');
  });

  it('closing and reopening takes the NEW data (one-shot, non-rebinding)', async () => {
    const { runtime, page, surfaceRuntime } = setup();
    await runtime.dispatch(
      {
        action: 'openDialog',
        args: { title: 'Query dialog', data: { filter_orderNo: 'A-1' }, body: [] },
      },
      { runtime, scope: page.scope, page, surfaceRuntime },
    );
    const first = surfaceRuntime.store.getState().entries[0]!;
    expect(first.scope.get('filter_orderNo')).toBe('A-1');

    surfaceRuntime.close(first.id);
    expect(surfaceRuntime.store.getState().entries).toHaveLength(0);

    await runtime.dispatch(
      {
        action: 'openDialog',
        args: { title: 'Query dialog', data: { filter_orderNo: 'B-2' }, body: [] },
      },
      { runtime, scope: page.scope, page, surfaceRuntime },
    );
    const second = surfaceRuntime.store.getState().entries[0]!;
    expect(second.id).not.toBe(first.id);
    expect(second.scope.get('filter_orderNo')).toBe('B-2');
  });
});

describe('WI6 ERP parity — args.name: main aside form → crud-grid (42 处 pattern)', () => {
  it('surface form registration resolves through the $surface channel from an inner scope', async () => {
    const { runtime, page, surfaceRuntime } = setup();
    await runtime.dispatch(
      {
        action: 'openDialog',
        args: { title: 'Crud dialog', data: { filter_key: 'k1' }, body: [] },
      },
      { runtime, scope: page.scope, page, surfaceRuntime },
    );

    const surfaceScope = surfaceRuntime.store.getState().entries[0]!.scope;
    const crudGridScope = runtime.createChildScope(surfaceScope, {});

    // The aside form registers itself as the surface's submittable form
    // (form.tsx) — addressing via the `$surface` locals channel.
    const ownedForm = { name: 'main-aside-form' };
    const surfaceId = resolveSurfaceIdFromHelpersChain(crudGridScope);
    expect(surfaceId).toBeTruthy();
    surfaceRuntime.setSurfaceForm!(surfaceId!, ownedForm as never);

    // The dispatch-time helpers merge (renderer-helpers.ts) resolves the same
    // form for actions fired from inside the crud grid.
    expect(surfaceRuntime.getSurfaceForm!(resolveSurfaceIdFromHelpersChain(surfaceScope)!)).toBe(
      ownedForm,
    );
    expect(surfaceRuntime.getSurfaceForm!(surfaceId!)).toBe(ownedForm);
  });

  it('drawer lifecycle ids address the surface form chain the same way', async () => {
    const { runtime, page, surfaceRuntime } = setup();
    await runtime.dispatch(
      {
        action: 'openDrawer',
        args: { title: 'Crud drawer', body: [] },
      },
      { runtime, scope: page.scope, page, surfaceRuntime },
    );
    const drawerScope = surfaceRuntime.store.getState().entries[0]!.scope;
    const surfaceId = resolveSurfaceIdFromHelpersChain(drawerScope);
    expect(surfaceId).toBe(surfaceRuntime.store.getState().entries[0]!.id);
    const ownedForm = { name: 'drawer-form' };
    surfaceRuntime.setSurfaceForm!(surfaceId!, ownedForm as never);
    expect(surfaceRuntime.getSurfaceForm!(surfaceId!)).toBe(ownedForm);
  });
});

describe('WI6 ERP parity — ${id} row-scope inheritance (861 处 red-line)', () => {
  function makeRowScope(runtime: ReturnType<typeof createRendererRuntime>, page: ReturnType<ReturnType<typeof createRendererRuntime>['createPageRuntime']>) {
    const rowScope = createItemScope(page.scope, {
      collectionPath: 'rows',
      itemKey: 'r1',
      index: 0,
      record: { id: 'ROW-42', name: 'row-name' },
      isolated: true,
      source: 'row',
      createScope: (payload, options) =>
        runtime.createChildScope(page.scope, payload, {
          scopeKey: options.scopeKey,
          pathSuffix: options.pathSuffix,
          isolate: options.isolate,
          source: options.source,
        }),
    });
    return rowScope;
  }

  it('drawer opened from a row scope (default, no isolate) inherits the row ${id} field', async () => {
    const { runtime, page, surfaceRuntime } = setup({ pageOnly: 'root' });
    const rowScope = makeRowScope(runtime, page);

    await runtime.dispatch(
      {
        action: 'openDrawer',
        args: { title: 'Row drawer', body: [] },
      },
      { runtime, scope: rowScope, page, surfaceRuntime },
    );

    const drawerScope = surfaceRuntime.store.getState().entries[0]!.scope;
    // The row scope itself is isolated, so the chain reaches row fields but
    // stops there (page-level fields are NOT reachable through an isolated
    // row — the inheritance that matters for `${id}` is the row's own).
    expect(drawerScope.get('id')).toBe('ROW-42');
    expect(drawerScope.readVisible().id).toBe('ROW-42');
    expect(drawerScope.readVisible().name).toBe('row-name');
    expect(drawerScope.get('pageOnly')).toBeUndefined();
  });

  it('drawer with isolate: true cuts the row-scope chain', async () => {
    const { runtime, page, surfaceRuntime } = setup();
    const rowScope = makeRowScope(runtime, page);

    await runtime.dispatch(
      {
        action: 'openDrawer',
        args: { title: 'Isolated drawer', isolate: true, body: [] },
      },
      { runtime, scope: rowScope, page, surfaceRuntime },
    );

    const drawerScope = surfaceRuntime.store.getState().entries[0]!.scope;
    expect(drawerScope.isolate).toBe(true);
    expect(drawerScope.get('id')).toBeUndefined();
    expect(drawerScope.get('$surface.drawerId')).toBe(
      surfaceRuntime.store.getState().entries[0]!.id,
    );
  });
});
