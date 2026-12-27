/* eslint-disable no-undef */
/**
 * Check that every PRINT_* diagnostic code emitted in flux-print-core has a
 * `flux.print.diagnostic.<code>` key in BOTH locale files (zh-CN / en-US), and
 * that no stale locale key survives a removed code.
 *
 * Usage:
 *   node scripts/check-print-diagnostic-locales.mjs
 *
 * `CHECK_PRINT_DIAGNOSTIC_DIRS` overrides the scan dirs (comma-separated
 * `<flux-print-core-src>,<locales-dir>`; used by the gate's own tests).
 */

import { readdir, readFile, stat } from 'fs/promises';
import { extname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = join(__dirname, '..');

const DEFAULT_CORE_SRC_DIR = join(rootDir, 'packages/flux-print-core/src');
const DEFAULT_LOCALES_DIR = join(rootDir, 'packages/flux-i18n/src/locales');
const LOCALE_FILES = ['zh-CN.ts', 'en-US.ts'];

const dirs = process.env.CHECK_PRINT_DIAGNOSTIC_DIRS?.split(',') ?? [
  DEFAULT_CORE_SRC_DIR,
  DEFAULT_LOCALES_DIR,
];
if (dirs.length !== 2) {
  console.error(
    `[check-print-diagnostic-locales] CHECK_PRINT_DIAGNOSTIC_DIRS must list exactly 2 dirs (<flux-print-core-src>,<locales-dir>), got ${dirs.length}.`,
  );
  process.exit(1);
}
const [coreSrcDir, localesDir] = dirs;

async function assertDirExists(dir, label) {
  try {
    const info = await stat(dir);
    if (!info.isDirectory()) throw new Error('not a directory');
  } catch {
    console.error(`[check-print-diagnostic-locales] ${label} dir does not exist: ${dir}`);
    process.exit(1);
  }
}

async function collectSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const filePath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(filePath)));
      continue;
    }
    if (!['.ts', '.tsx'].includes(extname(entry.name))) continue;
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) continue;
    files.push(filePath);
  }
  return files;
}

// Emission shapes in flux-print-core: the validate.ts `push(level, code, ...)`
// helper and the bind/layout `diagnostics.push({ code: 'PRINT_X', ... })`
// object-literal form. Thrown-error message strings (e.g.
// `[flux-print-core] PRINT_VALIDATION_BLOCKED`) are not diagnostic codes and
// never match these patterns.
const EMISSION_PATTERNS = [
  /push\(\s*'(?:error|warning)',\s*'(PRINT_[A-Z_]+)'/g,
  /\bcode:\s*'(PRINT_[A-Z_]+)'/g,
];

async function collectEmittedCodes() {
  const files = await collectSourceFiles(coreSrcDir);
  const codes = new Set();
  for (const filePath of files) {
    const content = await readFile(filePath, 'utf8');
    for (const pattern of EMISSION_PATTERNS) {
      const re = new RegExp(pattern.source, pattern.flags);
      let match;
      while ((match = re.exec(content)) !== null) {
        codes.add(match[1]);
      }
    }
  }
  return codes;
}

// Locale-side extraction must honor nesting (PU-10): the runtime consumer looks
// keys up at `flux.print.diagnostic.<code>` only, so a PRINT_*-shaped key placed
// in any other subtree (e.g. flux.print.element) must NOT satisfy the
// reconciliation — extracting it would keep the gate green while the runtime
// lookup silently falls back to the raw message. Strategy (subtree scan): locate
// each `diagnostic: {` opener, then walk the body with a string/comment-aware
// char scanner tracking brace depth, and collect PRINT_* keys only inside that
// span. Strings are blanked during the walk so interpolation placeholders like
// `{{id}}` inside quoted values never disturb the depth; sibling keys on the
// same line before/after the subtree span are naturally excluded.
const DIAGNOSTIC_OPENER = /\bdiagnostic\s*:\s*\{/g;
const DIAGNOSTIC_KEY = /\b(PRINT_[A-Z_]+)\s*:/g;

function skipStringLiteral(content, start) {
  const quote = content[start];
  let i = start + 1;
  while (i < content.length) {
    const char = content[i];
    if (char === '\\') {
      i += 2;
      continue;
    }
    if (char === quote) {
      return i + 1;
    }
    i += 1;
  }
  return content.length;
}

// Walks the subtree body from just past the opener's `{`. Returns the index
// just past the matching `}` (EOF on unbalanced input — fail-closed) and the
// body text with string/comment spans blanked, ready for key matching.
function scanDiagnosticBody(content, start) {
  let depth = 1;
  let i = start;
  let cleaned = '';
  while (i < content.length) {
    const char = content[i];
    const nextChar = content[i + 1] ?? '';
    if (char === "'" || char === '"' || char === '`') {
      i = skipStringLiteral(content, i);
      cleaned += ' ';
      continue;
    }
    if (char === '/' && nextChar === '/') {
      const newline = content.indexOf('\n', i);
      i = newline === -1 ? content.length : newline + 1;
      cleaned += ' ';
      continue;
    }
    if (char === '/' && nextChar === '*') {
      const close = content.indexOf('*/', i + 2);
      i = close === -1 ? content.length : close + 2;
      cleaned += ' ';
      continue;
    }
    if (char === '{') {
      depth += 1;
    }
    if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return { end: i + 1, cleaned };
      }
    }
    cleaned += char;
    i += 1;
  }
  return { end: content.length, cleaned };
}

