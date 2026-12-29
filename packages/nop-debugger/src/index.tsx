export type * from './types.js';
export type {
  ProvenanceCommitRecord,
  ProvenanceExecutionRecord,
  ProvenanceIndex,
  ProvenanceQuery,
  ProvenanceQueryResult,
  ProvenanceResolutionStatus,
} from './provenance.js';
export { readLocalDevSession, readLocalDiagnosticBundle } from './isolated-replay.js';
export * from './share-evidence.js';
export { NopDebuggerPanel } from './panel.js';
export {
  createNopDebugger,
  createNopDiagnosticReport,
  getNopDebuggerAutomationApi,
  installNopDebuggerWindowFlag,
} from './controller.js';
export { normalizeRedactionOptions, redactData } from './redaction.js';
export {
  installRequestCorrelation,
  type RequestCorrelationOptions,
  type RequestCorrelationHandle,
  type CorrelationErrorRecord,
  type CorrelationErrorType,
  type CorrelationRequestRecord,
} from './request-correlation.js';

export type * from './protocol/types.js';
export { PROTOCOL_METHODS } from './protocol/methods.js';
export type { ProtocolMethod, ProtocolMethodMap } from './protocol/methods.js';
export { ProtocolError, decodeMessage, detectEnvelopeKind, encodeEvent, encodeRequest, encodeResponse, isProtocolError, validateAgainst } from './protocol/codec.js';
export { GatewayClient, WebSocketTransport, type GatewayClientOptions, type GatewayClientState, type GatewayEventHandler, type GatewayTransport } from './gateway-client.js';
export { createCaptureUploader, type CaptureUploader, type CaptureUploaderOptions, type CaptureUploadStore } from './capture-uploader.js';
export { createCdpChannelRegistry, captureCdpKeyframeSupplements, CDP_FRAME_TAG, type CdpChannelHook, type CdpChannelRegistry, type CdpScreenshot, type CdpFrameCapture } from './capture/cdp-channel.js';
export {
  installCommitSampleBridge,
  recordCommitSample,
  getCommitSamples,
  collectCommitFrames,
  isCommitSampleBridgeInstalled,
  COMMIT_FRAME_TAG,
  COMMIT_DURATION_CALIBER,
  P8_DURATION_CALIBER_NOTE,
  type CommitSample,
  type CommitPhase,
  type CommitFrameCapture,
} from './capture/commit-sample-channel.js';
export {
  alignCommitSamples,
  buildCommitProfileSection,
  type CommitAlignmentRow,
  type CommitAttribution,
  type CommitProfileSection,
} from './commit-profile.js';
