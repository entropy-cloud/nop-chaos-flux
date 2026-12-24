import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ActionSchema, RendererComponentProps, ScopeRef } from '@nop-chaos/flux-core';
import type { TableSchema } from '../schemas.js';
import { useRowQuickEditDraft } from '../table-renderer/use-row-quick-edit-draft.js';
import { useTableQuickEditController } from '../table-renderer/table-quick-edit-controller.js';
import { withProjectExtension } from './projected-scope-fixture.js';

function createStubScope(initial: Record<string, unknown>): ScopeRef & { mergeCalls: Array<Record<string, unknown>> } {
  const data: Record<string, unknown> = { ...initial, $slot: { record: initial, index: 0 } };
  const mergeCalls: Array<Record<string, unknown>> = [];
  return withProjectExtension({
    id: 'row-scope',
    kind: 'item',
    mergeCalls,
    store: {
      getSnapshot: () => data,
      getLastChange: () => ({ paths: ['*'], kind: 'replace', revision: 0 }),
      setSnapshot: () => undefined,
      subscribe: () => () => undefined,
    },
    get: (path: string) => data[path],
    has: (path: string) => path in data,
    readOwn: () => ({ ...data }),
    readVisible: () => ({ ...data }),
    materializeVisible: () => ({ ...data }),
    update: (path: string, value: unknown) => {
      data[path] = value;
    },
    merge: (patch: Record<string, unknown>) => {
      mergeCalls.push(patch);
      Object.assign(data, patch);
    },
    delete: () => undefined,
    parent: undefined,
  }) as unknown as ScopeRef & { mergeCalls: Array<Record<string, unknown>> };
}

const SAVE_ACTION: ActionSchema = { action: 'ajax', args: { url: '/save' } } as unknown as ActionSchema;

describe('P1-MA2.2-006: quick-edit draftVersion & saveGenerationRef guards', () => {
  it('useRowQuickEditDraft flips isRowDirty to false after runSave succeeds without record replacement', async () => {
    const rowScope = createStubScope({ id: '1', name: 'Alice' });
    const helpers = {
      dispatch: vi.fn(async () => ({ ok: true })),
    } as unknown as RendererComponentProps<TableSchema>['helpers'];

    const record = { id: '1', name: 'Alice' };
    const { result } = renderHook(() =>
      useRowQuickEditDraft({ record, rowScope, helpers, saveAction: SAVE_ACTION }),
    );

    act(() => {
      result.current.setFieldValue('name', 'Bob');
    });
    expect(result.current.isRowDirty).toBe(true);

    await act(async () => {
      await result.current.runSave();
    });
    expect(result.current.isRowDirty).toBe(false);
  });

  it('useRowQuickEditDraft ignores stale save response after cancelEditing or unmount', async () => {
    let resolveSave!: (value: { ok: boolean }) => void;
    const helpers = {
      dispatch: vi.fn(
        () =>
          new Promise<{ ok: boolean }>((res) => {
            resolveSave = res;
          }),
      ),
    } as unknown as RendererComponentProps<TableSchema>['helpers'];
    const onSaveError = vi.fn();
    const rowScope = createStubScope({ id: '1', name: 'Alice' });

    const record = { id: '1', name: 'Alice' };
    const { result, unmount } = renderHook(() =>
      useRowQuickEditDraft({
        record,
        rowScope,
        helpers,
        saveAction: SAVE_ACTION,
        onSaveError,
      }),
    );

    act(() => {
      result.current.setFieldValue('name', 'Bob');
    });
    let savePromise!: Promise<void>;
    act(() => {
      savePromise = result.current.runSave();
    });
    expect(result.current.saving).toBe(true);

    act(() => {
      result.current.cancelEditing();
    });
    expect(result.current.saving).toBe(false);

    unmount();

    await act(async () => {
      resolveSave({ ok: true });
      await savePromise;
    });
    expect(rowScope.mergeCalls).toHaveLength(0);
    expect(onSaveError).not.toHaveBeenCalled();
  });

  it('useTableQuickEditController ignores stale save response after record change or unmount', async () => {
    let resolveSave!: (value: { ok: boolean }) => void;
    const helpers = {
      dispatch: vi.fn(
        () =>
          new Promise<{ ok: boolean }>((res) => {
            resolveSave = res;
          }),
      ),
    } as unknown as RendererComponentProps<TableSchema>['helpers'];
    const rowScope = createStubScope({ id: '1', name: 'Alice' });

    const { result, rerender } = renderHook(
      ({ record }) =>
        useTableQuickEditController({
          field: 'name',
          record,
          rowScope,
          helpers,
          saveAction: SAVE_ACTION,
          hasCustomBody: false,
        }),
      { initialProps: { record: { id: '1', name: 'Alice' } } },
    );

    act(() => {
      result.current.handleInlineValueChange('Bob');
    });
    let savePromise!: Promise<void>;
    act(() => {
      savePromise = result.current.runSave();
    });

    // Record swaps to a new row while the previous save is still in flight.
    rerender({ record: { id: '2', name: 'Carol' } });

    await act(async () => {
      resolveSave({ ok: true });
      await savePromise;
    });
    expect(rowScope.mergeCalls).toHaveLength(0);
  });
});
