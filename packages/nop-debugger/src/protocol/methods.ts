import type {
  BaselineGetParams,
  BaselineGetResult,
  BaselinePutParams,
  CaptureUploadParams,
  CaptureUploadResult,
  CorrelateSpansQueryParams,
  CorrelateSpansQueryResult,
  InterceptAuditQueryParams,
  InterceptAuditQueryResult,
  InterceptRegisterParams,
  InterceptResolveParams,
  LogEmitParams,
  OkResult,
  RecordAbortParams,
  RecordAbortResult,
  RecordExportParams,
  RecordExportResult,
  RecordMarkParams,
  RecordResumeParams,
  RecordResumeResult,
  RecordMarkResult,
  RecordStartParams,
  RecordStartResult,
  RecordStatusParams,
  RecordStatusResult,
  RecordStopParams,
  RecordStopResult,
  SessionAttachParams,
  SessionAttachResult,
  SessionDetachParams,
  SessionHeartbeatParams,
  SessionHeartbeatResult,
} from './types';

export const PROTOCOL_METHODS = [
  'session.attach',
  'session.detach',
  'session.heartbeat',
  'log.emit',
  'intercept.register',
  'intercept.resolve',
  'intercept.auditQuery',
  'correlate.spansQuery',
  'capture.upload',
  'baseline.get',
  'baseline.put',
  'record.start',
  'record.mark',
  'record.status',
  'record.stop',
  'record.export',
  'record.abort',
  'record.resume',
] as const;

export type ProtocolMethod = (typeof PROTOCOL_METHODS)[number];

export interface ProtocolMethodMap {
  'session.attach': { params: SessionAttachParams; result: SessionAttachResult };
  'session.detach': { params: SessionDetachParams; result: OkResult };
  'session.heartbeat': { params: SessionHeartbeatParams; result: SessionHeartbeatResult };
  'log.emit': { params: LogEmitParams; result: OkResult };
  'intercept.register': { params: InterceptRegisterParams; result: OkResult };
  'intercept.resolve': { params: InterceptResolveParams; result: OkResult };
  'intercept.auditQuery': { params: InterceptAuditQueryParams; result: InterceptAuditQueryResult };
  'correlate.spansQuery': { params: CorrelateSpansQueryParams; result: CorrelateSpansQueryResult };
  'capture.upload': { params: CaptureUploadParams; result: CaptureUploadResult };
  'baseline.get': { params: BaselineGetParams; result: BaselineGetResult };
  'baseline.put': { params: BaselinePutParams; result: OkResult };
  'record.start': { params: RecordStartParams; result: RecordStartResult };
  'record.mark': { params: RecordMarkParams; result: RecordMarkResult };
  'record.status': { params: RecordStatusParams; result: RecordStatusResult };
  'record.stop': { params: RecordStopParams; result: RecordStopResult };
  'record.export': { params: RecordExportParams; result: RecordExportResult };
  'record.abort': { params: RecordAbortParams; result: RecordAbortResult };
  'record.resume': { params: RecordResumeParams; result: RecordResumeResult };
}
