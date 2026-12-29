import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installRequestCorrelation, RecordingHeaders, type RequestCorrelationHandle } from './request-correlation.js';

/**
 * R2.2（plan 2716）Phase 1：录制头注入——激活缝、不覆盖已有头、client-seq 会话内
 * 单调（会话切换归零）、录制关闭后不注入。
 */

describe('recording header injection (R2.2, plan 2716)', () => {
  let handle: RequestCorrelationHandle | null = null;
  let seen: Array<Headers>;

  beforeEach(() => {
    handle = null;
    seen = [];
    vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
      // wrapper 把 additions 放进 init.headers（mergeHeaders），Request input 时在 input.headers
      seen.push(input instanceof Request ? input.headers : new Headers(init?.headers));
      return new Response('{}', { status: 200 });
    });
  });

  afterEach(() => {
    handle?.uninstall();
    handle = null;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function install(recording: () => string | null): RequestCorrelationHandle {
    handle = installRequestCorrelation({ resolveRecordingSession: recording });
    return handle;
  }

  async function call(): Promise<Headers> {
    await globalThis.fetch('/api/demo');
    return seen[seen.length - 1]!;
  }

  it('injects recording headers only while a recording session is active', async () => {
    let sessionId: string | null = null;
    install(() => sessionId);
    sessionId = 'rec-1';
    let headers = await call();
    expect(headers.get(RecordingHeaders.SESSION)).toBe('rec-1');
    expect(headers.get(RecordingHeaders.CLIENT_SEQ)).toBe('1');

    sessionId = null;
    headers = await call();
    expect(headers.get(RecordingHeaders.SESSION)).toBeNull();
    expect(headers.get(RecordingHeaders.CLIENT_SEQ)).toBeNull();
  });

  it('keeps nop-client-seq monotonic per session and resets on session switch', async () => {
    let sessionId: string | null = 'rec-1';
    install(() => sessionId);
    expect((await call()).get(RecordingHeaders.CLIENT_SEQ)).toBe('1');
    expect((await call()).get(RecordingHeaders.CLIENT_SEQ)).toBe('2');
    sessionId = 'rec-2';
    expect((await call()).get(RecordingHeaders.CLIENT_SEQ)).toBe('1');
    expect((await call()).get(RecordingHeaders.SESSION)).toBe('rec-2');
  });

  it('does not overwrite caller-provided recording headers', async () => {
    // 端到端检查 init headers（wrapper 只在缺失时注入；调用方显式给出的头保持原值）
    const captured: Array<HeadersInit | undefined> = [];
    vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
      captured.push(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      return new Response('{}', { status: 200 });
    });
    install(() => 'rec-1');
    await globalThis.fetch('/api/demo', {
      headers: { [RecordingHeaders.SESSION]: 'caller-session', [RecordingHeaders.CLIENT_SEQ]: '99' },
    });
    const initHeaders = new Headers(captured[captured.length - 1]);
    expect(initHeaders.get(RecordingHeaders.SESSION)).toBe('caller-session');
    expect(initHeaders.get(RecordingHeaders.CLIENT_SEQ)).toBe('99');
  });

  it('carries the interaction id header when the provider supplies one', async () => {
    handle = installRequestCorrelation({
      resolveRecordingSession: () => 'rec-1',
      resolveInteractionId: () => 'it-7',
    });
    const headers = await call();
    expect(headers.get(RecordingHeaders.INTERACTION_ID)).toBe('it-7');
    expect(headers.get(RecordingHeaders.SESSION)).toBe('rec-1');
  });

  it('a throwing activation provider never breaks the request', async () => {
    install(() => {
      throw new Error('activation seam exploded');
    });
    const headers = await call();
    expect(headers.get(RecordingHeaders.SESSION)).toBeNull();
    expect(headers.get('nop-id')).toBeTruthy();
    expect(headers.get('traceparent')).toMatch(/^00-/);
  });
});
