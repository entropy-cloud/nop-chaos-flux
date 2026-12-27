import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandArms, judgeNoise, flipDefaultBackendSource, restoreDefaultBackendSource, applyEntryPatch, revertEntryPatch } from '../bench/lib/m5-bench-ab-core.mjs';

const FIXTURE = readFileSync(join(import.meta.dirname, 'fixtures/m5-bench-kernel-fixture.ts'), 'utf8');

describe('expandArms', () => {
  it('interleaves arms order with per-arm probes', () => {
    const seq = expandArms(['stage-a', 'signal'], 2);
    expect(seq).toEqual([
      { arm: 'stage-a', probeIndex: 1 },
      { arm: 'signal', probeIndex: 1 },
      { arm: 'stage-a', probeIndex: 2 },
      { arm: 'signal', probeIndex: 2 },
    ]);
  });

  it('handles a single arm', () => {
    expect(expandArms(['signal'], 3)).toHaveLength(3);
  });
});

describe('judgeNoise', () => {
  it('judges within-noise when the min delta is inside the band', () => {
    expect(judgeNoise(133.9, 138.0, 15)).toBe('within-noise');
    expect(judgeNoise(100, 110, 15)).toBe('within-noise');
  });

  it('judges delta when the min delta exceeds the band', () => {
    expect(judgeNoise(100, 130, 15)).toBe('delta');
    expect(judgeNoise(4.0, 8.0, 15)).toBe('delta');
  });

  it('treats non-finite mins as delta (no judgment possible)', () => {
    expect(judgeNoise(Number.NaN, 100, 15)).toBe('delta');
    expect(judgeNoise(100, Number.POSITIVE_INFINITY, 15)).toBe('delta');
  });
});

describe('DEFAULT_BACKEND source flip round-trip', () => {
  it('flips signal -> stage-a on the DEFAULT_BACKEND line only', () => {
    const flipped = flipDefaultBackendSource(FIXTURE);
    expect(flipped).toContain("const DEFAULT_BACKEND: KernelBackendId = 'stage-a';");
    // untouched usage elsewhere
    expect(flipped).toContain("options?.backend ?? 'signal'");
    expect(flipped.length).toBe(FIXTURE.replace("'signal';", "'stage-a';").length);
  });

  it('restores byte-exact', () => {
    const flipped = flipDefaultBackendSource(FIXTURE);
    expect(restoreDefaultBackendSource(flipped)).toBe(FIXTURE);
  });

  it('refuses to flip when the source is not in the expected signal state', () => {
    const dirty = FIXTURE.replace("'signal';", "'stage-a';");
    expect(() => flipDefaultBackendSource(dirty)).toThrow();
    expect(() => flipDefaultBackendSource('no marker here')).toThrow();
  });
});

describe('stage-A entry patch round-trip', () => {
  const ENTRY = [
    "import '@nop-chaos/theme-tokens/layers.css';",
    "import { App } from './App';",
    "import './styles.css';",
    '',
  ].join('\n');

  it('inserts the replica registration import after the styles import', () => {
    const patched = applyEntryPatch(ENTRY);
    expect(patched).toContain('stage-a-kernel-replica');
    expect(patched.indexOf('stage-a-kernel-replica')).toBeGreaterThan(patched.indexOf('styles.css'));
  });

  it('reverts byte-exact', () => {
    expect(revertEntryPatch(applyEntryPatch(ENTRY))).toBe(ENTRY);
  });

  it('refuses to apply twice and refuses to revert an unpatched entry', () => {
    const patched = applyEntryPatch(ENTRY);
    expect(() => applyEntryPatch(patched)).toThrow();
    expect(() => revertEntryPatch(ENTRY)).toThrow();
  });
});
