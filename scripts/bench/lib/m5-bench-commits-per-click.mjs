// R.2 (plan 2026-12-29-r2-pagination-commit-reduction-plan): pagination-next
// commits-per-click derivation over the M5 bracket results.
//
// Contract caliber (docs/architecture/performance-design-requirements.md
// §M5-prereq metric 6): commits/点击 = commitsDelta / clicks on the
// `pagination-next` bracket (fixed 5-click pagination script), min-of-3,
// contract-window (load <40). This metric counts commit occurrences — the
// P8 time caliber (actualDuration ms) stays a separate, independent metric.
//
// R.4 dated-note (2026-12-29, plan
// docs/plans/2026-12-29-r4-table-row-virtualization-plan.md): the
// `pagination-next-virtualized` bracket (same 5-click script over the
// opt-in virtualized-paginated target surface) is registered as an accepted
// derivation label — same count caliber, reported as a separate column (P8:
// never merged with the non-virtual pager bracket).

export const COMMIT_PER_CLICK_THRESHOLD = 2;

const COMMITS_PER_CLICK_BRACKET_LABELS = new Set(['pagination-next', 'pagination-next-virtualized']);

export function deriveCommitsPerClick(bracket) {
  if (!bracket || !COMMITS_PER_CLICK_BRACKET_LABELS.has(bracket.label)) {
    throw new Error('deriveCommitsPerClick: metric is defined only for the pagination-next bracket');
  }
  const steps = Number(bracket.steps) || 0;
  if (steps <= 0) {
    return 0;
  }
  const value = (Number(bracket.commitsDelta) || 0) / steps;
  return Math.round(value * 100) / 100;
}

export function minCommitsPerClickAcrossRuns(summaries) {
  const values = (summaries || [])
    .filter((entry) => entry && entry.isContractWindow === true && !entry.skipped)
    .map((entry) => (entry.brackets || []).find((b) => b.label === 'pagination-next'))
    .filter(Boolean)
    .map((bracket) => deriveCommitsPerClick(bracket));
  if (values.length === 0) {
    return null;
  }
  return Math.min(...values);
}
