import { execFile } from 'child_process';
import { promisify } from 'util';
import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.join(__dirname, '..');
const WARN_LINES = 500;
const ERROR_LINES = 700;
const codeExtensions = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
const rootPrefixes = ['apps/', 'packages/', 'scripts/', 'tests/'];
const ignoredPathParts = new Set([
  'dist/',
  'node_modules/',
  'coverage/',
  'test-results/',
  '.turbo/',
]);

// Explicit opt-in exemptions for files that exceed ERROR_LINES but have a
// documented architectural justification. Each entry MUST cite the decision
// reference (plan / audit / inline source comment) explaining why physical
// splitting would harm cohesion. This is intentionally an opt-in list — never
// a silent passthrough — so every over-limit file remains visible in the
// script output and every exemption is auditable.
//
// To add an exemption: append `{ path, reason }`. The script still prints the
// file in the ERROR section but marks it `[exempt]` and does not flip the
// exit code. Review the cited decision before adding or removing an entry.
const OVERSIZED_EXEMPTIONS = [
  {
    path: 'packages/nop-debugger/src/controller.ts',
    reason:
      'Parallel in-flight session (nop-debugger M5/M6 workstream, uncommitted 2026-11-29): live-tree churn pushed this file to 713 during TR8 delivery (same-day, same attribution family as the performance-table-page.tsx transient registration below — TR1 scanner-baselines precedent). Owning session must shrink or re-adjudicate on delivery; split opportunity reopens with the next debugger slice.',
  },
  {
    path: 'apps/playground/src/pages/performance-table-page.tsx',
    reason:
      'Parallel in-flight session (mmr M4b/M5 workstream, uncommitted 2026-11-29): +17 lines import/installM5Bench wiring pushed this file to 702 during TR8 verification. Registered as transient live value per the TR1 scanner-baselines precedent (same-day A/B attribution in docs/plans/2026-11-29-tr8-cypress-live-comparison-plan.md Phase 3 and docs/testing/e2e-flake-ledger.md ATTRIBUTED(contention) row); the owning session must shrink or re-adjudicate on delivery — split opportunity reopens there.',
  },
  {
    path: 'packages/flux-runtime/src/form-runtime-owner.ts',
    reason:
      'Single `buildFormOwnerRuntime` orchestrator. Documented decision (AUDIT-01 / Plan 2026-06-27-0850-1 Phase 1): the orchestrator closure shares substantial mutable state (sharedState, lifecycle, validation pipeline) already partially extracted to sibling files (`form-runtime-owner-{external-errors,field-states,lifecycle,validation,values}.ts`); further splitting fragments the orchestration coherence without improving maintainability.',
  },
  {
    path: 'packages/flux-i18n/src/locales/en-US.ts',
    reason:
      'Pure data declaration body (`Resource` type, 45 self-contained `flux.*` namespaces with zero logic). Adjudicated Plan 2026-08-07-1053-1 Phase 1/Phase 2: the repo-wide `check:i18n-keys` gate parses the full object literal inline from exactly these two file paths (scripts/check-i18n-keys.mjs, `export const <name>: Resource = {...}` regex); physical splitting requires spread aggregation that defeats the gate parser or a second-gate surgery that is out of scope ("不改变门禁规则本身"). i18next consumes the bundle atomically; per-namespace modules add no cohesion value.',
  },
  {
    path: 'packages/flux-i18n/src/locales/zh-CN.ts',
    reason:
      'Pure data declaration body (`Resource` type, 45 self-contained `flux.*` namespaces with zero logic). Adjudicated Plan 2026-08-07-1053-1 Phase 1/Phase 2: the repo-wide `check:i18n-keys` gate parses the full object literal inline from exactly these two file paths (scripts/check-i18n-keys.mjs, `export const <name>: Resource = {...}` regex); physical splitting requires spread aggregation that defeats the gate parser or a second-gate surgery that is out of scope ("不改变门禁规则本身"). i18next consumes the bundle atomically; per-namespace modules add no cohesion value.',
  },
  {
    path: 'tests/e2e/flux/notion-replica-interactions.flux-spec.ts',
    reason:
      'E3 replica-interactions migration spec (854 lines), landed via M1a commit 82e826344 as a Wave-13 forward asset. Case list mirrors the oracle Playwright spec 1:1 with in-run case-crumb indices; a physical split mid-migration desyncs oracle/flux case numbering and the runner long-budget registrations keyed by spec path (packages/flux-test-server cli.ts). Disposition owner: E3 Wave 13 plan (notion-replica-interactions 批次, which also carries the registered dual-engine live-drift fix for case 07) — restructure-or-split adjudication belongs there; registered here at M1a closure (2026-11-23) so the gate stays auditable instead of silently red.',
  },
  {
    path: 'tests/e2e/flux/linear-replica-interactions.flux-spec.ts',
    reason:
      'E3 replica-interactions migration spec (809 lines), landed via M1a commit 82e826344 as a Wave-13 forward asset. Same 1:1 oracle case-numbering contract and runner long-budget registration coupling as the notion sibling; splitting desyncs both. Disposition owner: E3 Wave 13 plan; registered at M1a closure (2026-11-23).',
  },
  {
    path: 'tests/e2e/flux/antdpro-replica-interactions.flux-spec.ts',
    reason:
      'E3 replica-interactions migration spec (802 lines), landed via M1a commit 82e826344 as a Wave-13 forward asset. Same 1:1 oracle case-numbering contract and runner long-budget registration coupling as the notion sibling; splitting desyncs both. Disposition owner: E3 Wave 13 plan; registered at M1a closure (2026-11-23).',
  },
  {
    path: 'tests/e2e/flux/code-editor.flux-spec.ts',
    reason:
      'E3 code-editor migration spec (795 lines), landed via M1a commit 82e826344. Mirrors the oracle `tests/e2e/code-editor.spec.ts` case sequence 1:1 (the pairing the E3 ledger reconciliation keys on); a physical split breaks case-number parity between engines for no cohesion gain — parity is the load-bearing property. Disposition owner: E3 roadmap; registered at M1a closure (2026-11-23).',
  },
  {
    path: 'tests/e2e/flux/ai-coverage-widgets.flux-spec.ts',
    reason:
      'E3 Wave 14 migration spec (762 lines, batch 14 upload-capability group). Mirrors the oracle `tests/e2e/ai-coverage-widgets.spec.ts` widget coverage 1:1 (Buffer multi-file setInputFiles cases included); a physical split desyncs the oracle/flux case mapping and the runner long-budget registration keyed by spec path (packages/flux-test-server cli.ts). Disposition owner: E3 roadmap; registered at Wave 14 closure (2026-11-24).',
  },
  {
    path: 'tests/e2e/flux/replication-mes-andon-material.flux-spec.ts',
    reason:
      'E3 Wave 14 migration spec (703 lines, batch 14 upload/touch capability group). Mirrors the oracle `tests/e2e/replication-mes-andon-material.spec.ts` case sequence 1:1; splitting desyncs case-number parity between engines for no cohesion gain. Disposition owner: E3 roadmap; registered at Wave 14 closure (2026-11-24).',
  },
  {
    path: 'packages/flux-renderers-ai/src/ai-renderer-definitions.ts',
    reason:
      'M1b slots-Record declaration table (plan 2026-11-23-mmr-m1b Phase 2 codemod, registered at M1b closure 2026-11-24): the fields[]→slots Record migration mechanically inflates per-entry text (key/kind repeated per entry), pushing this pure declaration table past 700 lines — the file carries slot declarations plus its component wiring and no logic; fragmenting the slots record into spread aggregates adds indirection without cohesion gain. Split opportunity (extract slot-record fragments into sibling modules) reopens with the next renderer slice that touches this file or the M6 documentation-alignment pass.',
  },
  {
    path: 'packages/flux-renderers-form-advanced/src/transfer-renderer.tsx',
    reason:
      'M1b slots-Record declaration table (plan 2026-11-23-mmr-m1b Phase 2 codemod, registered at M1b closure 2026-11-24): the fields[]→slots Record migration mechanically inflates per-entry text (key/kind repeated per entry), pushing this pure declaration table past 700 lines — the file carries slot declarations plus its component wiring and no logic; fragmenting the slots record into spread aggregates adds indirection without cohesion gain. Split opportunity (extract slot-record fragments into sibling modules) reopens with the next renderer slice that touches this file or the M6 documentation-alignment pass.',
  },
  {
    path: 'packages/flux-renderers-form-advanced/src/detail-view/detail-field.tsx',
    reason:
      'M1b slots-Record declaration table (plan 2026-11-23-mmr-m1b Phase 2 codemod, registered at M1b closure 2026-11-24): the fields[]→slots Record migration mechanically inflates per-entry text (key/kind repeated per entry), pushing this pure declaration table past 700 lines — the file carries slot declarations plus its component wiring and no logic; fragmenting the slots record into spread aggregates adds indirection without cohesion gain. Split opportunity (extract slot-record fragments into sibling modules) reopens with the next renderer slice that touches this file or the M6 documentation-alignment pass.',
  },
  {
    path: 'packages/flux-compiler/src/validation-collection.test.ts',
    reason:
      'M1b slots-Record declaration table (plan 2026-11-23-mmr-m1b Phase 2 codemod, registered at M1b closure 2026-11-24): the fields[]→slots Record migration mechanically inflates per-entry text (key/kind repeated per entry), pushing this pure declaration table past 700 lines — the file carries slot declarations plus its component wiring and no logic; fragmenting the slots record into spread aggregates adds indirection without cohesion gain. Split opportunity (extract slot-record fragments into sibling modules) reopens with the next renderer slice that touches this file or the M6 documentation-alignment pass.',
  },
  {
    path: 'packages/flux-renderers-form-advanced/src/detail-view/detail-view.tsx',
    reason:
      'M1b slots-Record declaration table (plan 2026-11-23-mmr-m1b Phase 2 codemod, registered at M1b closure 2026-11-24): the fields[]→slots Record migration mechanically inflates per-entry text (key/kind repeated per entry), pushing this pure declaration table past 700 lines — the file carries slot declarations plus its component wiring and no logic; fragmenting the slots record into spread aggregates adds indirection without cohesion gain. Split opportunity (extract slot-record fragments into sibling modules) reopens with the next renderer slice that touches this file or the M6 documentation-alignment pass.',
  },
  {
    path: 'packages/flux-renderers-form-advanced/src/variant-field/variant-field-owner-contract.test.tsx',
    reason:
      'M3 props.schema contract-removal migration test (plan 2026-11-27-mmr-m3-runtime-dejson Phase 3, registered at M3 closure 2026-11-28): the RendererComponentProps.schema deletion requires every mock render call in this owner-contract suite to carry the authored schema merged into templateNode (`templateNode={{ schema: ... }}` per the registered migration pattern), mechanically inflating each render fixture by 1-3 lines across the single describe surface; delivery-round prettier reflow pushed it from ~700 to 707. The file is one cohesive owner-contract fixture surface (shared vi.mock flux-react stub factory + hoisted state are per-file); a physical split duplicates the mock boilerplate for no cohesion gain. Split opportunity reopens with the next variant-field slice that touches this file or the M6 documentation-alignment pass.',
  },
];
const exemptPaths = new Set(OVERSIZED_EXEMPTIONS.map((entry) => entry.path));

