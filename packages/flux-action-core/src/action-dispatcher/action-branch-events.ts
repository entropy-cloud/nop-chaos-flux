import type { ActionContext, FluxActionEvent } from '@nop-chaos/flux-core';

// Builds the synthetic branch event for then/onError/onSettled dispatch: the
// base event's own fields are preserved and branch overrides are applied on top.
export function buildBranchEvent(
  baseActionCtx: ActionContext,
  overrides: { type: string } & Record<string, unknown>,
): FluxActionEvent {
  return {
    ...(baseActionCtx.event && typeof baseActionCtx.event === 'object'
      ? (baseActionCtx.event as FluxActionEvent)
      : {}),
    ...overrides,
  };
}
