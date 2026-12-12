import {
  PAPER_SIZE_PRESETS,
  PRINT_ELEMENT_TYPES,
  type PrintPageSchema,
  type PrintTemplateSchema,
} from './schemas.js';
import { getRegionRect } from './unit.js';

export type PrintDiagnosticLevel = 'error' | 'warning';

export interface PrintDiagnostic {
  level: PrintDiagnosticLevel;
  code: string;
  message: string;
  elementId?: string;
  /** i18n interpolation params for the matching `flux.print.diagnostic.<code>` key. */
  params?: Record<string, string | number>;
}

const EPSILON = 0.01;

const BARCODE_TYPES: ReadonlySet<string> = new Set([
  'CODE128',
  'CODE39',
  'EAN13',
  'EAN8',
  'UPC',
  'ITF',
  'CODABAR',
]);

const QRCODE_LEVELS: ReadonlySet<string> = new Set(['L', 'M', 'Q', 'H']);

export function validatePrintTemplate(template: PrintTemplateSchema): PrintDiagnostic[] {
  const diagnostics: PrintDiagnostic[] = [];
  const push = (
    level: PrintDiagnosticLevel,
    code: string,
    message: string,
    elementId?: string,
    params?: Record<string, string | number>,
  ): void => {
    diagnostics.push(
      elementId || params
        ? { level, code, message, ...(elementId ? { elementId } : {}), ...(params ? { params } : {}) }
        : { level, code, message },
    );
  };

  if (template.kind !== 'print-template') {
    push('error', 'PRINT_KIND_INVALID', `模板 kind 必须为 'print-template'，实际为 ${String(template.kind)}`, undefined, { actual: String(template.kind) });
  }

  const page: PrintPageSchema | undefined = template.page;
  if (!page?.paper) {
    push('error', 'PRINT_PAGE_MISSING', '模板缺少 page 定义');
    return diagnostics;
  }

  if (page.paperName && page.paperName !== 'custom' && !PAPER_SIZE_PRESETS[page.paperName]) {
    push('warning', 'PRINT_PAPER_UNKNOWN', `未知纸张预设：${page.paperName}`, undefined, { name: page.paperName });
  }

  if (!Array.isArray(template.elements)) {
    push('error', 'PRINT_ELEMENTS_INVALID', 'elements 必须是数组');
    return diagnostics;
  }

  const seenIds = new Set<string>();
  for (const element of template.elements) {
    if (!element.id) {
      push('error', 'PRINT_ID_REQUIRED', '元素缺少 id');
    } else if (seenIds.has(element.id)) {
      push('error', 'PRINT_ID_DUPLICATE', `元素 id 重复：${element.id}`, element.id, { id: element.id });
    } else {
      seenIds.add(element.id);
    }

    if (!PRINT_ELEMENT_TYPES.includes(element.type)) {
      push('error', 'PRINT_TYPE_UNKNOWN', `未知元素类型：${String(element.type)}`, element.id || undefined, { type: String(element.type) });
      continue;
    }

    if (element.type === 'image' && !element.fit) {
      push('error', 'PRINT_FIELD_REQUIRED', 'image 元素缺少必填字段 fit', element.id, { detail: 'fit' });
    }
    if (element.type === 'barcode') {
      if (!element.barcodeType) {
        push('error', 'PRINT_FIELD_REQUIRED', 'barcode 元素缺少必填字段 barcodeType', element.id, { detail: 'barcodeType' });
      } else if (!BARCODE_TYPES.has(element.barcodeType)) {
        push('error', 'PRINT_FIELD_INVALID', `不支持的条码格式：${element.barcodeType}`, element.id, { value: element.barcodeType });
      }
    }
    if (element.type === 'qrcode') {
      if (!element.level) {
        push('error', 'PRINT_FIELD_REQUIRED', 'qrcode 元素缺少必填字段 level', element.id, { detail: 'level' });
      } else if (!QRCODE_LEVELS.has(element.level)) {
        push('error', 'PRINT_FIELD_INVALID', `不支持的二维码纠错级：${element.level}`, element.id, { value: element.level });
      }
    }
    if (element.type === 'table' && (!element.source || typeof element.source !== 'string')) {
      push('warning', 'PRINT_SOURCE_REQUIRED', 'table 元素缺少 source 数据源', element.id);
    }

    if (element.type === 'pageNumber' && element.region === 'body') {
      push('warning', 'PRINT_REGION_INVALID', 'pageNumber 元素仅允许位于 header/footer 区域', element.id);
    }

    const rect = getRegionRect(page, element.region);
    if (
      element.left < -EPSILON ||
      element.top < -EPSILON ||
      element.left + element.width > rect.width + EPSILON ||
      element.top + element.height > rect.height + EPSILON
    ) {
      push('warning', 'PRINT_REGION_OVERFLOW', `元素超出 ${element.region} 区域边界`, element.id, { region: element.region });
    }
  }

  return diagnostics;
}

/**
 * WA-print-core-001 (plan 570): shared validation gate for the print and
 * export-pdf pipelines (was a verbatim 9-line twin `assertPrintable` /
 * `assertExportable` born in the same commit fa3c2b623). Message text is
 * kept byte-identical — pinned by the existing PRINT_VALIDATION_BLOCKED
 * assertions.
 */
export function assertNoErrorDiagnostics(template: PrintTemplateSchema, validate: boolean): void {
  if (!validate) return;
  const errors = validatePrintTemplate(template).filter((diagnostic) => diagnostic.level === 'error');
  if (errors.length > 0) {
    throw new Error(
      `[flux-print-core] PRINT_VALIDATION_BLOCKED: 模板存在 ${errors.length} 个 error 级诊断（${errors.map((e) => e.code).join('、')}）`,
    );
  }
}
