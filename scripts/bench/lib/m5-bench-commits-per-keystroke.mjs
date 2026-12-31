// FW-7 (plan 2026-12-28-fw7-input-commit-reduction-plan): filter-input
// commits-per-keystroke derivation over the M5 bracket results.
//
// Contract caliber (docs/architecture/performance-design-requirements.md
// §M5-prereq metric 4): commits/击键 = commitsDelta / steps on the
// `filter-input` bracket (fixed 20-step filter script), min-of-3,
// contract-window (load <40). This metric counts commit occurrences — the
// P8 time caliber (actualDuration ms) stays a separate, independent metric.

export const COMMIT_PER_KEYSTROKE_THRESHOLD = 2;

export function deriveCommitsPerKeystroke(bracket) {
  if (!bracket || bracket.label !== 'filter-input') {
    throw new Error('deriveCommitsPerKeystroke: metric is defined only for the filter-input bracket');
  }
  const steps = Number(bracket.steps) || 0;
  if (steps <= 0) {
    return 0;
  }
  const value = (Number(bracket.commitsDelta) || 0) / steps;
  return Math.round(value * 100) / 100;
}

export function minCommitsPerKeystrokeAcrossRuns(summaries) {
  const values = (summaries || [])
    .filter((entry) => entry && entry.isContractWindow === true && !entry.skipped)
    .map((entry) => (entry.brackets || []).find((b) => b.label === 'filter-input'))
    .filter(Boolean)
    .map((bracket) => deriveCommitsPerKeystroke(bracket));
  if (values.length === 0) {
    return null;
  }
  return Math.min(...values);
}
