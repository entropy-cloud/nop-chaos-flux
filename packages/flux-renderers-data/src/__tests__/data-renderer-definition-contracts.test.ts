import { describe, expect, it } from 'vitest';
import { dataRendererBindings, dataRendererDefinitions } from '../index.js';
import { resolveRendererEventContracts, resolveExplicitFieldRules } from '@nop-chaos/flux-core';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { crudRendererDefinition } from '../crud-renderer-definition.js';
import { transformCrudAuthoringSchema } from '../data-schema-validation.js';

const rulesOf = (definition: RendererDefinition | undefined) =>
  definition ? resolveExplicitFieldRules(definition) : [];

describe('data renderer definition contracts', () => {
  const _LAYOUT_RENDERER_TYPES = new Set(['table', 'crud']);
  const _DATA_WIDGET_TYPES = new Set(['tree', 'chart']);

  it('every data binding pairs a typed definition with a component', () => {
    for (const binding of dataRendererBindings) {
      expect(binding.definition.type).toBeTruthy();
      expect(binding.component).toBeTypeOf('function');
    }
  });

  it('table renderer has event fields for sort, filter, page, selection', () => {
    const table = dataRendererDefinitions.find((d) => d.type === 'table');
    const eventKeys = (table ? resolveExplicitFieldRules(table) : []).filter((f) => f.kind === 'event').map((f) => f.key);
    expect(eventKeys).toContain('onRowClick');
    expect(eventKeys).toContain('onSortChange');
    expect(eventKeys).toContain('onFilterChange');
    expect(eventKeys).toContain('onPageChange');
    expect(eventKeys).toContain('onSelectionChange');
    expect(eventKeys).toContain('onRefresh');
  });

  it('table quick-save contracts are published as props, not events', () => {
    const table = dataRendererDefinitions.find((d) => d.type === 'table');

    expect(table ? resolveExplicitFieldRules(table).find((field) => field.key === 'quickSaveAction')?.kind : undefined).toBe('prop');
    expect(table ? resolveExplicitFieldRules(table).find((field) => field.key === 'quickSaveItemAction')?.kind : undefined).toBe('prop');
  });

  it('tree renderer has parameterized node region', () => {
    const tree = dataRendererDefinitions.find((d) => d.type === 'tree');
    const nodeField = tree ? resolveExplicitFieldRules(tree).find((f) => f.key === 'node') : undefined;
    expect(nodeField?.kind).toBe('region');
    expect(nodeField?.params).toEqual(['node', 'index', 'depth', 'key', 'parentNode']);
  });

  it('tree registers the multiple field consumed for aria-multiselectable', () => {
    const tree = dataRendererDefinitions.find((d) => d.type === 'tree');
    const multipleField = rulesOf(tree).find((f) => f.key === 'multiple');
    expect(multipleField?.kind).toBe('prop');
    expect(multipleField?.shape?.kind).toBe('boolean');
  });

  it('chart has onClick and onHover events', () => {
    const chart = dataRendererDefinitions.find((d) => d.type === 'chart');
    expect(rulesOf(chart).some((f) => f.key === 'onClick' && f.kind === 'event')).toBe(true);
    expect(rulesOf(chart).some((f) => f.key === 'onHover' && f.kind === 'event')).toBe(true);
  });

  it('table publishes component capabilities for refresh and selection control', () => {
    const table = dataRendererDefinitions.find((d) => d.type === 'table');

    expect(table?.componentCapabilityContracts?.map((item) => item.id)).toEqual([
      'refresh',
      'getSelection',
      'setSelection',
    ]);
    expect(table?.componentCapabilityContracts?.[0]?.result).toEqual({
      kind: 'object',
      fields: {
        page: { kind: 'number' },
        pageSize: { kind: 'number' },
      },
    });
    expect(table?.componentCapabilityContracts?.[2]?.result).toEqual({
      kind: 'array',
      item: { kind: 'string' },
    });
  });

  it('chart publishes only the implemented resize component capability', () => {
    const chart = dataRendererDefinitions.find((d) => d.type === 'chart');

    expect(chart?.componentCapabilityContracts).toEqual([
      {
        id: 'resize',
        displayName: 'Resize',
        description: 'Request the current chart instance to recompute its layout.',
      },
    ]);
  });

  it('crud is a flux-owner-renderer with composite traits', () => {
    expect(crudRendererDefinition.rendererClass).toBe('flux-owner-renderer');
    expect(crudRendererDefinition.rendererTraits).toContain('composite');
  });

  it('crud has scope exports for $crud', () => {
    // RM-6: scope exports derive from the injectedLocals entry's inline shape
    expect(crudRendererDefinition.injectedLocals?.$crud?.shape?.kind).toBe('object');
  });

  it('crud has component capabilities: refresh, getSelection, clearSelection', () => {
    const handles = crudRendererDefinition.componentCapabilityContracts?.map((c) => c.id);
    expect(handles).toContain('refresh');
    expect(handles).toContain('getSelection');
    expect(handles).toContain('clearSelection');
  });

  it('crud event contracts include onSelectionChange with payload shape', () => {
    expect(resolveRendererEventContracts(crudRendererDefinition).onSelectionChange?.payload?.kind).toBe('object');
  });

  it('crud exposes loadAction as a reaction field, loadAllData as a prop, and onError as an event only', () => {
    expect(rulesOf(crudRendererDefinition).find((field) => field.key === 'loadAction')?.kind).toBe('reaction');
    expect(rulesOf(crudRendererDefinition).find((field) => field.key === 'loadAllData')?.kind).toBe('prop');
    expect(rulesOf(crudRendererDefinition).filter((field) => field.key === 'onError')).toEqual([
      expect.objectContaining({ key: 'onError', kind: 'event' }),
    ]);
  });

  it('crud compiles queryForm through an internal queryFormRegion instead of runtime raw schema rendering', () => {
    expect(rulesOf(crudRendererDefinition).find((field) => field.key === 'queryForm')?.kind).toBe('prop');
    expect(rulesOf(crudRendererDefinition).find((field) => field.key === 'queryFormRegion')?.kind).toBe(
      'region',
    );

    const transformed = transformCrudAuthoringSchema({
      schema: {
        type: 'crud',
        queryForm: {
          body: [{ type: 'text', text: 'Query filters' }],
          actions: [{ type: 'text', text: 'Search actions' }],
          statusPath: 'ui.queryFormStatus',
          layout: 'horizontal',
        },
      } as any,
      path: '$.body[0]',
      emit: () => undefined,
    } as any);

    expect((transformed as any).queryFormRegion).toMatchObject({
      type: 'form',
      id: '_.body_0_-query-form',
      statusPath: 'ui.queryFormStatus',
      mode: 'horizontal',
    });
  });

  it('no data renderer has hostContract', () => {
    for (const def of dataRendererDefinitions) {
      expect(def.hostContract).toBeUndefined();
    }
  });

  it('data-source registers the operation control layer (control/retry) consumed by the compiler and runtime', () => {
    const ds = dataRendererDefinitions.find((d) => d.type === 'data-source');
    const keys = rulesOf(ds).map((f) => f.key) ?? [];
    // design.md §4 documents the operation control layer; source-compiler.ts
    // compileOperationControl and source-registry.ts consume it. The definition
    // fields must expose it to authoring/tooling surfaces.
    expect(keys).toContain('control');
    expect(keys).toContain('retry');
  });

  it('table renderer has region (value-or-region merged) fields for empty and loadingContent', () => {
    const table = dataRendererDefinitions.find((d) => d.type === 'table');
    expect(
      rulesOf(table).some((f) => f.key === 'empty' && f.kind === 'region'),
    ).toBe(true);
    expect(
      rulesOf(table).some((f) => f.key === 'loadingContent' && f.kind === 'region'),
    ).toBe(true);
  });
});
