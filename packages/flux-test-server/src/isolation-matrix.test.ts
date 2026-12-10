import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createBridgeState, disposeBridgeState, handleBridgeRequest } from './bridges.js';
import { discoverBrowserExecutable, launchBrowser } from './launcher.js';
import { runSpecs, type RunnerOptions } from './runner.js';
import {
  createSharedBrowserRuntime,
  disposeSharedBrowserRuntime,
  type SharedBrowserRuntime,
} from './spec-context.js';
import { createBundleCache, type BundleCache } from './spec-loader.js';
import {
  createTempSpecHarness,
  startIsolationFixtureServer,
  type IsolationFixtureServer,
} from './isolation-matrix.test-support.js';

const DRIVER_ENTRY = path.resolve(import.meta.dirname, '../../flux-test-driver/src/index.ts');

async function waitForFile(filePath: string, timeoutMs = 4_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (existsSync(filePath)) return true;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return existsSync(filePath);
}

describe('P4 §5.4 Multi-Instance Isolation Adversarial Matrix (T1–T6, real Chrome)', () => {
  let fixture: IsolationFixtureServer;
  let browserSlot: SharedBrowserRuntime;
  let bundleCache: BundleCache;
  const harness = createTempSpecHarness();

  beforeAll(async () => {
    // Fail fast if Chrome is missing — never silently skip isolation matrix proof.
    const executablePath = discoverBrowserExecutable();
    fixture = await startIsolationFixtureServer();
    browserSlot = await createSharedBrowserRuntime(() =>
      launchBrowser({ executablePath, headless: true }),
    );
    bundleCache = createBundleCache();
  }, 30_000);

  afterEach(() => {
    fixture?.resetBarriers();
    harness.cleanup();
  });

  afterAll(async () => {
    if (browserSlot) await disposeSharedBrowserRuntime(browserSlot, true);
    await fixture?.close();
  });

  function baseRunOptions(specPaths: string[], extra: Partial<RunnerOptions> = {}): RunnerOptions {
    return {
      specPaths,
      baseUrl: fixture.baseUrl,
      driverEntryPath: DRIVER_ENTRY,
      runsDir: harness.createRunsDir(),
      screenshot: 'off',
      timeoutMs: 25_000,
      workers: Math.max(2, specPaths.length),
      overrides: {
        sharedBrowserSlot: browserSlot,
        bundleCache,
        skipHttpReady: true,
      },
      ...extra,
    };
  }

  it('T1: isolates cookie, localStorage, sessionStorage, IndexedDB, and CacheStorage concurrently + --no-multi-instance parity', async () => {
    const makeStorageSpec = (id: 'A' | 'B', peer: 'A' | 'B', useBarrier: boolean) => `
      export default async (ft) => {
        const idbOpen = (name) => new Promise((resolve, reject) => {
          const req = indexedDB.open(name, 1);
          req.onupgradeneeded = () => req.result.createObjectStore('kv');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const idbPut = (db, k, v) => new Promise((resolve, reject) => {
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(v, k);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        const idbGet = (db, k) => new Promise((resolve, reject) => {
          const tx = db.transaction('kv', 'readonly');
          const req = tx.objectStore('kv').get(k);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });

        // 1. Assert all 5 layers start clean.
        if (document.cookie.includes('tab_${peer}=')) throw new Error('leaked initial cookie');
        if (localStorage.length !== 0) throw new Error('localStorage not empty: ' + localStorage.length);
        if (sessionStorage.length !== 0) throw new Error('sessionStorage not empty: ' + sessionStorage.length);
        const initDb = await idbOpen('iso-db');
        if ((await idbGet(initDb, 'owner')) !== undefined) throw new Error('leaked initial IDB');
        const initCache = await caches.open('iso-cache');
        if (await initCache.match('/cache-key')) throw new Error('leaked initial CacheStorage');

        ${useBarrier ? `await fetch('/barrier?group=t1-start&count=2');` : ''}

        // 2. Write conflicting values concurrently across all 5 storage layers.
        document.cookie = 'tab_${id}=val_${id}; path=/';
        localStorage.setItem('shared_key', 'from_${id}');
        sessionStorage.setItem('shared_key', 'from_${id}');
        await idbPut(initDb, 'owner', 'from_${id}');
        await initCache.put('/cache-key', new Response('cache_${id}'));

        ${useBarrier ? `await fetch('/barrier?group=t1-written&count=2');` : ''}

        // 3. Assert bidirectional zero visibility.
        if (!document.cookie.includes('tab_${id}=val_${id}')) throw new Error('own cookie missing');
        if (document.cookie.includes('tab_${peer}=')) throw new Error('peer cookie leaked into ${id}');
        if (localStorage.getItem('shared_key') !== 'from_${id}') throw new Error('localStorage polluted');
        if (sessionStorage.getItem('shared_key') !== 'from_${id}') throw new Error('sessionStorage polluted');
        if ((await idbGet(initDb, 'owner')) !== 'from_${id}') throw new Error('IDB polluted');
        const cached = await (await initCache.match('/cache-key')).text();
        if (cached !== 'cache_${id}') throw new Error('CacheStorage polluted: ' + cached);
        initDb.close();
      };
    `;

    const specA = harness.writeSpec('t1-a.flux-spec.ts', makeStorageSpec('A', 'B', true));
    const specB = harness.writeSpec('t1-b.flux-spec.ts', makeStorageSpec('B', 'A', true));
    const concurrent = await runSpecs(baseRunOptions([specA, specB], { workers: 2 }));
    expect(concurrent.results.map((r) => [r.spec, r.status, r.error?.message])).toEqual([
      ['t1-a.flux-spec.ts', 'passed', undefined],
      ['t1-b.flux-spec.ts', 'passed', undefined],
    ]);

    // --no-multi-instance parity: serial default context still passes cleanly on WebStorage.
    const serialA = harness.writeSpec(
      't1-serial-a.flux-spec.ts',
      `export default async () => {
        if (localStorage.length !== 0 || sessionStorage.length !== 0) throw new Error('storage not cleared');
        localStorage.setItem('s', 'A');
        sessionStorage.setItem('s', 'A');
      };`,
    );
    const serialB = harness.writeSpec(
      't1-serial-b.flux-spec.ts',
      `export default async () => {
        if (localStorage.length !== 0 || sessionStorage.length !== 0) throw new Error('storage leaked in serial mode');
        localStorage.setItem('s', 'B');
      };`,
    );
    const serial = await runSpecs(
      baseRunOptions([serialA, serialB], { multiInstance: false, workers: 2 }),
    );
    expect(serial.failed).toBe(0);
    expect(serial.passed).toBe(2);
  }, 30_000);

  it('T2: isolates addInitScript fetch interception across concurrent tabs against local mock server', async () => {
    const specA = harness.writeSpec(
      't2-a.flux-spec.ts',
      `export default async (ft) => {
        await ft.addInitScript(\`
          window.__T2_TAG = 'A';
          const origFetch = window.fetch.bind(window);
          window.fetch = (input, init = {}) => {
            const url = typeof input === 'string' ? input : input.url;
            if (url.includes('/api/echo')) {
              const headers = new Headers(init.headers || {});
              headers.set('x-spec-token', 'token-A');
              return origFetch(input, { ...init, headers });
            }
            return origFetch(input, init);
          };
        \`);
        await fetch('/barrier?group=t2-ready&count=3');
        const body = await (await fetch('/api/echo?tag=A')).json();
        if (window.__T2_TAG !== 'A') throw new Error('Tab A tag corrupted: ' + window.__T2_TAG);
        if (body.token !== 'token-A' || body.tag !== 'A') throw new Error('Tab A echo mismatch: ' + JSON.stringify(body));
      };`,
    );
    const specB = harness.writeSpec(
      't2-b.flux-spec.ts',
      `export default async (ft) => {
        await ft.addInitScript(\`
          window.__T2_TAG = 'B';
          const origFetch = window.fetch.bind(window);
          window.fetch = (input, init = {}) => {
            const url = typeof input === 'string' ? input : input.url;
            if (url.includes('/api/echo')) {
              const headers = new Headers(init.headers || {});
              headers.set('x-spec-token', 'token-B');
              return origFetch(input, { ...init, headers });
            }
            return origFetch(input, init);
          };
        \`);
        await fetch('/barrier?group=t2-ready&count=3');
        const body = await (await fetch('/api/echo?tag=B')).json();
        if (window.__T2_TAG !== 'B') throw new Error('Tab B tag corrupted: ' + window.__T2_TAG);
        if (body.token !== 'token-B' || body.tag !== 'B') throw new Error('Tab B echo mismatch: ' + JSON.stringify(body));
      };`,
    );
    const specC = harness.writeSpec(
      't2-clean.flux-spec.ts',
      `export default async () => {
        await fetch('/barrier?group=t2-ready&count=3');
        const body = await (await fetch('/api/echo?tag=clean')).json();
        if (window.__T2_TAG !== undefined) throw new Error('Clean tab polluted by initScript: ' + window.__T2_TAG);
        if (body.token !== null || body.tag !== 'clean') throw new Error('Clean tab fetch intercepted: ' + JSON.stringify(body));
      };`,
    );

    const summary = await runSpecs(baseRunOptions([specA, specB, specC], { workers: 3 }));
    expect(summary.results.map((r) => [r.spec, r.status, r.error?.message])).toEqual([
      ['t2-a.flux-spec.ts', 'passed', undefined],
      ['t2-b.flux-spec.ts', 'passed', undefined],
      ['t2-clean.flux-spec.ts', 'passed', undefined],
    ]);
  }, 30_000);

  it('T3: isolates fake clock + timezone override concurrently and preserves accurate driver native clock timeout', async () => {
    const specFake = harness.writeSpec(
      't3-fake-utc.flux-spec.ts',
      `export default async (ft) => {
        await ft.setTimezone('UTC');
        await ft.clock.setFixedTime('2000-01-01T00:00:00Z');
        await fetch('/barrier?group=t3-armed&count=2');

        const year = new Date().getUTCFullYear();
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (year !== 2000) throw new Error('fake clock year expected 2000, got ' + year);
        if (tz !== 'UTC') throw new Error('timezone expected UTC, got ' + tz);

        // Verify driver native monotonic clock triggers expectWeb timeout accurately while Date is frozen.
        const t0 = (await (await fetch('/now')).json()).now;
        let timedOut = false;
        try {
          await ft.expectWeb(ft.locator('#never-present')).toBeVisible({ timeoutMs: 250 });
        } catch {
          timedOut = true;
        }
        const elapsed = (await (await fetch('/now')).json()).now - t0;
        if (!timedOut) throw new Error('expectWeb should have timed out on missing element');
        if (elapsed < 180 || elapsed > 3_000) throw new Error('driver native clock timeout drift: ' + elapsed + 'ms');

        await fetch('/barrier?group=t3-done&count=2');
        await ft.clock.restore();
      };`,
    );
    const specReal = harness.writeSpec(
      't3-real-shanghai.flux-spec.ts',
      `export default async (ft) => {
        await ft.setTimezone('Asia/Shanghai');
        await fetch('/barrier?group=t3-armed&count=2');

        const year = new Date().getUTCFullYear();
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (year < 2024) throw new Error('real clock polluted by peer fake clock: year=' + year);
        if (tz !== 'Asia/Shanghai') throw new Error('timezone expected Asia/Shanghai, got ' + tz);

        await fetch('/barrier?group=t3-done&count=2');
      };`,
    );

    const summary = await runSpecs(baseRunOptions([specFake, specReal], { workers: 2 }));
    expect(summary.results.map((r) => [r.spec, r.status, r.error?.message])).toEqual([
      ['t3-fake-utc.flux-spec.ts', 'passed', undefined],
      ['t3-real-shanghai.flux-spec.ts', 'passed', undefined],
    ]);
  }, 30_000);

  it('T4: isolates console/page errors and attributes post-window UnattributedException to exact targetId + spec', async () => {
    const specNoisy = harness.writeSpec(
      't4-noisy.flux-spec.ts',
      `export default async () => {
        await fetch('/barrier?group=t4-run&count=2');
        console.error('TAB_A_SECRET_CONSOLE_MARKER');
        // Arm deterministic post-window exception when runner reads sessionId during diagnostics tail.
        Object.defineProperty(window.__NOP_DEBUGGER_API__, 'sessionId', {
          get() {
            setTimeout(() => { throw new Error('TAB_A_POST_WINDOW_BOOM'); }, 0);
            return 'tab-a-diag';
          },
          configurable: true,
        });
        throw new Error('TAB_A_IN_WINDOW_FAILURE');
      };`,
    );
    const specClean = harness.writeSpec(
      't4-clean.flux-spec.ts',
      `export default async () => {
        await fetch('/barrier?group=t4-run&count=2');
        await new Promise((r) => setTimeout(r, 250));
      };`,
    );

    const summary = await runSpecs(
      baseRunOptions([specNoisy, specClean], {
        workers: 2,
        screenshot: 'viewport',
      }),
    );

    const noisyResult = summary.results.find((r) => r.spec === 't4-noisy.flux-spec.ts')!;
    const cleanResult = summary.results.find((r) => r.spec === 't4-clean.flux-spec.ts')!;
    expect(noisyResult.status).toBe('failed');
    expect(noisyResult.error?.message).toContain('TAB_A_IN_WINDOW_FAILURE');
    expect(cleanResult.status).toBe('passed');
    expect(cleanResult.artifacts).toBeUndefined();

    expect(noisyResult.artifacts?.console).toBe('t4-noisy.console.json');
    const consoleJson = readFileSync(
      path.join(summary.runsDir!, noisyResult.artifacts!.console!),
      'utf8',
    );
    expect(consoleJson).toContain('TAB_A_SECRET_CONSOLE_MARKER');

    const attributed = (summary.unattributedExceptions ?? []).find((e) =>
      String(e.message ?? '').includes('TAB_A_POST_WINDOW_BOOM'),
    );
    expect(attributed).toBeDefined();
    expect(attributed!.spec).toBe('t4-noisy.flux-spec.ts');
    expect(typeof attributed!.targetId).toBe('string');
    expect(attributed!.targetId!.length).toBeGreaterThan(0);
  }, 30_000);

  it('T5: isolates concurrent clipboard (authorized A/B + denied C), frameId-routed downloads, and same-ms same-basename uploads', async () => {
    const makeClipUploadSpec = (id: 'A' | 'B', payload: string, dlName: string) => `
      export default async (ft) => {
        await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
        await fetch('/barrier?group=t5-clip&count=3');

        for (let round = 0; round < 4; round += 1) {
          const token = 'token-${id}-r' + round;
          await navigator.clipboard.writeText(token);
          await fetch('/barrier?group=t5-clip-r' + round + '&count=2');
          const readBack = await navigator.clipboard.readText();
          if (readBack !== token) {
            throw new Error('clipboard cross-talk in ${id}: expected ' + token + ', got ' + JSON.stringify(readBack));
          }
        }

        // Concurrent same-ms download routed by frameId
        const dl = await ft.waitForDownload(async () => {
          await fetch('/barrier?group=t5-dl&count=2');
          const a = document.getElementById('download-link');
          a.setAttribute('href', '/download?name=${dlName}&body=${payload}');
          a.setAttribute('download', '${dlName}');
          a.click();
        });
        if (dl.suggestedFilename !== '${dlName}') {
          throw new Error('download misrouted in ${id}: expected ${dlName}, got ' + dl.suggestedFilename);
        }

        // Concurrent same-ms same-basename upload ('same.txt')
        await fetch('/barrier?group=t5-up&count=2');
        const bytes = new TextEncoder().encode('${payload}');
        await ft.setInputFiles('#file-input', [{ name: 'same.txt', mimeType: 'text/plain', buffer: bytes }]);
        const input = document.getElementById('file-input');
        const file = input.files && input.files[0];
        if (!file) throw new Error('no uploaded file on ${id}');
        const content = await file.text();
        if (file.name !== 'same.txt' || content !== '${payload}') {
          throw new Error('upload cross-talk in ${id}: name=' + file.name + ' content=' + content);
        }
      };
    `;

    const specA = harness.writeSpec('t5-a.flux-spec.ts', makeClipUploadSpec('A', 'AAA', 'a.txt'));
    const specB = harness.writeSpec('t5-b.flux-spec.ts', makeClipUploadSpec('B', 'BBB', 'b.txt'));
    const specC = harness.writeSpec(
      't5-denied-c.flux-spec.ts',
      `export default async () => {
        await fetch('/barrier?group=t5-clip&count=3');
        let errName = '';
        try {
          await navigator.clipboard.readText();
        } catch (err) {
          errName = err && err.name ? String(err.name) : String(err);
        }
        if (errName !== 'NotAllowedError') {
          throw new Error('ungranted clipboard readText should throw NotAllowedError, got ' + errName);
        }
      };`,
    );

    const summary = await runSpecs(baseRunOptions([specA, specB, specC], { workers: 3 }));
    expect(summary.results.map((r) => [r.spec, r.status, r.error?.message])).toEqual([
      ['t5-a.flux-spec.ts', 'passed', undefined],
      ['t5-b.flux-spec.ts', 'passed', undefined],
      ['t5-denied-c.flux-spec.ts', 'passed', undefined],
    ]);

    // Physical per-context downloadDir proof on real Chrome: separate directories on disk + teardown cleanup.
    const bridgeState = await createBridgeState(browserSlot.browser.client);
    const pageA = await browserSlot.browser.newPage(fixture.baseUrl, { isolatedContext: true });
    const pageB = await browserSlot.browser.newPage(fixture.baseUrl, { isolatedContext: true });
    try {
      await Promise.all([
        handleBridgeRequest(bridgeState, pageA, 'bridge.armDownload', {}),
        handleBridgeRequest(bridgeState, pageB, 'bridge.armDownload', {}),
      ]);
      const dirA = bridgeState.downloadRouter.getDownloadDir(pageA.targetId)!;
      const dirB = bridgeState.downloadRouter.getDownloadDir(pageB.targetId)!;
      expect(dirA).toBeTruthy();
      expect(dirB).toBeTruthy();
      expect(dirA).not.toBe(dirB);

      const waitA = handleBridgeRequest(bridgeState, pageA, 'bridge.waitForDownload', {
        timeoutMs: 8_000,
      });
      const waitB = handleBridgeRequest(bridgeState, pageB, 'bridge.waitForDownload', {
        timeoutMs: 8_000,
      });
      await Promise.all([
        pageA.evaluate(
          `(() => { const a = document.getElementById('download-link'); a.href = '/download?name=disk-a.txt&body=DISK_A'; a.download = 'disk-a.txt'; a.click(); return true; })()`,
        ),
        pageB.evaluate(
          `(() => { const a = document.getElementById('download-link'); a.href = '/download?name=disk-b.txt&body=DISK_B'; a.download = 'disk-b.txt'; a.click(); return true; })()`,
        ),
      ]);
      const [dlA, dlB] = await Promise.all([waitA, waitB]);
      expect(dlA.suggestedFilename).toBe('disk-a.txt');
      expect(dlB.suggestedFilename).toBe('disk-b.txt');

      expect(await waitForFile(path.join(dirA, 'disk-a.txt'))).toBe(true);
      expect(await waitForFile(path.join(dirB, 'disk-b.txt'))).toBe(true);
      expect(existsSync(path.join(dirA, 'disk-b.txt'))).toBe(false);
      expect(existsSync(path.join(dirB, 'disk-a.txt'))).toBe(false);
      expect(readFileSync(path.join(dirA, 'disk-a.txt'), 'utf8')).toBe('DISK_A');
      expect(readFileSync(path.join(dirB, 'disk-b.txt'), 'utf8')).toBe('DISK_B');

      bridgeState.downloadRouter.disposeTarget(pageA.targetId);
      expect(existsSync(dirA)).toBe(false);
      expect(existsSync(dirB)).toBe(true);
      bridgeState.downloadRouter.disposeTarget(pageB.targetId);
      expect(existsSync(dirB)).toBe(false);
    } finally {
      disposeBridgeState(bridgeState);
      await pageA.close().catch(() => {});
      await pageB.close().catch(() => {});
    }
  }, 35_000);

  it('T6: isolates mobile viewport + touch + axe injection on Tab A from desktop viewport + first axeRun on Tab B', async () => {
    const specMobile = harness.writeSpec(
      't6-mobile.flux-spec.ts',
      `export default async (ft) => {
        await ft.setViewportSize(375, 667);
        const rect = document.getElementById('touch-target').getBoundingClientRect();
        await ft.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
        if (window.__touchEvents < 1) throw new Error('mobile tab did not receive touchstart');
        const axeSummary = await ft.axe.run();
        if (typeof axeSummary.passes !== 'number' || axeSummary.passes < 1) {
          throw new Error('mobile axe summary invalid: ' + JSON.stringify(axeSummary));
        }
        // Release desktop tab only AFTER mobile tab has injected & run axe + enabled touch + set 375x667.
        await fetch('/barrier?group=t6-after-mobile&count=2');
        if (window.innerWidth !== 375) throw new Error('mobile width drifted: ' + window.innerWidth);
      };`,
    );
    const specDesktop = harness.writeSpec(
      't6-desktop.flux-spec.ts',
      `export default async (ft) => {
        await ft.setViewportSize(1280, 800);
        await fetch('/barrier?group=t6-after-mobile&count=2');
        if (window.innerWidth !== 1280) {
          throw new Error('desktop innerWidth polluted by mobile tab: ' + window.innerWidth);
        }
        if (window.__touchEvents !== 0) {
          throw new Error('desktop tab received unexpected touch events: ' + window.__touchEvents);
        }
        // First axe.run on Tab B MUST inject independently (no "axe is not defined").
        const axeSummary = await ft.axe.run();
        if (typeof axeSummary.passes !== 'number' || axeSummary.passes < 1) {
          throw new Error('desktop axe summary invalid: ' + JSON.stringify(axeSummary));
        }
      };`,
    );

    const summary = await runSpecs(baseRunOptions([specMobile, specDesktop], { workers: 2 }));
    expect(summary.results.map((r) => [r.spec, r.status, r.error?.message])).toEqual([
      ['t6-mobile.flux-spec.ts', 'passed', undefined],
      ['t6-desktop.flux-spec.ts', 'passed', undefined],
    ]);
  }, 30_000);
});
