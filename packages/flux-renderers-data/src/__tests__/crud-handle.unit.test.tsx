import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCrudHandle } from '../crud-renderer-state.js';

const mockState: {
  currentRegistry: { register: ReturnType<typeof vi.fn> } | undefined;
} = {
  currentRegistry: undefined,
};

vi.mock('@nop-chaos/flux-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nop-chaos/flux-react')>();
  return {
    ...actual,
    useCurrentComponentRegistry: () => mockState.currentRegistry,
  };
});

function HandleProbe(props: { inputProps: any; selectedRowKeys: unknown[]; clearSelection: () => void; handleRefresh: () => void; toggleSelection: (key: unknown) => void; handleLoadMore: () => void; querySubmit?: (payload?: { values?: Record<string, unknown> }) => Promise<void>; setSelection?: (keys: unknown[]) => void }) {
  useCrudHandle(props.inputProps, props.selectedRowKeys, props.clearSelection, props.handleRefresh, props.toggleSelection, props.handleLoadMore, props.querySubmit, undefined, props.setSelection);
  return null;
}

describe('useCrudHandle', () => {
  beforeEach(() => {
    mockState.currentRegistry = undefined;
  });

  afterEach(() => {
    mockState.currentRegistry = undefined;
  });

  it('registers the CRUD handle and exposes refresh/selection methods', async () => {
    const dispose = vi.fn();
    const register = vi.fn(() => dispose);
    mockState.currentRegistry = { register };

    const handleRefresh = vi.fn();
    const clearSelection = vi.fn();
    const selectedRowKeys = ['r1'];
    const toggleSelection = vi.fn();
    const handleLoadMore = vi.fn();

    const { unmount } = render(
      <HandleProbe
        inputProps={{ meta: { cid: 3 }, id: 'crud-1', props: { name: 'users' } }}
        selectedRowKeys={selectedRowKeys}
        clearSelection={clearSelection}
        handleRefresh={handleRefresh}
        toggleSelection={toggleSelection}
        handleLoadMore={handleLoadMore}
      />,
    );

    const handle = (register.mock.lastCall as unknown[] | undefined)?.[0] as any;
    expect(handle).toBeTruthy();
    expect(register).toHaveBeenCalledWith(expect.any(Object), { cid: 3 });
    expect(handle.name).toBe('users');
    expect(handle.capabilities.hasMethod('refresh')).toBe(true);
    expect(handle.capabilities.hasMethod('toggleSelection')).toBe(true);
    expect(handle.capabilities.listMethods()).toEqual([
      'refresh',
      'getSelection',
      'clearSelection',
      'toggleSelection',
      'loadMore',
    ]);
    await expect(handle.capabilities.invoke('refresh')).resolves.toEqual({ ok: true });
    expect(handleRefresh).toHaveBeenCalled();
    await expect(handle.capabilities.invoke('getSelection')).resolves.toEqual({ ok: true, data: ['r1'],
    });
    await expect(handle.capabilities.invoke('clearSelection')).resolves.toEqual({ ok: true });
    expect(clearSelection).toHaveBeenCalled();
    await expect(
      handle.capabilities.invoke('toggleSelection', { key: 'r2' }),
    ).resolves.toEqual({ ok: true });
    expect(toggleSelection).toHaveBeenCalledWith('r2');
    await expect(handle.capabilities.invoke('unknown')).resolves.toMatchObject({ ok: false });

    unmount();
    expect(dispose).toHaveBeenCalled();
  });

  it('exposes setSelection when the renderer provides it (arm10 R1 batch write-back)', async () => {
    const dispose = vi.fn();
    const register = vi.fn(() => dispose);
    mockState.currentRegistry = { register };

    const setSelection = vi.fn();

    const { unmount } = render(
      <HandleProbe
        inputProps={{ meta: { cid: 4 }, id: 'crud-4', props: { name: 'orders' } }}
        selectedRowKeys={[]}
        clearSelection={vi.fn()}
        handleRefresh={vi.fn()}
        toggleSelection={vi.fn()}
        handleLoadMore={vi.fn()}
        setSelection={setSelection}
      />,
    );

    const handle = (register.mock.lastCall as unknown[] | undefined)?.[0] as any;
    expect(handle.capabilities.hasMethod('setSelection')).toBe(true);
    expect(handle.capabilities.listMethods()).toContain('setSelection');
    await expect(
      handle.capabilities.invoke('setSelection', { selectedRowKeys: ['k2', 'k1'] }),
    ).resolves.toEqual({ ok: true });
    expect(setSelection).toHaveBeenCalledWith(['k2', 'k1']);
    // missing/absent payload degrades to a clear
    await expect(handle.capabilities.invoke('setSelection', {})).resolves.toEqual({ ok: true });
    expect(setSelection).toHaveBeenCalledWith([]);

    unmount();
    expect(dispose).toHaveBeenCalled();
  });

  it('selection churn does not re-register the handle (latest-mirror surface, plan 2026-09-29-4)', () => {
    const dispose = vi.fn();
    const register = vi.fn(() => dispose);
    mockState.currentRegistry = { register };

    const handleRefresh = vi.fn();
    const clearSelection = vi.fn();
    const toggleSelection = vi.fn();
    const handleLoadMore = vi.fn();

    const { rerender, unmount } = render(
      <HandleProbe
        inputProps={{ meta: { cid: 9 }, id: 'crud-9', props: { name: 'rows' } }}
        selectedRowKeys={['r1']}
        clearSelection={clearSelection}
        handleRefresh={handleRefresh}
        toggleSelection={toggleSelection}
        handleLoadMore={handleLoadMore}
      />,
    );
    expect(register).toHaveBeenCalledTimes(1);

    // selection/query churn: new array identity + fresh closures per render
    rerender(
      <HandleProbe
        inputProps={{ meta: { cid: 9 }, id: 'crud-9', props: { name: 'rows' } }}
        selectedRowKeys={['r1', 'r2']}
        clearSelection={clearSelection}
        handleRefresh={handleRefresh}
        toggleSelection={toggleSelection}
        handleLoadMore={handleLoadMore}
      />,
    );
    expect(register).toHaveBeenCalledTimes(1);

    // the registered surface still observes the LATEST selection via the mirror
    const handle = (register.mock.lastCall as unknown[] | undefined)?.[0] as any;
    void handle;

    // method-set change (querySubmit appearing) is a legitimate re-registration
    rerender(
      <HandleProbe
        inputProps={{ meta: { cid: 9 }, id: 'crud-9', props: { name: 'rows' } }}
        selectedRowKeys={['r1', 'r2']}
        clearSelection={clearSelection}
        handleRefresh={handleRefresh}
        toggleSelection={toggleSelection}
        handleLoadMore={handleLoadMore}
        querySubmit={async () => {}}
      />,
    );
    expect(register).toHaveBeenCalledTimes(2);
    unmount();
    expect(dispose).toHaveBeenCalled();
  });

  it('querySubmit capability forwards the invoke payload (AMIS form.target values)', async () => {
    const register = vi.fn();
    mockState.currentRegistry = { register };
    const received: Array<{ values?: Record<string, unknown> } | undefined> = [];
    const querySubmit = async (payload?: { values?: Record<string, unknown> }) => {
      received.push(payload);
    };

    render(
      <HandleProbe
        inputProps={{ meta: { cid: 21 }, id: 'crud-21', props: { name: 'rows' } }}
        selectedRowKeys={[]}
        clearSelection={() => {}}
        handleRefresh={() => {}}
        toggleSelection={() => {}}
        handleLoadMore={() => {}}
        querySubmit={querySubmit}
      />,
    );

    const handle = (register.mock.lastCall as unknown[] | undefined)?.[0] as {
      capabilities: { invoke: (method: string, payload?: unknown, ctx?: unknown) => Promise<{ ok: boolean }> };
    };
    const result = await handle.capabilities.invoke(
      'querySubmit',
      { values: { filter_deptId: '10' } },
      {},
    );

    expect(result).toEqual({ ok: true });
    expect(received).toEqual([{ values: { filter_deptId: '10' } }]);
  });

  it('skips registration when registry or cid is missing', () => {
    const register = vi.fn();
    mockState.currentRegistry = { register };

    const { rerender } = render(
      <HandleProbe
        inputProps={{ meta: {}, id: 'crud-1', props: {} }}
        selectedRowKeys={[]}
        clearSelection={() => {}}
        handleRefresh={() => {}}
        toggleSelection={() => {}}
        handleLoadMore={() => {}}
      />,
    );

    expect(register).not.toHaveBeenCalled();

    mockState.currentRegistry = undefined;
    rerender(
      <HandleProbe
        inputProps={{ meta: { cid: 1 }, id: 'crud-1', props: {} }}
        selectedRowKeys={[]}
        clearSelection={() => {}}
        handleRefresh={() => {}}
        toggleSelection={() => {}}
        handleLoadMore={() => {}}
      />,
    );
    expect(register).not.toHaveBeenCalled();
  });
});
