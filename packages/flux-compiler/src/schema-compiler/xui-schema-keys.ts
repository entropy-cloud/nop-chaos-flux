import type { BaseSchema } from '@nop-chaos/flux-core';

export { XUI_ACTIONS_KEY, XUI_IMPORTS_KEY, XUI_VERSION_KEY, XUI_SID_KEY } from '@nop-chaos/flux-core';

import { XUI_ACTIONS_KEY } from '@nop-chaos/flux-core';

export function readXuiActionsRecord(
  schema: BaseSchema,
): Record<string, unknown> | undefined {
  const value = schema[XUI_ACTIONS_KEY];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
