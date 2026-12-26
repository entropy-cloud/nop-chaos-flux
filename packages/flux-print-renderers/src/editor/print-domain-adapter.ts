import type { EditorDomainAdapter } from '@nop-chaos/editor-core';
import { t } from '@nop-chaos/flux-i18n';
import {
  createEmptyPrintTemplate,
  validatePrintTemplate,
  type PrintElementSchema,
  type PrintPageSchema,
  type PrintTemplateSchema,
} from '@nop-chaos/flux-print-core';

export type PrintDocument = PrintTemplateSchema;

/**
 * 打印模板 diff（forward/inverse 对称契约，对齐 dashboard-domain-adapter 模式）。
 *
 * - `patches`：id → 元素整体替换（before/after，仅变化的元素）。
 * - `added`：新增元素（index = 在 after 中的位置，apply 按 index 插入）。
 * - `removed`：移除元素（含原 index + 原元素，逆 diff 可原位恢复）。
 * - `page`/`name`/`testData`：文档级字段变更（有差异才携带）。
 *
 * apply 顺序：按 index 降序移除 → 补丁 → 按 index 升序插入 → 文档级字段。
 * 由构造保证 `apply(apply(doc, diff(a,b)), diff(b,a))` 深等于 `a`。
 */
export interface PrintTemplateDiff {
  patches: Record<string, { before: PrintElementSchema; after: PrintElementSchema }>;
  added: Array<{ index: number; element: PrintElementSchema }>;
  removed: Array<{ id: string; index: number; element: PrintElementSchema }>;
  page: { before: PrintPageSchema; after: PrintPageSchema } | null;
  name: { before: string; after: string } | null;
  testData: { before: Record<string, unknown> | undefined; after: Record<string, unknown> | undefined } | null;
}

export function diffPrintDocuments(prev: PrintDocument, next: PrintDocument): PrintTemplateDiff | null {
  const patches: PrintTemplateDiff['patches'] = {};
  const added: PrintTemplateDiff['added'] = [];
  const removed: PrintTemplateDiff['removed'] = [];

  const prevById = new Map(prev.elements.map((element, index) => [element.id, { element, index }]));
  const nextById = new Map(next.elements.map((element, index) => [element.id, { element, index }]));

  for (const [id, { element, index }] of nextById) {
    const before = prevById.get(id);
    if (!before) {
      added.push({ index, element });
    } else if (!printElementsEquivalent(before.element, element)) {
      patches[id] = { before: before.element, after: element };
    }
  }
  for (const [id, { element, index }] of prevById) {
    if (!nextById.has(id)) {
      removed.push({ id, index, element });
    }
  }

  const page = !printPagesEquivalent(prev.page, next.page)
    ? { before: prev.page, after: next.page }
    : null;
  const name = prev.name !== next.name ? { before: prev.name, after: next.name } : null;
  const testData = !printValuesEquivalent(prev.testData, next.testData)
    ? { before: prev.testData, after: next.testData }
    : null;

  const empty =
    Object.keys(patches).length === 0 &&
    added.length === 0 &&
    removed.length === 0 &&
    page === null &&
    name === null &&
    testData === null;
  if (empty) return null;

  return { patches, added, removed, page, name, testData };
}

export function applyPrintDocumentDiff(doc: PrintDocument, diff: PrintTemplateDiff): PrintDocument {
  const elements = [...doc.elements];

  const removals = [...diff.removed].sort((a, b) => b.index - a.index);
  for (const removal of removals) {
    elements.splice(Math.min(removal.index, elements.length), 1);
  }
  for (const [id, patch] of Object.entries(diff.patches)) {
    const index = elements.findIndex((element) => element.id === id);
    if (index >= 0) {
      elements[index] = patch.after;
    }
  }
  const additions = [...diff.added].sort((a, b) => a.index - b.index);
  for (const addition of additions) {
    elements.splice(Math.min(addition.index, elements.length), 0, addition.element);
  }

  return {
    ...doc,
    name: diff.name ? diff.name.after : doc.name,
    page: diff.page ? diff.page.after : doc.page,
    testData: diff.testData ? diff.testData.after : doc.testData,
    elements,
  };
}

