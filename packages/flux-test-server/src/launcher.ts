import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CdpClient } from './cdp-client.js';
import { FluxTestError } from './errors.js';

export interface LauncherOptions {
  executablePath?: string;
  headless?: boolean;
  additionalArgs?: string[];
  connectTimeoutMs?: number;
  pageLoadTimeoutMs?: number;
}

export interface PageHandle {
  targetId: string;
  /** Raw CDP session id for this page's tab. */
  sessionId: string;
  evaluate<T = unknown>(expression: string, timeoutMs?: number): Promise<T>;
  navigate(url: string): Promise<void>;
  screenshot(options?: { fullPage?: boolean; timeoutMs?: number }): Promise<Buffer>;
  setViewport(width: number, height: number): Promise<void>;
  /** Real OS-level input (trust events): CDP Input domain. */
  mouseMove(x: number, y: number): Promise<void>;
  mouseClick(x: number, y: number, button?: 'left' | 'right'): Promise<void>;
  mouseDown(x: number, y: number): Promise<void>;
  mouseUp(x: number, y: number): Promise<void>;
  mouseWheel(x: number, y: number, deltaX: number, deltaY: number): Promise<void>;
  /** Single key press: down + (printable) char insertion + up, CDP Input.dispatchKeyEvent. */
  keyPress(key: string, modifiers?: number): Promise<void>;
  /** Enable the per-page touch context (Emulation.setTouchEmulationEnabled) — idempotent. */
  enableTouch(): Promise<void>;
  /** Raw touch sequences, CDP Input.dispatchTouchEvent (real TouchEvents). */
  touchStart(x: number, y: number): Promise<void>;
  touchMove(x: number, y: number): Promise<void>;
  touchEnd(): Promise<void>;
  close(): Promise<void>;
}

export interface BrowserHandle {
  wsEndpoint: string;
  client: CdpClient;
  newPage(url: string, viewport?: { width: number; height: number }): Promise<PageHandle>;
  close(): Promise<void>;
}

const CANDIDATE_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
];

export function discoverBrowserExecutable(explicit?: string): string {
  const candidates = explicit
    ? [explicit]
    : [
        ...(process.env.CHROME_PATH ? [process.env.CHROME_PATH] : []),
        ...CANDIDATE_PATHS,
      ];
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  throw new FluxTestError('browser-not-found', 'no Chrome/Chromium executable found', {
    hint: 'set CHROME_PATH or pass --browser <path>',
    candidates,
  });
}

function httpReachable(url: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      res.resume();
      if ((res.statusCode ?? 500) < 500) {
        resolve();
      } else {
        reject(new Error(`HTTP ${res.statusCode}`));
      }
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`HTTP ${url} timed out`));
    });
  });
}

export function createBrowserHandle(client: CdpClient, wsEndpoint: string, kill?: () => Promise<void>, options: LauncherOptions = {}): BrowserHandle {
  return buildHandle(client, wsEndpoint, kill, options);
}

function cleanupUserDataDir(userDataDir: string): void {
  try {
    rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // Chrome can still hold the profile open even after the browser is killed.
  }
}

