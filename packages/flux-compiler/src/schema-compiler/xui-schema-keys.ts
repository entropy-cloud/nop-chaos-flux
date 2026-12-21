import type { BaseSchema } from '@nop-chaos/flux-core';

export const XUI_ACTIONS_KEY = 'xui:actions';

export const XUI_IMPORTS_KEY = 'xui:imports';

export function readXuiActionsRecord(
  schema: BaseSchema,
): Record<string, unknown> | undefined {
  const value = schema[XUI_ACTIONS_KEY];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
