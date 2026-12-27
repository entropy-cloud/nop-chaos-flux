// FW-11 A/B interleave pure logic (plan 2026-12-27-fw11-bench-toolchain-plan).
// Arm expansion, noise-band judgment, and the guarded source transforms for
// the DEFAULT_BACKEND flip + stage-A replica entry patch. File I/O and git
// restore live in the m5-bench-ab.mjs driver; tests drive these transforms on
// a fixture file for byte-exact round-trip proof.

export function expandArms(arms, probesPerArm) {
  const seq = [];
  for (let k = 1; k <= probesPerArm; k += 1) {
    for (const arm of arms) {
      seq.push({ arm, probeIndex: k });
    }
  }
  return seq;
}

// Descriptive only (never a pass claim): within-noise when the min delta is
// inside band% of the smaller min. Non-finite mins → 'delta' (no judgment).
export function judgeNoise(minA, minB, bandPct) {
  if (!Number.isFinite(minA) || !Number.isFinite(minB)) return 'delta';
  const base = Math.min(minA, minB);
  if (base <= 0) return Math.abs(minA - minB) === 0 ? 'within-noise' : 'delta';
  return Math.abs(minA - minB) <= (base * bandPct) / 100 ? 'within-noise' : 'delta';
}

const BACKEND_LINE = /const DEFAULT_BACKEND: KernelBackendId = '(signal|stage-a)';/;

export function flipDefaultBackendSource(content) {
  const matches = content.match(new RegExp(BACKEND_LINE.source, 'g'));
  if (!matches || matches.length !== 1 || !matches[0].includes("'signal'")) {
    throw new Error(
      `ab driver: DEFAULT_BACKEND flip refused — expected exactly one '${'signal'}' default line, found ${
        matches ? matches.join(' | ') : 'none'
      }; restore the file to git HEAD before running`,
    );
  }
  return content.replace(BACKEND_LINE, "const DEFAULT_BACKEND: KernelBackendId = 'stage-a';");
}

export function restoreDefaultBackendSource(content) {
  const matches = content.match(new RegExp(BACKEND_LINE.source, 'g'));
  if (!matches || matches.length !== 1 || !matches[0].includes("'stage-a'")) {
    throw new Error('ab driver: DEFAULT_BACKEND restore refused — flipped line not found');
  }
  return content.replace(BACKEND_LINE, "const DEFAULT_BACKEND: KernelBackendId = 'signal';");
}

export const ENTRY_PATCH_MARKER = 'fw11-m5-bench-ab-driver-patch';
const ENTRY_PATCH_IMPORT_LINE =
  `// ${ENTRY_PATCH_MARKER} (temporary; applied/reverted by scripts/bench/m5-bench-ab.mjs)\n` +
  "import '../../../packages/flux-runtime/src/state-kernel/__tests__/stage-a-kernel-replica';";

const ENTRY_ANCHOR = "import './styles.css';";

export function applyEntryPatch(content) {
  if (content.includes(ENTRY_PATCH_MARKER)) {
    throw new Error('ab driver: entry patch already applied (leftover from an interrupted run?)');
  }
  const idx = content.indexOf(ENTRY_ANCHOR);
  if (idx === -1) {
    throw new Error('ab driver: entry patch anchor not found (apps/playground/src/main.tsx changed?)');
  }
  const lineEnd = content.indexOf('\n', idx);
  const after = lineEnd === -1 ? content.length : lineEnd + 1;
  return content.slice(0, after) + ENTRY_PATCH_IMPORT_LINE + '\n' + content.slice(after);
}

export function revertEntryPatch(content) {
  if (!content.includes(ENTRY_PATCH_MARKER)) {
    throw new Error('ab driver: entry patch revert refused — patch marker not present');
  }
  const importLine = ENTRY_PATCH_IMPORT_LINE.split('\n')[1];
  const lines = content
    .split('\n')
    .filter((line) => !line.includes(ENTRY_PATCH_MARKER) && line !== importLine);
  return lines.join('\n');
}

// Summary shaping: per bracket, per arm, min/median of a metric plus the
// descriptive noise-band judgment.
export function summarizeArms(perArmMins, noiseBand) {
  const arms = Object.keys(perArmMins);
  const out = {};
  const bracketNames = new Set();
  for (const arm of arms) {
    for (const b of Object.keys(perArmMins[arm])) bracketNames.add(b);
  }
  for (const bracket of [...bracketNames].sort()) {
    const perArm = {};
    for (const arm of arms) {
      const values = perArmMins[arm]?.[bracket] ?? [];
      const finite = values.filter((v) => Number.isFinite(v));
      const sorted = finite.slice().sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const median =
        sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      perArm[arm] = {
        values,
        min: finite.length ? Math.min(...finite) : null,
        median,
      };
    }
    let judgment = null;
    if (arms.length === 2) {
      const a = perArm[arms[0]].min;
      const b = perArm[arms[1]].min;
      judgment = a === null || b === null ? 'insufficient-data' : judgeNoise(a, b, noiseBand);
    }
    out[bracket] = { perArm, judgment };
  }
  return out;
}
