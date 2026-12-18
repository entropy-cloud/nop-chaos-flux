import { timingSafeEqual } from 'node:crypto';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import {
  computeDaemonVersionHash,
  generateDaemonToken,
  getDaemonLockPath,
  releaseDaemonLock,
  removeDaemonState,
  resolveDaemonIdleTimeoutMs,
  writeDaemonState,
  type DaemonHealthResponse,
  type DaemonStateRecord,
} from './daemon-protocol.js';
import { TestGateway } from './gateway.js';
import { launchBrowser, type BrowserHandle, type LauncherOptions } from './launcher.js';
import { registerGracefulSignalCleanup } from './profile-manager.js';
import { runSpecs, type RunnerOptions, type RunSummary } from './runner.js';
import {
  createSharedBrowserRuntime,
  disposeSharedBrowserRuntime,
  wireGatewayContexts,
  type SpecExecutionContext,
} from './spec-context.js';
import { createBundleCache } from './spec-loader.js';

interface DaemonServerOptions {
  instanceKey: string;
  baseTmpDir?: string;
  versionHash?: string;
  idleTimeoutMs?: number;
  launcher?: LauncherOptions;
  /** Test seam: custom browser factory. */
  createBrowser?: () => Promise<BrowserHandle>;
  /** Test seam: custom runSpecs implementation. */
  runSpecsImpl?: (options: RunnerOptions) => Promise<RunSummary>;
  /** Optional callback fired once graceful shutdown completes. */
  onShutdownComplete?: () => void;
}

export interface DaemonServerHandle {
  state: DaemonStateRecord;
  close: () => Promise<void>;
}

