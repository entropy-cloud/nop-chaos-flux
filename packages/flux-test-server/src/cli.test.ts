import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { parseArgs, resolveDriverEntryPath, sharedRunOptions } from './cli.js';
import { deriveDevServerPort, resolveWorktreeRoot } from './worktree-port.js';

describe('parseArgs P1 batch-executor flags', () => {
  it('defaults baseUrl to the worktree-derived dev-server port; explicit --base-url wins', () => {
    const derived = parseArgs([]).baseUrl;
    expect(derived).toBe(`http://127.0.0.1:${deriveDevServerPort(resolveWorktreeRoot())}`);
    expect(parseArgs(['--base-url', 'http://127.0.0.1:4175']).baseUrl).toBe('http://127.0.0.1:4175');
  });

  it('parses all 7 new flags with valid values', () => {
    const parsed = parseArgs([
      '--workers',
      '4',
      '--serial',
      '--retries',
      '2',
      '--shard',
      '2/5',
      '--no-reuse-browser',
      '--no-multi-instance',
      '--fail-fast',
    ]);
    expect(parsed.malformed).toBeUndefined();
    expect(parsed.workers).toBe(4);
    expect(parsed.serial).toBe(true);
    expect(parsed.retries).toBe(2);
    expect(parsed.shard).toEqual({ index: 2, total: 5 });
    expect(parsed.reuseBrowser).toBe(false);
    expect(parsed.multiInstance).toBe(false);
    expect(parsed.failFast).toBe(true);
  });

  it('supports --reuse-browser overriding --no-reuse-browser in argument order', () => {
    const parsed = parseArgs(['--no-reuse-browser', '--reuse-browser']);
    expect(parsed.malformed).toBeUndefined();
    expect(parsed.reuseBrowser).toBe(true);
  });

  it('parses --wait-for-kernel-ms and --no-debugger-kernel with valid values', () => {
    const parsed = parseArgs(['--wait-for-kernel-ms', '500', '--no-debugger-kernel']);
    expect(parsed.malformed).toBeUndefined();
    expect(parsed.waitForKernelMs).toBe(500);
    expect(parsed.noDebuggerKernel).toBe(true);
  });

  it('marks malformed=true for invalid --wait-for-kernel-ms values', () => {
    expect(parseArgs(['--wait-for-kernel-ms', '-1']).malformed).toBe(true);
    expect(parseArgs(['--wait-for-kernel-ms', 'abc']).malformed).toBe(true);
    expect(parseArgs(['--wait-for-kernel-ms']).malformed).toBe(true);
    expect(parseArgs(['--wait-for-kernel-ms', '--serial']).malformed).toBe(true);
    expect(parseArgs(['--wait-for-kernel-ms', '0']).malformed).toBeUndefined();
  });

  it('sharedRunOptions threads kernel-wait/kernel-injection flags (default injection on)', () => {
    expect(sharedRunOptions(parseArgs([])).waitForKernelMs).toBeUndefined();
    expect(sharedRunOptions(parseArgs([])).enableDebuggerKernel).toBeUndefined();
    expect(sharedRunOptions(parseArgs(['--wait-for-kernel-ms', '750'])).waitForKernelMs).toBe(750);
    expect(sharedRunOptions(parseArgs(['--no-debugger-kernel'])).enableDebuggerKernel).toBe(false);
  });

  it('marks malformed=true (exit 2) for invalid --workers, --retries, and --shard values', () => {
    expect(parseArgs(['--workers', '0']).malformed).toBe(true);
    expect(parseArgs(['--workers', '-1']).malformed).toBe(true);
    expect(parseArgs(['--workers', '1.5']).malformed).toBe(true);
    expect(parseArgs(['--workers', 'abc']).malformed).toBe(true);
    expect(parseArgs(['--workers']).malformed).toBe(true);
    expect(parseArgs(['--workers', '--serial']).malformed).toBe(true);

    expect(parseArgs(['--retries', '-1']).malformed).toBe(true);
    expect(parseArgs(['--retries', '1.5']).malformed).toBe(true);
    expect(parseArgs(['--retries', 'abc']).malformed).toBe(true);
    expect(parseArgs(['--retries']).malformed).toBe(true);
    expect(parseArgs(['--retries', '0']).malformed).toBeUndefined();
    expect(parseArgs(['--retries', '0']).retries).toBe(0);

    expect(parseArgs(['--shard', '0/2']).malformed).toBe(true);
    expect(parseArgs(['--shard', '3/2']).malformed).toBe(true);
    expect(parseArgs(['--shard', '1/0']).malformed).toBe(true);
    expect(parseArgs(['--shard', 'bad']).malformed).toBe(true);
    expect(parseArgs(['--shard']).malformed).toBe(true);
  });
});

