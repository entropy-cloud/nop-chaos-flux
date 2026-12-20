import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  createSpecCapture,
  wireSpecCapture,
  type ScreenshotMode,
  type SpecCapture,
  type UnattributedException,
} from './artifacts.js';
import { createDomCapture, type FrameStrategy, type SnapshotDensity } from './dom-capture.js';
import { TestGateway } from './gateway.js';
import {
  launchBrowser,
  waitForHttpReady,
  type BrowserHandle,
  type LauncherOptions,
} from './launcher.js';
import { createRunDir } from './run-dir.js';
import {
  buildRunnerKernelModeInjectionSource,
  isDefaultKernelTestPolicy,
  parseKernelTestPolicy,
  resolveKernelTestPolicy,
  type KernelTestPolicy,
} from './kernel-policy.js';
import type { RunSummary, SpecDiagnostics, SpecResult } from './runner-types.js';
export type { RunSummary, SpecResult, TestRecord } from './runner-types.js';
import {
  createSharedBrowserRuntime,
  createSpecContext,
  createSpecEventWindow,
  disposeSharedBrowserRuntime,
  disposeSpecContext,
  ensureHealthyBrowser,
  isBrowserCrashError,
  toCrashMessage,
  wireGatewayContexts,
  type SharedBrowserRuntime,
  type SpecExecutionContext,
} from './spec-context.js';
import { finalizeSpecDiagnostics } from './spec-diagnostics.js';
import {
  bundleSpec,
  bundleStandalone,
  specEvaluateExpression,
  type BundleCache,
  type BundledSpec,
} from './spec-loader.js';
import { armSpecRecording, collectSpecShare } from './spec-replay.js';
import type { VisualRunConfig } from './visual-snapshot.js';
import { closeSpecWindow } from './spec-window.js';
import {
  applyShardAndOrder,
  loadHistoricalSpecDurations,
  resolveWorkerPlan,
  type OrderedSpecEntry,
  type ShardOptions,
} from './worker-plan.js';

interface RunnerOverrides {
  browser?: BrowserHandle;
  gateway?: TestGateway;
  gatewayPort?: number;
  /** P1-MA2.1R2-01: gateway handshake token for an externally owned gateway. */
  gatewayToken?: string;
  skipHttpReady?: boolean;
  createBrowser?: () => Promise<BrowserHandle>;
  createGateway?: () => Promise<{ gateway: TestGateway; port: number; token?: string }>;
  bundleSpec?: (specPath: string) => Promise<BundledSpec>;
  bundleCache?: BundleCache;
  /** Pre-wired gateway context map owned by an external host (e.g. daemon). */
  sharedCtxMap?: Map<string, SpecExecutionContext>;
  /** Pre-created shared browser runtime owned by an external host (e.g. daemon). */
  sharedBrowserSlot?: SharedBrowserRuntime;
  historicalDurations?: ReadonlyMap<string, number> | Record<string, number>;
}

export interface RunnerOptions {
  specPaths: string[];
  baseUrl: string;
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  workers?: number;
  serial?: boolean;
  retries?: number;
  shard?: ShardOptions;
  reuseBrowser?: boolean;
  multiInstance?: boolean;
  failFast?: boolean;
  launcher?: LauncherOptions;
  expectedFailures?: string[];
  specTimeouts?: Record<string, number>;
  reportPath?: string;
  onResult?: (result: SpecResult) => void;
  onShareEvidence?: (serialized: string) => void;
  driverEntryPath?: string;
  /**
   * Prebuilt driver IIFE bundle (globalName `flux_test_driver`), injected as-is
   * instead of bundling `driverEntryPath` with esbuild. The packaged JAR ships
   * this so a run does zero driver compilation (specs are still bundled).
   */
  driverBundlePath?: string;
  screenshot?: ScreenshotMode;
  exportScreenshots?: boolean;
  /** Opt-in visual snapshot config (mode none/absent keeps the run unchanged). */
  visual?: VisualRunConfig;
  video?: boolean;
  artifactsDir?: string;
  runsDir?: string;
  captureDomSnapshots?: boolean;
  snapshotDensity?: SnapshotDensity;
  frameStrategy?: FrameStrategy;
  consoleBaseUrl?: string;
  overrides?: RunnerOverrides;
  /**
   * Kernel test mode launcher global (plan kernel-deterministic-test-mode):
   * merged with the spec's `kernelTestPolicy` export (spec wins per axis) and
   * injected through the init-script channel + immediate evaluate before the
   * driver installs. Env fallback: FLUX_TEST_KERNEL_POLICY (JSON, partial).
   */
  kernelTestPolicy?: Partial<KernelTestPolicy>;
}