function constantTimeTokenEquals(actual: string, expected: string): boolean {
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isAuthorized(req: IncomingMessage, expectedToken: string): boolean {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const provided = header.slice('Bearer '.length).trim();
  return constantTimeTokenEquals(provided, expectedToken);
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return (raw ? JSON.parse(raw) : {}) as T;
}

export async function startDaemonServer(options: DaemonServerOptions): Promise<DaemonServerHandle> {
  const baseTmpDir = options.baseTmpDir ?? tmpdir();
  const versionHash = options.versionHash ?? computeDaemonVersionHash();
  const idleTimeoutMs = resolveDaemonIdleTimeoutMs(options.idleTimeoutMs);
  const token = generateDaemonToken();

  const createBrowserFn = options.createBrowser ?? (() => launchBrowser(options.launcher));
  const gateway = new TestGateway();
  // P1-MA2.1R2-01: the daemon's gateway WS face requires the same per-daemon
  // credential posture as its HTTP face; the token is injected into the kernel
  // face by the runner and verified at handshake.
  const gatewayToken = generateDaemonToken();
  const gatewayPort = await gateway.listen({ token: gatewayToken });
  const sharedCtxMap = new Map<string, SpecExecutionContext>();
  const unwireGateway = wireGatewayContexts(gateway, sharedCtxMap);
  const sharedBrowserSlot = await createSharedBrowserRuntime(createBrowserFn);
  const bundleCache = createBundleCache();

  let inFlight = 0;
  let closed = false;
  let closingPromise: Promise<void> | null = null;
  let idleTimer: NodeJS.Timeout | null = null;

  const clearIdleTimer = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const armIdleTimer = () => {
    clearIdleTimer();
    if (closed || inFlight > 0) return;
    idleTimer = setTimeout(() => {
      if (inFlight === 0 && !closed) {
        void close();
      }
    }, idleTimeoutMs);
    idleTimer.unref?.();
  };

  const probeBrowserHealth = async (): Promise<boolean> => {
    if (sharedBrowserSlot.crashed) return false;
    try {
      await sharedBrowserSlot.browser.client.send('Browser.getVersion', {}, undefined, 500);
      return true;
    } catch {
      return false;
    }
  };

  const server = http.createServer((req, res) => {
    if (!isAuthorized(req, token)) {
      sendJson(res, 403, { error: 'forbidden' });
      return;
    }

    const url = new URL(req.url ?? '/', 'http://127.0.0.1');

    if (req.method === 'GET' && url.pathname === '/health') {
      // P1-MA1.1-001: while a run is in flight the CDP probe can time out
      // under load and get a busy daemon misjudged as dead (leading clients to
      // spawn a duplicate). Report ok directly without probing.
      if (inFlight > 0) {
        const busyBody: DaemonHealthResponse = {
          ok: true,
          inFlight,
          versionHash,
          pid: process.pid,
          ...(typeof sharedBrowserSlot.browser.pid === 'number'
            ? { chromePid: sharedBrowserSlot.browser.pid }
            : {}),
        };
        sendJson(res, 200, busyBody);
        return;
      }
      void probeBrowserHealth()
        .then((ok) => {
          const body: DaemonHealthResponse = {
            ok,
            inFlight,
            versionHash,
            pid: process.pid,
            ...(typeof sharedBrowserSlot.browser.pid === 'number'
              ? { chromePid: sharedBrowserSlot.browser.pid }
              : {}),
        };
          sendJson(res, ok ? 200 : 503, body);
        })
        .catch(() => {
          sendJson(res, 503, { ok: false, inFlight, versionHash, pid: process.pid });
        });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/run') {
      inFlight += 1;
      clearIdleTimer();
      void readJsonBody<RunnerOptions>(req)
        .then(async (body) => {
          const runImpl = options.runSpecsImpl ?? runSpecs;
          const summary = await runImpl({
            ...body,
            reuseBrowser: true,
            overrides: {
              ...body.overrides,
              gateway,
              gatewayPort,
              gatewayToken,
              sharedCtxMap,
              sharedBrowserSlot,
              bundleCache,
              createBrowser: createBrowserFn,
            },
          });
          sendJson(res, 200, summary);
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : String(err);
          sendJson(res, 500, { error: message });
        })
        .finally(() => {
          inFlight = Math.max(0, inFlight - 1);
          if (inFlight === 0) armIdleTimer();
        });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/cache/stats') {
      sendJson(res, 200, { cache: bundleCache.stats() });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/cache/clear') {
      bundleCache.clear();
      sendJson(res, 200, { ok: true, cache: bundleCache.stats() });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/shutdown') {
      if (inFlight > 0) {
        sendJson(res, 409, { error: 'daemon busy', inFlight });
        return;
      }
      sendJson(res, 200, { ok: true });
      void close().catch(() => undefined); // Best-effort graceful daemon shutdown
      return;
    }

    sendJson(res, 404, { error: 'not found' });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  const state: DaemonStateRecord = {
    pid: process.pid,
    ...(typeof sharedBrowserSlot.browser.pid === 'number'
      ? { chromePid: sharedBrowserSlot.browser.pid }
      : {}),
    port,
    token,
    startedAt: Date.now(),
    idleTimeoutMs,
    versionHash,
  };
  writeDaemonState(options.instanceKey, state, baseTmpDir);

  const unregisterSignals = registerGracefulSignalCleanup(async () => {
    await close();
  });

  const close = async (): Promise<void> => {
    if (closingPromise) return closingPromise;
    closed = true;
    clearIdleTimer();
    unregisterSignals();
    closingPromise = (async () => {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
      unwireGateway();
      await disposeSharedBrowserRuntime(sharedBrowserSlot, true);
      await gateway.close().catch(() => {});
      // P1-MA1.1-001: only delete the state file this daemon still owns — a
      // newer daemon may have overwritten it while this one was draining.
      removeDaemonState(options.instanceKey, baseTmpDir, { pid: process.pid, token });
      releaseDaemonLock(getDaemonLockPath(options.instanceKey, baseTmpDir));
      options.onShutdownComplete?.();
    })();
    return closingPromise;
  };

  armIdleTimer();

  return { state, close };
}
