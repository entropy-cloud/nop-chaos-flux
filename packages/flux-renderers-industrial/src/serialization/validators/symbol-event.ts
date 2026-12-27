import { isRecord } from '@nop-chaos/flux-core';
import { SYMBOL_EVENT_ONS } from './helpers.js';

export function validateSymbolEvent(value: unknown, errors: string[], scope: string): void {
  if (!isRecord(value)) {
    errors.push(`${scope} must be an object`);
    return;
  }
  const event = value as Record<string, unknown>;
  if (typeof event.on !== 'string' || !SYMBOL_EVENT_ONS.includes(event.on)) {
    errors.push(`${scope}.on must be one of: click | dblclick | hover`);
  }
  const action = event.action;
  if (!isRecord(action) || typeof (action as Record<string, unknown>).action !== 'string') {
    errors.push(`${scope}.action must be an object with an action string (ActionSchema)`);
  }
}
