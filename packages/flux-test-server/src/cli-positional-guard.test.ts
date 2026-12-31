import { describe, expect, it, vi, afterEach } from 'vitest';
import { parseArgs, runCli } from './cli.js';

describe('parseArgs rejects unknown positional arguments (P1b footgun: `cli.js <spec>` silently ran the full 259 suite)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('marks malformed and reports guidance when a bare positional like `run` is passed', () => {
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const parsed = parseArgs(['run', '--spec', 'tests/e2e/flux/demo.flux-spec.ts']);
    expect(parsed.malformed).toBe(true);
    const output = stderr.mock.calls.map((line) => String(line)).join('\n');
    expect(output).toContain('run');
    expect(output).toContain('--spec');
  });

  it('marks malformed for a bare spec path and suggests the --spec flag', () => {
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const parsed = parseArgs(['tests/e2e/flux/debugger.flux-spec.ts']);
    expect(parsed.malformed).toBe(true);
    expect(parsed.specs).toHaveLength(0);
    const output = stderr.mock.calls.map((line) => String(line)).join('\n');
    expect(output).toContain('--spec');
  });

  it('still accepts the bare `daemon` subcommand at position 0', () => {
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(parseArgs(['daemon', 'status']).daemonCommand).toBe('status');
    expect(parseArgs(['daemon', 'stop']).daemonCommand).toBe('stop');
    expect(stderr).not.toHaveBeenCalled();
  });
});

describe('runCli --help prints usage and exits 0 without running any spec', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints usage lines and returns 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const exit = await runCli(['--help']);
    expect(exit).toBe(0);
    const output = [...log.mock.calls, ...stdoutWrite.mock.calls].map((line) => String(line)).join('\n');
    expect(output).toContain('--spec');
    expect(output).toContain('--dir');
  });
});
