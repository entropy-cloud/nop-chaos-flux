// React Compiler bail ledger gate (plan 2026-11-22-mmr-m0-react-hotfix Phase 3).
// Scans apps/ packages/ tests/ for live `'use no memo'` directives (comment-aware,
// test files excluded) and compares them against
// scripts/baselines/react-compiler-bail-ledger.json keyed by `<relpath>:<line>`.
// Any unregistered new site fails; any registered entry missing from the live set
// (deleted or line-drifted) fails — drifted lines must be re-registered so the
// ledger stays honest about what is actually opted out of the compiler.
import { readFile } from 'fs/promises';
import path from 'path';
import process from 'process';

import {
  collectSourceFiles,
  getCodeTextForLine,
  getLineNumber,
  isTestFile,
  rootDir,
  scanRootOverride,
  scanRoots,
  toScanRelativePath,
} from './audit/shared.mjs';

const LABEL = 'check:react-compiler-bail-ledger';
const DIRECTIVE_PATTERN = /['"]use no memo['"]/g;
const DIRECTIVE_TEST = /['"]use no memo['"]/;

function resolveBaselinePath() {
  const baselineFlagIndex = process.argv.indexOf('--baseline');
  if (baselineFlagIndex !== -1 && process.argv[baselineFlagIndex + 1]) {
    return path.resolve(process.argv[baselineFlagIndex + 1]);
  }
  return path.join(rootDir, 'scripts', 'baselines', 'react-compiler-bail-ledger.json');
}

function toEntryKey(entry) {
  return `${entry.file}:${entry.line}`;
}

async function collectLiveDirectiveSites() {
  const base = scanRootOverride ?? rootDir;
  const sites = new Map();
  for (const root of scanRoots) {
    const files = await collectSourceFiles(path.join(base, root));
    for (const filePath of files) {
      const relativePath = toScanRelativePath(filePath);
      if (isTestFile(relativePath)) {
        continue;
      }
      const content = await readFile(filePath, 'utf8');
      DIRECTIVE_PATTERN.lastIndex = 0;
      let match;
      while ((match = DIRECTIVE_PATTERN.exec(content)) !== null) {
        const line = getLineNumber(content, match.index);
        const codeText = getCodeTextForLine(content, line);
        if (!DIRECTIVE_TEST.test(codeText)) {
          continue;
        }
        sites.set(`${relativePath}:${line}`, { file: relativePath, line });
      }
    }
  }
  return sites;
}

async function main() {
  const baselinePath = resolveBaselinePath();
  let baseline;
  try {
    baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
  } catch (error) {
    console.error(`[${LABEL}] Cannot read baseline ${baselinePath}:`, error.message);
    process.exit(1);
  }

  const entries = Array.isArray(baseline.entries) ? baseline.entries : [];
  const registered = new Map(entries.map((entry) => [toEntryKey(entry), entry]));
  const live = await collectLiveDirectiveSites();

  const unregistered = [...live.keys()].filter((key) => !registered.has(key)).sort();
  const missing = [...registered.keys()].filter((key) => !live.has(key)).sort();

  if (unregistered.length === 0 && missing.length === 0) {
    console.log(
      `[${LABEL}] React Compiler bail ledger clean: ${live.size} registered site(s), no new or drifted bail.`,
    );
    return;
  }

  console.log(`[${LABEL}] React Compiler bail ledger violations:`);
  for (const key of unregistered) {
    console.log(`  [unregistered-new] ${key}`);
    console.log('    A new \'use no memo\' directive is not in the ledger — register it with reason + registeredBy, or delete the directive.');
  }
  for (const key of missing) {
    const entry = registered.get(key);
    console.log(`  [registered-missing] ${key} (${entry?.reason ?? 'no reason recorded'})`);
    console.log('    The registered bail site is gone or its line drifted — update the ledger entry (line drift requires re-registration).');
  }
  process.exit(1);
}

main().catch((error) => {
  console.error(`[${LABEL}] Error:`, error);
  process.exit(1);
});
