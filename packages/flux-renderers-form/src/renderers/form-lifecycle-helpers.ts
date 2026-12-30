import { reportRuntimeHostIssue, type RendererRuntime, type ScopeRef } from '@nop-chaos/flux-core';

export function createFormLifecycleScope(
  scope: ScopeRef,
  importBindings: Readonly<Record<string, unknown>>,
  _formName: string | undefined,
  _getFormValues: () => Record<string, unknown>,
): ScopeRef {
  const hasImports = Object.keys(importBindings).length > 0;

  if (!hasImports) {
    return scope;
  }

  let visibleView: Record<string, unknown> | undefined;
  let materialized: Record<string, unknown> | undefined;

  function getDynamicBindings(): Record<string, unknown> {
    return { ...importBindings };
  }

  return {
    id: scope.id,
    path: scope.path,
    parent: scope.parent,
    store: scope.store,
    get value() {
      return this.readVisible();
    },
    get(path) {
      const bindings = getDynamicBindings();
      if (Object.prototype.hasOwnProperty.call(bindings, path)) {
        return bindings[path];
      }

      return scope.get(path);
    },
    has(path) {
      const bindings = getDynamicBindings();
      if (Object.prototype.hasOwnProperty.call(bindings, path)) {
        return true;
      }

      return scope.has(path);
    },
    readOwn() {
      return scope.readOwn();
    },
    readVisible() {
      const bindings = getDynamicBindings();
      visibleView = Object.assign(
        Object.create(scope.readVisible()) as Record<string, unknown>,
        bindings,
      );

      return visibleView as Record<string, any>;
    },
    materializeVisible() {
      const bindings = getDynamicBindings();
      materialized = {
        ...scope.materializeVisible(),
        ...bindings,
      };

      return materialized as Record<string, any>;
    },
    update(path, value) {
      scope.update(path, value);
    },
    merge(data) {
      scope.merge(data);
    },
    replace(data) {
      scope.replace?.(data);
    },
  };
}

/**
 * WI6 (design §2.6): resolve the enclosing surface lifecycle id through the
 * `$surface` locals channel. Readers MUST go through the chain-aware
 * `scope.get` (same channel as `use-render-fragment`): `$surface` is
 * registered on the surface scope itself, and non-projected child scopes
 * (e.g. form data scopes) do not prototype-chain it into their
 * `readVisible()` view — a `readVisible().$surface` read silently returns
 * `undefined` there and breaks `submitScope: 'surface'` hook resolution.
 */
export function resolveLifecycleWriteScope(parentScope: ScopeRef): ScopeRef {
  // WI6 (design §2.6): surface-shell detection reads the `$surface` locals
  // channel (the legacy flat `visible.dialogId/.drawerId` fields are gone).
  const readSurfaceShell = (visible: Record<string, unknown> | undefined): boolean => {
    const surfaceLocals = visible?.$surface as { dialogId?: unknown; drawerId?: unknown } | undefined;
    return typeof surfaceLocals?.dialogId === 'string' || typeof surfaceLocals?.drawerId === 'string';
  };
  const visible = parentScope.readVisible() as Record<string, unknown> | undefined;
  const parentVisible = parentScope.parent?.readVisible() as Record<string, unknown> | undefined;
  const looksLikeSurfaceShell = readSurfaceShell(visible);
  const parentLooksLikeSurfaceShell = readSurfaceShell(parentVisible);

  return looksLikeSurfaceShell && parentScope.parent && !parentLooksLikeSurfaceShell
    ? parentScope.parent
    : parentScope;
}

/**
 * WI6 (design §2.6): resolve the enclosing surface lifecycle id through the
 * `$surface` locals channel. Readers MUST go through the chain-aware
 * `scope.get` (same channel as `use-render-fragment`): `$surface` is
 * registered on the surface scope itself, and surface-descendant scopes
 * composed in the full page runtime (form data scopes over projected
 * overlays under crud/validation-owner wrappers) do not reliably
 * prototype-chain it into their `readVisible()` view — a
 * `readVisible().$surface` read silently returns `undefined` there and
 * breaks `submitScope: 'surface'` hook resolution (closeOnSubmit
 * auto-close, onSubmitSuccess/onSubmitError hooks) on replica pages.
 * Unit contract: form-surface-lifecycle-id.test.ts; deterministic repro:
 * tests/e2e/flux/crud-demo.flux-spec.ts case 3 (solo red runId p3 batch).
 */
export function readSurfaceLifecycleId(scope: ScopeRef): string | undefined {
  const dialogId = scope.get('$surface.dialogId');
  if (typeof dialogId === 'string') return dialogId;
  const drawerId = scope.get('$surface.drawerId');
  return typeof drawerId === 'string' ? drawerId : undefined;
}

export function reportFormInitActionError(
  runtime: RendererRuntime,
  path: string,
  error: unknown,
  message = 'Form initAction failed',
) {
  reportRuntimeHostIssue({
    env: runtime.env,
    level: 'error',
    message,
    error,
    phase: 'action',
    path,
  });
}