function collectDiagnosticSubtreeKeys(content) {
  const keys = new Set();
  DIAGNOSTIC_OPENER.lastIndex = 0;
  let opener;
  while ((opener = DIAGNOSTIC_OPENER.exec(content)) !== null) {
    const { end, cleaned } = scanDiagnosticBody(content, opener.index + opener[0].length);
    DIAGNOSTIC_OPENER.lastIndex = end;
    let match;
    DIAGNOSTIC_KEY.lastIndex = 0;
    while ((match = DIAGNOSTIC_KEY.exec(cleaned)) !== null) {
      keys.add(match[1]);
    }
  }
  return keys;
}

async function collectLocaleKeys(localeFile) {
  const content = await readFile(localeFile, 'utf8');
  return collectDiagnosticSubtreeKeys(content);
}

function diffSets(expected, actual) {
  return [...expected].filter((entry) => !actual.has(entry));
}

async function main() {
  await assertDirExists(coreSrcDir, 'flux-print-core src');
  await assertDirExists(localesDir, 'locales');

  const emitted = await collectEmittedCodes();
  if (emitted.size === 0) {
    console.error('[check-print-diagnostic-locales] No PRINT_* diagnostic codes found in flux-print-core src — extraction regex out of sync?');
    process.exit(1);
  }

  let failed = false;
  for (const localeFile of LOCALE_FILES) {
    const localePath = join(localesDir, localeFile);
    let keys;
    try {
      keys = await collectLocaleKeys(localePath);
    } catch {
      console.error(`[check-print-diagnostic-locales] Locale file does not exist: ${localePath}`);
      process.exit(1);
    }

    const missing = diffSets(emitted, keys);
    const stale = diffSets(keys, emitted);
    if (missing.length > 0) {
      failed = true;
      console.error(`[check-print-diagnostic-locales] ${localeFile}: emitted codes missing a flux.print.diagnostic.<code> key:`);
      for (const code of missing) {
        console.error(`  ${code}`);
      }
    }
    if (stale.length > 0) {
      failed = true;
      console.error(`[check-print-diagnostic-locales] ${localeFile}: locale keys without a matching emitted code (stale):`);
      for (const code of stale) {
        console.error(`  ${code}`);
      }
    }
  }

  if (failed) {
    process.exit(1);
  }

  console.log(
    `[check-print-diagnostic-locales] ${emitted.size} PRINT_* diagnostic codes reconciled against ${LOCALE_FILES.length} locales.`,
  );
}

main().catch((error) => {
  console.error('[check-print-diagnostic-locales] Error:', error);
  process.exit(1);
});
