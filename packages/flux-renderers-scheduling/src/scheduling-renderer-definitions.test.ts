import { describe, it, expect } from 'vitest';
import { resolveDefinitionSlots } from '@nop-chaos/flux-core';
import { schedulingRendererDefinitions } from './scheduling-renderer-definitions.js';

describe('schedulingRendererDefinitions', () => {
  it('should export an array of RendererDefinition', () => {
    expect(Array.isArray(schedulingRendererDefinitions)).toBe(true);
  });

  it('should contain exactly 4 definitions (gantt, kanban, calendar, barcode-input)', () => {
    expect(schedulingRendererDefinitions).toHaveLength(4);
  });

  it('each definition should have required fields', () => {
    for (const def of schedulingRendererDefinitions) {
      expect(def).toHaveProperty('type');
      expect(def).toHaveProperty('displayName');
      expect(def).toHaveProperty('category');
      expect(def).toHaveProperty('sourcePackage');
      expect(def).toHaveProperty('defaultSchema');
      expect(def.type).toEqual(expect.any(String));
      expect(def.displayName).toEqual(expect.any(String));
      expect(def.category).toEqual(expect.any(String));
      expect(def.sourcePackage).toEqual(expect.any(String));
    }
  });

  it('definitions should have the correct types', () => {
    const types = schedulingRendererDefinitions.map((d) => d.type);
    expect(types).toContain('gantt');
    expect(types).toContain('kanban');
    expect(types).toContain('calendar');
    expect(types).toContain('barcode-input');
  });

  it('each definition should have sourcePackage set to @nop-chaos/flux-renderers-scheduling', () => {
    for (const def of schedulingRendererDefinitions) {
      expect(def.sourcePackage).toBe('@nop-chaos/flux-renderers-scheduling');
    }
  });
});

describe('gantt field consumption verification', () => {
  const ganttDef = schedulingRendererDefinitions.find(d => d.type === 'gantt')!;
  const fields = resolveDefinitionSlots(ganttDef);

  const ganttEventFields = fields.filter(f => f.kind === 'event').map(f => f.key);
  it('all gantt event fields fire at interaction points', () => {
    const expectedEvents = ['onTaskClick', 'onTaskDoubleClick', 'onTaskDragEnd', 'onLinkClick', 'onLinkDragEnd', 'onEmptyCellClick', 'onZoomChange', 'onScroll'];
    for (const evt of expectedEvents) {
      expect(ganttEventFields).toContain(evt);
    }
  });

  const ganttRegionFields = fields
    .filter(f => f.kind === 'region')
    .map(f => f.key);
  it('gantt region fields are rendered', () => {
    expect(ganttRegionFields).toContain('loading');
    expect(ganttRegionFields).toContain('empty');
    expect(ganttRegionFields).toContain('taskBar');
    expect(ganttRegionFields).toContain('toolbar');
    expect(ganttRegionFields).toContain('editor');
    expect(ganttRegionFields).toContain('start');
    expect(ganttRegionFields).toContain('end');
    expect(ganttRegionFields).toContain('duration');
    expect(ganttRegionFields).toContain('predecessor');
  });

  const ganttPropFields = fields.filter(f => f.kind === 'prop').map(f => f.key);
  it('gantt consumes all declared props', () => {
    const expectedProps = ['draggable', 'editable', 'linkable',
      'toolbarClassName', 'taskBarClassName', 'editorClassName', 'emptyClassName'];
    for (const prop of expectedProps) {
      expect(ganttPropFields).toContain(prop);
    }
  });
});

describe('kanban field consumption verification', () => {
  const kanbanDef = schedulingRendererDefinitions.find(d => d.type === 'kanban')!;
  const fields = resolveDefinitionSlots(kanbanDef);

  const kanbanEventFields = fields.filter(f => f.kind === 'event').map(f => f.key);
  it('all kanban event fields fire at interaction points', () => {
    const expectedEvents = ['onCardMove', 'onCardClick', 'onColumnReorder', 'onColumnClick', 'onCardAdd', 'onCardRemove'];
    for (const evt of expectedEvents) {
      expect(kanbanEventFields).toContain(evt);
    }
  });

  const kanbanPropFields = fields.filter(f => f.kind === 'prop').map(f => f.key);
  it('kanban consumes all declared props', () => {
    const expectedProps = ['columnDraggable', 'draggable', 'columnsConfig', 'configMap'];
    for (const prop of expectedProps) {
      expect(kanbanPropFields).toContain(prop);
    }
  });
});

describe('calendar field consumption verification', () => {
  const calendarDef = schedulingRendererDefinitions.find(d => d.type === 'calendar')!;
  const fields = resolveDefinitionSlots(calendarDef);

  const calendarEventFields = fields.filter(f => f.kind === 'event').map(f => f.key);
  it('all calendar event fields fire at interaction points', () => {
    const expectedEvents = ['onEventClick', 'onDateChange', 'onViewChange', 'onEventChange', 'onEventCreate'];
    for (const evt of expectedEvents) {
      expect(calendarEventFields).toContain(evt);
    }
  });

  const calendarRegionFields = fields.filter(f => f.kind === 'region').map(f => f.key);
  it('calendar renders loading/empty/body regions', () => {
    expect(calendarRegionFields).toContain('loading');
    expect(calendarRegionFields).toContain('empty');
    expect(calendarRegionFields).toContain('body');
  });
});

describe('barcode-input field consumption verification', () => {
  const barcodeDef = schedulingRendererDefinitions.find(d => d.type === 'barcode-input')!;
  const fields = resolveDefinitionSlots(barcodeDef);

  it('barcode-input lifecycle events use event kind', () => {
    const onMountField = fields.find(f => f.key === 'onMount');
    const onUnmountField = fields.find(f => f.key === 'onUnmount');
    expect(onMountField?.kind).toBe('event');
    expect(onUnmountField?.kind).toBe('event');
  });

  it('barcode-input declares all required props', () => {
    const propKeys = fields.filter(f => f.kind === 'prop').map(f => f.key);
    expect(propKeys).toContain('formats');
    expect(propKeys).toContain('continuousScan');
    expect(propKeys).toContain('batchMode');
    expect(propKeys).toContain('scanOnFocus');
    expect(propKeys).toContain('scanButton');
    expect(propKeys).toContain('scanInterval');
  });
});

describe('calendar firstDayOfWeek authoring/runtime default alignment', () => {
  const calendarDef = schedulingRendererDefinitions.find(d => d.type === 'calendar')!;
  const fields = resolveDefinitionSlots(calendarDef);

  // 运行时 calendar.tsx: `resolved.firstDayOfWeek ?? 1`（1=周一，JS getDay 约定；
  // 0=周日是显式非 nullish 值会透传）。authoring 默认必须与运行时缺省一致。
  it('authoring defaultValue matches the runtime default (Monday, 1)', () => {
    const field = fields.find(f => f.key === 'firstDayOfWeek');
    expect(field).toBeTruthy();
    const authoring = (field as unknown as { authoring?: { defaultValue?: unknown } }).authoring;
    expect(authoring?.defaultValue).toBe(1);
  });
});
