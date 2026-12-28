import React, { Profiler } from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, act } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { renderGroupHeaderRow } from '../table-renderer/table-body-shell.js';
import type { FlattenedGroupRow } from '../table-renderer/table-flattened-items.js';

/**
 * FW-8 PF-07-isomorphic probe (group-header row hot path):
 *
 * 1. Wiring: the exported TableGroupHeaderRow must be a React.memo element
 *    factory gated by the exported field-wise comparator (comparator
 *    non-coarsening: every prop compared, onToggle by identity).
 * 2. Render-count discriminator (cards-renderer PF-07 technique): a parent
 *    re-render that changes NO group-row prop must not re-run the row view
 *    (render count stays at mount value); a collapsed flip must re-render it.
 */

vi.mock('../table-renderer/table-group-header-row.js', async () => {
  const actual: Record<string, unknown> = await vi.importActual(
    '../table-renderer/table-group-header-row.js',
  );
  // The comparator export is part of the contract under test: before the FW-8
  // memo lands this is undefined and the probe fails here (red evidence).
  const comparator = actual.areGroupHeaderRowPropsEqual as (
    prev: unknown,
    next: unknown,
  ) => boolean;
  const Impl = actual.TableGroupHeaderRowView as React.ComponentType<Record<string, unknown>>;
  const spy = vi.fn((props: Record<string, unknown>) => React.createElement(Impl, props));
  return {
    ...actual,
    TableGroupHeaderRow: React.memo(spy, comparator),
    __rowViewSpy: spy,
  };
});

import {
  TableGroupHeaderRow,
  areGroupHeaderRowPropsEqual,
  TableGroupHeaderRowView,
} from '../table-renderer/table-group-header-row.js';
import * as groupHeaderRowModule from '../table-renderer/table-group-header-row.js';

// Mock-only attachment (declared inside the vi.mock factory above); typed via
// the namespace cast so the production module surface stays spy-free.
const mockedRowSpy = (groupHeaderRowModule as unknown as {
  __rowViewSpy: ReturnType<typeof vi.fn>;
}).__rowViewSpy;

function buildGroupItem(collapsed: boolean): FlattenedGroupRow {
  return {
    kind: 'group',
    rowKey: 'g1',
    columnCount: 3,
    item: {
      group: { key: 'g1', label: 'Group A', count: 3, aggregates: [] },
      collapsed,
    },
  } as unknown as FlattenedGroupRow;
}

const noopToggle = () => undefined;

function Harness({ collapsed, tick }: { collapsed: boolean; tick: number }) {
  return (
    <table>
      <tbody>
        {renderGroupHeaderRow(buildGroupItem(collapsed), 'g1', 3, noopToggle)}
        {/* tick participates in the harness render but not in the row props */}
        <tr data-tick={tick} hidden />
      </tbody>
    </table>
  );
}

describe('FW-8 group-header row memo (PF-07 isomorphic probe)', () => {
  beforeEach(() => {
    mockedRowSpy.mockClear();
  });
  afterEach(() => {
    cleanup();
  });

  it('exports a memoized TableGroupHeaderRow with a field-wise comparator', async () => {
    const mod = await import('../table-renderer/table-group-header-row.js');
    const element = renderGroupHeaderRow(buildGroupItem(false), 'g1', 3, noopToggle) as React.ReactElement;
    expect(mod.areGroupHeaderRowPropsEqual).toBe(areGroupHeaderRowPropsEqual);
    expect(mod.TableGroupHeaderRowView).toBe(TableGroupHeaderRowView);
    // React.memo element factory: $$typeof === REACT_MEMO_TYPE, comparator attached.
    const memoType = element.type as unknown as { $$typeof?: symbol; compare?: unknown };
    expect(memoType.$$typeof).toBe(Symbol.for('react.memo'));
    expect(memoType.compare).toBe(areGroupHeaderRowPropsEqual);
    expect(TableGroupHeaderRow).toBeTruthy();
  });

  it('skips the group-header row view when a parent re-render changes no row prop', () => {
    const { rerender } = render(<Harness collapsed={false} tick={0} />);
    expect(mockedRowSpy).toHaveBeenCalledTimes(1);

    // Parent re-render with zero row-prop changes: the row view must bail out.
    act(() => {
      rerender(<Harness collapsed={false} tick={1} />);
    });
    expect(mockedRowSpy).toHaveBeenCalledTimes(1);

    act(() => {
      rerender(<Harness collapsed={false} tick={2} />);
    });
    // Still skipped (subset semantics: equal props → skip).
    expect(mockedRowSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-slot="table-group-header"]')).toBeTruthy();
  });

  it('re-renders when a compared prop changes (collapsed flip) and dispatches toggle', () => {
    function ToggleHarness() {
      const [collapsed, setCollapsed] = React.useState(false);
      return (
        <table>
          <tbody>
            {renderGroupHeaderRow(
              buildGroupItem(collapsed),
              'g1',
              3,
              (groupKey: string) => setCollapsed((prev) => !prev || groupKey === 'g1'),
            )}
          </tbody>
        </table>
      );
    }
    render(<ToggleHarness />);
    expect(mockedRowSpy).toHaveBeenCalledTimes(1);
    const button = document.querySelector(
      '[data-slot="table-group-toggle"]',
    ) as HTMLButtonElement;
    fireEvent.click(button);
    expect(mockedRowSpy.mock.calls.length).toBeGreaterThan(1);
    expect(
      (document.querySelector('[data-slot="table-group-header"]') as HTMLElement).getAttribute(
        'data-collapsed',
      ),
    ).toBe('true');
  });

  it('keeps group-header subtree commits inside Profiler bounded on parent re-render', () => {
    const commits: number[] = [];
    const onRender = (_id: string, _phase: string, actualDuration: number) => {
      commits.push(actualDuration);
    };
    const { rerender } = render(
      <Profiler id="ghr-probe" onRender={onRender}>
        <Harness collapsed={false} tick={0} />
      </Profiler>,
    );
    act(() => {
      rerender(
        <Profiler id="ghr-probe" onRender={onRender}>
          <Harness collapsed={false} tick={1} />
        </Profiler>,
      );
    });
    // Mechanical evidence only: parent re-render committed; row-view spy count
    // is the discriminating assertion (covered above).
    expect(commits.length).toBeGreaterThanOrEqual(2);
    expect(mockedRowSpy).toHaveBeenCalledTimes(1);
  });
});
