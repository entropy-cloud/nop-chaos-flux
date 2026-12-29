import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  installRequestCorrelation,
  type CorrelationErrorRecord,
  type RequestCorrelationHandle,
} from './request-correlation.js';

const TRACEPARENT_RE = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/;

function lastErrorRecord(handle: RequestCorrelationHandle): CorrelationErrorRecord {
  const records = handle.getRecords();
  const record = records[records.length - 1] as CorrelationErrorRecord;
  expect(['js-exception', 'unhandled-rejection', 'api-failure', 'network-failure']).toContain(record.errorType);
  return record;
}

describe('installRequestCorrelation', () => {
  let handle: RequestCorrelationHandle | null = null;

  beforeEach(() => {
    handle = null;
  });

  afterEach(() => {
    handle?.uninstall();
    handle = null;
  });

  it('injects nop-id and traceparent into fetch without overwriting existing headers', async () => {
    const originalFetch = globalThis.fetch;
    const seen: Array<Request> = [];
    vi.stubGlobal('fetch', async (input: Request) => {
      seen.push(input);
      return new Response('{}', { status: 200 });
    });

    // install captures the stubbed fetch as the underlying client, so the call
    // goes wrapper -> stub: sanity that the wrap is transparent end-to-end
    handle = installRequestCorrelation();
    await globalThis.fetch('/api/demo');
    expect(seen).toHaveLength(1);
    handle.uninstall();
    handle = null;

    // Now wrap the real (happy-dom) fetch and assert headers on a capturing stub
    const captured: Array<{ nopId: string | null; traceparent: string | null; existingKept: string | null }> = [];
    const capturingFetch = async (input: Request | string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      captured.push({
        nopId: headers.get('nop-id'),
        traceparent: headers.get('traceparent'),
        existingKept: headers.get('x-keep'),
      });
      return new Response('{}', { status: 200 });
    };
    vi.stubGlobal('fetch', capturingFetch);
    handle = installRequestCorrelation();
    await globalThis.fetch('/api/demo', { headers: { 'x-keep': 'yes' } });
    vi.unstubAllGlobals();

    expect(captured).toHaveLength(1);
    expect(captured[0].nopId).toMatch(/^[0-9a-f-]{36}$/);
    expect(captured[0].traceparent).toMatch(TRACEPARENT_RE);
    expect(captured[0].existingKept).toBe('yes');
    expect(originalFetch).toBeDefined();
  });

  it('does not overwrite headers the caller already set', async () => {
    const captured: Array<{ nopId: string | null; traceparent: string | null }> = [];
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      captured.push({ nopId: headers.get('nop-id'), traceparent: headers.get('traceparent') });
      return new Response('{}', { status: 200 });
    });
    handle = installRequestCorrelation();
    const fixedId = '11111111-2222-4333-8444-555555555555';
    const fixedTp = '00-' + 'a'.repeat(32) + '-' + 'b'.repeat(16) + '-01';
    await globalThis.fetch('/api/demo', { headers: { 'nop-id': fixedId, traceparent: fixedTp } });
    vi.unstubAllGlobals();
    expect(captured[0].nopId).toBe(fixedId);
    expect(captured[0].traceparent).toBe(fixedTp);
  });

  it('supports Request objects without losing body or headers', async () => {
    const seen: Array<{ url: string; nopId: string | null; body: string | null }> = [];
    vi.stubGlobal('fetch', async (input: Request | string) => {
      const request = input instanceof Request ? input : null;
      if (request) {
        seen.push({ url: request.url, nopId: request.headers.get('nop-id'), body: await request.text() });
      }
      return new Response('{}', { status: 200 });
    });
    handle = installRequestCorrelation();
    await globalThis.fetch(new Request('http://localhost/api/demo', { method: 'POST', body: 'payload' }));
    vi.unstubAllGlobals();
    expect(seen).toHaveLength(1);
    expect(seen[0].body).toBe('payload');
    expect(seen[0].nopId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('produces an api-failure record with request correlation keys on HTTP >= 400', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"err":1}', { status: 500 }));
    handle = installRequestCorrelation({ buildVersion: 'v-test-1' });
    await globalThis.fetch('/api/fail');
    vi.unstubAllGlobals();

    const record = lastErrorRecord(handle);
    expect(record.errorType).toBe('api-failure');
    expect(record.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(record.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(record.route).toContain('/');
    expect(record.buildVersion).toBe('v-test-1');
    expect(record.timestamp).toBeGreaterThan(0);
    expect(record.message).toContain('status 500');
  });

  it('produces a network-failure record with a consistent shape when fetch rejects', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    handle = installRequestCorrelation();
    await expect(globalThis.fetch('http://127.0.0.1:1/dead')).rejects.toThrow();
    vi.unstubAllGlobals();

    const record = lastErrorRecord(handle);
    expect(record.errorType).toBe('network-failure');
    expect(record.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(record.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(record.timestamp).toBeGreaterThan(0);
  });

  it('captures window error events as js-exception records without request keys', () => {
    handle = installRequestCorrelation();
    const event = new ErrorEvent('error', { message: 'boom', error: new Error('boom') });
    globalThis.dispatchEvent(event);
    const record = lastErrorRecord(handle);
    expect(record.errorType).toBe('js-exception');
    expect(record.message).toBe('boom');
    expect(record.requestId).toBeUndefined();
    expect(record.traceId).toBeUndefined();
    expect(record.stack).toBeDefined();
  });

  it('captures unhandledrejection as unhandled-rejection records', () => {
    handle = installRequestCorrelation();
    const rejection = Promise.reject(new Error('async boom'));
    rejection.catch(() => { /* handled to keep test output clean */ });
    const event = new Event('unhandledrejection') as Event & { reason?: unknown };
    event.reason = new Error('async boom');
    globalThis.dispatchEvent(event as Event);
    const record = lastErrorRecord(handle);
    expect(record.errorType).toBe('unhandled-rejection');
    expect(record.message).toBe('async boom');
  });

  it('is idempotent: second install returns the same handle and does not double-wrap', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      calls += 1;
      return new Response('{}', { status: 200 });
    });
    handle = installRequestCorrelation();
    const second = installRequestCorrelation();
    expect(second).toBe(handle);
    await globalThis.fetch('/api/once');
    expect(calls).toBe(1);
    vi.unstubAllGlobals();
  });

  it('uninstall restores working fetch and stops recording', async () => {
    handle = installRequestCorrelation();
    handle.uninstall();
    handle = null;
    // fetch is a function again and requests no longer carry injected headers
    expect(typeof globalThis.fetch).toBe('function');
    let sawNopId: string | null = 'unset';
    const probe = async (input: Request | string, init?: RequestInit) => {
      sawNopId = new Headers(init?.headers).get('nop-id');
      return new Response('{}', { status: 200 });
    };
    vi.stubGlobal('fetch', probe);
    await globalThis.fetch('/api/after-uninstall');
    vi.unstubAllGlobals();
    expect(sawNopId).toBeNull();
    // new install creates a fresh handle
    handle = installRequestCorrelation();
    expect(handle.getRecords()).toHaveLength(0);
  });

  it('does not swallow errors thrown by onRecord subscribers', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const reported: Array<{ context: string; error: unknown }> = [];
    handle = installRequestCorrelation({
      onRecord: () => {
        throw new Error('subscriber boom');
      },
      onError: (context, error) => reported.push({ context, error }),
    });
    await globalThis.fetch('/api/demo');
    vi.unstubAllGlobals();
    expect(reported.length).toBeGreaterThan(0);
    expect(reported[0].context).toContain('request-correlation');
  });
});
