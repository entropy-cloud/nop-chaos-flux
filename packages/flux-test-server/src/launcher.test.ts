import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { CdpClient } from './cdp-client.js';
import { discoverBrowserExecutable, createBrowserHandle, launchBrowser } from './launcher.js';
import { FluxTestError } from './errors.js';
import { MockCdpServer, pageHandlers } from './mock-cdp.js';

const servers: MockCdpServer[] = [];
const clients: Array<{ close(): void }> = [];
async function startPageServer(opts: { stuckNavigations?: boolean } = {}) {
  const server = new MockCdpServer({
    handler: pageHandlers(),
    stuckNavigations: opts.stuckNavigations,
  });
  const info = await server.listen();
  servers.push(server);
  return { server, ...info };
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
  for (const client of clients.splice(0)) client.close();
});

describe('discoverBrowserExecutable', () => {
  it('throws browser-not-found when nothing exists', () => {
    expect(() => discoverBrowserExecutable('/nonexistent/chrome-xyz')).toThrow(FluxTestError);
    try {
      discoverBrowserExecutable('/nonexistent/chrome-xyz');
    } catch (err) {
      expect((err as FluxTestError).code).toBe('browser-not-found');
    }
  });

  it('returns the explicit path when it exists', () => {
    expect(discoverBrowserExecutable(process.execPath)).toBe(process.execPath);
  });
});

describe('createBrowserHandle (mock CDP)', () => {
  async function makeHandle(opts: { stuckNavigations?: boolean } = {}) {
    const { wsEndpoint } = await startPageServer(opts);
    const client = await CdpClient.connect(wsEndpoint);
    return {
      server: servers[servers.length - 1]!,
      handle: createBrowserHandle(client, wsEndpoint, undefined, { pageLoadTimeoutMs: 300 }),
    };
  }

  it('creates a page, navigates, and evaluates', async () => {
    const { handle } = await makeHandle();
    const page = await handle.newPage('http://example.test/app');
    expect(page.targetId).toBe('target-1');
    expect(page.sessionId).toMatch(/^session-/);
    const value = await page.evaluate('1+1');
    expect(value).toBe('eval-ok');
    await page.close();
    await handle.close();
  });

  it('navigates and resolves on loadEventFired', async () => {
    const { handle } = await makeHandle();
    const page = await handle.newPage('about:blank');
    await page.navigate('http://example.test/second');
    await handle.close();
  });

  it('rejects navigate with page-load-timeout when load never fires', async () => {
    const { handle } = await makeHandle({ stuckNavigations: true });
    const page = await handle.newPage('about:blank');
    await expect(page.navigate('http://example.test/stuck')).rejects.toMatchObject({
      code: 'page-load-timeout',
    });
    await handle.close();
  }, 5_000);

  it('captures screenshots and sets viewport', async () => {
    const { handle } = await makeHandle();
    const page = await handle.newPage('about:blank');
    const png = await page.screenshot();
    expect(png.toString()).toBe('png-bytes');
    await page.setViewport(390, 844);
    await handle.close();
  });

  it('syncs the OS window bounds with the emulated viewport (best-effort)', async () => {
    const { server, handle } = await makeHandle();
    const page = await handle.newPage('about:blank');
    await page.setViewport(390, 844);
    // e2e23-p5: newPage without an explicit viewport now applies the
    // historical 1280×720 default first (devtools-dock overlay guard), so the
    // spec's own setViewport is the LAST window-bounds sync.
    const boundsCalls = server.requests.filter((r) => r.method === 'Browser.setWindowBounds');
    expect(boundsCalls[0]).toMatchObject({
      params: { bounds: { width: 1280, height: 720, windowState: 'normal' } },
    });
    const boundsCall = boundsCalls[boundsCalls.length - 1];
    expect(boundsCall).toMatchObject({
      params: { bounds: { width: 390, height: 844, windowState: 'normal' } },
    });
    expect(server.requests.some((r) => r.method === 'Browser.getWindowForTarget')).toBe(true);
    await handle.close();
  });

  it('keeps setViewport non-fatal when the window-bounds sync fails', async () => {
    const { server, handle } = await makeHandle();
    server.errorMethods.add('Browser.setWindowBounds');
    const page = await handle.newPage('about:blank');
    await expect(page.setViewport(390, 844)).resolves.toBeUndefined();
    await handle.close();
  });

  it('carries url detail on page-load-timeout', async () => {
    const { handle } = await makeHandle({ stuckNavigations: true });
    const page = await handle.newPage('about:blank');
    try {
      await page.navigate('http://example.test/stuck2');
      throw new Error('should not reach');
    } catch (err) {
      expect((err as FluxTestError).details).toMatchObject({ url: 'http://example.test/stuck2' });
    }
    await handle.close();
  }, 5_000);
});