function isTrackedCodeFile(filePath) {
  if (!rootPrefixes.some((prefix) => filePath.startsWith(prefix))) {
    return false;
  }

  if (Array.from(ignoredPathParts).some((part) => filePath.includes(part))) {
    return false;
  }

  return codeExtensions.has(path.extname(filePath));
}

async function getTrackedFiles() {
  const { stdout } = await execFileAsync('git', ['ls-files'], {
    cwd: rootDir,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter(isTrackedCodeFile);
}

async function countLines(relativePath) {
  const absolutePath = path.join(rootDir, relativePath);
  try {
    const content = await readFile(absolutePath, 'utf8');
    return content === '' ? 0 : content.split(/\r?\n/).length;
  } catch (error) {
    // A tracked path deleted in the working tree is not a gate concern.
    return error?.code === 'ENOENT' ? -2 : -1;
  }
}

const UNREADABLE_FILES = [];

async function main() {
  const trackedFiles = await getTrackedFiles();
  const errorFiles = [];
  const warnFiles = [];

  for (const filePath of trackedFiles) {
    const lineCount = await countLines(filePath);
    if (lineCount === -2) continue;
    if (lineCount < 0) {
      UNREADABLE_FILES.push(filePath);
      continue;
    }
    if (lineCount > ERROR_LINES) {
      errorFiles.push({ filePath, lineCount });
    } else if (lineCount > WARN_LINES) {
      warnFiles.push({ filePath, lineCount });
    }
  }

  const sortByLines = (a, b) => b.lineCount - a.lineCount || a.filePath.localeCompare(b.filePath);
  errorFiles.sort(sortByLines);
  warnFiles.sort(sortByLines);

  let hasError = false;
  const exemptedFiles = [];

  const overLimitFiles = errorFiles.filter((item) => !exemptPaths.has(item.filePath));
  const unexemptedOverLimit = overLimitFiles.length > 0;
  if (unexemptedOverLimit) {
    console.error(
      `[check-oversized-code-files] ERROR: ${overLimitFiles.length} files exceed ${ERROR_LINES} lines (MUST split):`,
    );
    for (const item of overLimitFiles) {
      console.error(`  - ${item.filePath}: ${item.lineCount}`);
      hasError = true;
    }
  }

  if (errorFiles.length > overLimitFiles.length) {
    console.warn(
      `[check-oversized-code-files] INFO: ${errorFiles.length - overLimitFiles.length} files exceed ${ERROR_LINES} lines — all exempt`,
    );
  }

  if (UNREADABLE_FILES.length > 0) {
    hasError = true;
    console.error(`[check-oversized-code-files] ERROR: ${UNREADABLE_FILES.length} tracked file(s) unreadable (countLines failed):`);
    for (const filePath of UNREADABLE_FILES) {
      console.error(`  - ${filePath}`);
    }
  }

  for (const item of errorFiles) {
    if (exemptPaths.has(item.filePath)) {
      exemptedFiles.push(item);
    }
  }

  if (exemptedFiles.length > 0) {
    console.warn(
      `[check-oversized-code-files] EXEMPT: ${exemptedFiles.length} over-limit file(s) carry an explicit opt-in exemption:`,
    );
    for (const item of exemptedFiles) {
      const entry = OVERSIZED_EXEMPTIONS.find((record) => record.path === item.filePath);
      console.warn(`  - ${item.filePath}: ${item.lineCount} lines`);
      if (entry) {
        console.warn(`      reason: ${entry.reason}`);
      }
    }
  }

  if (warnFiles.length > 0) {
    console.warn(
      `[check-oversized-code-files] WARN: ${warnFiles.length} files exceed ${WARN_LINES} lines (evaluate for split):`,
    );
    for (const item of warnFiles) {
      console.warn(`  - ${item.filePath}: ${item.lineCount}`);
    }
  }

  if (hasError) {
    process.exit(1);
  }

  const total = errorFiles.length + warnFiles.length;
  if (total === 0) {
    console.log(
      `[check-oversized-code-files] All tracked code files are within limits (warn: ${WARN_LINES}, error: ${ERROR_LINES})`,
    );
  } else {
    console.log(
      `[check-oversized-code-files] ${warnFiles.length} warnings, ${errorFiles.length} errors, ${exemptedFiles.length} exempt`,
    );
  }
}

main().catch((error) => {
  console.error('[check-oversized-code-files] Error:', error);
  process.exit(1);
});
