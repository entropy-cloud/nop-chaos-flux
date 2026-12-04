import type { FieldDropAdapter, MetadataBag } from '@nop-chaos/report-designer-core';

/**
 * nop-report 字段拖放绑定（nop-report-profile.md §6）：字段 drop 到单 cell →
 * `cellMeta[sheetId][address]['nop-report'].model` 的 `field`/`ds` patch。
 * 首版仅支持单 cell（roadmap §6 NRP-3 裁定；range 批量 patch 显式 deferred）。
 */

export const NOP_REPORT_FIELD_DROP_ADAPTER_ID = 'nop-report-cell-binding';

export const NOP_REPORT_FIELD_DRAG_TYPE = 'nop-report-field';

export function createNopReportCellBindingDropAdapter(): FieldDropAdapter {
  return {
    id: NOP_REPORT_FIELD_DROP_ADAPTER_ID,
    canHandle(field, target) {
      if (target.kind !== 'cell') {
        return false;
      }
      return !field.type || field.type === NOP_REPORT_FIELD_DRAG_TYPE;
    },
    mapDropToMetaPatch(args): MetadataBag {
      const data = args.field.data ?? {};
      const dataset = typeof data.dataset === 'string' ? data.dataset : undefined;
      const path = typeof data.path === 'string' ? data.path : args.field.fieldId;
      const existingNop =
        args.currentMeta &&
        typeof args.currentMeta['nop-report'] === 'object' &&
        args.currentMeta['nop-report'] !== null &&
        !Array.isArray(args.currentMeta['nop-report'])
          ? (args.currentMeta['nop-report'] as Record<string, unknown>)
          : {};
      const existingModel =
        typeof existingNop.model === 'object' &&
        existingNop.model !== null &&
        !Array.isArray(existingNop.model)
          ? (existingNop.model as Record<string, unknown>)
          : {};
      const model: Record<string, unknown> = { ...existingModel, field: path };
      if (dataset) {
        model.ds = dataset;
      }
      return { 'nop-report': { ...existingNop, model } };
    },
  };
}