describe('parseArgs P3 daemon subcommands & --no-reuse-browser bypass', () => {
  it('parses daemon status and daemon stop subcommands', () => {
    const status = parseArgs(['daemon', 'status']);
    expect(status.malformed).toBeUndefined();
    expect(status.daemonCommand).toBe('status');

    const stop = parseArgs(['daemon', 'stop']);
    expect(stop.malformed).toBeUndefined();
    expect(stop.daemonCommand).toBe('stop');

    const bad = parseArgs(['daemon', 'unknown']);
    expect(bad.malformed).toBe(true);
  });

  it('parses internal --daemon-serve flag', () => {
    const serve = parseArgs(['--daemon-serve', '--daemon-instance-key', 'abc123']);
    expect(serve.malformed).toBeUndefined();
    expect(serve.daemonServe).toBe(true);
    expect(serve.daemonInstanceKey).toBe('abc123');
  });

  it('⑦ --no-reuse-browser resolves reuseBrowser=false (zero-daemon bypass)', () => {
    const parsed = parseArgs(['--spec', 'foo.flux-spec.ts', '--no-reuse-browser']);
    expect(parsed.reuseBrowser).toBe(false);
  });
});

describe('sharedRunOptions FTS_EXPORT_SCREENSHOTS flag chain (M2-WI5)', () => {
  it('sets exportScreenshots=true only when FTS_EXPORT_SCREENSHOTS==="1"', () => {
    const prev = process.env.FTS_EXPORT_SCREENSHOTS;
    try {
      delete process.env.FTS_EXPORT_SCREENSHOTS;
      expect(sharedRunOptions(parseArgs([])).exportScreenshots).toBeUndefined();

      process.env.FTS_EXPORT_SCREENSHOTS = '0';
      expect(sharedRunOptions(parseArgs([])).exportScreenshots).toBeUndefined();

      process.env.FTS_EXPORT_SCREENSHOTS = '1';
      expect(sharedRunOptions(parseArgs([])).exportScreenshots).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.FTS_EXPORT_SCREENSHOTS;
      else process.env.FTS_EXPORT_SCREENSHOTS = prev;
    }
  });
});

describe('parseArgs --visual three-state flags', () => {
  it('defaults to no visual config (mode none)', () => {
    const parsed = parseArgs([]);
    expect(parsed.visual).toBeUndefined();
    expect(parsed.visualThreshold).toBeUndefined();
    expect(parsed.visualBaselineDir).toBeUndefined();
  });

  it('parses --visual none|write|compare', () => {
    expect(parseArgs(['--visual', 'none']).visual).toBe('none');
    expect(parseArgs(['--visual', 'write']).visual).toBe('write');
    expect(parseArgs(['--visual', 'compare']).visual).toBe('compare');
  });

  it('rejects invalid --visual values as malformed', () => {
    expect(parseArgs(['--visual', 'record']).malformed).toBe(true);
    expect(parseArgs(['--visual']).malformed).toBe(true);
  });

  it('parses --visual-threshold and rejects invalid values', () => {
    expect(parseArgs(['--visual-threshold', '0.3']).visualThreshold).toBe(0.3);
    expect(parseArgs(['--visual-threshold', '0']).visualThreshold).toBe(0);
    expect(parseArgs(['--visual-threshold', '-1']).malformed).toBe(true);
    expect(parseArgs(['--visual-threshold', 'abc']).malformed).toBe(true);
    expect(parseArgs(['--visual-threshold']).malformed).toBe(true);
  });

  it('parses --visual-baseline-dir', () => {
    expect(parseArgs(['--visual-baseline-dir', '/tmp/bases']).visualBaselineDir).toBe('/tmp/bases');
  });
});

