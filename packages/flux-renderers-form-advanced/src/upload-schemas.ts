import type {
  ActionSchema,
  BoundFieldSchemaBase,
  SchemaObject,
  SlotContractPair,
  Slot,
} from '@nop-chaos/flux-core';

/**
 * Action-value prop contract: the whole prop value is an ActionSchema (or
 * ActionSchema[]) preserved as a template via schema-definition actionValue —
 * never row-scope expression-evaluated at compile/render time.
 */
const uploadActionPropContract: SlotContractPair = {
  shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
  authoring: {
    displayName: 'Upload Action',
    description:
      'Host action reference that performs the upload (ActionSchema | ActionSchema[]). Template-preserved.',
  },
};

const deleteActionPropContract: SlotContractPair = {
  shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
  authoring: {
    displayName: 'Delete Action',
    description:
      'Action dispatched to delete an uploaded file (ActionSchema | ActionSchema[]). Template-preserved.',
  },
};

/**
 * Normalized upload result returned by the host `uploadAction` (the action's
 * resolved `data`). The renderer never inspects upload protocol details — it
 * only bridges the action result into the field value.
 */
export interface UploadResultItem {
  url: string;
  name?: string;
  size?: number;
  type?: string;
  [key: string]: unknown;
}

/**
 * Field value shape.
 * - `url` (default): each upload contributes its `url` string.
 * - `object`: each upload contributes the full {@link UploadResultItem}.
 * - `array`: forces an array container of objects (multiple).
 */
export type UploadValueMode = 'url' | 'object' | 'array';

export interface InputFileSchema extends BoundFieldSchemaBase {
  type: 'input-file';
  placeholder?: string;
  multiple?: boolean;
  accept?: string;
  maxFiles?: number;
  /** Max file size in bytes for client-side validation. Files exceeding this are rejected before upload. */
  maxSize?: number;
  /** Host action reference that performs the actual upload (request sink). */
  uploadAction?: ActionSchema | ActionSchema[];
  /** Action dispatched to delete an uploaded file on the server. The file identity is available in scope. */
  deleteAction?: ActionSchema | ActionSchema[];
  valueMode?: UploadValueMode;
  buttonText?: string;
  /** Action triggered when a file is rejected (e.g. exceeds maxSize). Receives rejection reason in payload. */
  onReject?: ActionSchema | ActionSchema[];
  /** Action triggered when the user removes an existing file from the list. */
  onDelete?: ActionSchema | ActionSchema[];
  /** Action triggered after a server-side delete succeeds. */
  onDeleteSuccess?: ActionSchema | ActionSchema[];
  /** Action triggered after a server-side delete fails. */
  onDeleteFail?: ActionSchema | ActionSchema[];
  /** Action triggered after a file upload succeeds. */
  onUploadSuccess?: ActionSchema | ActionSchema[];
  /** Action triggered after a file upload fails. */
  onUploadError?: ActionSchema | ActionSchema[];
}

export interface InputImageSchema extends BoundFieldSchemaBase {
  type: 'input-image';
  placeholder?: string;
  multiple?: boolean;
  accept?: string;
  maxFiles?: number;
  /** Max file size in bytes for client-side validation. */
  maxSize?: number;
  uploadAction?: ActionSchema | ActionSchema[];
  /** Action dispatched to delete an uploaded file on the server. */
  deleteAction?: ActionSchema | ActionSchema[];
  valueMode?: UploadValueMode;
  previewMode?: 'thumbnail' | 'fill';
  /**
   * Crop extension point — RESERVED, not implemented. Declared only because
   * input-image design.md §4/§5 lists `crop` as a formal schema field; the
   * crop workbench is not built. No runtime behavior reads this key.
   */
  crop?: SchemaObject;
  buttonText?: string;
  /** Action triggered when a file is rejected (e.g. exceeds maxSize). */
  onReject?: ActionSchema | ActionSchema[];
  /** Action triggered when the user removes an existing file from the list. */
  onDelete?: ActionSchema | ActionSchema[];
  /** Action triggered after a server-side delete succeeds. */
  onDeleteSuccess?: ActionSchema | ActionSchema[];
  /** Action triggered after a server-side delete fails. */
  onDeleteFail?: ActionSchema | ActionSchema[];
  /** Action triggered after a file upload succeeds. */
  onUploadSuccess?: ActionSchema | ActionSchema[];
  /** Action triggered after a file upload fails. */
  onUploadError?: ActionSchema | ActionSchema[];
}

export const uploadFieldRules: Record<string, Slot> = {
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  multiple: {
    key: 'multiple',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  accept: {
    key: 'accept',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxFiles: {
    key: 'maxFiles',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxSize: {
    key: 'maxSize',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  uploadAction: {
    key: 'uploadAction',
    kind: 'prop',
    ...uploadActionPropContract,
  },
  deleteAction: {
    key: 'deleteAction',
    kind: 'prop',
    ...deleteActionPropContract,
  },
  valueMode: {
    key: 'valueMode',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  buttonText: {
    key: 'buttonText',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  onReject: {
    key: 'onReject',
    kind: 'event',
  },
  onDelete: {
    key: 'onDelete',
    kind: 'event',
  },
  onDeleteSuccess: {
    key: 'onDeleteSuccess',
    kind: 'event',
  },
  onDeleteFail: {
    key: 'onDeleteFail',
    kind: 'event',
  },
  onUploadSuccess: {
    key: 'onUploadSuccess',
    kind: 'event',
  },
  onUploadError: {
    key: 'onUploadError',
    kind: 'event',
  },
};

export const imageFieldRules: Record<string, Slot> = {
  ...uploadFieldRules,
  previewMode: {
    key: 'previewMode',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  crop: {
    key: 'crop',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
};

export type UploadItemState =
  | { status: 'pending'; id: string; name: string }
  | { status: 'error'; id: string; name: string; message: string }
  | { status: 'done'; id: string; name: string; item: UploadResultItem };

export interface NormalizedUploadValue {
  value: unknown;
  items: UploadResultItem[];
}

/**
 * Fold a list of successful upload results into the field value per `valueMode`
 * and `multiple`. Failed/missing results are dropped (the field value is never
 * polluted by a failed upload — design Failure Paths).
 */
export function normalizeUploadValue(
  items: UploadResultItem[],
  mode: UploadValueMode,
  multiple: boolean,
): unknown {
  const asEntry = (item: UploadResultItem): unknown => (mode === 'url' ? item.url : item);
  const forceArray = multiple || mode === 'array';

  if (forceArray) {
    return items.map(asEntry);
  }

  if (items.length === 0) {
    return undefined;
  }

  return asEntry(items[0]!);
}

/**
 * Read the field value back into a list of {@link UploadResultItem} for display
 * (file list / image thumbnails).
 */
export function readUploadValue(value: unknown, multiple: boolean): UploadResultItem[] {
  if (value === undefined || value === null || value === '') {
    return [];
  }

  const coerce = (entry: unknown): UploadResultItem | undefined => {
    if (typeof entry === 'string') {
      return { url: entry };
    }
    if (entry && typeof entry === 'object' && typeof (entry as UploadResultItem).url === 'string') {
      return entry as UploadResultItem;
    }
    return undefined;
  };

  if (multiple && Array.isArray(value)) {
    return value.map(coerce).filter((v): v is UploadResultItem => Boolean(v));
  }

  if (Array.isArray(value)) {
    return value
      .map(coerce)
      .filter((v): v is UploadResultItem => Boolean(v))
      .slice(0, 1);
  }

  const single = coerce(value);
  return single ? [single] : [];
}
