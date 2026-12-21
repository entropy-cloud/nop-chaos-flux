import { createNextCompositeItemId } from './composite-field/composite-item-id.js';
import type { ArrayEditorItem } from '@nop-chaos/flux-renderers-form';

export type RawArrayEditorItem = { id?: string; value: string };

export function toRawArrayEditorItems(value: unknown): RawArrayEditorItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    const candidate = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};

    return {
      id: typeof candidate.id === 'string' ? candidate.id : undefined,
      value:
        typeof candidate.value === 'string'
          ? candidate.value
          : typeof item === 'string'
            ? item
            : '',
    };
  });
}

export function rawArrayItemsEqual(
  a: RawArrayEditorItem[] | undefined,
  b: RawArrayEditorItem[] | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((item, index) => item.id === b[index]?.id && item.value === b[index]?.value);
}

export function deriveArrayEditorItems(
  raw: RawArrayEditorItem[],
  compatKeyAt: (index: number) => string,
): ArrayEditorItem[] {
  return raw.map((item, index) => ({
    id: item.id ?? compatKeyAt(index),
    value: item.value,
  }));
}

export function arrayEditorUiNewEntry(items: ArrayEditorItem[]): ArrayEditorItem {
  return { id: createNextCompositeItemId(items, 'item-'), value: '' };
}

export function arrayEditorNewEntry(value: unknown, items: ArrayEditorItem[]): ArrayEditorItem {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? {
        id:
          typeof (value as Record<string, unknown>).id === 'string'
            ? ((value as Record<string, unknown>).id as string)
            : createNextCompositeItemId(items, 'item-'),
        value:
          typeof (value as Record<string, unknown>).value === 'string'
            ? ((value as Record<string, unknown>).value as string)
            : '',
      }
    : { id: createNextCompositeItemId(items, 'item-'), value: '' };
}
