import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as viteBuild } from 'vite';
import { inside, requireThat } from '../../flux-guide/scripts/delivery/io.mjs';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function renderHostEntrySource(config) {
  return `
import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  createDefaultFluxEnv,
  createFluxRendererRegistry,
  createFluxSchemaRendererWithRegistry,
} from '@nop-chaos/flux';
import '@nop-chaos/ui';
import { createNopDebugger, resolveShareSource } from '@nop-chaos/nop-debugger';
import {
  createReplMesReportingSession,
  handleReplMesReportingBranch,
} from '${config.mockModulePath.replace(/\\/g, '/')}';

(window as any).__FLUX_STRICT_VALIDATION__ = true;
(window as any).__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__ = true;

const CONFIG = ${JSON.stringify(config.runtimeConfig)};
const session = createReplMesReportingSession();
const hooks: Record<string, unknown> = {};
const privateSourceMap = new Map<string, { assetId: string; revision: string; locator: string }>();
let authAllowed = false;

const shareSourceStore = {
  put(packageId: string, reference: string, source: { assetId: string; revision: string; locator: string }) {
    privateSourceMap.set(packageId + ':' + reference, source);
  },
  authorize(req: { packageId: string; reference: string; revision: string }) {
    return authAllowed && req.revision === CONFIG.schemaRevision;
  },
  get(packageId: string, reference: string) {
    return privateSourceMap.get(packageId + ':' + reference);
  },
};

const debuggerController = createNopDebugger({
  id: 'mes-delivery-host-' + CONFIG.phase,
  enabled: true,
  exposeAutomationApi: true,
  shareSourceStore,
});

const proofState = {
  phase: CONFIG.phase,
  mockSessionId: CONFIG.mockSessionId,
  schemaRevision: CONFIG.schemaRevision,
  loadedDigests: CONFIG.loadedDigests,
  strictModeActive:
    Boolean((window as any).__FLUX_STRICT_VALIDATION__) &&
    Boolean((window as any).__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__),
  mockWriteCount: 0,
  lastReportResponse: null as unknown,
  lastMutationResponse: null as unknown,
  lastErrorCode: '',
  dispatchCount: 0,
  extraDispatchCountDuringCapture: 0,
  parallelTimings: [] as Array<{ mode: string; executionId: string; attempt: number; finishedAt: number; status: string }>,
  getCard(cardId: string) {
    return session.jobCards.find((c) => c.id === cardId) ?? null;
  },
  verifyLocalReverseLookup(shareText: string) {
    const parsed = JSON.parse(shareText);
    const pkg = parsed.packages?.[0] ?? parsed;
    const pkgText = JSON.stringify(pkg);
    const execs = pkg.extensions?.['execution-provenance/v1']?.executions ?? [];
    const withSource = execs.find((e: any) => typeof e.source === 'string');
    if (!withSource) {
      return {
        authorized: false,
        matchedRevision: null,
        unauthorizedRejected: false,
        wrongRevisionRejected: false,
        privateMapPublished: false,
      };
    }
    authAllowed = false;
    const unauth = resolveShareSource(pkgText, withSource.source, CONFIG.schemaRevision, shareSourceStore);
    authAllowed = true;
    const wrongRev = resolveShareSource(pkgText, withSource.source, '0'.repeat(40), shareSourceStore);
    const ok = resolveShareSource(pkgText, withSource.source, CONFIG.schemaRevision, shareSourceStore);
    authAllowed = false;
    return {
      authorized: ok !== undefined && ok.revision === CONFIG.schemaRevision,
      matchedRevision: ok?.revision ?? null,
      unauthorizedRejected: unauth === undefined,
      wrongRevisionRejected: wrongRev === undefined,
      privateMapPublished: false,
    };
  },
};

(window as any).__MES_PROOF_STATE__ = proofState;

function wrapExportShareEvidence() {
  const api = (window as any).__NOP_DEBUGGER_API__;
  if (!api || typeof api.exportShareEvidence !== 'function' || api.__mesWrapped) return;
  const orig = api.exportShareEvidence.bind(api);
  api.exportShareEvidence = (...args: unknown[]) => {
    const before = proofState.dispatchCount;
    const result = orig(...args);
    proofState.extraDispatchCountDuringCapture += Math.max(0, proofState.dispatchCount - before);
    return result;
  };
  api.__mesWrapped = true;
}

const registry = createFluxRendererRegistry();
const FluxSchemaRenderer = createFluxSchemaRendererWithRegistry(registry);
const env = debuggerController.decorateEnv(createDefaultFluxEnv());
const PLUGINS = [debuggerController.plugin];

const mesActionProvider = {
  kind: 'host' as const,
  listMethods: () => ['submitReport', 'mutateCard'],
  async invoke(method: string, payload: Record<string, unknown> | undefined, ctx: any) {
    if (method === 'mutateCard') {
      const res = handleReplMesReportingBranch({
        url: '/r/ReplMes__jobCardMutation',
        method: 'post',
        body: payload ?? {},
        read: () => undefined,
        session,
        hooks,
      });
      proofState.lastMutationResponse = res;
      if (res && res.status !== 0) {
        const code = String((res.data as any)?.msg ?? 'ILLEGAL_TRANSITION');
        proofState.lastErrorCode = code;
        return { ok: true, data: res };
      }
      proofState.lastErrorCode = '';
      return { ok: true, data: res };
    }
    if (method === 'submitReport') {
      const mode = String(payload?.mode ?? 'valid');
      const delayMs = Number(payload?.delayMs ?? 0);
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      if (mode === 'fail-parallel') {
        proofState.parallelTimings.push({
          mode,
          executionId: ctx?.execution?.executionId ?? '',
          attempt: ctx?.execution?.attempt ?? 1,
          finishedAt: Date.now(),
          status: 'failed',
        });
        proofState.lastErrorCode = 'MES_PROOF_PARALLEL_FAILURE';
        throw new Error('MES_PROOF_PARALLEL_FAILURE');
      }
      const res = handleReplMesReportingBranch({
        url: '/r/ReplMes__reportWork',
        method: 'post',
        body: payload ?? {},
        read: () => undefined,
        session,
        hooks,
      });
      proofState.lastReportResponse = res;
      if (res && res.status !== 0) {
        const code = String((res.data as any)?.msg ?? 'GUARD_CONSERVATION');
        proofState.lastErrorCode = code;
        return { ok: true, data: res };
      }
      proofState.mockWriteCount += 1;
      proofState.lastErrorCode = '';
      const writeMeta = {
        origin: 'action' as const,
        ...(ctx?.execution ? { execution: ctx.execution } : {}),
      };
      ctx.scope.update('lastReportResult', res?.data ?? null, writeMeta);
      if (mode === 'write-parallel') {
        proofState.parallelTimings.push({
          mode,
          executionId: ctx?.execution?.executionId ?? '',
          attempt: ctx?.execution?.attempt ?? 1,
          finishedAt: Date.now(),
          status: 'success',
        });
      }
      return { ok: true, data: res };
    }
    return { ok: false, error: new Error('Unknown MES method: ' + method) };
  },
};

let unregisterMesNamespace: (() => void) | null = null;
function handleActionScopeChange(actionScope: any) {
  if (unregisterMesNamespace) {
    unregisterMesNamespace();
    unregisterMesNamespace = null;
  }
  if (actionScope && typeof actionScope.registerNamespace === 'function') {
    unregisterMesNamespace = actionScope.registerNamespace('mes', mesActionProvider);
  }
}

function handleRuntimeChange(rt: any) {
  if (rt && typeof rt.dispatch === 'function' && !rt.__mesDispatchTracked) {
    const origDispatch = rt.dispatch.bind(rt);
    rt.dispatch = (...args: unknown[]) => {
      proofState.dispatchCount += 1;
      return origDispatch(...args);
    };
    rt.__mesDispatchTracked = true;
  }
  debuggerController.setRuntime(rt);
  wrapExportShareEvidence();
}

function handleActionError(err: unknown, ctx: any) {
  debuggerController.onActionError(err, ctx);
}

function App() {
  return (
    <main data-testid="mes-isolated-host">
      <div data-testid="mes-mock-session">{CONFIG.mockSessionId}</div>
      <FluxSchemaRenderer
        schema={CONFIG.schema}
        schemaUrl="mes-work-reporting.page.json"
        schemaRevision={CONFIG.schemaRevision}
        env={env}
        plugins={PLUGINS}
        strictValidation={true}
        onActionScopeChange={handleActionScopeChange}
        onRuntimeChange={handleRuntimeChange}
        onActionError={handleActionError}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
`;
}