type BundleOutcome = { ok: true; bundled: BundledSpec } | { ok: false; error: unknown };

async function preBundleSpecs(
  entries: OrderedSpecEntry[],
  concurrency: number,
  bundleFn: (specPath: string) => Promise<BundledSpec>,
): Promise<Map<string, BundleOutcome>> {
  const outcomes = new Map<string, BundleOutcome>();
  const uniquePaths = [...new Set(entries.map((e) => e.specPath))];
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), Math.max(1, uniquePaths.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < uniquePaths.length) {
        const specPath = uniquePaths[cursor++]!;
        try {
          const bundled = await bundleFn(specPath);
          outcomes.set(specPath, { ok: true, bundled });
        } catch (error) {
          outcomes.set(specPath, { ok: false, error });
        }
      }
    }),
  );
  return outcomes;
}

export async function runSpecs(options: RunnerOptions): Promise<RunSummary> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  // Launcher-global kernel test mode: explicit option wins, then env JSON
  // (FLUX_TEST_KERNEL_POLICY). Default/invalid env = mode off.
  const launcherKernelTestPolicy = resolveKernelTestPolicy(
    options.kernelTestPolicy ??
      parseKernelTestPolicy(
        process.env.FLUX_TEST_KERNEL_POLICY
          ? JSON.parse(process.env.FLUX_TEST_KERNEL_POLICY)
          : undefined,
      ),
  );
  const expected = new Set(options.expectedFailures ?? []);
  const screenshotMode: ScreenshotMode = options.screenshot ?? 'viewport';
  const video = options.video ?? false;
  const plan = resolveWorkerPlan({
    specCount: options.specPaths.length,
    workers: options.workers,
    serial: options.serial,
    multiInstance: options.multiInstance,
    reuseBrowser: options.reuseBrowser,
    retries: options.retries,
    failFast: options.failFast,
    shard: options.shard,
  });

  const run = createRunDir({
    runsDir: options.runsDir,
    specName: options.specPaths[0] ? path.basename(options.specPaths[0]) : undefined,
  });
  const artifactsDir = options.artifactsDir ?? run.dir;
  const unattributed: UnattributedException[] = [];

  if (!options.overrides?.skipHttpReady) {
    await waitForHttpReady(
      new URL('__healthcanary__', options.baseUrl).toString().replace('__healthcanary__/', ''),
    );
  }

  const historicalDurations =
    options.overrides?.historicalDurations ?? loadHistoricalSpecDurations(options.runsDir);
  const shardedPlan = applyShardAndOrder(options.specPaths, {
    shard: plan.shard,
    historicalDurations,
  });
  const dispatchEntries = shardedPlan.dispatchOrder;
  const effectiveWorkers =
    dispatchEntries.length <= 1 ? 1 : Math.min(plan.workers, dispatchEntries.length);

  const outputSlotByOriginalIndex = new Map<number, number>();
  shardedPlan.inputOrder.forEach((entry, idx) =>
    outputSlotByOriginalIndex.set(entry.originalIndex, idx),
  );
  const orderedResults = new Array<SpecResult | undefined>(shardedPlan.inputOrder.length);

  const bundleCache = options.overrides?.bundleCache;
  const driverEntryPath = options.driverEntryPath;
  const bundleFn =
    options.overrides?.bundleSpec ??
    (bundleCache
      ? (specPath: string) => bundleCache.bundleSpec(specPath, driverEntryPath)
      : driverEntryPath
        ? (specPath: string) => bundleSpec(specPath, driverEntryPath)
        : bundleSpec);
  const standaloneFn = bundleCache
    ? (entryPath: string, globalName: string) => bundleCache.bundleStandalone(entryPath, globalName)
    : bundleStandalone;
  const [driverCode, preBundled] = await Promise.all([
    options.driverBundlePath
      ? readFile(options.driverBundlePath, 'utf8')
      : options.driverEntryPath
        ? standaloneFn(options.driverEntryPath, 'flux_test_driver').then((b) => b.code)
        : Promise.resolve(undefined),
    preBundleSpecs(dispatchEntries, effectiveWorkers, bundleFn),
  ]);

  const createBrowserFn =
    options.overrides?.createBrowser ??
    (options.overrides?.browser
      ? async () => options.overrides!.browser!
      : () => launchBrowser(options.launcher));
  const canRebuildBrowser = Boolean(
    options.overrides?.createBrowser || !options.overrides?.browser,
  );
  const createGatewayFn =
    options.overrides?.createGateway ??
    (async () => {
      const gateway = new TestGateway();
      // P1-MA2.1R2-01: per-gateway handshake token injected into the kernel
      // face; loopback Origin alone does not authenticate the page under test.
      const token = randomBytes(24).toString('hex');
      const port = await gateway.listen({ token });
      return { gateway, port, token };
    });

  let sharedGateway: TestGateway | null = null;
  let sharedGatewayPort = 0;
  let sharedGatewayToken: string | undefined;
  let sharedCtxMap: Map<string, SpecExecutionContext> | null = null;
  let unwireSharedGateway: (() => void) | null = null;
  let sharedBrowserSlot: SharedBrowserRuntime | null = null;
  const ownsSharedBrowserSlot = !options.overrides?.sharedBrowserSlot;

  if (plan.reuseBrowser) {
    if (options.overrides?.gateway) {
      sharedGateway = options.overrides.gateway;
      sharedGatewayPort = options.overrides.gatewayPort ?? 0;
      sharedGatewayToken = options.overrides.gatewayToken;
    } else {
      const gw = await createGatewayFn();
      sharedGateway = gw.gateway;
      sharedGatewayPort = gw.port;
      sharedGatewayToken = gw.token;
    }
    if (options.overrides?.sharedCtxMap) {
      sharedCtxMap = options.overrides.sharedCtxMap;
    } else {
      sharedCtxMap = new Map();
      unwireSharedGateway = wireGatewayContexts(sharedGateway, sharedCtxMap);
    }
    sharedBrowserSlot =
      options.overrides?.sharedBrowserSlot ?? (await createSharedBrowserRuntime(createBrowserFn));
  }

  let cursor = 0;
  let stopDispatching = false;

  const runAttempt = async (
    bundled: BundledSpec,
    specName: string,
    expectFail: boolean,
  ): Promise<SpecResult> => {
    const started = Date.now();
    const diagnosticsRef: { current?: SpecDiagnostics } = {};
    const capture = createSpecCapture(specName, artifactsDir);
    const window = createSpecEventWindow(specName);
    const specTimeout = options.specTimeouts?.[specName] ?? timeoutMs;

    let result: SpecResult;
    let perSpecSlot: SharedBrowserRuntime | null = null;
    let perSpecGateway: TestGateway | null = null;
    let perSpecUnwire: (() => void) | null = null;
    let activeSlot: SharedBrowserRuntime;
    let activeGatewayPort: number;
    let activeGatewayToken: string | undefined;
    let activeCtxMap: Map<string, SpecExecutionContext>;

    if (plan.reuseBrowser && sharedBrowserSlot && sharedCtxMap) {
      await ensureHealthyBrowser(sharedBrowserSlot, canRebuildBrowser, createBrowserFn);
      activeSlot = sharedBrowserSlot;
      activeGatewayPort = sharedGatewayPort;
      activeGatewayToken = sharedGatewayToken;
      activeCtxMap = sharedCtxMap;
    } else {
      const gw = options.overrides?.gateway
        ? {
            gateway: options.overrides.gateway,
            port: options.overrides.gatewayPort ?? 0,
            token: options.overrides.gatewayToken,
          }
        : await createGatewayFn();
      perSpecGateway = options.overrides?.gateway ? null : gw.gateway;
      activeGatewayPort = gw.port;
      activeGatewayToken = gw.token;
      activeCtxMap = new Map();
      perSpecUnwire = wireGatewayContexts(gw.gateway, activeCtxMap);
      perSpecSlot = await createSharedBrowserRuntime(createBrowserFn);
      activeSlot = perSpecSlot;
    }

    try {
      await runSingleSpec({
        specName,
        bundled,
        baseUrl: options.baseUrl,
        slot: activeSlot,
        ctxMap: activeCtxMap,
        gatewayPort: activeGatewayPort,
        ...(activeGatewayToken ? { gatewayToken: activeGatewayToken } : {}),
        timeoutMs: specTimeout,
        kernelTestPolicy: resolveKernelTestPolicy(
          isDefaultKernelTestPolicy(launcherKernelTestPolicy)
            ? undefined
            : launcherKernelTestPolicy,
          bundled.kernelTestPolicy,
        ),
        viewport: options.viewport,
        isolatedContext: plan.multiInstance,
        driverCode,
        diagnosticsRef,
        capture,
        window,
        screenshotMode,
        ...(options.exportScreenshots ? { exportScreenshots: true } : {}),
        ...(options.visual && options.visual.mode !== 'none' ? { visual: options.visual } : {}),
        video,
        unattributed,
        ...(options.consoleBaseUrl ? { consoleBaseUrl: options.consoleBaseUrl } : {}),
        ...(options.captureDomSnapshots ? { captureDomSnapshots: true } : {}),
        ...(options.snapshotDensity ? { snapshotDensity: options.snapshotDensity } : {}),
        ...(options.frameStrategy ? { frameStrategy: options.frameStrategy } : {}),
        ...(expectFail ? {} : options.onShareEvidence ? { onShareEvidence: options.onShareEvidence } : {}),
        runId: run.runId,
      });
      result = {
        spec: specName,
        status: expectFail ? 'failed' : 'passed',
        durationMs: Date.now() - started,
        diagnostics: diagnosticsRef.current,
      };
      if (expectFail) {
        result.error = { message: 'spec passed but was marked expected-failure' };
      }
    } catch (err) {
      const crashed = isBrowserCrashError(err);
      if (crashed) activeSlot.crashed = true;
      const message = crashed
        ? toCrashMessage(err)
        : err instanceof Error
          ? err.message
          : String(err);
      const isTimeout = message.includes('spec-timeout');
      result = {
        spec: specName,
        status: isTimeout ? 'timeout' : expectFail && !crashed ? 'expected-failure' : 'failed',
        durationMs: Date.now() - started,
        error: { message, stack: err instanceof Error ? err.stack : undefined },
        diagnostics: diagnosticsRef.current,
      };
    } finally {
      if (perSpecSlot) {
        await disposeSharedBrowserRuntime(
          perSpecSlot,
          Boolean(options.overrides?.createBrowser || !options.overrides?.browser),
        );
      }
      perSpecUnwire?.();
      if (perSpecGateway) {
        await perSpecGateway.close().catch(() => {});
      }
    }

    closeSpecWindow(result, window);
    result.kernelAttach = {
      attached: window.kernelAttach?.attached ?? false,
      gatewayConnected: window.kernelAttach?.gatewayConnected ?? false,
      dropped: window.dropped,
    };
    if (
      capture.artifacts.screenshot ||
      capture.artifacts.console ||
      capture.artifacts.network ||
      capture.artifacts.video ||
      capture.artifacts.session ||
      capture.artifacts.frames ||
      capture.artifacts.domSnapshots ||
      capture.artifacts.probe ||
      capture.artifacts.visualDiff
    ) {
      result.artifacts = capture.artifacts;
    }
    return result;
  };

  try {
    await Promise.all(
      Array.from({ length: effectiveWorkers }, async () => {
        while (!stopDispatching && cursor < dispatchEntries.length) {
          const entry = dispatchEntries[cursor++]!;
          const specName = path.basename(entry.specPath);
          const expectFail =
            expected.has(specName.replace(/\.flux-spec\.ts$/, '')) || expected.has(specName);
          const bundleOutcome = preBundled.get(entry.specPath);
          let finalResult: SpecResult;

          if (!bundleOutcome || !bundleOutcome.ok) {
            const err = bundleOutcome?.error ?? new Error(`missing bundle for ${specName}`);
            const message = err instanceof Error ? err.message : String(err);
            finalResult = {
              spec: specName,
              status: expectFail ? 'expected-failure' : 'failed',
              durationMs: 0,
              error: { message, stack: err instanceof Error ? err.stack : undefined },
              kernelAttach: { attached: false, gatewayConnected: false, dropped: 0 },
            };
          } else {
            let attempt = 0;
            let lastResult!: SpecResult;
            while (attempt <= plan.retries) {
              attempt += 1;
              lastResult = await runAttempt(bundleOutcome.bundled, specName, expectFail);
              const retryable =
                !expectFail && (lastResult.status === 'failed' || lastResult.status === 'timeout');
              if (!retryable || attempt > plan.retries) break;
            }
            if (attempt > 1 || plan.retries > 0) {
              lastResult.attempts = attempt;
            }
            finalResult = lastResult;
          }

          const slotIdx = outputSlotByOriginalIndex.get(entry.originalIndex)!;
          orderedResults[slotIdx] = finalResult;
          if (
            plan.failFast &&
            (finalResult.status === 'failed' || finalResult.status === 'timeout')
          ) {
            stopDispatching = true;
          }
          options.onResult?.(finalResult);
        }
      }),
    );
  } finally {
    unwireSharedGateway?.();
    if (sharedBrowserSlot && ownsSharedBrowserSlot) {
      await disposeSharedBrowserRuntime(sharedBrowserSlot, true);
    }
    if (sharedGateway && !options.overrides?.gateway) {
      await sharedGateway.close().catch(() => {});
    }
  }

  const results = orderedResults.filter((r): r is SpecResult => r !== undefined);
  const failed = results.filter((r) => r.status === 'failed' || r.status === 'timeout').length;
  if (options.reportPath) {
    mkdirSync(path.dirname(options.reportPath), { recursive: true });
    writeFileSync(
      options.reportPath,
      JSON.stringify({ results, failed, total: results.length }, null, 2),
    );
  }
  return {
    results,
    passed: results.length - failed,
    failed,
    exitCode: failed > 0 ? 1 : 0,
    runId: run.runId,
    runsDir: run.dir,
    ...(unattributed.length > 0 ? { unattributedExceptions: unattributed } : {}),
  };
}

