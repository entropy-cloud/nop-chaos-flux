/**
 * E4 Phase 1 harness:承接已删除的 tests/e2e/flux-bundle-built-dist.spec.ts
 * （docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md；批次 9 Failure
 * Path w9-bundle-spec-semantic 裁决：Node 侧 vite 构建消费面 + 静态服务 + 真浏览器
 * 加载冒烟，浏览器内 flux runner 不可等价，须以 runner 外 Node harness 承接）。
 *
 * 用例语义 1:1 对齐旧 spec（git show HEAD:tests/e2e/flux-bundle-built-dist.spec.ts）：
 *   1. built dist registers all 6 renderer families without shim errors
 *   2. built dist renders basic + editor (tiptap) paths in browser ESM
 *
 * 执行体：pnpm 构建 packages/flux-bundle/dist → vite build 消费页（bare specifier
 * 解析到 dist 产物）→ 自孵化 http 静态服务（随机空闲端口）→ launchBrowser CDP
 * 真浏览器加载 → 页内 __fluxHarness 状态断言。全链自持生命周期（Wave 14 infra
 * finding：harness 自孵化自清理，不依赖外部 dev server）。
 */
import { describe, it, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'vite';
import { launchBrowser } from '../../packages/flux-test-server/src/launcher.js';
import { CdpPageDriver, waitFor } from './lib/legacy-e2e-browser.js';

const execFileAsync = promisify(execFile);
const isWin = process.platform === 'win32';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HARNESS_DIR = path.join(__dirname, 'fixtures', 'flux-bundle-built-dist');
const REPO_ROOT = path.join(__dirname, '..', '..');
const DIST_DIR = path.join(REPO_ROOT, 'packages', 'flux-bundle', 'dist');
const FLUX_BUNDLE_NM = path.join(REPO_ROOT, 'packages', 'flux-bundle', 'node_modules');
const OUT_DIR = path.join(REPO_ROOT, 'node_modules', '.tmp', 'flux-bundle-built-dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

interface HarnessState {
  registered: Record<string, boolean>;
  mountError: string | null;
  rendered: boolean;
  textRendered: boolean;
  editorHtml: string | null;
}

async function runPnpm(args: string[]) {
  if (isWin) {
    return execFileAsync('cmd.exe', ['/d', '/s', '/c', `pnpm ${args.join(' ')}`], {
      cwd: REPO_ROOT,
      maxBuffer: 10 * 1024 * 1024,
    });
  }
  return execFileAsync('pnpm', args, { cwd: REPO_ROOT, maxBuffer: 10 * 1024 * 1024 });
}

async function buildFluxBundleDist() {
  await runPnpm(['--filter', '@nop-chaos/flux', 'build']);
}

async function buildHarnessPage() {
  await build({
    root: HARNESS_DIR,
    configFile: false,
    logLevel: 'error',
    resolve: {
      alias: [
        // Order matters: the style.css entry must match before the bare specifier.
        { find: '@nop-chaos/flux/style.css', replacement: path.join(DIST_DIR, 'style.css') },
        { find: '@nop-chaos/flux', replacement: path.join(DIST_DIR, 'index.js') },
        // Only the harness entry's own react imports need these; the imports
        // inside dist/index.js resolve upward from packages/flux-bundle.
        // /^react$/ keeps react/jsx-runtime untouched (dist resolves it itself).
        { find: 'react-dom/client', replacement: path.join(FLUX_BUNDLE_NM, 'react-dom', 'client.js') },
        { find: /^react$/, replacement: path.join(FLUX_BUNDLE_NM, 'react', 'index.js') },
      ],
    },
    build: {
      outDir: OUT_DIR,
      emptyOutDir: true,
      minify: false,
      sourcemap: false,
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[name].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name][extname]',
        },
      },
    },
  });
}

function startStaticServer(dir: string) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/') {
        pathname = '/index.html';
      }
      const filePath = path.normalize(path.join(dir, pathname));
      if (!filePath.startsWith(dir)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const content = await readFile(filePath);
      res.writeHead(200, {
        'content-type': MIME_TYPES[path.extname(filePath)] ?? 'application/octet-stream',
      });
      res.end(content);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
    }
  });

  return new Promise<{ port: number; close: () => Promise<void> }>((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as { port: number };
      resolve({
        port: address.port,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

let baseUrl = '';
let driver: CdpPageDriver | undefined;
let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
let staticServer: { port: number; close: () => Promise<void> } | undefined;

async function bootHarness(): Promise<CdpPageDriver> {
  if (driver) return driver;
  await buildFluxBundleDist();
  await buildHarnessPage();
  staticServer = await startStaticServer(OUT_DIR);
  baseUrl = `http://127.0.0.1:${staticServer.port}`;
  browser = await launchBrowser();
  const page = await browser.newPage(baseUrl);
  driver = new CdpPageDriver(browser, page);
  return driver;
}

async function harnessState(): Promise<HarnessState | undefined> {
  return driver!.evaluate<HarnessState | undefined>('window.__fluxHarness');
}

afterAll(async () => {
  await browser?.close();
  await staticServer?.close();
});

describe('flux-bundle built-dist browser harness (legacy spec承接)', () => {
  it('built dist registers all 6 renderer families without shim errors', { timeout: 600_000 }, async () => {
    const d = await bootHarness();
    await waitFor(
      d.page,
      'window.__fluxHarness !== undefined',
      30_000,
      '__fluxHarness exposure',
    );

    const state = (await harnessState())!;
    if (state.mountError !== null) {
      throw new Error(`expected mountError to be null, got: ${state.mountError}`);
    }

    const expected = [
      'basic:text',
      'basic:container',
      'basic:button',
      'form:form',
      'form:input-text',
      'form:textarea',
      'form-advanced:editor',
      'data:table',
      'data:list',
      'content:card',
      'content:link',
      'layout:grid',
      'layout:wizard',
    ];
    const missing = expected.filter((key) => !state.registered[key]);
    if (missing.length > 0) {
      throw new Error(`renderers should be registered, missing: ${missing.join(', ')}`);
    }
    d.assertErrorsWithinAllowance('flux-bundle-built-dist:registration');
  });

  it('built dist renders basic + editor (tiptap) paths in browser ESM', { timeout: 120_000 }, async () => {
    const d = await bootHarness();
    await waitFor(
      d.page,
      '(() => { const s = window.__fluxHarness; return s !== undefined && s.rendered && s.editorHtml !== null; })()',
      30_000,
      'rendered + editorHtml exposure',
    );

    const state = (await harnessState())!;
    if (state.mountError !== null) {
      throw new Error(`expected mountError to be null, got: ${state.mountError}`);
    }
    if (state.textRendered !== true) {
      throw new Error('expected textRendered to be true');
    }
    if (!state.editorHtml || !state.editorHtml.includes('<strong>rich</strong>')) {
      throw new Error(`expected editorHtml to contain '<strong>rich</strong>', got: ${state.editorHtml}`);
    }
    if (!(await d.querySelectorVisible('.ProseMirror'))) {
      throw new Error('expected .ProseMirror to be visible');
    }
    d.assertErrorsWithinAllowance('flux-bundle-built-dist:render');
  });
});
