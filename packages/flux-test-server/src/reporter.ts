import { renderJsonV2, renderTerminal } from './reporters/index.js';
import type { RunSummary } from './runner.js';

/**
 * Facade kept for the historical import surface (`index.ts` re-export +
 * existing consumers). `reportToTerminal` is the upgraded case-level terminal
 * report; `reportToJson` emits JSON v2 (v1 field names kept).
 */
export function reportToTerminal(summary: RunSummary): string {
  return renderTerminal(summary);
}

export function reportToJson(summary: RunSummary): string {
  return renderJsonV2(summary);
}
