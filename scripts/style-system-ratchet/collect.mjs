// File discovery and metric aggregation for the M1-WI2 style regression ratchet.

import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectGlobalTokenNames,
  countImportantDeclarations,
  countUnlayeredRules,
  stripCssCommentsAndStrings,
} from './css-scan.mjs';
import {
  countArbitraryUtilityTokens,
  countLiteralColors,
  extractSourceStrings,
} from './source-scan.mjs';
import { readFileWithEnoentRetry } from '../lib/fs-enoent-retry.mjs';

const defaultRoot = path.join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const SCAN_ROOTS = ['packages', 'apps'];
const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.turbo',
  'coverage',
  'temp',
  'test-results',
  '.git',
]);
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json']);
export const METRIC_KEYS = [
  'unlayeredCssRules',
  'unlayeredCssFiles',
  'importantDeclarations',
  'arbitraryUtilityTokens',
  'literalColorTokens',
  'duplicateGlobalTokenNames',
  'duplicateGlobalTokenExtraDefinitions',
];

function isTestPath(relPath) {
  return /(?:\.test\.|\.spec\.|__tests__|test-support)/.test(relPath);
}

function listScanFiles(root) {
  const files = [];
  const walk = (relDir) => {
    let entries;
    try {
      entries = readdirSync(path.join(root, relDir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name) || isTestPath(`${rel}/`)) continue;
        walk(rel);
        continue;
      }
      if (!entry.isFile()) continue;
      if (isTestPath(rel)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === '.css' || SOURCE_EXTENSIONS.has(ext)) files.push(rel);
    }
  };
  for (const top of SCAN_ROOTS) walk(top);
  return files.sort();
}

export function collectStyleMetrics(options = {}) {
  const root = path.resolve(options.root ?? defaultRoot);
  const listFiles = options.listFiles ?? listScanFiles;
  const files = listFiles(root);
  const totals = Object.fromEntries(METRIC_KEYS.map((key) => [key, 0]));
  const byFile = [];
  const tokenOwners = new Map();
  const transientVanished = [];

  for (const rel of files) {
    let text;
    try {
      text = readFileWithEnoentRetry(path.join(root, rel));
    } catch (error) {
      if (error?.code === 'ENOENT') {
        transientVanished.push(rel);
        continue;
      }
      throw error;
    }
    const row = {
      file: rel,
      unlayeredCssRules: 0,
      importantDeclarations: 0,
      arbitraryUtilityTokens: 0,
      literalColorTokens: 0,
    };
    if (rel.toLowerCase().endsWith('.css')) {
      const code = stripCssCommentsAndStrings(text);
      row.unlayeredCssRules = countUnlayeredRules(code);
      row.importantDeclarations = countImportantDeclarations(code);
      row.literalColorTokens = countLiteralColors(code);
      totals.unlayeredCssRules += row.unlayeredCssRules;
      if (row.unlayeredCssRules > 0) totals.unlayeredCssFiles++;
      totals.importantDeclarations += row.importantDeclarations;
      totals.literalColorTokens += row.literalColorTokens;
      if (!rel.startsWith('packages/flux-test-server/')) {
        for (const name of collectGlobalTokenNames(code)) {
          if (!tokenOwners.has(name)) tokenOwners.set(name, new Set());
          tokenOwners.get(name).add(rel);
        }
      }
    } else {
      const strings = extractSourceStrings(rel, text);
      row.arbitraryUtilityTokens = countArbitraryUtilityTokens(strings);
      row.literalColorTokens = strings.reduce(
        (sum, content) => sum + countLiteralColors(content),
        0,
      );
      totals.arbitraryUtilityTokens += row.arbitraryUtilityTokens;
      totals.literalColorTokens += row.literalColorTokens;
    }
    byFile.push(row);
  }

  const duplicateGlobalTokens = {};
  for (const [name, owners] of [...tokenOwners.entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    if (owners.size > 1) duplicateGlobalTokens[name] = [...owners].sort();
  }
  totals.duplicateGlobalTokenNames = Object.keys(duplicateGlobalTokens).length;
  totals.duplicateGlobalTokenExtraDefinitions = Object.values(duplicateGlobalTokens).reduce(
    (sum, owners) => sum + owners.length - 1,
    0,
  );

  return {
    metrics: {
      unlayeredCssRules: totals.unlayeredCssRules,
      unlayeredCssFiles: totals.unlayeredCssFiles,
      importantDeclarations: totals.importantDeclarations,
      arbitraryUtilityTokens: totals.arbitraryUtilityTokens,
      literalColorTokens: totals.literalColorTokens,
      duplicateGlobalTokenNames: totals.duplicateGlobalTokenNames,
      duplicateGlobalTokenExtraDefinitions: totals.duplicateGlobalTokenExtraDefinitions,
    },
    duplicateGlobalTokens,
    byFile,
    transientVanished,
  };
}
