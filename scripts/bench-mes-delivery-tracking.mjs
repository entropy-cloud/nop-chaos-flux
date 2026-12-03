import { mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (specifier.startsWith('.') && !specifier.endsWith('.js') && !specifier.endsWith('.json')) {
        return nextResolve(`${specifier}.js`, context);
      }
      throw err;
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
      return nextLoad(url, { ...context, importAttributes: { ...context.importAttributes, type: 'json' } });
    }
    return nextLoad(url, context);
  },
});

const { createRendererRegistry } = await import('../packages/flux-core/dist/index.js');
const { createRendererRuntime } = await import('../packages/flux-runtime/dist/index.js');
const { createNopDebugger } = await import('../packages/nop-debugger/dist/controller.js');

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const ITERATIONS = 25;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(3));
}

function createMockEnv() {
  return {
    fetcher: async () => ({ status: 0, data: { ok: true } }),
    notify: () => {},
    alert: async () => {},
    confirm: async () => true,
    jumpTo: () => {},
    copy: async () => {},
    isCancel: () => false,
  };
}

async function runSingleWorkload(rt, page, idx) {
  await rt.dispatch(
    {
      action: 'setValue',
      args: { path: 'lastReportResult', value: { cardId: 'job-card-0004', completedQty: 45, seq: idx } },
    },
    { runtime: rt, scope: page.scope, interactionId: `bench-submit-${idx}` },
  );
  await rt.dispatch(
    {
      action: 'setValue',
      args: { path: 'shift', value: idx % 2 === 0 ? 'NIGHT' : 'DAY' },
    },
    { runtime: rt, scope: page.scope, interactionId: `bench-shift-${idx}` },
  );
  await rt.dispatch(
    {
      action: 'setValue',
      args: { path: 'lastGuard', value: 'GUARD_CONSERVATION' },
    },
    { runtime: rt, scope: page.scope, interactionId: `bench-guard-${idx}` },
  );
}

async function measureMode(enabled) {
  const coldDurations = [];
  const warmDurations = [];
  let coldErrors = 0;
  let warmErrors = 0;
  let peakHeapUsedBytes = 0;
  let peakRssBytes = 0;
  let zeroAllocProof = null;

  const sampleMemory = () => {
    const mem = process.memoryUsage();
    if (mem.heapUsed > peakHeapUsedBytes) peakHeapUsedBytes = mem.heapUsed;
    if (mem.rss > peakRssBytes) peakRssBytes = mem.rss;
  };

  // Cold runs: fresh controller + runtime + page per iteration
  for (let i = 0; i < ITERATIONS; i += 1) {
    const start = performance.now();
    const controller = createNopDebugger({
      id: `bench-cold-${enabled ? 'on' : 'off'}-${i}`,
      enabled,
      exposeAutomationApi: false,
    });
    const registry = createRendererRegistry();
    const rt = createRendererRuntime({
      registry,
      env: controller.decorateEnv(createMockEnv()),
      plugins: [controller.plugin],
    });
    let registerObserverCalls = 0;
    const origRegister = rt.registerStoreWriteObserver.bind(rt);
    rt.registerStoreWriteObserver = (...args) => {
      registerObserverCalls += 1;
      return origRegister(...args);
    };
    controller.setRuntime(rt);
    const page = rt.createPageRuntime({ shift: 'DAY', nightSupervisor: '', lastReportResult: null });
    try {
      await runSingleWorkload(rt, page, i);
      if (!enabled && i === 0) {
        const prov = controller.queryExecutionProvenance({});
        zeroAllocProof = {
          registerStoreWriteObserverCalls: registerObserverCalls,
          pluginHasOnActionExecution: controller.plugin.onActionExecution !== undefined,
          diagnosticEventsAllocated: controller.getSnapshot().events.length,
          provenanceExecutionsAllocated: prov.executions.length,
          provenanceCommitsAllocated: prov.commits.length,
          verifiedZeroOverhead:
            registerObserverCalls === 0 &&
            controller.plugin.onActionExecution === undefined &&
            controller.getSnapshot().events.length === 0 &&
            prov.executions.length === 0 &&
            prov.commits.length === 0,
        };
      }
    } catch {
      coldErrors += 1;
    } finally {
      rt.dispose();
      coldDurations.push(performance.now() - start);
      sampleMemory();
    }
  }

  // Warm runs: single runtime + page, ITERATIONS sequential workloads after 3 warmup runs
  const warmController = createNopDebugger({
    id: `bench-warm-${enabled ? 'on' : 'off'}`,
    enabled,
    exposeAutomationApi: false,
  });
  const warmRt = createRendererRuntime({
    registry: createRendererRegistry(),
    env: warmController.decorateEnv(createMockEnv()),
    plugins: [warmController.plugin],
  });
  warmController.setRuntime(warmRt);
  const warmPage = warmRt.createPageRuntime({ shift: 'DAY', nightSupervisor: '', lastReportResult: null });
  try {
    for (let w = 0; w < 3; w += 1) {
      await runSingleWorkload(warmRt, warmPage, -w - 1);
    }
    for (let i = 0; i < ITERATIONS; i += 1) {
      const start = performance.now();
      try {
        await runSingleWorkload(warmRt, warmPage, i);
      } catch {
        warmErrors += 1;
      } finally {
        warmDurations.push(performance.now() - start);
        sampleMemory();
      }
    }
  } finally {
    warmRt.dispose();
  }

  coldDurations.sort((a, b) => a - b);
  warmDurations.sort((a, b) => a - b);

  return {
    enabled,
    iterations: ITERATIONS,
    cold: {
      medianMs: percentile(coldDurations, 50),
      p95Ms: percentile(coldDurations, 95),
      errorRate: Number((coldErrors / ITERATIONS).toFixed(4)),
    },
    warm: {
      medianMs: percentile(warmDurations, 50),
      p95Ms: percentile(warmDurations, 95),
      errorRate: Number((warmErrors / ITERATIONS).toFixed(4)),
    },
    peakHeapUsedMB: Number((peakHeapUsedBytes / (1024 * 1024)).toFixed(2)),
    peakRssMB: Number((peakRssBytes / (1024 * 1024)).toFixed(2)),
    ...(zeroAllocProof ? { zeroAllocProof } : {}),
  };
}

async function main() {
  const off = await measureMode(false);
  const on = await measureMode(true);
  if (!off.zeroAllocProof?.verifiedZeroOverhead) {
    throw new Error(`Tracking-off zero-allocation proof failed: ${JSON.stringify(off.zeroAllocProof)}`);
  }
  const result = {
    recordedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: process.platform,
    iterationsPerMode: ITERATIONS,
    trackingOff: off,
    trackingOn: on,
    delta: {
      coldMedianMs: Number((on.cold.medianMs - off.cold.medianMs).toFixed(3)),
      coldP95Ms: Number((on.cold.p95Ms - off.cold.p95Ms).toFixed(3)),
      warmMedianMs: Number((on.warm.medianMs - off.warm.medianMs).toFixed(3)),
      warmP95Ms: Number((on.warm.p95Ms - off.warm.p95Ms).toFixed(3)),
    },
  };
  const outPath = resolve(repoRoot, '_tmp/flux-delivery-hardening/tracking-benchmark.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(`Tracking benchmark failed: ${error.message}`);
  process.exitCode = 1;
});
