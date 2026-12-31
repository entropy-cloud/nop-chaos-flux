import { describe, expect, it } from 'vitest';
import {
  deriveCommitsPerClick,
  minCommitsPerClickAcrossRuns,
  COMMIT_PER_CLICK_THRESHOLD,
} from '../bench/lib/m5-bench-commits-per-click.mjs';

describe('deriveCommitsPerClick (R.2 contract metric 6)', () => {
  it('derives commits-per-click from a pagination-next bracket result', () => {
    const bracket = { label: 'pagination-next', steps: 5, commitsDelta: 20 };
    expect(deriveCommitsPerClick(bracket)).toBe(4);
  });

  it('rounds to 2 decimals and treats steps<=0 as 0', () => {
    expect(deriveCommitsPerClick({ label: 'pagination-next', steps: 5, commitsDelta: 9 })).toBe(1.8);
    expect(deriveCommitsPerClick({ label: 'pagination-next', steps: 5, commitsDelta: 10 })).toBe(2);
    expect(deriveCommitsPerClick({ label: 'pagination-next', steps: 0, commitsDelta: 10 })).toBe(0);
  });

  it('requires the pagination-next bracket label', () => {
    expect(() => deriveCommitsPerClick({ label: 'filter-input', steps: 5, commitsDelta: 10 })).toThrow(
      /pagination-next/,
    );
  });
});

describe('minCommitsPerClickAcrossRuns (min-of-3 caliber)', () => {
  it('picks the minimum across contract-window runs and ignores skipped runs', () => {
    const runs = [
      { isContractWindow: true, runPath: 'a.json' },
      { isContractWindow: true, runPath: 'b.json', brackets: [{ label: 'pagination-next', steps: 5, commitsDelta: 10 }] },
      { isContractWindow: true, runPath: 'a.json', brackets: [{ label: 'pagination-next', steps: 5, commitsDelta: 20 }] },
      { isContractWindow: false, runPath: 'c.json', skipped: true },
    ];
    expect(minCommitsPerClickAcrossRuns(runs)).toBe(2);
  });

  it('returns null when no contract-window run carries a pagination-next bracket', () => {
    expect(minCommitsPerClickAcrossRuns([{ isContractWindow: true, runPath: 'x.json' }])).toBeNull();
    expect(minCommitsPerClickAcrossRuns([])).toBeNull();
  });
});

describe('contract threshold constant', () => {
  it('pins the registered ≤2 threshold', () => {
    expect(COMMIT_PER_CLICK_THRESHOLD).toBe(2);
  });
});
