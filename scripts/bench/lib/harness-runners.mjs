import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseFluxReport, parseCypressReport, parsePlaywrightReport } from './harness-core.mjs';

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
];

function isPortListening(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.setTimeout(1000, () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function httpGetOk(url, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve((res.statusCode ?? 500) < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForHttpReady(url, label, timeoutMs = 120_000, childRef = null) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childRef && childRef.exitCode !== null) {
      throw new Error(`${label} exited prematurely with code ${childRef.exitCode}`);
    }
    if (await httpGetOk(url)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${label} at ${url} after ${timeoutMs}ms`);
}

function killProcessGroup(child) {
  if (!child || child.exitCode !== null || !child.pid) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    child.once('exit', finish);
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        finish();
        return;
      }
    }
    setTimeout(() => {
      if (!settled) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
        finish();
      }
    }, 3000);
  });
}

function execVersionSafe(executablePath, args = ['--version']) {
  try {
    return execFileSync(executablePath, args, { encoding: 'utf8', timeout: 10_000 }).trim();
  } catch (err) {
    return `unknown (${err instanceof Error ? err.message : String(err)})`;
  }
}

function discoverFluxBrowser() {
  const candidates = [...(process.env.CHROME_PATH ? [process.env.CHROME_PATH] : []), ...CHROME_CANDIDATES];
  const executablePath = candidates.find((p) => existsSync(p)) ?? null;
  if (!executablePath) {
    return { executablePath: null, version: 'not-found', channel: 'system-chrome' };
  }
  return {
    executablePath,
    version: execVersionSafe(executablePath, ['--version']),
    channel: 'system-chrome',
  };
}

function discoverPlaywrightBrowser(playwrightWorktree) {
  const pwPkgPath = path.join(playwrightWorktree, 'node_modules', '@playwright', 'test', 'package.json');
  const pwCliPath = path.join(playwrightWorktree, 'node_modules', '@playwright', 'test', 'cli.js');
  if (!existsSync(pwPkgPath) || !existsSync(pwCliPath)) {
    throw new Error(
      `Playwright dependencies missing in worktree "${playwrightWorktree}". Run "pnpm install" inside that worktree first.`,
    );
  }
  const pwPkg = JSON.parse(readFileSync(pwPkgPath, 'utf8'));
  let bundledExecutablePath = null;
  try {
    bundledExecutablePath = execFileSync(
      process.execPath,
      ['-e', "import('@playwright/test').then((m) => process.stdout.write(m.chromium.executablePath()))"],
      { cwd: playwrightWorktree, encoding: 'utf8', timeout: 15_000 },
    ).trim();
  } catch {
    bundledExecutablePath = null;
  }

  if (bundledExecutablePath && existsSync(bundledExecutablePath)) {
    return {
      playwrightVersion: pwPkg.version ?? 'unknown',
      executablePath: bundledExecutablePath,
      version: execVersionSafe(bundledExecutablePath, ['--version']),
      channel: process.platform === 'win32' ? 'chrome' : 'bundled-chromium',
      useChannelOverride: false,
    };
  }

  const systemChrome = discoverFluxBrowser();
  if (systemChrome.executablePath) {
    return {
      playwrightVersion: pwPkg.version ?? 'unknown',
      executablePath: systemChrome.executablePath,
      version: systemChrome.version,
      channel: 'chrome',
      useChannelOverride: true,
      bundledMissingPath: bundledExecutablePath,
    };
  }

  throw new Error(
    `Neither Playwright bundled Chromium (${bundledExecutablePath ?? 'unknown'}) nor system Chrome is installed. Run "npx playwright install chromium" inside "${playwrightWorktree}".`,
  );
}

function discoverCypressHarness(cypressHarnessDir) {
  const pkgPath = path.join(cypressHarnessDir, 'package.json');
  const binPath = path.join(cypressHarnessDir, 'node_modules', '.bin', 'cypress');
  const cypressPkgPath = path.join(cypressHarnessDir, 'node_modules', 'cypress', 'package.json');
  if (!existsSync(pkgPath) || !existsSync(binPath) || !existsSync(cypressPkgPath)) {
    throw new Error(
      `Cypress harness not ready at "${cypressHarnessDir}" (needs package.json + node_modules/.bin/cypress). Run "npm install" inside that directory first.`,
    );
  }
  const cypressPkg = JSON.parse(readFileSync(cypressPkgPath, 'utf8'));
  const harnessPkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const pinned = harnessPkg.devDependencies?.cypress ?? null;
  return {
    version: cypressPkg.version ?? 'unknown',
    pinned,
    binPath,
    versionMismatch: Boolean(pinned && cypressPkg.version && cypressPkg.version !== pinned),
  };
}

export function collectEnvMetaBase({
  fluxRoot,
  devServerRoot = fluxRoot,
  playwrightWorktree,
  cypressHarness = null,
  engines,
}) {
  const browsers = {};
  const concurrency = {};
  const fairnessNotes = [
    `All engines target the same Vite playground dev server (strict validation flags enabled) started with cwd=${devServerRoot}.`,
    'Playwright config uses screenshot="only-on-failure"; flux-test-server CLI receives --screenshot viewport (which captures on spec failure only, equivalent to only-on-failure).',
    'Playwright runs with --retries=0 and its frozen config workers=2; flux-test-server runs single-spec serial per invocation (workers=1).',
  ];
  if (devServerRoot !== fluxRoot) {
    fairnessNotes.push(
      `devServerRoot (${devServerRoot}) overrides fluxRoot (${fluxRoot}); flux specs & dist/cli.js still execute from fluxRoot while Vite serves from devServerRoot.`,
    );
  }

  if (engines.includes('flux')) {
    browsers.flux = discoverFluxBrowser();
    concurrency.flux = 1;
  }
  if (engines.includes('playwright')) {
    browsers.playwright = discoverPlaywrightBrowser(playwrightWorktree);
    concurrency.playwright = 2;
    if (browsers.playwright.useChannelOverride) {
      fairnessNotes.push(
        `Playwright bundled Chromium absent on disk (${browsers.playwright.bundledMissingPath ?? 'ms-playwright cache'}); using system Chrome (channel="chrome", ${browsers.playwright.version}) via temp wrapper config without modifying pw-baseline worktree, matching B1 report channel methodology.`,
      );
    } else if (engines.includes('flux') && browsers.flux?.executablePath !== browsers.playwright?.executablePath) {
      fairnessNotes.push(
        `Browser binary difference on ${process.platform}: flux uses system Chrome (${browsers.flux?.version}) while Playwright uses bundled Chromium (${browsers.playwright?.version}) per 72f5bb025:playwright.config.ts.`,
      );
    }
  }

  if (engines.includes('cypress')) {
    if (!cypressHarness) {
      throw new Error('--engine cypress/all requires --cypress-harness (off-repo Cypress harness directory)');
    }
    const cypress = discoverCypressHarness(cypressHarness);
    browsers.cypress = {
      version: cypress.version,
      pinned: cypress.pinned,
      versionMismatch: cypress.versionMismatch,
      channel: 'system-chrome',
      bootModel: 'per-spec-file',
    };
    concurrency.cypress = 1;
    fairnessNotes.push(
      `Cypress boots its runner per spec file invocation (in-process model): each scenario run pays a fresh Cypress+browser boot that is NOT shared with the flux/pw single long-lived dev-server boot protocol; Cypress wallMs therefore includes per-run boot cost by design of its process model.`,
    );
    if (cypress.versionMismatch) {
      fairnessNotes.push(
        `Cypress installed version ${cypress.version} differs from the package.json pinned ${cypress.pinned}.`,
      );
    }
  }

  return {
    machine: `${os.cpus()[0]?.model ?? 'unknown'} (${os.cpus().length} cores)`,
    os: `${os.platform()} ${os.release()} ${os.arch()}`,
    nodeVersion: process.version,
    fluxRoot,
    browsers,
    concurrency,
    fairnessNotes,
  };
}

export async function startSharedDevServers({ fluxRoot, devServerRoot = fluxRoot, playwrightWorktree, port, xlangPort, needXlang }) {
  const portBusy = await isPortListening(port);
  if (portBusy) {
    throw new Error(
      `Port ${port} is already occupied. Stop the conflicting server or pass --port <freePort> so dev server is guaranteed to launch from ${devServerRoot}.`,
    );
  }

  const spawned = [];
  const stopAll = async () => {
    for (const child of spawned.reverse()) {
      await killProcessGroup(child);
    }
  };

  try {
    if (needXlang) {
      const xlangBusy = await isPortListening(xlangPort);
      if (!xlangBusy) {
        const candidates = [
          path.join(devServerRoot, 'tests', 'e2e', 'xlang-debug-mock-server.mjs'),
          path.join(fluxRoot, 'tests', 'e2e', 'xlang-debug-mock-server.mjs'),
          path.join(playwrightWorktree, 'tests', 'e2e', 'xlang-debug-mock-server.mjs'),
        ];
        const xlangScript = candidates.find((p) => existsSync(p));
        if (!xlangScript) {
          throw new Error(`xlang-debug-mock-server.mjs not found in ${candidates.join(' or ')}`);
        }
        const xlangChild = spawn(process.execPath, [xlangScript], {
          cwd: devServerRoot,
          env: { ...process.env, XLANG_E2E_MOCK_PORT: String(xlangPort) },
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: true,
        });
        spawned.push(xlangChild);
        await waitForHttpReady(`http://127.0.0.1:${xlangPort}/__health`, 'xlang-debug-mock-server', 30_000, xlangChild);
      }
    }

    const viteEnv = {
      ...process.env,
      __FLUX_STRICT_VALIDATION__: 'true',
      __FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__: 'true',
      PLAYWRIGHT: 'true',
    };
    const viteChild = spawn(
      'pnpm',
      ['--filter', '@nop-chaos/flux-playground', 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
      {
        cwd: devServerRoot,
        env: viteEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      },
    );
    spawned.push(viteChild);
    await waitForHttpReady(`http://127.0.0.1:${port}/`, `flux-playground dev server (cwd=${devServerRoot})`, 120_000, viteChild);

    return { stopAll };
  } catch (err) {
    await stopAll();
    throw err;
  }
}

function spawnCapture(command, args, options) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdoutChunks = [];
    const stderrChunks = [];
    child.stdout.on('data', (chunk) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk) => stderrChunks.push(chunk));
    child.on('error', (err) => {
      resolve({
        exitCode: 1,
        wallMs: performance.now() - t0,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: `${Buffer.concat(stderrChunks).toString('utf8')}\n${err.message}`,
      });
    });
    child.on('close', (code) => {
      resolve({
        exitCode: code ?? 1,
        wallMs: performance.now() - t0,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
      });
    });
  });
}

