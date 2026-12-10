import type {
  MetadataBag,
  ReportSemanticDocument,
} from '@nop-chaos/report-designer-core';
import type { XptCellLike, XptSheetLike, XptWorkbookLike } from './types.js';

/**
 * ReportSemanticCodec：`ReportSemanticDocument <-> XptWorkbookLike`
 * （codec-design.md §2/§5）。XPT model 存于 namespaced meta
 * `semantic.*Meta['nop-report'].model`；非 nop-report 命名空间与
 * row/column/range meta 经 `XptWorkbookLike.raw` 保真往返。
 * `rowParent`/`colParent` 保留原始表示，不做规范化（§10.3）。
 */

const NAMESPACE = 'nop-report';

export interface SemanticCodec {
  importSemantic(input: unknown): ReportSemanticDocument | undefined;
  exportSemantic(document: ReportSemanticDocument | undefined): XptWorkbookLike | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bagModel(bag: MetadataBag | undefined): Record<string, unknown> | undefined {
  const namespace = bag?.[NAMESPACE];
  if (!isRecord(namespace)) {
    return undefined;
  }
  return isRecord(namespace.model) ? { ...namespace.model } : undefined;
}

function bagRest(bag: MetadataBag | undefined): Record<string, unknown> | undefined {
  const namespace = bag?.[NAMESPACE];
  if (!isRecord(namespace)) {
    return undefined;
  }
  const rest = Object.fromEntries(Object.entries(namespace).filter(([key]) => key !== 'model'));
  return Object.keys(rest).length > 0 ? rest : undefined;
}

function importBag(
  model: Record<string, unknown> | undefined,
  raw: Record<string, unknown> | undefined,
): MetadataBag {
  const bag: MetadataBag = {};
  const nopReportRest = isRecord(raw?.nopReportRest) ? raw.nopReportRest : undefined;
  if (isRecord(model) || nopReportRest) {
    bag[NAMESPACE] = {
      ...(nopReportRest ?? {}),
      ...(isRecord(model) ? { model: { ...model } } : {}),
    };
  }
  if (isRecord(raw?.namespaces)) {
    for (const [key, value] of Object.entries(raw.namespaces)) {
      if (key !== NAMESPACE) {
        bag[key] = value;
      }
    }
  }
  return bag;
}

function exportBagExtras(bag: MetadataBag | undefined): {
  nopReportRest?: Record<string, unknown>;
  namespaces?: Record<string, unknown>;
} {
  const nopReportRest = bagRest(bag);
  const otherNamespaces: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(bag ?? {})) {
    if (key !== NAMESPACE) {
      otherNamespaces[key] = value;
    }
  }
  return {
    ...(nopReportRest ? { nopReportRest } : {}),
    ...(Object.keys(otherNamespaces).length > 0 ? { namespaces: otherNamespaces } : {}),
  };
}

export function createSemanticCodec(): SemanticCodec {
  return {
    importSemantic(input) {
      if (!isRecord(input)) {
        return undefined;
      }
      const source = input as XptWorkbookLike;
      const semantic: ReportSemanticDocument = {
        workbookMeta: {},
        sheetMeta: {},
        cellMeta: {},
        rangeMeta: {},
      };

      const workbookRaw = isRecord(source.raw) ? source.raw : undefined;
      const workbookBag = importBag(source.model, workbookRaw);
      if (workbookRaw) {
        for (const key of ['rowMeta', 'columnMeta', 'rangeMeta'] as const) {
          const value = workbookRaw[key];
          if (value !== undefined) {
            (semantic as unknown as Record<string, unknown>)[key] = value;
          }
        }
      }
      if (Object.keys(workbookBag).length > 0) {
        semantic.workbookMeta = workbookBag;
      }

      for (const [sheetId, sheet] of Object.entries(source.sheets ?? {})) {
        const sheetBag = importBag(sheet?.model, isRecord(sheet?.raw) ? sheet.raw : undefined);
        if (Object.keys(sheetBag).length > 0) {
          semantic.sheetMeta![sheetId] = sheetBag;
        }

        for (const [address, cell] of Object.entries(sheet?.cells ?? {})) {
          const cellBag = importBag(cell?.model, isRecord(cell?.raw) ? cell.raw : undefined);
          if (Object.keys(cellBag).length > 0) {
            (semantic.cellMeta ??= {})[sheetId] ??= {};
            semantic.cellMeta[sheetId][address] = cellBag;
          }
        }
      }

      return semantic;
    },

    exportSemantic(document) {
      if (!document) {
        return undefined;
      }

      const xpt: XptWorkbookLike = {};
      const model = bagModel(document.workbookMeta);
      if (model) {
        xpt.model = model;
      }
      const workbookExtras = exportBagExtras(document.workbookMeta);

      const extra: Record<string, unknown> = {};
      if (document.rowMeta !== undefined) extra.rowMeta = document.rowMeta;
      if (document.columnMeta !== undefined) extra.columnMeta = document.columnMeta;
      if (document.rangeMeta !== undefined) extra.rangeMeta = document.rangeMeta;
      if (workbookExtras.nopReportRest) extra.nopReportRest = workbookExtras.nopReportRest;
      if (workbookExtras.namespaces) extra.namespaces = workbookExtras.namespaces;
      if (Object.keys(extra).length > 0) {
        xpt.raw = extra;
      }

      const sheetIds = new Set([
        ...Object.keys(document.sheetMeta ?? {}),
        ...Object.keys(document.cellMeta ?? {}),
      ]);
      if (sheetIds.size > 0) {
        xpt.sheets = {};
      }
      for (const sheetId of sheetIds) {
        const sheet: XptSheetLike = {};
        const sheetModel = bagModel(document.sheetMeta?.[sheetId]);
        if (sheetModel) {
          sheet.model = sheetModel;
        }
        const sheetExtras = exportBagExtras(document.sheetMeta?.[sheetId]);
        if (Object.keys(sheetExtras).length > 0) {
          sheet.raw = sheetExtras;
        }

        const sheetCellMeta = document.cellMeta?.[sheetId];
        if (sheetCellMeta && Object.keys(sheetCellMeta).length > 0) {
          sheet.cells = {};
          for (const [address, bag] of Object.entries(sheetCellMeta)) {
            const cell: XptCellLike = {};
            const cellModel = bagModel(bag);
            if (cellModel) {
              cell.model = cellModel;
            }
            const cellExtras = exportBagExtras(bag);
            if (Object.keys(cellExtras).length > 0) {
              cell.raw = cellExtras;
            }
            sheet.cells[address] = cell;
          }
        }

        xpt.sheets![sheetId] = sheet;
      }

      return xpt;
    },
  };
}