describe('fresh-context storage isolation', () => {
  it('registers the storage-clearing new-document script before navigation', async () => {
    const methods: string[] = [];
    const server = new MockCdpServer({ handler: pageHandlers(() => {}, methods) });
    const info = await server.listen();
    servers.push(server);
    const client = await CdpClient.connect(info.wsEndpoint);
    const handle = createBrowserHandle(client, info.wsEndpoint, undefined, {
      pageLoadTimeoutMs: 300,
    });
    const page = await handle.newPage('http://127.0.0.1:59998/');
    const initIndex = methods.indexOf('Page.addScriptToEvaluateOnNewDocument');
    const navIndex = methods.indexOf('Page.navigate');
    expect(initIndex).toBeGreaterThanOrEqual(0);
    expect(navIndex).toBeGreaterThan(initIndex);
    await page.close();
  });

  it('Proof ⑧: isolatedContext=true creates and disposes a per-spec BrowserContext and skips storage-clear init script', async () => {
    const methods: string[] = [];
    const server = new MockCdpServer({
      handler: (_socket, msg) => {
        methods.push(msg.method);
        if (msg.method === 'Target.createBrowserContext') return { browserContextId: 'ctx-iso-1' };
        if (msg.method === 'Target.createTarget') return { targetId: 'target-iso-1' };
        if (msg.method === 'Target.attachToTarget') return { sessionId: 'session-iso-1' };
        return {};
      },
    });
    const info = await server.listen();
    servers.push(server);
    const client = await CdpClient.connect(info.wsEndpoint);
    const handle = createBrowserHandle(client, info.wsEndpoint, undefined, {
      pageLoadTimeoutMs: 300,
    });

    const page = await handle.newPage('http://127.0.0.1:59998/', { isolatedContext: true });
    expect(page.browserContextId).toBe('ctx-iso-1');
    expect(methods).toContain('Target.createBrowserContext');
    const initScripts = server.requests
      .filter((r) => r.method === 'Page.addScriptToEvaluateOnNewDocument')
      .map((r) => String(r.params.source ?? ''));
    expect(initScripts.some((s) => s.includes('localStorage.clear'))).toBe(false);
    expect(initScripts.some((s) => s.includes('__FLUX_CLIPBOARD_STATE__'))).toBe(true);
    const createTargetReq = server.requests.find((r) => r.method === 'Target.createTarget');
    expect(createTargetReq?.params).toMatchObject({
      url: 'about:blank',
      browserContextId: 'ctx-iso-1',
      newWindow: true,
    });
    const focusReq = server.requests.find((r) => r.method === 'Emulation.setFocusEmulationEnabled');
    expect(focusReq?.params).toEqual({ enabled: true });

    await page.close();
    const disposeReq = server.requests.find((r) => r.method === 'Target.disposeBrowserContext');
    expect(disposeReq?.params).toEqual({ browserContextId: 'ctx-iso-1' });
    await handle.close();
  });

  it('Proof ⑧: isolatedContext=false (--no-multi-instance) skips BrowserContext creation and keeps storage-clear script', async () => {
    const methods: string[] = [];
    const server = new MockCdpServer({ handler: pageHandlers(() => {}, methods) });
    const info = await server.listen();
    servers.push(server);
    const client = await CdpClient.connect(info.wsEndpoint);
    const handle = createBrowserHandle(client, info.wsEndpoint, undefined, {
      pageLoadTimeoutMs: 300,
    });

    const page = await handle.newPage('http://127.0.0.1:59998/', { isolatedContext: false });
    expect(page.browserContextId).toBeUndefined();
    expect(methods).not.toContain('Target.createBrowserContext');
    expect(methods).toContain('Page.addScriptToEvaluateOnNewDocument');
    await page.close();
    expect(methods).not.toContain('Target.disposeBrowserContext');
    await handle.close();
  });

  it('registers initScripts via addScriptToEvaluateOnNewDocument before navigating', async () => {
    const methods: string[] = [];
    const server = new MockCdpServer({ handler: pageHandlers(() => {}, methods) });
    const info = await server.listen();
    servers.push(server);
    const client = await CdpClient.connect(info.wsEndpoint);
    const handle = createBrowserHandle(client, info.wsEndpoint, undefined, {
      pageLoadTimeoutMs: 300,
    });

    const page = await handle.newPage('http://127.0.0.1:59998/', {
      initScripts: ['window.__FLUX_DEVTOOLS__ = true;'],
    });
    const scriptIdx = methods.indexOf('Page.addScriptToEvaluateOnNewDocument');
    const sources = server.requests
      .filter((r) => r.method === 'Page.addScriptToEvaluateOnNewDocument')
      .map((r) => String(r.params.source ?? ''));
    expect(sources.some((s) => s.includes('__FLUX_DEVTOOLS__'))).toBe(true);
    expect(scriptIdx).toBeGreaterThanOrEqual(0);
    expect(methods.indexOf('Page.navigate')).toBeGreaterThan(scriptIdx);
    await page.close();
    await handle.close();
  });
});

