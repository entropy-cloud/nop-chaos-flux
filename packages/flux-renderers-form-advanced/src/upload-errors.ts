import type { ActionResult } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import type { UploadResultItem, UploadValueMode } from './upload-schemas.js';

export const FILE_FIELD_METHODS = ['clear', 'focus'] as const;

export const UPLOAD_CAPABILITY_CONTRACTS = [
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the uploaded file value to undefined.',
  },
  {
    id: 'focus',
    displayName: 'Focus',
    description: 'Focus the upload trigger.',
  },
] as const;

export function resolveValueMode(raw: unknown, multiple: boolean): UploadValueMode {
  if (raw === 'url' || raw === 'object' || raw === 'array') {
    return raw;
  }
  return multiple ? 'array' : 'url';
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function readResultItem(result: ActionResult): UploadResultItem | undefined {
  const data = result.data;
  if (data && typeof data === 'object') {
    const candidate = data as Record<string, unknown>;
    if (typeof candidate.url === 'string') {
      return { ...candidate, url: candidate.url } as UploadResultItem;
    }
    // Some hosts wrap the payload under a `data`/`result` key.
    const inner = candidate.data ?? candidate.result;
    if (
      inner &&
      typeof inner === 'object' &&
      typeof (inner as { url?: unknown }).url === 'string'
    ) {
      return inner as UploadResultItem;
    }
  }
  if (typeof data === 'string' && data) {
    return { url: data };
  }
  return undefined;
}

// Raw machine-readable message — the onUploadError payload contract (CX-10 /
// bug-83 family): `${error}` in action args resolves to the server's message,
// never to a localized wrapper.
export function toUploadErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string' && error) {
    return error;
  }
  return t('flux.form.uploadFailed');
}

// User-visible message (A3, plan 483): localized category label + raw detail.
export function toUploadError(error: unknown): string {
  return t('flux.form.uploadFailedDetail', { message: toUploadErrorMessage(error) });
}
