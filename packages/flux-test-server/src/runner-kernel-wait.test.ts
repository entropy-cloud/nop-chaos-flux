import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { runSpecs } from './runner.js';

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function writeTempSpec(name: string, code: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-kernel-wait-'));
  tempDirs.push(dir);
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

/** Fake browser recording the newPage args and the installFt expression the runner injects. */
function recordingFakeBrowser(): {
  handle: BrowserHandle;
  newPageArgs: unknown[];
  installFtExpressions: string[];
} {
  const newPageArgs: unknown[] = [];
  const installFtExpressions: string[] = [];
  const handle: BrowserHandle = {
    wsEndpoint: 'ws://mock',
    client: {} as BrowserHandle['client'],
    newPage: async (_url: string, arg?: unknown): Promise<PageHandle> => {
      newPageArgs.push(arg);
      return {
        targetId: `t-${newPageArgs.length}`,
        sessionId: 's-1',
        evaluate: async <T,>(expression: string): Promise<T> => {
          if (expression.includes('installFt')) {
            installFtExpressions.push(expression);
            return { attached: true } as T;
          }
          if (expression.includes('__FLUX_TEST_GATEWAY_PORT__')) return true as T;
          if (expression.includes('startRecording')) return false as T;
          if (expression.includes('stopRecording')) return { stopped: true } as T;
          if (expression.includes('.sessionId')) return '' as T;
          return 'done' as T;
        },
        navigate: async () => {},
        screenshot: async () => Buffer.from('png'),
        setViewport: async () => {},
        mouseDown: async () => {},
        mouseUp: async () => {},
        mouseWheel: async () => {},
        keyPress: async () => {},
        mouseMove: async () => {},
        mouseClick: async () => {},
        enableTouch: async () => {},
        touchStart: async () => {},
        touchMove: async () => {},
        touchEnd: async () => {},
        close: async () => {},
      };
    },
    close: async () => {},
  };
  return { handle, newPageArgs, installFtExpressions };
}

async function runOneSpec(overrides: Record<string, unknown>): Promise<{
  newPageArgs: unknown[];
  installFtExpressions: string[];
}> {
  const spec = writeTempSpec(
    'kernel-wait.flux-spec.ts',
    'export default async () => { /* noop */ }',
  );
  const driver = writeTempSpec('flux-test-driver.stub.js', 'const __flux_test_driver_stub = 1;');
  const fake = recordingFakeBrowser();
  const summary = await runSpecs({
    specPaths: [spec],
    baseUrl: 'http://127.0.0.1:59998',
    runsDir: mkdtempSync(path.join(tmpdir(), 'flux-kernel-wait-run-')),
    driverBundlePath: driver,
    overrides: { browser: fake.handle, skipHttpReady: true },
    ...overrides,
  });
  tempDirs.push(summary.runsDir!);
  expect(summary.results[0]!.status).toBe('passed');
  return { newPageArgs: fake.newPageArgs, installFtExpressions: fake.installFtExpressions };
}

describe('runSpecs debugger-kernel auto-injection + configurable kernel wait', () => {
  it('default: injects __FLUX_DEVTOOLS__ init script and keeps the 15s kernel wait', async () => {
    const { newPageArgs, installFtExpressions } = await runOneSpec({});
    const arg = newPageArgs[0] as { initScripts?: string[] };
    expect(arg.initScripts).toEqual(['window.__FLUX_DEVTOOLS__ = true;']);
    expect(installFtExpressions[0]).toContain('waitForKernelMs: 15000');
  });

  it('waitForKernelMs option reaches the installFt expression verbatim', async () => {
    const { installFtExpressions } = await runOneSpec({ waitForKernelMs: 500 });
    expect(installFtExpressions[0]).toContain('waitForKernelMs: 500');
  });

  it('enableDebuggerKernel:false skips the init script injection', async () => {
    const { newPageArgs, installFtExpressions } = await runOneSpec({
      enableDebuggerKernel: false,
      waitForKernelMs: 500,
    });
    expect((newPageArgs[0] as { initScripts?: string[] }).initScripts).toBeUndefined();
    expect(installFtExpressions[0]).toContain('waitForKernelMs: 500');
  });
});
