import { t } from '@nop-chaos/flux-i18n';

export function logDetailFieldAsyncError(action: 'open' | 'confirm', error: unknown) {
  console.warn(`[detail-field] ${action} failed`, error);
}

export function toAsyncFailureMessage(error: unknown, fallback: string) {
  return error instanceof Error
    ? t('flux.common.saveFailedDetail', { message: error.message })
    : fallback;
}