export async function launchBrowser(options: LauncherOptions = {}): Promise<BrowserHandle> {
  const executablePath = discoverBrowserExecutable(options.executablePath);
  // Temp profile per launch — removed when the handle closes. Without
  // cleanup each run leaks a ~300MB Chrome profile in tmpdir (905 leaked
  // profiles, ~115GB, drained from tmpdir on 2026-11-19).
  const userDataDir = mkdtempSync(path.join(tmpdir(), 'flux-test-profile-'));
  const args = [
    options.headless === false ? '' : '--headless=new',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--user-data-dir=' + userDataDir,
    ...(options.additionalArgs ?? []),
  ].filter(Boolean);

  let child: ChildProcess;
  try {
    child = spawn(executablePath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (err) {
    cleanupUserDataDir(userDataDir);
    throw new FluxTestError('cdp-launch-failed', String(err), { executablePath });
  }

  try {
    const wsEndpoint = await new Promise<string>((resolve, reject) => {
      let stderr = '';
      const cleanupListeners = () => {
        clearTimeout(timer);
        child.stderr?.off('data', onStderr);
        child.off('exit', onExit);
        child.off('error', onError);
      };
      const timer = setTimeout(() => {
        cleanupListeners();
        child.kill('SIGKILL');
        reject(new FluxTestError('cdp-launch-failed', 'browser did not print DevTools ws endpoint in 10s', { executablePath, stderr: stderr.slice(-500) }));
      }, 10_000);
      const onStderr = (chunk: Buffer) => {
        stderr += chunk.toString();
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr);
        if (match) {
          cleanupListeners();
          resolve(match[1]!);
        }
      };
      const onExit = (code: number | null) => {
        cleanupListeners();
        reject(new FluxTestError('cdp-launch-failed', `browser exited with code ${code}`, { executablePath, stderr: stderr.slice(-500) }));
      };
      const onError = (err: Error) => {
        cleanupListeners();
        reject(new FluxTestError('cdp-launch-failed', String(err), { executablePath, stderr: stderr.slice(-500) }));
      };
      child.stderr?.on('data', onStderr);
      child.on('exit', onExit);
      child.on('error', onError);
    });

    const client = await CdpClient.connect(wsEndpoint, options.connectTimeoutMs ?? 5_000);
    return buildHandle(client, wsEndpoint, async () => {
      await killChild(child);
      // Chrome may still be flushing the profile when the child exits is
      // awaited; rm is best-effort — a leftover costs nothing to the next run.
      cleanupUserDataDir(userDataDir);
    }, options);
  } catch (err) {
    await killChild(child);
    cleanupUserDataDir(userDataDir);
    throw err;
  }
}

function killChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) {
    return Promise.resolve();
  }
  child.kill('SIGTERM');
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      resolve();
    }, 2_000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function buildHandle(client: CdpClient, wsEndpoint: string, kill: (() => Promise<void>) | undefined, options: LauncherOptions): BrowserHandle {
  let closed = false;

  const handle: BrowserHandle = {
    wsEndpoint,
    client,
    async newPage(url, viewport) {
      const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
      const sessionId = String((await client.send('Target.attachToTarget', { targetId, flatten: true })).sessionId);

      const sessionSend = (method: string, params: Record<string, unknown> = {}, timeoutMs?: number) =>
        client.send(method, params, sessionId, timeoutMs);

      const evaluate = async <T>(expression: string, timeoutMs?: number): Promise<T> => {
        const result = await sessionSend('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
        if (result.exceptionDetails) {
          const details = result.exceptionDetails as { exception?: { description?: string; value?: string }; text?: string };
          const message = details.exception?.description ?? details.exception?.value ?? details.text ?? 'unknown evaluate error';
          throw new FluxTestError('cdp-request-failed', `page evaluate threw: ${message}`, { exceptionDetails: result.exceptionDetails });
        }
        return (result.result as { value?: T } | undefined)?.value as T;
      };

      // Fresh-context isolation (Playwright parity): every new document starts
      // with empty web storage, so UI state persisted by one spec's page
      // (e.g. the floating debugger panel) cannot leak into the next tab.
      await sessionSend('Page.addScriptToEvaluateOnNewDocument', {
        source: 'try { localStorage.clear(); sessionStorage.clear(); } catch {}',
      });

      const navigate = async (target: string) => {
        const loaded = new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            off();
            reject(new FluxTestError('page-load-timeout', `page load timed out after ${options.pageLoadTimeoutMs ?? 30_000}ms`, { url: target }));
          }, options.pageLoadTimeoutMs ?? 30_000);
          const off = client.on('Page.loadEventFired', (event) => {
            if (event.sessionId !== sessionId) return;
            clearTimeout(timer);
            off();
            resolve();
          });
        });
        await sessionSend('Page.enable');
        await sessionSend('Page.navigate', { url: target });
        await loaded;
      };

      // Left-button press state for CDP mouse drags (see mouseMove below).
      let mouseButtons = 0;
      // Touch context armed lazily on the first touch request (see enableTouch).
      let touchEnabled = false;

      const page: PageHandle = {
        targetId: String(targetId),
        sessionId: sessionId as string,
        evaluate,
        navigate,
        screenshot: async (options) => {
          const { data } = await sessionSend(
            'Page.captureScreenshot',
            { format: 'png', ...(options?.fullPage ? { captureBeyondViewport: true } : {}) },
            options?.timeoutMs,
          );
          return Buffer.from(String(data), 'base64');
        },
        setViewport: async (width, height) => {
          await sessionSend('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        },
        mouseMove: async (x, y) => {
          // Drag support: while a button is held, moves MUST carry buttons=1 —
          // drag-aware widgets (react-resizable-panels, react-flow pan) ignore
          // buttonless moves, which silently broke panel-resize/pan drags.
          await sessionSend('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: mouseButtons });
        },
        mouseClick: async (x, y, button = 'left') => {
          // A trusted right-press makes Chrome synthesize the contextmenu
          // event (button:'right' + buttons:2) — synthetic dispatchEvent
          // contextmenu is ignored by the flow-designer pane/node handlers.
          const right = button === 'right';
          await sessionSend('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: right ? 2 : 1, clickCount: 1 });
          await sessionSend('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
        },
        mouseDown: async (x, y) => {
          mouseButtons = 1;
          await sessionSend('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 });
        },
        mouseUp: async (x, y) => {
          mouseButtons = 0;
          await sessionSend('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, buttons: 0 });
        },
        mouseWheel: async (x, y, deltaX, deltaY) => {
          await sessionSend('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX, deltaY });
        },
        enableTouch: async () => {
          if (touchEnabled) return;
          // Per-page touch context (stable variant): Emulation.setTouchEmulationEnabled
          // on this tab's session — no relaunch, no global launcher flags. The
          // launcher-arg alternative (--touch-events) would be process-global and
          // requires a fresh browser; the per-page channel is the one kept.
          await sessionSend('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
          touchEnabled = true;
        },
        touchStart: async (x, y) => {
          await sessionSend('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y) }] });
        },
        touchMove: async (x, y) => {
          await sessionSend('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(x), y: Math.round(y) }] });
        },
        touchEnd: async () => {
          await sessionSend('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        },
        keyPress: async (key, modifiers = 0) => {
          const descriptor = resolveKeyDescriptor(key);
          // Printable keys carry `text` on the single keyDown (Playwright
          // semantics): Chrome generates the insertion from that event only
          // when the page did not preventDefault — a standalone `char` dispatch
          // would bypass prevention and insert text unconditionally.
          await sessionSend('Input.dispatchKeyEvent', { type: 'keyDown', modifiers, ...descriptor });
          await sessionSend('Input.dispatchKeyEvent', { type: 'keyUp', modifiers, ...descriptor });
        },
        close: async () => {
          await sessionSend('Target.closeTarget', { targetId });
        },
      };

      if (viewport) {
        await page.setViewport(viewport.width, viewport.height);
      }
      if (url !== 'about:blank') {
        await navigate(url);
      }
      return page;
    },
    close: async () => {
      if (closed) return;
      closed = true;
      client.close();
      await (kill ?? (() => Promise.resolve()))();
    },
  };
  return handle;
}

export async function waitForHttpReady(url: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;
  while (Date.now() < deadline) {
    try {
      await httpReachable(url, 2_000);
      return;
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new FluxTestError('page-load-timeout', `base URL never became reachable`, { url, lastError: String(lastError) });
}

const SPECIAL_KEYS: Record<string, { code: string; vk: number }> = {
  Enter: { code: 'Enter', vk: 13 },
  Tab: { code: 'Tab', vk: 9 },
  Escape: { code: 'Escape', vk: 27 },
  Backspace: { code: 'Backspace', vk: 8 },
  Delete: { code: 'Delete', vk: 46 },
  ArrowUp: { code: 'ArrowUp', vk: 38 },
  ArrowDown: { code: 'ArrowDown', vk: 40 },
  ArrowLeft: { code: 'ArrowLeft', vk: 37 },
  ArrowRight: { code: 'ArrowRight', vk: 39 },
  Home: { code: 'Home', vk: 36 },
  End: { code: 'End', vk: 35 },
  PageUp: { code: 'PageUp', vk: 33 },
  PageDown: { code: 'PageDown', vk: 34 },
  Space: { code: 'Space', vk: 32 },
  Control: { code: 'ControlLeft', vk: 17 },
  Alt: { code: 'AltLeft', vk: 18 },
  Shift: { code: 'ShiftLeft', vk: 16 },
  Meta: { code: 'MetaLeft', vk: 91 },
};

/** CDP Input.dispatchKeyEvent params for a logical key name (single character or special key). */
export function resolveKeyDescriptor(key: string): { key: string; code: string; windowsVirtualKeyCode: number; text?: string } {
  const special = SPECIAL_KEYS[key];
  if (special) {
    return { key, code: special.code, windowsVirtualKeyCode: special.vk, ...(key === 'Space' ? { text: ' ' } : {}) };
  }
  if (key.length === 1) {
    const upper = key.toUpperCase();
    const vk = upper.charCodeAt(0);
    const isLetterOrDigit = /[a-zA-Z0-9]/.test(key);
    return { key, code: isLetterOrDigit ? `Key${upper}` : '', windowsVirtualKeyCode: vk, text: key };
  }
  return { key, code: '', windowsVirtualKeyCode: 0 };
}