export function createPrintDomainAdapter(): EditorDomainAdapter<PrintDocument, PrintTemplateDiff> {
  return {
    kind: 'print-template',
    load: () => createEmptyPrintTemplate(t('flux.print.inspector.defaultTemplateName')),
    serialize: (doc) => JSON.stringify(doc),
    validate: (doc) => {
      const errors = validatePrintTemplate(doc).filter((diagnostic) => diagnostic.level === 'error');
      return {
        ok: errors.length === 0,
        errors: errors.map((error) => `[${error.code}] ${error.message}`),
      };
    },
    diff: diffPrintDocuments,
    applyDiff: applyPrintDocumentDiff,
    getDocumentIds: (doc) => doc.elements.map((element) => element.id),
  };
}


// Equality helpers: the previous whole-object JSON.stringify comparisons ran
// per editor update (plan 2026-09-29-4 R2-P20). Identity first; a shared
// shallow/deep fallback only when references differ. The deep fallback is now
// a recursive order-sensitive structural compare (plan 626 B3) — no string
// allocation. Semantics contract vs JSON.stringify comparisons, pinned by
// print-domain-adapter.test.ts: within the JSON-safe value domain the verdicts
// match stringify byte-for-byte (key ORDER is significant; object fields with
// undefined/function values compare as absent; NaN/Infinity diverge — they
// stringify to null but compare unequal here; circular references return
// false instead of throwing — print payloads contain no Dates/cycles; BigInt
// diverge — stringify throws, the helper compares by value).
function jsonOrderSensitiveEquals(a: unknown, b: unknown): boolean {
  return jsonEqualsInner(a, b, new Map());
}

// `seen` holds in-flight (a, b) object pairs: re-entering a pair means both
// payloads reference an equivalent cycle — judged unequal (conservative,
// registered deviation from stringify which throws on cycles).
function jsonEqualsInner(a: unknown, b: unknown, seen: Map<object, object>): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') {
    return Number.isNaN(a) && Number.isNaN(b);
  }
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (seen.get(a as object) === (b as object)) return false;
  seen.set(a as object, b as object);
  const aIsArray = Array.isArray(a);
  const bIsArray = Array.isArray(b);
  if (aIsArray !== bIsArray) return false;
  if (aIsArray && bIsArray) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const av = a[i];
      const bv = b[i];
      // stringify renders holes/undefined/functions as null in arrays
      const avNull = av === undefined || av === null || typeof av === 'function';
      const bvNull = bv === undefined || bv === null || typeof bv === 'function';
      if (avNull !== bvNull) return false;
      if (!avNull && !jsonEqualsInner(av, bv, seen)) return false;
    }
    return true;
  }
  // stringify skips undefined/function-valued object fields at serialization,
  // so the effective key list excludes them before count/order comparison
  const aKeys = effectiveKeys(a as Record<string, unknown>);
  const bKeys = effectiveKeys(b as Record<string, unknown>);
  if (aKeys.length !== bKeys.length) return false;
  for (let i = 0; i < aKeys.length; i++) {
    const key = aKeys[i]!;
    // key order is significant — stringify compares serialized text
    if (key !== bKeys[i]) return false;
    if (!jsonEqualsInner((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], seen)) {
      return false;
    }
  }
  return true;
}

function effectiveKeys(obj: Record<string, unknown>): string[] {
  return Object.keys(obj).filter((key) => {
    const value = obj[key];
    return value !== undefined && typeof value !== 'function';
  });
}

function printValuesEquivalent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  return jsonOrderSensitiveEquals(a, b);
}

function printElementsEquivalent(a: unknown, b: unknown): boolean {
  return printValuesEquivalent(a, b);
}

function printPagesEquivalent(a: unknown, b: unknown): boolean {
  return printValuesEquivalent(a, b);
}
