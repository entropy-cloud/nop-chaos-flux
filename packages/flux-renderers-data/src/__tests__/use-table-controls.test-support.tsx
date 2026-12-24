import { getIn } from '@nop-chaos/flux-core';
import React from 'react';
import { vi } from 'vitest';
import {
  useTableExpand,
  useTableFilter,
  useTablePagination,
  useTableSelection,
  useTableSort,
} from '../table-renderer/use-table-controls.js';
import { buildTableRowEntries } from '../table-renderer/table-data.js';

export const mockScopeState: { data: Record<string, unknown> } = {
  data: {},
};
export const renderScopeUpdate = vi.fn();

vi.mock('@nop-chaos/flux-react', async () => {
  const { withItemScopeExtension } = await import('./item-scope-fixture.js');
  const mockedRowOwnerScopeHolder = { scope: null as import('@nop-chaos/flux-core').ScopeRef | null };
  return {
    asReactNode: (value: unknown) => value as object,
  // M1a Phase 2 install-channel stubs: definition files imported through the
  // mock chain construct bindings; these tests never render via install.
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
  useRenderScope: () => mockedRowOwnerScopeHolder.scope ?? (mockedRowOwnerScopeHolder.scope = withItemScopeExtension({ update: renderScopeUpdate })),
  useScopeSelector: (selector: (value: Record<string, unknown>) => unknown) =>
    selector(mockScopeState.data),
  // RM-11 plan 613: ownership hooks delegate to the shared primitive —
  // emulate the primitive read (custom select, default getIn(statePath)) via
  // the same scope-state mock.
  useOwnershipScopeValue: (
    ownership: string,
    statePath: string | undefined,
    read?: { select?: (data: unknown) => unknown },
  ) =>
    ownership === 'scope' && statePath
      ? read?.select
        ? read.select(mockScopeState.data)
        : getIn(mockScopeState.data, statePath)
      : undefined,
  };
});

export function resetTableControlTestState() {
  mockScopeState.data = {};
  renderScopeUpdate.mockReset();
}

export function createHelpers() {
  let scopeCounter = 0;
  return {
    createScope: vi.fn((value: unknown, options?: unknown) => {
      const scope: {
        id: string;
        value: unknown;
        options?: unknown;
        __registerLocals__?: (locals: Record<string, unknown>) => void;
      } = {
        id: `test-scope-${scopeCounter++}`,
        value,
        options,
      };
      // WI5: the unified locals frame registers through the runtime's internal
      // extension; the fake mirrors it by folding the frame into `value`.
      scope.__registerLocals__ = (locals: Record<string, unknown>) => {
        scope.value = { ...(scope.value as Record<string, unknown>), ...locals };
      };
      return scope;
    }),
    evaluate: vi.fn((target: unknown) => target),
    disposeScope: vi.fn(),
  } as any;
}

export function PaginationProbe(props: {
  schemaProps: any;
  onPageChange?: any;
  helpers?: any;
  onReady: (value: any) => void;
}) {
  const api = useTablePagination(
    props.schemaProps,
    props.onPageChange,
  );
  React.useEffect(() => {
    props.onReady(api);
  });
  return null;
}

export function SelectionProbe(props: {
  schemaProps: any;
  source: Array<Record<string, any>>;
  onSelectionChange?: any;
  helpers?: any;
  onReady: (value: any) => void;
}) {
  const rows = buildTableRowEntries(props.source, props.schemaProps.rowKey);
  const api = useTableSelection(
    props.schemaProps,
    rows,
    props.onSelectionChange,
    props.helpers ?? createHelpers(),
  );
  React.useEffect(() => {
    props.onReady(api);
  });
  return null;
}

export function SortProbe(props: {
  schemaProps: any;
  onSortChange?: any;
  columns: any[];
  helpers?: any;
  onReady: (value: any) => void;
}) {
  const api = useTableSort(
    props.schemaProps,
    props.onSortChange,
    props.columns,
  );
  React.useEffect(() => {
    props.onReady(api);
  });
  return null;
}

export function FilterProbe(props: {
  schemaProps: any;
  onFilterChange?: any;
  helpers?: any;
  onFilterStateChange?: any;
  onReady: (value: any) => void;
}) {
  const api = useTableFilter(
    props.schemaProps,
    props.onFilterChange,
    props.onFilterStateChange,
  );
  React.useEffect(() => {
    props.onReady(api);
  });
  return null;
}

export function ExpandProbe(props: { schemaProps: any; onReady: (value: any) => void }) {
  const api = useTableExpand(props.schemaProps);
  React.useEffect(() => {
    props.onReady(api);
  });
  return null;
}
