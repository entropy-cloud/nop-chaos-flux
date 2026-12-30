import { describe, expect, it } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { readSurfaceLifecycleId } from '../renderers/form-lifecycle-helpers.js';

/**
 * Unit contract for `readSurfaceLifecycleId` (WI6 §2.6 reader).
 *
 * Foreground (e2e23-p3, crud-demo case 3): the legacy
 * `readVisible().$surface` reader silently returned `undefined` on replica
 * pages because surface-descendant scopes composed in the full page runtime
 * (form data scope → projected `$form` overlay → dialog scope under
 * crud/page-root-validation wrappers) do not reliably prototype-chain the
 * `$surface` locals entry into `readVisible()`. That broke
 * `submitScope: 'surface'` hook resolution → closeOnSubmit auto-close never
 * fired (solo red runId 2026-12-30 batch p3, `_tmp/e2e23-p3/`).
 *
 * These tests lock the reader contract on scope doubles mirroring the two
 * observed runtime view shapes:
 * ① prototype-chained child (readVisible happens to reach `$surface`);
 * ② projected overlay view where `readVisible()` does NOT reach `$surface`
 *    but the chain-aware `get` must (this is the shape that regressed).
 * The deterministic end-to-end repro stays in
 * `tests/e2e/flux/crud-demo.flux-spec.ts` (full page scope wiring).
 */

interface MutableScopeRef extends ScopeRef {
  parent?: ScopeRef | undefined;
}

function makeScope(input: {
  id: string;
  own: Record<string, unknown>;
  parent?: MutableScopeRef;
  /** Overrides readVisible (projected overlay view shape). */
  visible?: Record<string, unknown>;
}): MutableScopeRef {
  const scope: MutableScopeRef = {
    id: input.id,
    path: `$root.${input.id}`,
    parent: input.parent,
    get(path: string): unknown {
      const head = path.split('.')[0];
      if (head in input.own) {
        const rest = path.slice(head.length + 1);
        const value = input.own[head];
        return rest ? (value as Record<string, unknown>)?.[rest] : value;
      }
      return input.parent?.get(path);
    },
    has(path: string): boolean {
      const head = path.split('.')[0];
      if (head in input.own) return true;
      return input.parent?.has(path) ?? false;
    },
    readVisible(): Record<string, unknown> {
      return input.visible ?? input.own;
    },
  } as MutableScopeRef;
  return scope;
}

describe('readSurfaceLifecycleId — WI6 $surface locals reader contract', () => {
  it('① resolves dialogId from a prototype-chained descendant scope', () => {
    const dialog = makeScope({ id: 'dialog', own: { $surface: { params: {}, dialogId: 'dlg-1' } } });
    const formChild = makeScope({ id: 'form', own: { $form: {} }, parent: dialog });
    expect(readSurfaceLifecycleId(formChild)).toBe('dlg-1');
  });

  it('② resolves dialogId when readVisible does NOT reach $surface (overlay-view shape)', () => {
    const dialog = makeScope({ id: 'dialog', own: { $surface: { params: {}, dialogId: 'dlg-2' } } });
    // Projected overlay shape: readVisible is the overlay view (own keys
    // only), while get() still resolves through the chain.
    const formChild = makeScope({
      id: 'form',
      own: { $form: {} },
      parent: dialog,
      visible: { $form: {} },
    });
    expect(formChild.readVisible().$surface).toBeUndefined();
    expect(readSurfaceLifecycleId(formChild)).toBe('dlg-2');
  });

  it('③ falls back to drawerId when only drawerId is published', () => {
    const drawer = makeScope({ id: 'drawer', own: { $surface: { params: {}, dialogId: 'drw-1', drawerId: 'drw-1' } } });
    const formChild = makeScope({ id: 'form', own: {}, parent: drawer });
    expect(readSurfaceLifecycleId(formChild)).toBe('drw-1');
  });

  it('④ returns undefined when no surface ancestor publishes a lifecycle id', () => {
    const page = makeScope({ id: 'page', own: { $crud: {} } });
    const formChild = makeScope({ id: 'form', own: {}, parent: page });
    expect(readSurfaceLifecycleId(formChild)).toBeUndefined();
    expect(readSurfaceLifecycleId(page)).toBeUndefined();
  });

  it('⑤ ignores non-string lifecycle ids', () => {
    const dialog = makeScope({ id: 'dialog', own: { $surface: { params: {}, dialogId: 42 } } });
    expect(readSurfaceLifecycleId(dialog)).toBeUndefined();
  });
});