export async function runFluxEngine({ fluxRoot, specRelPath, port, outDir, label }) {
  const cliPath = path.join(fluxRoot, 'packages', 'flux-test-server', 'dist', 'cli.js');
  if (!existsSync(cliPath)) {
    throw new Error(
      `flux-test-server dist/cli.js not found at "${cliPath}". Build @nop-chaos/flux-test-server inside --flux-root first.`,
    );
  }
  const specAbsPath = path.join(fluxRoot, specRelPath);
  const rawDir = path.join(outDir, 'raw');
  const runsDir = path.join(outDir, 'flux-runs');
  mkdirSync(rawDir, { recursive: true });
  mkdirSync(runsDir, { recursive: true });

  const reportPath = path.join(rawDir, `${label}.json`);
  const baseUrl = `http://127.0.0.1:${port}`;
  const res = await spawnCapture(
    process.execPath,
    [
      cliPath,
      '--spec',
      specAbsPath,
      '--base-url',
      baseUrl,
      '--screenshot',
      'viewport',
      '--runs-dir',
      runsDir,
      '--reporter',
      `json=${reportPath}`,
    ],
    { cwd: fluxRoot, env: process.env },
  );

  if (res.stderr.trim()) {
    writeFileSync(path.join(rawDir, `${label}.stderr.log`), res.stderr, 'utf8');
  }

  let reportJson = null;
  if (existsSync(reportPath)) {
    try {
      reportJson = JSON.parse(readFileSync(reportPath, 'utf8'));
    } catch {
      reportJson = null;
    }
  }
  return {
    wallMs: res.wallMs,
    parsed: parseFluxReport(reportJson, res.exitCode),
  };
}

