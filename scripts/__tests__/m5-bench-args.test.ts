import { describe, expect, it } from 'vitest';
import { parseProbeArgs, parseBatchArgs, parseAbArgs, checkOverwriteProtection } from '../bench/lib/m5-bench-args.mjs';

function probe(argv: string[]) {
  return parseProbeArgs(['node', 'm5-bench-probe.mjs', ...argv]);
}

function batch(argv: string[]) {
  return parseBatchArgs(['node', 'm5-bench-batch.mjs', ...argv]);
}

describe('m5-bench probe args', () => {
  it('rejects missing --out with an explicit error', () => {
    const r = probe(['--label', 'x']);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e: string) => e.includes('--out'))).toBe(true);
  });

  it('accepts --out with defaults port=4175 maxLoad=40', () => {
    const r = probe(['--out', '_tmp/run.json']);
    expect(r.ok).toBe(true);
    expect(r.values.out).toBe('_tmp/run.json');
    expect(r.values.port).toBe(4175);
    expect(r.values.maxLoad).toBe(40);
  });

  it('parses --port --label --max-load --force', () => {
    const r = probe(['--out', 'a.json', '--port', '4353', '--label', 'fw11', '--max-load', '25', '--force']);
    expect(r.values.port).toBe(4353);
    expect(r.values.label).toBe('fw11');
    expect(r.values.maxLoad).toBe(25);
    expect(r.values.force).toBe(true);
  });

  it('rejects non-numeric --port / --max-load', () => {
    expect(probe(['--out', 'a.json', '--port', 'abc']).ok).toBe(false);
    expect(probe(['--out', 'a.json', '--max-load', 'x']).ok).toBe(false);
  });
});

describe('m5-bench overwrite protection', () => {
  const exists = (p: string) => p === 'exists.json';

  it('refuses an existing output file without --force', () => {
    const r = checkOverwriteProtection(['exists.json'], false, exists);
    expect(r.ok).toBe(false);
    expect(r.conflicts).toContain('exists.json');
  });

  it('allows a non-existing file and honors --force', () => {
    expect(checkOverwriteProtection(['fresh.json'], false, exists).ok).toBe(true);
    expect(checkOverwriteProtection(['exists.json'], true, exists).ok).toBe(true);
  });
});

describe('m5-bench batch args', () => {
  it('requires --out-prefix', () => {
    const r = batch([]);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e: string) => e.includes('--out-prefix'))).toBe(true);
  });

  it('defaults runs=3 quietLoad=25 cooldownMs=20000 maxLoad=40', () => {
    const r = batch(['--out-prefix', '_tmp/fw11-run']);
    expect(r.ok).toBe(true);
    expect(r.values.runs).toBe(3);
    expect(r.values.quietLoad).toBe(25);
    expect(r.values.quietWait).toBe(true);
    expect(r.values.cooldownMs).toBe(20000);
    expect(r.values.maxLoad).toBe(40);
  });

  it('rejects --quiet-load together with --no-quiet-wait', () => {
    const r = batch(['--out-prefix', 'p', '--quiet-load', '20', '--no-quiet-wait']);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e: string) => e.includes('--no-quiet-wait'))).toBe(true);
  });

  it('accepts --no-quiet-wait alone', () => {
    const r = batch(['--out-prefix', 'p', '--no-quiet-wait']);
    expect(r.ok).toBe(true);
    expect(r.values.quietWait).toBe(false);
  });

  it('expands per-run output paths for overwrite protection', () => {
    const r = batch(['--out-prefix', '_tmp/p', '--runs', '2']);
    expect(r.values.runPaths).toEqual(['_tmp/p-run1.json', '_tmp/p-run2.json']);
    expect(r.values.summaryPath).toBe('_tmp/p-summary.json');
  });
});

describe('m5-bench ab args', () => {
  it('requires --out', () => {
    expect(parseAbArgs(['node', 'ab', '--probes-per-arm', '1']).ok).toBe(false);
  });

  it('defaults arms=stage-a,signal probesPerArm=3 minGapMs=6000 noiseBand=15', () => {
    const r = parseAbArgs(['node', 'ab', '--out', '_tmp/fw11-ab']);
    expect(r.ok).toBe(true);
    expect(r.values.arms).toEqual(['stage-a', 'signal']);
    expect(r.values.probesPerArm).toBe(3);
    expect(r.values.minGapMs).toBe(6000);
    expect(r.values.noiseBand).toBe(15);
  });

  it('parses explicit --arms and rejects unknown arm names', () => {
    expect(parseAbArgs(['node', 'ab', '--out', 'o', '--arms', 'signal,stage-a']).values.arms).toEqual([
      'signal',
      'stage-a',
    ]);
    expect(parseAbArgs(['node', 'ab', '--out', 'o', '--arms', 'stage-b']).ok).toBe(false);
  });
});
