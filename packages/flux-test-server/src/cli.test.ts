import { describe, expect, it } from 'vitest';
import { parseArgs } from './cli.js';

describe('parseArgs P1 batch-executor flags', () => {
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