describe('keyPress CDP dispatch semantics', () => {
  // Discriminating regression test: printable keys must carry `text` on the
  // single keyDown (Chrome then generates insertion only when the page did
  // not preventDefault). A standalone `type:'char'` dispatch would bypass
  // keydown prevention and insert text unconditionally — the old behavior.
  it('sends keyDown-with-text + keyUp for printable keys and no standalone char event', async () => {
    const keyEvents: Array<{ type: string; text?: string; key: string }> = [];
    const server = new MockCdpServer({
      handler: (_socket, msg) => {
        if (msg.method === 'Input.dispatchKeyEvent') {
          keyEvents.push({
            type: String(msg.params.type),
            text: msg.params.text as string | undefined,
            key: String(msg.params.key),
          });
        }
        return {};
      },
    });
    const info = await server.listen();
    servers.push(server);
    const client = await CdpClient.connect(info.wsEndpoint);
    const handle = createBrowserHandle(client, info.wsEndpoint, undefined, {
      pageLoadTimeoutMs: 300,
    });
    const page = await handle.newPage('about:blank');

    await page.keyPress('a');
    expect(keyEvents.map((e) => e.type)).toEqual(['keyDown', 'keyUp']);
    expect(keyEvents[0]).toMatchObject({ key: 'a', text: 'a' });

    keyEvents.length = 0;
    await page.keyPress('Enter');
    expect(keyEvents.map((e) => e.type)).toEqual(['keyDown', 'keyUp']);
    expect(keyEvents[0].text).toBeUndefined();
    await page.close();
  });
});

async function allocateClosedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const { port } = srv.address() as { port: number };
  await new Promise<void>((resolve) => srv.close(() => resolve()));
  return port;
}

function writeFakeBrowser(dir: string, name: string, jsBody: string): string {
  const scriptPath = path.join(dir, `${name}.mjs`);
  const wrapperPath = path.join(dir, `${name}.sh`);
  writeFileSync(scriptPath, jsBody);
  writeFileSync(wrapperPath, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(scriptPath)} "$@"\n`);
  chmodSync(wrapperPath, 0o755);
  return wrapperPath;
}

describe('launchBrowser failure cleanup (P1-MA1.3-004)', () => {
  it('kills the spawned child and deletes userDataDir when CdpClient.connect fails', async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-launcher-connect-fail-'));
    const recordPath = path.join(tmp, 'record.json');
    let leakedPid: number | null = null;
    let leakedDir: string | null = null;
    try {
      const closedPort = await allocateClosedPort();
      const fakeBrowser = writeFakeBrowser(
        tmp,
        'connect-fail',
        `import { writeFileSync } from 'node:fs';
import path from 'node:path';
const arg = process.argv.find((a) => a.startsWith('--user-data-dir='));
const userDataDir = arg ? arg.slice('--user-data-dir='.length) : '';
writeFileSync(path.join(userDataDir, 'marker'), 'profile-bytes');
writeFileSync(${JSON.stringify(recordPath)}, JSON.stringify({ pid: process.pid, userDataDir }));
process.stderr.write('DevTools listening on ws://127.0.0.1:${closedPort}/devtools/browser/fake\\n');
setInterval(() => {}, 1_000);
`,
      );

      await expect(launchBrowser({ executablePath: fakeBrowser, connectTimeoutMs: 500 })).rejects.toThrow();

      const recorded = JSON.parse(readFileSync(recordPath, 'utf8')) as { pid: number; userDataDir: string };
      leakedPid = recorded.pid;
      leakedDir = recorded.userDataDir;

      expect(existsSync(recorded.userDataDir)).toBe(false);
      let stillAlive = true;
      try {
        process.kill(recorded.pid, 0);
      } catch {
        stillAlive = false;
      }
      expect(stillAlive).toBe(false);
    } finally {
      if (leakedPid !== null) {
        try {
          process.kill(leakedPid, 'SIGKILL');
        } catch {
          // already dead
        }
      }
      if (leakedDir) rmSync(leakedDir, { recursive: true, force: true });
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('removes userDataDir promptly when the spawned child exits before printing DevTools endpoint', async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-launcher-early-exit-'));
    const recordPath = path.join(tmp, 'record.json');
    let leakedDir: string | null = null;
    try {
      const fakeBrowser = writeFakeBrowser(
        tmp,
        'early-exit',
        `import { writeFileSync } from 'node:fs';
import path from 'node:path';
const arg = process.argv.find((a) => a.startsWith('--user-data-dir='));
const userDataDir = arg ? arg.slice('--user-data-dir='.length) : '';
writeFileSync(path.join(userDataDir, 'marker'), 'profile-bytes');
writeFileSync(${JSON.stringify(recordPath)}, JSON.stringify({ userDataDir }));
process.stderr.write('startup crashed\\n');
process.exit(1);
`,
      );

      const started = Date.now();
      await expect(launchBrowser({ executablePath: fakeBrowser })).rejects.toMatchObject({ code: 'cdp-launch-failed' });
      const elapsedMs = Date.now() - started;

      const recorded = JSON.parse(readFileSync(recordPath, 'utf8')) as { userDataDir: string };
      leakedDir = recorded.userDataDir;
      expect(existsSync(recorded.userDataDir)).toBe(false);
      expect(elapsedMs).toBeLessThan(1_500);
    } finally {
      if (leakedDir) rmSync(leakedDir, { recursive: true, force: true });
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
