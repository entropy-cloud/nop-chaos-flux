import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createDomCapture, isSampledAnchor, SNAPSHOT_CAP, type DomCaptureHandle } from './dom-capture.js';
import { createSpecCapture, type SpecCapture } from './artifacts.js';
import type { CdpClient } from './cdp-client.js';

const MHTML = 'MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary=bound\r\n\r\n--bound\r\nok\r\n--bound--';
const AX_NODES = [{ nodeId: '1', role: 'generic', focused: true }];

/** Minimal client stand-in: canned responses per method, request log for asserts. */
function fakeClient(handlers: Record<string, () => Record<string, unknown>>): CdpClient & { calls: string[] } {
  const calls: string[] = [];
  const send = vi.fn(async (method: string) => {
    calls.push(method);
    const handler = handlers[method];
    if (!handler) throw new Error(`unexpected ${method}`);
    return handler();
  });
  return { send, calls } as unknown as CdpClient & { calls: string[] };
}

describe('isSampledAnchor (WT9 density tier)', () => {
  it('samples the first anchor, every Nth, and not the intermediates', () => {
    expect(isSampledAnchor(1)).toBe(true);
    expect(isSampledAnchor(2)).toBe(false);
    expect(isSampledAnchor(5)).toBe(true);
    expect(isSampledAnchor(10)).toBe(true);
    expect(isSampledAnchor(18)).toBe(false);
  });
});

describe('createDomCapture (WT9 capture channels)', () => {
  let dir: string;
  let capture: SpecCapture;
  let handle: DomCaptureHandle;
  let client: CdpClient & { calls: string[] };

  const snapHandlers = {
    'Page.captureSnapshot': () => ({ data: MHTML }),
    'Accessibility.getFullAXTree': () => ({ nodes: AX_NODES }),
  };

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wt9-cap-test-'));
    capture = createSpecCapture('wt9-cap', dir);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes dual snapshot artifacts at sampled anchors + the terminal anchor', async () => {
    client = fakeClient(snapHandlers);
    handle = createDomCapture(client, 'session-1', capture, { density: 'sampled', strategy: 'off' });
    for (const seq of [1, 2, 3, 4, 5, 6, 7, 8]) handle.onKernelAnchor(seq);
    await new Promise((r) => setTimeout(r, 20));
    const out = await handle.finalize();
    // sampled: seq 1 + 5; terminal: 8
    expect(out.snapshots.map((s) => s.seq)).toEqual([1, 5, 8]);
    expect(existsSync(path.join(dir, 'wt9-cap.dom-1.mhtml'))).toBe(true);
    expect(existsSync(path.join(dir, 'wt9-cap.ax-8.json'))).toBe(true);
    expect(readFileSync(path.join(dir, 'wt9-cap.ax-8.json'), 'utf8')).toContain('"focused": true');
    expect(out.snapshotTruncated).toBe(false);
  });

  it('supplements a mutation frame only when the compositor stayed silent (c-tier cross-check)', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    client = fakeClient({ 'Page.captureScreenshot': () => ({ data: Buffer.from('jpeg-bytes').toString('base64') }) });
    handle = createDomCapture(client, 'session-1', capture, { density: 'sampled', strategy: 'mutation' });
    // case 1: screencast frame arrived after the mutation → correlated, no supplement
    handle.onMutationNotify(1_000_000);
    handle.onScreencastFrame();
    await vi.advanceTimersByTimeAsync(300);
    expect(client.calls).not.toContain('Page.captureScreenshot');
    // case 2: silent compositor, mutation 2s stale, past the min supplement gap
    // 700ms correlation window vs the last screencast frame (1_000_000):
    // a notify older than frame+700ms means the compositor stayed silent
    vi.setSystemTime(1_700_900);
    handle.onMutationNotify(1_700_800);
    await vi.advanceTimersByTimeAsync(300);
    expect(client.calls).toContain('Page.captureScreenshot');
    const out = await handle.finalize();
    expect(out.frames).toHaveLength(1);
    expect(out.frames[0]!.kind).toBe('mutation');
    expect(existsSync(path.join(dir, 'wt9-cap.mframe-0.jpeg'))).toBe(true);
  });

  it('enforces the snapshot count cap with the truncated flag (honest chain)', async () => {
    client = fakeClient(snapHandlers);
    handle = createDomCapture(client, 'session-1', capture, { density: 'sampled', strategy: 'off' });
    for (let seq = 5; seq <= (SNAPSHOT_CAP + 2) * 5; seq += 5) handle.onKernelAnchor(seq);
    await new Promise((r) => setTimeout(r, 30));
    const out = await handle.finalize();
    expect(out.snapshots.length).toBe(SNAPSHOT_CAP);
    expect(out.snapshotTruncated).toBe(true);
  });
});
