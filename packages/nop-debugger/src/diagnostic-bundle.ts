import type { DevSession } from './protocol/types.js';
import type { DiagnosticBundle, NopDebugEvent } from './types.js';
import type { NopDebuggerStore } from './store.js';
import type { ForestSnapshotCollector } from './snapshot-repository.js';
import { captureCdpKeyframeSupplements, type CdpChannelHook } from './capture/cdp-channel.js';


export interface DiagnosticBundleDeps {
  sessionId: string;
  store: NopDebuggerStore;
  collector: ForestSnapshotCollector | null;
  buildSession(): DevSession;
  screenshotTagRefs(tag: string): Array<{ screenshotId?: string }>;
  redact(value: unknown): unknown;
  /** M7-WI2 channel A: present only when a host CDP hook is registered. */
  cdpCapture?: CdpChannelHook;
  cdpTimeoutMs?: number;
}

export async function collectDiagnosticBundle(deps: DiagnosticBundleDeps): Promise<DiagnosticBundle> {
  const session = deps.buildSession();
  const events: NopDebugEvent[] = deps.store.getSnapshot().events;
  const keyframes: Array<{ tag: string; screenshotId?: string }> = [];
  const seenTags = new Set<string>();

  // 首末帧
  if (events.length > 0) {
    keyframes.push({ tag: 'first' });
    keyframes.push({ tag: 'last' });
  }
  // 断言失败 / Why verdict 关键帧（按 refs.tag 前缀挑选）
  for (const event of events) {
    const isAssertionFailure = event.kind === 'assertion' && event.level === 'error';
    const hasWhyTag = event.screenshotId !== undefined && event.summary.includes('why:');
    if (!isAssertionFailure && !hasWhyTag) continue;
    const tag = event.summary;
    if (seenTags.has(tag)) continue;
    seenTags.add(tag);
    keyframes.push({ tag, screenshotId: event.screenshotId });
  }

  const patchAudit = events
    .filter((event) => event.kind === 'compile:start' || event.kind === 'state:snapshot')
    .slice(0, 20)
    .map((event) => ({ at: event.timestamp, summary: deps.redact(event.summary) as string }));

  const bundle: DiagnosticBundle = {
    version: 1,
    sessionId: deps.sessionId,
    createdAt: Date.now(),
    session: deps.redact(session) as DevSession,
    keyframes,
    patchAudit,
    uploadPath: 'local',
  };

  if (deps.cdpCapture) {
    const supplement = await captureCdpKeyframeSupplements({
      keyframeTags: keyframes.map((frame) => frame.tag),
      hook: deps.cdpCapture,
      ...(deps.cdpTimeoutMs !== undefined ? { timeoutMs: deps.cdpTimeoutMs } : {}),
    });
    bundle.cdpFrames = supplement.frames;
    if (supplement.degraded.length > 0) {
      bundle.degraded = supplement.degraded;
    }
  }

  return bundle;
}
