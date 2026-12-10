import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@nop-chaos/spreadsheet-core';
import { createReportDesignerCore } from './core.js';
import { safeDeepMerge, type ReportTemplateDocument } from './types.js';

describe('arm6 R6 report-designer-core regressions (P1-MA1.5-005 / P1-MA2.2-005 / P1-MA2.2-010)', () => {
  it('safeDeepMerge blocks __proto__/constructor/prototype pollution while deep-merging nested metadata', () => {
    const payload = JSON.parse(
      '{"__proto__":{"polluted":true},"nop-report":{"model":{"field":"orderId"}}}',
    ) as Record<string, unknown>;
    const merged = safeDeepMerge(
      { 'nop-report': { model: { expandType: 'r', formatExpr: '#,##0' }, extraKey: 'keep' } },
      payload,
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(merged['nop-report']).toEqual({
      model: { expandType: 'r', formatExpr: '#,##0', field: 'orderId' },
      extraKey: 'keep',
    });
  });

  it('does not push duplicate undo entries or clear redo stack on no-op updateMeta/replaceMeta', async () => {
    const spreadsheet = createEmptyDocument('R6');
    const sheetId = spreadsheet.workbook.sheets[0]!.id;
    const document: ReportTemplateDocument = {
      id: 'doc-r6',
      kind: 'report-template',
      name: 'R6',
      version: '1.0.0',
      spreadsheet,
      semantic: { workbookMeta: {}, sheetMeta: {}, cellMeta: {}, rangeMeta: {} },
    };
    const core = createReportDesignerCore({
      document,
      config: { kind: 'generic' },
    });
    const target = {
      kind: 'cell' as const,
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
    };

    const r1 = await core.dispatch({
      type: 'report-designer:updateMeta',
      target,
      patch: { custom: { tag: 'v1' } },
    });
    expect(r1.changed).toBe(true);
    expect(core.getSnapshot().canUndo).toBe(true);

    await core.dispatch({ type: 'report-designer:undo' });
    expect(core.getSnapshot().canRedo).toBe(true);

    const rNoop = await core.dispatch({
      type: 'report-designer:replaceMeta',
      target,
      nextMeta: {},
    });
    expect(rNoop.changed).toBe(false);
    expect(core.getSnapshot().canRedo).toBe(true);
    expect(core.getSnapshot().canUndo).toBe(false);
  });
});
