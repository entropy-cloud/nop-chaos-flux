import type { ActionResult, AssertTrue, CapabilityBinding } from '@nop-chaos/flux-core';
import { createHostActionProvider, toHostActionError } from '@nop-chaos/flux-core';
import type {
  ReportDesignerCommand,
  ReportDesignerCommandResult,
} from '@nop-chaos/report-designer-core';
import { REPORT_DESIGNER_HOST_METHOD_CONTRACTS } from './report-designer-manifest.js';

export const REPORT_DESIGNER_HOST_METHODS = [
  'dropFieldToTarget',
  'updateMeta',
  'replaceMeta',
  'openInspector',
  'closeInspector',
  'preview',
  'stopPreview',
  'undo',
  'redo',
  'save',
  'importTemplate',
  'exportTemplate',
] as const;

/**
 * Type-level capability binding (replaces the retired contract-honesty source
 * regex): the advertised methods and the manifest declarations must match in
 * both directions.
 */
export type AssertReportDesignerCapabilityBinding = AssertTrue<
  CapabilityBinding<
    (typeof REPORT_DESIGNER_HOST_METHODS)[number],
    keyof typeof REPORT_DESIGNER_HOST_METHOD_CONTRACTS & string
  >
>;

export function toReportDesignerActionResult(response: ReportDesignerCommandResult): ActionResult {
  return {
    ok: response.ok,
    cancelled: response.cancelled,
    data: response.data,
    error: toHostActionError(response.error, 'Report designer command failed'),
  };
}

export function createReportDesignerActionProvider(
  dispatch: (command: ReportDesignerCommand) => Promise<ReportDesignerCommandResult>,
) {
  return createHostActionProvider<ReportDesignerCommand, ReportDesignerCommandResult>({
    namespace: 'report-designer',
    methods: REPORT_DESIGNER_HOST_METHODS,
    contracts: REPORT_DESIGNER_HOST_METHOD_CONTRACTS,
    dispatch,
    toActionResult: toReportDesignerActionResult,
    fallbackErrorMessage: 'Report designer command failed',
    onInvokeError: (method, error) => {
      console.warn(`[report-designer] action ${method} failed`, error);
    },
  });
}
