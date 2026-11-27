/**
 * E4 Phase 1 harness:承接已删除的 tests/e2e/xlang-debug.spec.ts
 * （docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md；Wave 11 裁决缺口
 * 实为"flux runner 无服务孵化面"——本 harness = CDP 浏览器执行体（flux-test-server
 * launcher 直用）+ vite dev server 程序化孵化（/ws/xlang-debugger ws 代理 +
 * /r/nop-xlang-debug http 代理 target 重写到随机空闲 mock 端口）+ D1 mock 服务器
 * 孵化。真实浏览器 WebSocket 端到端，无注入 mock——旧 spec 语义 1:1。）
 *
 * 5 用例对齐旧 spec：
 *   1. full chain: breakpoint gutter → suspend → renew → step → eval → resume → complete
 *   2. reconnect: server drop → client reconnect → rebind snapshot
 *   3. lease expiry: evt.leaseExpired clears suspended state
 *   4. diagnostics bridge: compile diagnostics render as editor lint
 *   5. compile failure: non-ok compile falls back to synthesized diagnostic
 */
import { describe, it, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../packages/flux-test-server/src/launcher.js';
import { CdpPageDriver, getFreePort, sleep, waitFor } from './lib/legacy-e2e-browser.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, '..', '..');
const MOCK_SERVER_PATH = path.join(__dirname, 'fixtures', 'xlang-debug-mock-server.mjs');

const SOURCE_PATH = 'demo.xpl';

interface Frame {
  method?: string;
  params?: Record<string, unknown>;
  id?: string;
}

// D1 mock 端口 = playground vite.config.ts 代理 target 的仓库内契约（硬编码 4180），
// 非外部依赖；dev server 端口自选空闲端口（Wave 14 infra finding：不依赖 4175 oracle 口）。
const MOCK_PORT = 4180;
const mockUrl = `http://127.0.0.1:${MOCK_PORT}`;
let mockProcess: ChildProcess | undefined;
let devProcess: ChildProcess | undefined;
let baseUrl = '';
let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
let driver: CdpPageDriver | undefined;

async function isHealthy(url: string): Promise<boolean> {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function spawnMockServer(): Promise<void> {
  if (await isHealthy(`${mockUrl}/__health`)) return; // reuse-if-healthy（旧 webServer reuseExistingServer 语义）
  mockProcess = spawn(process.execPath, [MOCK_SERVER_PATH], {
    env: { ...process.env, XLANG_E2E_MOCK_PORT: String(MOCK_PORT) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (await isHealthy(`${mockUrl}/__health`)) return;
    await sleep(300);
  }
  throw new Error(`xlang mock server never became healthy on port ${MOCK_PORT}`);
}

async function spawnViteDevServer(): Promise<void> {
  const devPort = await getFreePort();
  // 旧 playwright webServer 环境对齐（playwright.config.ts dev server 命令前缀）
  const env = {
    ...process.env,
    __FLUX_STRICT_VALIDATION__: 'true',
    __FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__: 'true',
    PLAYWRIGHT: 'true',
  };
  devProcess = spawn(
    'pnpm',
    [
      '--filter',
      '@nop-chaos/flux-playground',
      'dev',
      '--host',
      '127.0.0.1',
      '--port',
      String(devPort),
      '--strictPort',
    ],
    {
      cwd: REPO_ROOT,
      env,
      stdio: ['ignore', 'ignore', 'inherit'],
      detached: true, // 进程组 kill：pnpm→turbo→vite 全树清理
    },
  );
  baseUrl = `http://127.0.0.1:${devPort}`;
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await isHealthy(baseUrl)) return;
    await sleep(500);
  }
  throw new Error(`playground dev server never became reachable on port ${devPort}`);
}

async function bootHarness(): Promise<CdpPageDriver> {
  if (driver) return driver;
  await spawnMockServer();
  await spawnViteDevServer();
  browser = await launchBrowser({ pageLoadTimeoutMs: 90_000 });
  // about:blank 起点：首个 goto 由 openDemo 发起（避免同 URL hash 导航不触发 load 事件）
  const page = await browser.newPage('about:blank');
  driver = new CdpPageDriver(browser, page);
  return driver;
}

async function frames(): Promise<Frame[]> {
  const res = await fetch(`${mockUrl}/__frames`);
  const body = (await res.json()) as { received: Frame[] };
  return body.received;
}

async function pollFrames(method: string, atLeast: number, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let count = 0;
  while (Date.now() < deadline) {
    count = (await frames()).filter((frame) => frame.method === method).length;
    if (count >= atLeast) return;
    await sleep(300);
  }
  throw new Error(
    `pollFrames timed out: expected >=${atLeast} ${method} frames, got ${count} after ${timeoutMs}ms`,
  );
}

async function emit(method: string, params: Record<string, unknown>): Promise<void> {
  await fetch(`${mockUrl}/__emit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method, params }),
  });
}

async function resetMock(): Promise<void> {
  await fetch(`${mockUrl}/__reset`, { method: 'POST', body: '{}' });
}

async function expectVisible(selector: string, timeoutMs: number, label = selector): Promise<void> {
  await driver!.waitForVisible(selector, timeoutMs, label);
}

/** 连接前置：清 mock 态 + 导航 + token gate 连接 + 编辑器可见（旧 spec openDemo 语义）。 */
async function openDemo(): Promise<void> {
  const d = driver!;
  await resetMock();
  await d.goto(`${baseUrl}/#/xlang-debug`);
  await d.fillInput('input[placeholder="access token"]', 'demo-token');
  await d.clickNthCenter('button', await findButtonIndex('连接调试会话'));
  await expectVisible('[data-testid="xlang-debug-editor"]', 15_000);
}

async function findButtonIndex(name: string): Promise<number> {
  const index = await driver!.evaluate(`(() => {
    return Array.prototype.findIndex.call(
      document.querySelectorAll('button'),
      (b) => (b.textContent ?? '').includes(${JSON.stringify(name)}),
    );
  })()`);
  if (typeof index !== 'number' || index < 0) throw new Error(`button not found: ${name}`);
  return index;
}

afterAll(async () => {
  await browser?.close();
  // detached 进程组整树清理（pnpm→turbo→vite），SIGTERM→SIGKILL 兜底
  const killTree = (child: ChildProcess | undefined) => {
    if (!child?.pid) return;
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
    setTimeout(() => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        // already gone
      }
    }, 2_000).unref();
  };
  killTree(devProcess);
  killTree(mockProcess);
});

describe('xlang-debug real-browser harness (legacy spec承接)', () => {
  // 90_000 → 300_000（2026-11-27 mmr-m3 收口轮）：full chain 是文件内首个用例，
  // 独自承担 fresh vite dev server 的首访问模块图 transform（vite 内存级 transform
  // 缓存不跨进程持久——deps 缓存只覆盖依赖预打包，页面源码图每次冷启都要重变换）。
  // 探针实测（_tmp/m3-xlang-probe.log）：boot 3.6s 后 openDemo 首次 goto 在 load 47-82
  // （外部 java 进程 400%+ CPU 争用）下耗时 ~86s，90s 预算贴边被击穿；其后全部
  // 交互步骤逐帧即时完成（兄弟 4 用例 1.7-2.6s 绿）。断言强度不变，仅预算上限
  // 随负载现实放宽——与 e2e cli 长预算注册（180s-300s）及本仓 budget-widening
  // 先例（report-designer-host-demo 30s→90s）同口径。
  it(
    'full chain: breakpoint gutter → suspend → renew → step → eval → resume → complete',
    { timeout: 300_000 },
    async () => {
      const d = await bootHarness();
      await openDemo();
      // 客户端→服务器：session.open（StrictMode 弃连容忍——按 method 过滤断言 ≥1）
      await pollFrames('session.open', 1);

      // 断点：gutter 点击第 2 行（.cm-gutters 条行 Y 坐标；行内容点击是光标放置非断点）
      const line2Box = await d.nthBox('.cm-content .cm-line', 1);
      const gutterBox = await d.nthBox('.cm-gutters', 0);
      if (!line2Box) throw new Error('expected .cm-content .cm-line[1] box');
      if (!gutterBox) throw new Error('expected .cm-gutters box');
      await d.page.mouseClick(gutterBox.x + gutterBox.width - 4, line2Box.y + line2Box.height / 2);
      await pollFrames('debugger.addBreakpoint', 1);
      const addBp = (await frames()).filter(
        (frame) => frame.method === 'debugger.addBreakpoint',
      )[0]!;
      const bp = addBp.params?.bp as { sourcePath?: string; line?: number };
      if (bp?.sourcePath !== SOURCE_PATH || bp?.line !== 2) {
        throw new Error(`expected bp {sourcePath: demo.xpl, line: 2}, got ${JSON.stringify(bp)}`);
      }
      // P0-MA5.1-004 回归钉：断点标记必须真实渲染（spacer + 命中行各一）
      await waitFor(
        d.page,
        `document.querySelectorAll('.xlang-debug-breakpoint-gutter .cm-gutterElement:has(.xlang-debug-breakpoint-marker)').length === 2`,
        5_000,
        'breakpoint markers rendered (spacer + hit line)',
      );

      // 命中：服务器 evt.suspended → 面板挂起态（变量树渲染并自动发 getFrameVariables）
      await emit('evt.suspended', {
        reason: 'breakAt',
        threadId: 9001,
        location: { sourcePath: SOURCE_PATH, line: 2 },
        stackInfo: {
          threadId: 9001,
          threadName: 'mock',
          stackTrace: [{ funcName: 'main', sourcePath: SOURCE_PATH, line: 2 }],
        },
      });
      await pollFrames('debugger.getFrameVariables', 1);
      await expectVisible('[data-testid="xlang-debug-vars"]', 10_000);
      // 变量名断言（audit Minor-3）：mock 变量 a / RESULT 渲染可见
      if (!(await d.nthTextContains('[data-testid="xlang-debug-vars"]', 0, 'a'))) {
        throw new Error('expected vars panel to contain variable a');
      }
      if (!(await d.nthTextContains('[data-testid="xlang-debug-vars"]', 0, 'RESULT'))) {
        throw new Error('expected vars panel to contain variable RESULT');
      }

      // 续期：open lease.renewIntervalMs=250 → 心跳帧可观测
      await pollFrames('lease.renew', 1);

      // 单步：Step Into 按钮（nth=2，i18n 默认 zh-CN——按位置选择规避文本耦合）
      const stepSelector = '[data-testid="xlang-debug-controls"] .xlang-debug-btn';
      await d.waitForNthVisible(stepSelector, 2, 5_000, 'step-into button');
      const stepEnabled = await d.evaluate(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(stepSelector)})[2];
      return el ? !el.disabled : false;
    })()`);
      if (!stepEnabled) throw new Error('expected step-into button to be enabled');
      await d.clickNthCenter(stepSelector, 2);
      await pollFrames('debugger.stepInto', 1);
      await emit('evt.suspended', {
        reason: 'stepInto',
        threadId: 9001,
        location: { sourcePath: SOURCE_PATH, line: 3 },
        stackInfo: {
          threadId: 9001,
          threadName: 'mock',
          stackTrace: [{ funcName: 'main', sourcePath: SOURCE_PATH, line: 3 }],
        },
      });

      // 求值：eval 输入 a → getExprValue 帧 → 结果渲染 42
      const evalSelector = '[data-testid="xlang-debug-eval"] input';
      await d.fillInput(evalSelector, 'a');
      await d.page.keyPress('Enter');
      await pollFrames('debugger.getExprValue', 1);
      await waitFor(
        d.page,
        `(() => { const el = document.querySelector('.xlang-debug-eval-result'); return el && (el.textContent ?? '') === '42'; })()`,
        10_000,
        'eval result rendered 42',
      );

      // 放行：Continue（nth=0）→ resume 帧 → evt.resumed{threadIds}（挂起清除）→ 非挂起态
      await d.clickNthCenter(stepSelector, 0);
      await pollFrames('debugger.resume', 1);
      await emit('evt.resumed', { threadIds: [9001], cause: 'user' });
      await emit('evt.completed', { ok: true, result: '7' });
      await expectVisible('[data-testid="xlang-debug-not-suspended"]', 10_000);

      d.assertErrorsWithinAllowance('xlang-debug:full-chain');
    },
  );

  it(
    'reconnect: server drop → client reconnect → rebind snapshot',
    { timeout: 90_000 },
    async () => {
      const d = await bootHarness();
      await openDemo();
      await pollFrames('session.open', 1);

      // 断连：服务器强关 → client 重连矩阵 → 新 session.open + session.rebind
      await fetch(`${mockUrl}/__close`, { method: 'POST', body: '{}' });
      await pollFrames('session.open', 2, 15_000);
      await pollFrames('session.rebind', 1, 15_000);
      const rebind = (await frames()).filter((frame) => frame.method === 'session.rebind')[0]!;
      const sessionId = String(rebind.params?.sessionId ?? '');
      if (!/^u1:conn-/.test(sessionId)) {
        throw new Error(`expected rebind sessionId to match /^u1:conn-/, got: ${sessionId}`);
      }

      d.assertErrorsWithinAllowance('xlang-debug:reconnect');
    },
  );

  it('lease expiry: evt.leaseExpired clears suspended state', { timeout: 90_000 }, async () => {
    const d = await bootHarness();
    await openDemo();
    await pollFrames('session.open', 1);

    await emit('evt.suspended', {
      reason: 'breakAt',
      threadId: 9002,
      location: { sourcePath: SOURCE_PATH, line: 2 },
      stackInfo: {
        threadId: 9002,
        threadName: 'mock',
        stackTrace: [{ funcName: 'main', sourcePath: SOURCE_PATH, line: 2 }],
      },
    });
    await expectVisible('[data-testid="xlang-debug-vars"]', 10_000);

    await emit('evt.leaseExpired', { threadIds: [9002] });
    await expectVisible('[data-testid="xlang-debug-not-suspended"]', 10_000);

    d.assertErrorsWithinAllowance('xlang-debug:lease-expiry');
  });

  it(
    'diagnostics bridge: compile diagnostics render as editor lint',
    { timeout: 90_000 },
    async () => {
      const d = await bootHarness();
      await resetMock();
      await fetch(`${mockUrl}/__compile`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          diagnostics: [{ line: 1, severity: 'error', message: 'mock compile error' }],
        }),
      });
      await d.goto(`${baseUrl}/#/xlang-debug`);
      await d.fillInput('input[placeholder="access token"]', 'demo-token');
      await d.clickNthCenter('button', await findButtonIndex('连接调试会话'));
      await expectVisible('[data-testid="xlang-debug-editor"]', 15_000);
      // 诊断桥：linter 去抖（装配层 800ms）+ compile 往返后渲染 .cm-lintRange-error 文本装饰
      await d.waitForVisible('.cm-lintRange-error', 15_000, 'compile diagnostics lint decoration');
      // audit Minor-3 消息内容断言不可行：CM lint 装饰的消息走 tooltip 悬浮（无 title
      // 属性 DOM 面）——两用例以路径区分（200 诊断 vs 500 合成），消息级断言登记机会性

      d.assertErrorsWithinAllowance('xlang-debug:diagnostics-bridge');
    },
  );

  it(
    'compile failure: non-ok compile falls back to synthesized diagnostic',
    { timeout: 90_000 },
    async () => {
      const d = await bootHarness();
      // HTTP 500 属测试意图：浏览器会记录 console.error（Failed to load resource: 500）——放行 1 条
      d.allowConsoleErrors(1);
      await resetMock();
      await fetch(`${mockUrl}/__compile`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 500 }),
      });
      await d.goto(`${baseUrl}/#/xlang-debug`);
      await d.fillInput('input[placeholder="access token"]', 'demo-token');
      await d.clickNthCenter('button', await findButtonIndex('连接调试会话'));
      await expectVisible('[data-testid="xlang-debug-editor"]', 15_000);
      await d.waitForVisible(
        '.cm-lintRange-error',
        15_000,
        'synthesized diagnostic lint decoration',
      );

      d.assertErrorsWithinAllowance('xlang-debug:compile-failure');
    },
  );
});