describe('sharedRunOptions visual flag chain (FTS_VISUAL env + flags)', () => {
  function withEnv(env: Record<string, string | undefined>, fn: () => void): void {
    const keys = ['FTS_VISUAL', 'FTS_VISUAL_THRESHOLD', 'FTS_VISUAL_BASELINE_DIR'];
    const prev = keys.map((k) => process.env[k]);
    try {
      for (const k of keys) delete process.env[k];
      for (const [k, v] of Object.entries(env)) process.env[k] = v;
      fn();
    } finally {
      keys.forEach((k, i) => {
        if (prev[i] === undefined) delete process.env[k];
        else process.env[k] = prev[i]!;
      });
    }
  }

  it('default mode none emits no visual key', () => {
    withEnv({}, () => {
      expect(sharedRunOptions(parseArgs([])).visual).toBeUndefined();
    });
  });

  it('FTS_VISUAL env mirrors the --visual flag chain', () => {
    withEnv({ FTS_VISUAL: 'compare', FTS_VISUAL_THRESHOLD: '0.2', FTS_VISUAL_BASELINE_DIR: '/tmp/vb' }, () => {
      expect(sharedRunOptions(parseArgs([])).visual).toMatchObject({
        mode: 'compare',
        threshold: 0.2,
        baselineDir: expect.stringContaining('/tmp/vb'),
      });
    });
  });

  it('--visual flag wins over FTS_VISUAL env', () => {
    withEnv({ FTS_VISUAL: 'write' }, () => {
      expect(sharedRunOptions(parseArgs(['--visual', 'compare'])).visual).toMatchObject({ mode: 'compare' });
      expect(sharedRunOptions(parseArgs(['--visual', 'none'])).visual).toBeUndefined();
    });
  });

  it('invalid FTS_VISUAL env falls back to none', () => {
    withEnv({ FTS_VISUAL: 'sideways' }, () => {
      expect(sharedRunOptions(parseArgs([])).visual).toBeUndefined();
    });
  });
});

describe('driver entry resolution (--driver-entry / FLUX_TEST_DRIVER_ENTRY)', () => {
  it('parses --driver-entry and rejects a missing value', () => {
    const parsed = parseArgs(['--driver-entry', '/opt/flux/driver/src/index.ts']);
    expect(parsed.malformed).toBeUndefined();
    expect(parsed.driverEntry).toBe('/opt/flux/driver/src/index.ts');
    expect(parseArgs(['--driver-entry']).malformed).toBe(true);
    expect(parseArgs(['--driver-entry', '--serial']).malformed).toBe(true);
  });

  it('--driver-entry flows into sharedRunOptions.driverEntryPath (resolved absolute)', () => {
    const opts = sharedRunOptions(parseArgs(['--driver-entry', 'rel/driver/index.ts']));
    expect(opts.driverEntryPath).toBe(path.resolve('rel/driver/index.ts'));
  });

  it('FLUX_TEST_DRIVER_ENTRY env is the fallback when the flag is absent', () => {
    const prev = process.env.FLUX_TEST_DRIVER_ENTRY;
    try {
      process.env.FLUX_TEST_DRIVER_ENTRY = '/env-driver/index.ts';
      expect(sharedRunOptions(parseArgs([])).driverEntryPath).toBe('/env-driver/index.ts');
      // explicit flag wins over env
      const opts = sharedRunOptions(parseArgs(['--driver-entry', '/flag-driver/index.ts']));
      expect(opts.driverEntryPath).toBe('/flag-driver/index.ts');
    } finally {
      if (prev === undefined) delete process.env.FLUX_TEST_DRIVER_ENTRY;
      else process.env.FLUX_TEST_DRIVER_ENTRY = prev;
    }
  });

  it('--no-driver disables driver injection regardless of --driver-entry', () => {
    const opts = sharedRunOptions(
      parseArgs(['--no-driver', '--driver-entry', '/x/index.ts']),
    );
    expect(opts.driverEntryPath).toBeUndefined();
  });

  it('without --driver-entry/env, falls back to the upstream dev-repo layout', () => {
    const prev = process.env.FLUX_TEST_DRIVER_ENTRY;
    try {
      delete process.env.FLUX_TEST_DRIVER_ENTRY;
      const resolved = resolveDriverEntryPath();
      expect(resolved).toMatch(/flux-test-driver[\\/]src[\\/]index\.ts$/);
    } finally {
      if (prev !== undefined) process.env.FLUX_TEST_DRIVER_ENTRY = prev;
    }
  });
});

