import type { CaptureUploadParams } from './protocol/types.js';
import { readShareEvidence, SHARE_LIMITS, type ShareEvidence } from './share-evidence.js';

export function gatewayShareUpload(evidence: ShareEvidence): CaptureUploadParams {
  return {
    id: `diag-${evidence.packageId}`, kind: 'session', encoding: 'base64',
    bytes: btoa(JSON.stringify(evidence)), mime: 'application/json', refs: { sessionId: evidence.packageId },
  };
}

export function checkGatewayShareUpload(params: CaptureUploadParams): CaptureUploadParams | undefined {
  try {
    if (params.kind !== 'session' || params.encoding !== 'base64' || params.mime !== 'application/json' ||
      typeof params.bytes !== 'string' || params.bytes.length > Math.ceil(SHARE_LIMITS.gateway.bytes / 3) * 4) return undefined;
    const text = atob(params.bytes);
    const checked = gatewayShareUpload(readShareEvidence(text, 'gateway'));
    if (params.id !== checked.id || params.bytes !== checked.bytes || params.refs?.sessionId !== checked.refs?.sessionId) return undefined;
    return checked;
  } catch {
    return undefined;
  }
}