interface SingleSpecOptions {
  specName: string;
  bundled: BundledSpec;
  baseUrl: string;
  slot: SharedBrowserRuntime;
  ctxMap: Map<string, SpecExecutionContext>;
  gatewayPort: number;
  /** P1-MA2.1R2-01: present when the active gateway enforces a handshake token. */
  gatewayToken?: string;
  timeoutMs: number;
  /** Resolved kernel test mode for this run (launcher global ⊔ spec export); default = off, injects nothing. */
  kernelTestPolicy?: KernelTestPolicy;
  viewport?: { width: number; height: number };
  isolatedContext: boolean;
  driverCode?: string;
  diagnosticsRef?: { current?: SpecDiagnostics };
  capture: SpecCapture;
  window: ReturnType<typeof createSpecEventWindow>;
  screenshotMode: ScreenshotMode;
  exportScreenshots?: boolean;
  visual?: VisualRunConfig;
  video: boolean;
  unattributed: UnattributedException[];
  consoleBaseUrl?: string;
  runId?: string;
  captureDomSnapshots?: boolean;
  snapshotDensity?: SnapshotDensity;
  frameStrategy?: FrameStrategy;
  onShareEvidence?: RunnerOptions['onShareEvidence'];
}

async function runSingleSpec(options: SingleSpecOptions): Promise<void> {
  const { slot, ctxMap, gatewayPort, timeoutMs, baseUrl } = options;
  const newPageArg = options.isolatedContext
    ? { ...(options.viewport ? { viewport: options.viewport } : {}), isolatedContext: true }
    : options.viewport;
  const page = await slot.browser.newPage(baseUrl, newPageArg);
  const ctx = createSpecContext({
    specName: options.specName,
    page,
    capture: options.capture,
    bridgeState: slot.bridgeState,
    window: options.window,
    exportScreenshots: options.exportScreenshots === true,
    ...(options.visual ? { visual: options.visual } : {}),
  });
  ctxMap.set(page.targetId, ctx);
  slot.bridgeState.downloadRouter.registerPage(page);
  void slot.bridgeState.downloadRouter.syncFrames(page);

  let abortedByCrash = false;
  let rejectAbort!: (err: Error) => void;
  const abortPromise = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  abortPromise.catch(() => {});
  slot.abortHandlers.set(page.targetId, (reason) => {
    abortedByCrash = true;
    rejectAbort(new Error(reason));
  });

  const cdp = slot.cdp;
  const disposeCapture = cdp
    ? wireSpecCapture(cdp, page.sessionId, options.capture, {
        screenshot: options.screenshotMode,
        video: options.video,
        unattributed: options.unattributed,
        targetId: page.targetId,
        spec: options.specName,
        onScreencastFrame: () => ctx.wt9Ref.current?.onScreencastFrame(),
      })
    : null;

  const wt9 =
    cdp &&
    (options.captureDomSnapshots ||
      options.frameStrategy === 'mutation' ||
      options.frameStrategy === 'every-event')
      ? createDomCapture(cdp, page.sessionId, options.capture, {
          density: options.snapshotDensity ?? 'sampled',
          strategy: options.frameStrategy ?? 'off',
        })
      : null;
  if (wt9) {
    ctx.wt9Ref.current = wt9;
    try {
      await page.evaluate('window.__FLUX_TEST_CAPTURE_MUTATIONS__ = true; true');
      await cdp!.send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: 'window.__FLUX_TEST_CAPTURE_MUTATIONS__ = true;' },
        page.sessionId,
      );
    } catch {
      // arming is best-effort
    }
  }

  let succeeded = false;
  let armed = false;
  let specTimer: NodeJS.Timeout | undefined;
  const visualGlobals =
    options.visual && options.visual.mode !== 'none'
      ? ` window.__FLUX_TEST_VISUAL__ = ${JSON.stringify({
          mode: options.visual.mode,
          threshold: options.visual.threshold,
        })};`
      : '';
  try {
    // Kernel test mode injection (plan kernel-deterministic-test-mode):
    // registered via the init-script channel so future navigations re-arm
    // before page scripts, and evaluated immediately for the already-loaded
    // page (clock-shim precedent). Mode-off runs take zero branches here.
    const kernelPolicy = options.kernelTestPolicy;
    if (kernelPolicy && !isDefaultKernelTestPolicy(kernelPolicy)) {
      const kernelModeSource = buildRunnerKernelModeInjectionSource(kernelPolicy);
      try {
        await cdp?.send(
          'Page.addScriptToEvaluateOnNewDocument',
          { source: kernelModeSource },
          page.sessionId,
        );
      } catch {
        // init-script registration is best-effort (same page already covered below)
      }
      await Promise.race([
        page.evaluate(kernelModeSource),
        abortPromise,
      ]);
    }
    await Promise.race([
      page.evaluate(
        `window.__FLUX_TEST_GATEWAY_PORT__ = ${gatewayPort}; window.__FLUX_TEST_TARGET_ID__ = ${JSON.stringify(page.targetId)};${
          options.gatewayToken
            ? ` window.__FLUX_TEST_GATEWAY_TOKEN__ = ${JSON.stringify(options.gatewayToken)};`
            : ''
        } window.__FLUX_TEST_EXPORT_SCREENSHOTS__ = ${options.exportScreenshots === true ? 'true' : 'false'};${visualGlobals} true`,
      ),
      abortPromise,
    ]);
    if (options.driverCode) {
      await Promise.race([
        page.evaluate(
          `(async function () {\n${options.driverCode}\n;await flux_test_driver.installFt({ gateway: true, waitForKernelMs: 15_000 });\n})()`,
          30_000,
        ),
        abortPromise,
      ]);
    }
    try {
      armed =
        (await Promise.race([page.evaluate(armSpecRecording(), 2_000), abortPromise])) === true;
    } catch {
      armed = false;
    }
    options.capture.open = true;
    const specPromise: Promise<unknown> = page.evaluate(
      specEvaluateExpression(options.bundled),
      timeoutMs + 5_000,
    );
    specPromise.catch(() => {});
    const timeout = new Promise<never>((_, reject) => {
      specTimer = setTimeout(
        () => reject(new Error(`spec-timeout: exceeded ${timeoutMs}ms`)),
        timeoutMs,
      );
    });
    await Promise.race([specPromise, timeout, abortPromise]);
    succeeded = true;
  } finally {
    if (specTimer) clearTimeout(specTimer);
    slot.abortHandlers.delete(page.targetId);
    options.capture.open = false;

    if (!abortedByCrash && !slot.crashed) {
      if (!succeeded && options.onShareEvidence) {
        const serialized = await collectSpecShare(page);
        if (serialized) options.onShareEvidence(serialized);
      }
      await finalizeSpecDiagnostics({
        ctx,
        wt9,
        succeeded,
        armed,
        screenshotMode: options.screenshotMode,
        video: options.video,
        diagnosticsRef: options.diagnosticsRef,
        consoleBaseUrl: options.consoleBaseUrl,
        runId: options.runId,
        frameStrategy: options.frameStrategy,
      });
    }

    disposeCapture?.();
    disposeSpecContext(ctx, ctxMap);
    slot.closingTargets.add(page.targetId);
    try {
      if (!abortedByCrash && !slot.crashed) {
        await page.close().catch(() => {});
      }
    } finally {
      slot.closingTargets.delete(page.targetId);
    }
  }
}