function ensureChannelWrapperConfig(playwrightWorktree, outDir) {
  const wrapperPath = path.join(outDir, 'pw-channel-chrome.config.ts');
  const baseConfigAbs = path.join(playwrightWorktree, 'playwright.config.ts');
  const testDirAbs = path.join(playwrightWorktree, 'tests', 'e2e');
  const outputDirAbs = path.join(outDir, 'pw-test-results');
  const content = [
    `import base from ${JSON.stringify(baseConfigAbs)};`,
    'export default {',
    '  ...base,',
    `  testDir: ${JSON.stringify(testDirAbs)},`,
    `  outputDir: ${JSON.stringify(outputDirAbs)},`,
    '  projects: (base.projects ?? []).map((p) => ({',
    '    ...p,',
    '    use: { ...(p.use ?? {}), channel: "chrome" },',
    '  })),',
    '};',
    '',
  ].join('\n');
  writeFileSync(wrapperPath, content, 'utf8');
  return wrapperPath;
}

export async function runPlaywrightEngine({ playwrightWorktree, specRelPath, port, outDir, label, useChannelOverride = false }) {
  const pwCliPath = path.join(playwrightWorktree, 'node_modules', '@playwright', 'test', 'cli.js');
  if (!existsSync(pwCliPath)) {
    throw new Error(
      `Playwright CLI missing at "${pwCliPath}". Run "pnpm install" inside "${playwrightWorktree}" first.`,
    );
  }
  const rawDir = path.join(outDir, 'raw');
  mkdirSync(rawDir, { recursive: true });
  const reportPath = path.join(rawDir, `${label}.json`);

  const env = { ...process.env, PLAYWRIGHT_PORT: String(port) };
  delete env.CI;

  const cliArgs = [pwCliPath, 'test', specRelPath, '--retries=0', '--reporter=json'];
  if (useChannelOverride) {
    const wrapperConfig = ensureChannelWrapperConfig(playwrightWorktree, outDir);
    cliArgs.push('--config', wrapperConfig);
  }

  const res = await spawnCapture(process.execPath, cliArgs, { cwd: playwrightWorktree, env });

  writeFileSync(reportPath, res.stdout, 'utf8');
  if (res.stderr.trim()) {
    writeFileSync(path.join(rawDir, `${label}.stderr.log`), res.stderr, 'utf8');
  }

  let reportJson = null;
  const trimmed = res.stdout.trim();
  if (trimmed) {
    try {
      const jsonStart = trimmed.indexOf('{');
      reportJson = JSON.parse(jsonStart >= 0 ? trimmed.slice(jsonStart) : trimmed);
    } catch {
      reportJson = null;
    }
  }

  return {
    wallMs: res.wallMs,
    parsed: parsePlaywrightReport(reportJson, res.exitCode),
  };
}

