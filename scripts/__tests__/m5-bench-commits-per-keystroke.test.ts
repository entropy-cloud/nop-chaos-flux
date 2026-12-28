import { describe, expect, it } from 'vitest';
import {
  deriveCommitsPerKeystroke,
  minCommitsPerKeystrokeAcrossRuns,
  COMMIT_PER_KEYSTROKE_THRESHOLD,
} from '../bench/lib/m5-bench-commits-per-keystroke.mjs';

describe('deriveCommitsPerKeystroke (FW-7 contract metric)', () => {
  it('derives commits-per-keystroke from a filter-input bracket result', () => {
    const bracket = { label: 'filter-input', steps: 20, commitsDelta: 81 };
    expect(deriveCommitsPerKeystroke(bracket)).toBe(4.05);
  });

  it('rounds to 2 decimals and treats steps<=0 as 0', () => {
    expect(deriveCommitsPerKeystroke({ label: 'filter-input', steps: 20, commitsDelta: 39 })).toBe(1.95);
    expect(deriveCommitsPerKeystroke({ label: 'filter-input', steps: 20, commitsDelta: 40 })).toBe(2);
    expect(deriveCommitsPerKeystroke({ label: 'filter-input', steps: 0, commitsDelta: 10 })).toBe(0);
  });

  it('requires the filter-input bracket label', () => {
    expect(() => deriveCommitsPerKeystroke({ label: 'scope-write', steps: 10, commitsDelta: 30 })).toThrow(
      /filter-input/,
    );
  });
});

describe('minCommitsPerKeystrokeAcrossRuns (min-of-3 caliber)', () => {
  it('picks the minimum across contract-window runs and ignores skipped runs', () => {
    const runs = [
      { isContractWindow: true, runPath: 'a.json' },
      { isContractWindow: true, runPath: 'b.json', brackets: [{ label: 'filter-input', steps: 20, commitsDelta: 75 }] },
      { isContractWindow: true, runPath: 'a.json', brackets: [{ label: 'filter-input', steps: 20, commitsDelta: 81 }] },
      { isContractWindow: false, runPath: 'c.json', skipped: true },
    ];
    expect(minCommitsPerKeystrokeAcrossRuns(runs)).toBe(3.75);
  });

  it('returns null when no contract-window run carries a filter-input bracket', () => {
    expect(minCommitsPerKeystrokeAcrossRuns([{ isContractWindow: true, runPath: 'x.json' }])).toBeNull();
    expect(minCommitsPerKeystrokeAcrossRuns([])).toBeNull();
  });
});

describe('contract threshold constant', () => {
  it('pins the signed-off ≤2 threshold', () => {
    expect(COMMIT_PER_KEYSTROKE_THRESHOLD).toBe(2);
  });
});