export async function buildAndServeIsolatedHost({
  sideRoot,
  lock,
  phase,
  variant,
  mockSessionId,
  hostWorkDir,
}) {
  const hostModules = join(sideRoot, 'host/node_modules');
  const fluxReal = realpathSync(join(hostModules, '@nop-chaos/flux'));
  const uiReal = realpathSync(join(hostModules, '@nop-chaos/ui'));
  const reactReal = realpathSync(join(hostModules, 'react'));
  const reactDomReal = realpathSync(join(hostModules, 'react-dom'));
  requireThat(
    inside(hostModules, fluxReal) && inside(hostModules, uiReal),
    'Isolated host must resolve @nop-chaos/flux and @nop-chaos/ui strictly from locked tarball node_modules',
  );

  const assets = JSON.parse(readFileSync(join(sideRoot, 'assets.json'), 'utf8'));
  const schema = assets[0]?.schema;
  requireThat(schema && typeof schema === 'object', `Missing MES schema in ${sideRoot}/assets.json`);

  const appDir = join(hostWorkDir, 'app');
  const distDir = join(hostWorkDir, 'dist');
  mkdirSync(appDir, { recursive: true });

  writeFileSync(
    join(appDir, 'index.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>MES Isolated Host</title></head><body><div id="root"></div><script type="module" src="/entry.tsx"></script></body></html>',
  );

  const mockModulePath = resolve(
    repoRoot,
    'apps/playground/src/complex-pages/shared/mock-backend-repl-mes-reporting.ts',
  );
  const debuggerDist = resolve(repoRoot, 'packages/nop-debugger/dist/index.js');
  requireThat(existsSync(debuggerDist), `Missing built nop-debugger dist: ${debuggerDist}`);

  writeFileSync(
    join(appDir, 'entry.tsx'),
    renderHostEntrySource({
      mockModulePath,
      runtimeConfig: {
        phase,
        variant,
        mockSessionId,
        schemaRevision: lock.revision,
        schema,
        loadedDigests: {
          facade: lock.artifacts.facade,
          ui: lock.artifacts.ui,
          assets: lock.inputs.assets,
          imports: lock.inputs.imports,
          registration: lock.inputs.registration,
        },
      },
    }),
  );

  await viteBuild({
    root: appDir,
    logLevel: 'silent',
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    resolve: {
      alias: [
        { find: /^@nop-chaos\/flux$/, replacement: fluxReal },
        { find: /^@nop-chaos\/ui$/, replacement: uiReal },
        { find: /^@nop-chaos\/nop-debugger$/, replacement: debuggerDist },
        { find: /^react$/, replacement: reactReal },
        { find: /^react-dom$/, replacement: reactDomReal },
        { find: /^react-dom\/client$/, replacement: join(reactDomReal, 'client.js') },
        { find: /^react\/jsx-runtime$/, replacement: join(reactReal, 'jsx-runtime.js') },
        { find: /^react\/jsx-dev-runtime$/, replacement: join(reactReal, 'jsx-dev-runtime.js') },
      ],
    },
    build: {
      outDir: distDir,
      emptyOutDir: true,
      minify: false,
      sourcemap: false,
    },
  });

  const recorded = [];
  const server = createServer((req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0];
    if (urlPath === '/__healthcanary__') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('ok');
      return;
    }
    if (urlPath === '/__proof__/record' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          recorded.push(JSON.parse(body));
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: String(err) }));
        }
      });
      return;
    }
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const filePath = resolve(distDir, rel);
    if (!inside(distDir, filePath) || !existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
    res.end(readFileSync(filePath));
  });

  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    getRecorded: () => recorded,
    close: () => new Promise((resolveClose) => server.close(() => resolveClose())),
  };
}