export async function runCypressEngine({ cypressHarness, specRelPath, port, outDir, label, browser = 'chrome' }) {
  const binPath = path.join(cypressHarness, 'node_modules', '.bin', 'cypress');
  if (!existsSync(binPath)) {
    throw new Error(
      `Cypress CLI missing at "${binPath}". Run "npm install" inside "${cypressHarness}" first.`,
    );
  }
  const specAbsPath = path.join(cypressHarness, specRelPath);
  if (!existsSync(specAbsPath)) {
    throw new Error(`Cypress spec not found at "${specAbsPath}".`);
  }
  const rawDir = path.join(outDir, 'raw');
  mkdirSync(rawDir, { recursive: true });
  const reportPath = path.join(rawDir, `${label}.json`);

  const env = {
    ...process.env,
    CYPRESS_baseUrl: `http://127.0.0.1:${port}`,
  };

  const res = await spawnCapture(
    binPath,
    [
      'run',
      '--spec',
      specAbsPath,
      '--browser',
      browser,
      '--reporter',
      'json',
      '--quiet',
    ],
    { cwd: cypressHarness, env },
  );

  writeFileSync(reportPath, res.stdout, 'utf8');
  if (res.stderr.trim()) {
    writeFileSync(path.join(rawDir, `${label}.stderr.log`), res.stderr, 'utf8');
  }

  // Cypress "json" reporter prints the JSON document to stdout; extract the
  // first balanced JSON object tolerating any leading banner text.
  let reportJson = null;
  const trimmed = res.stdout.trim();
  const start = trimmed.indexOf('{');
  if (start >= 0) {
    const candidate = trimmed.slice(start);
    try {
      reportJson = JSON.parse(candidate);
    } catch {
      // try progressively shorter prefixes ending at each '}' boundary
      for (let end = candidate.lastIndexOf('}'); end > 0; end = candidate.lastIndexOf('}', end - 1)) {
        try {
          reportJson = JSON.parse(candidate.slice(0, end + 1));
          break;
        } catch {
          // keep scanning
        }
      }
    }
  }

  return {
    wallMs: res.wallMs,
    parsed: parseCypressReport(reportJson, res.exitCode),
  };
}