describe('driver bundle (--driver-bundle / FLUX_TEST_DRIVER_BUNDLE)', () => {
  it('parses --driver-bundle and rejects a missing value', () => {
    const parsed = parseArgs(['--driver-bundle', '/pkg/flux-test-driver.iife.js']);
    expect(parsed.malformed).toBeUndefined();
    expect(parsed.driverBundle).toBe('/pkg/flux-test-driver.iife.js');
    expect(parseArgs(['--driver-bundle']).malformed).toBe(true);
    expect(parseArgs(['--driver-bundle', '--serial']).malformed).toBe(true);
  });

  it('--driver-bundle flows into sharedRunOptions.driverBundlePath (resolved absolute)', () => {
    const opts = sharedRunOptions(parseArgs(['--driver-bundle', 'rel/driver.iife.js']));
    expect(opts.driverBundlePath).toBe(path.resolve('rel/driver.iife.js'));
  });

  it('FLUX_TEST_DRIVER_BUNDLE env is the fallback; the flag wins', () => {
    const prev = process.env.FLUX_TEST_DRIVER_BUNDLE;
    try {
      process.env.FLUX_TEST_DRIVER_BUNDLE = '/env/driver.iife.js';
      expect(sharedRunOptions(parseArgs([])).driverBundlePath).toBe('/env/driver.iife.js');
      expect(
        sharedRunOptions(parseArgs(['--driver-bundle', '/flag/driver.iife.js'])).driverBundlePath,
      ).toBe('/flag/driver.iife.js');
    } finally {
      if (prev === undefined) delete process.env.FLUX_TEST_DRIVER_BUNDLE;
      else process.env.FLUX_TEST_DRIVER_BUNDLE = prev;
    }
  });

  it('--no-driver disables driverBundlePath too', () => {
    const opts = sharedRunOptions(parseArgs(['--no-driver', '--driver-bundle', '/x.iife.js']));
    expect(opts.driverBundlePath).toBeUndefined();
  });
});

describe('parseArgs repeatable --spec (multi-spec batch)', () => {
  it('collects repeated --spec values in order', () => {
    const parsed = parseArgs([
      '--spec',
      'a.flux-spec.ts',
      '--spec',
      'b.flux-spec.ts',
      '--spec',
      'c.flux-spec.ts',
    ]);
    expect(parsed.specs).toEqual(['a.flux-spec.ts', 'b.flux-spec.ts', 'c.flux-spec.ts']);
    expect(parsed.malformed).toBeFalsy();
  });

  it('keeps single --spec backward compatible', () => {
    const parsed = parseArgs(['--spec', 'a.flux-spec.ts']);
    expect(parsed.specs).toEqual(['a.flux-spec.ts']);
  });

  it('flags a bare --spec without a value as malformed', () => {
    const parsed = parseArgs(['--spec']);
    expect(parsed.malformed).toBe(true);
  });

  it('deriveRunMode treats multi-spec as spec mode', async () => {
    const { deriveRunMode } = await import('./cli.js');
    expect(deriveRunMode({ specs: ['a.flux-spec.ts', 'b.flux-spec.ts'] })).toBe('spec');
    expect(deriveRunMode({ specs: [], dir: 'tests/e2e/flux' })).toBe('dir');
    expect(deriveRunMode({})).toBe('full');
  });
});
