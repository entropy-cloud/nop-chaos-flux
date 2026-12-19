import { t } from '@nop-chaos/flux-i18n';

/**
 * Shared array-editor row label: the custom `itemLabel` prefix when declared,
 * otherwise the i18n "第 N 项" fallback (zh-CN `flux.form.itemEntry`).
 */
export function resolveArrayRowLabel(itemLabel: string | undefined, oneBasedIndex: number): string {
  return itemLabel
    ? `${itemLabel} ${oneBasedIndex}`
    : t('flux.form.itemEntry', { index: oneBasedIndex });
}
