#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectSourceRendererDefinitions } from './check-renderer-definition-metadata.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const defaultRoot = path.join(__dirname, '..');

export const BASELINE_REL = 'scripts/baselines/components-design-coverage-baseline.json';
export const BASELINE_SCHEMA_VERSION = 1;
export const BASELINE_HEADER_DESCRIPTION =
  'Registered-red baseline for docs/components/<type>/design.md coverage (M3-WI12). Entries are exact pre-existing missing per-type design docs discovered from source renderer definitions. Any unregistered missing type fails; resolved entries are reported for shrinking.';
export const BASELINE_HEADER_SCOPE =
  'All renderer types discovered from packages/*/src via collectSourceRendererDefinitions (source-only, no dist). Coverage means docs/components/<type>/design.md exists. Shared family pages (for example wheel-picker/design.md) do not replace per-type coverage.';
export const DEFAULT_REASON_TEMPLATE =
  'Pre-existing coverage debt (M3-WI12 registered-red): docs/components/{type}/design.md has not been written yet.';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function validateBaselineDocument(document) {
  const errors = [];
  if (!isPlainObject(document)) {
    return { ok: false, errors: ['baseline must be a JSON object'], entries: [] };
  }
  if (document.schemaVersion !== BASELINE_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${BASELINE_SCHEMA_VERSION}`);
  }
  const header = document._header;
  if (!isPlainObject(header)) {
    errors.push('_header must be an object with description, date, and scope');
  } else {
    if (!isNonEmptyString(header.description)) {
      errors.push('_header.description must be a non-empty string');
    }
    if (!isNonEmptyString(header.date) || !/^\d{4}-\d{2}-\d{2}$/.test(header.date)) {
      errors.push('_header.date must be a YYYY-MM-DD date');
    }
    if (!isNonEmptyString(header.scope)) {
      errors.push('_header.scope must be a non-empty string');
    }
  }
  if (!Array.isArray(document.entries)) {
    errors.push('entries must be an array');
    return { ok: false, errors, entries: [] };
  }

  const entries = [];
  const seen = new Set();
  document.entries.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      errors.push(`entries[${index}] must be an object with type and reason`);
      return;
    }
    if (Object.keys(entry).sort().join(',') !== 'reason,type') {
      errors.push(`entries[${index}] must have exactly type and reason fields`);
      return;
    }
    if (!isNonEmptyString(entry.type)) {
      errors.push(`entries[${index}].type must be a non-empty string`);
      return;
    }
    if (!isNonEmptyString(entry.reason)) {
      errors.push(`entries[${index}].reason must be a non-empty string`);
      return;
    }
    if (seen.has(entry.type)) {
      errors.push(`duplicate baseline entry: ${entry.type}`);
      return;
    }
    seen.add(entry.type);
    entries.push({ type: entry.type, reason: entry.reason });
  });

  if (entries.length === document.entries.length) {
    const sortedTypes = entries.map((entry) => entry.type).sort();
    if (entries.some((entry, index) => entry.type !== sortedTypes[index])) {
      errors.push('baseline entries must be sorted by type');
    }
  }
  return { ok: errors.length === 0, errors, entries };
}

export function evaluateDesignCoverage({ types, docsRoot, baselineEntries }) {
  const sortedTypes = [...new Set(types.filter((type) => isNonEmptyString(type)))].sort();
  const baselineTypes = new Set(baselineEntries.map((entry) => entry.type));
  const missing = sortedTypes.filter((type) => !existsSync(path.join(docsRoot, type, 'design.md')));
  const missingTypes = new Set(missing);
  return {
    total: sortedTypes.length,
    types: sortedTypes,
    missing,
    registered: missing.filter((type) => baselineTypes.has(type)),
    unregistered: missing.filter((type) => !baselineTypes.has(type)),
    resolved: baselineEntries
      .map((entry) => entry.type)
      .filter((type) => !missingTypes.has(type))
      .sort(),
  };
}

export function buildBaselineDocument({ missingTypes, existingEntries = [] }) {
  const existingReasons = new Map(existingEntries.map((entry) => [entry.type, entry.reason]));
  return {
    schemaVersion: BASELINE_SCHEMA_VERSION,
    _header: {
      description: BASELINE_HEADER_DESCRIPTION,
      date: today(),
      scope: BASELINE_HEADER_SCOPE,
    },
    entries: [...new Set(missingTypes)].sort().map((type) => ({
      type,
      reason: existingReasons.get(type) ?? DEFAULT_REASON_TEMPLATE.replace('{type}', type),
    })),
  };
}

function readBaseline(baselinePath) {
  if (!existsSync(baselinePath)) {
    return {
      ok: false,
      errors: [`baseline not found: ${baselinePath} (run with --write-baseline to create)`],
      entries: [],
    };
  }
  let document;
  try {
    document = JSON.parse(readFileSync(baselinePath, 'utf8'));
  } catch (error) {
    return {
      ok: false,
      errors: [`baseline is not valid JSON: ${error.message}`],
      entries: [],
    };
  }
  const validation = validateBaselineDocument(document);
  return { ...validation, document };
}

function printHeader(root, baselinePath) {
  console.log('Components design coverage gate (source-only)');
  console.log(`  root: ${root}`);
  console.log(`  baseline: ${baselinePath}`);
}

function printSummary(coverage) {
  console.log(`  total types: ${coverage.total}`);
  console.log(`  missing: ${coverage.missing.length}`);
  console.log(`  registered: ${coverage.registered.length}`);
  console.log(`  unregistered: ${coverage.unregistered.length}`);
  console.log(`  resolved baseline entries (info): ${coverage.resolved.length}`);
}

function printDetails(coverage) {
  if (coverage.registered.length > 0) {
    console.log(`  registered missing (baseline): ${coverage.registered.join(', ')}`);
  }
  if (coverage.resolved.length > 0) {
    console.log('Resolved baseline entries (design.md now exists; shrink the baseline):');
    for (const type of coverage.resolved) {
      console.log(`  - resolved baseline entry (shrink): ${type}`);
    }
  }
  if (coverage.unregistered.length > 0) {
    console.error('Unregistered missing docs/components/<type>/design.md:');
    for (const type of coverage.unregistered) {
      console.error(
        `  - unregistered missing: ${type} (expected docs/components/${type}/design.md)`,
      );
    }
  }
}

function printBaselineErrors(errors) {
  console.error('Components design coverage gate: invalid baseline:');
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
}

function discoverTypes(root) {
  const source = collectSourceRendererDefinitions(root);
  return {
    types: source.definitions.map((definition) => definition.type),
    filesScanned: source.filesScanned,
  };
}

function runCoverage({ root, baselinePath }) {
  const discovered = discoverTypes(root);
  const baseline = readBaseline(baselinePath);
  printHeader(root, baselinePath);
  console.log(`  files scanned: ${discovered.filesScanned}`);
  if (!baseline.ok) {
    printBaselineErrors(baseline.errors);
    return 1;
  }
  const coverage = evaluateDesignCoverage({
    types: discovered.types,
    docsRoot: path.join(root, 'docs', 'components'),
    baselineEntries: baseline.entries,
  });
  printSummary(coverage);
  printDetails(coverage);
  if (coverage.unregistered.length > 0) {
    console.error('Components design coverage gate failed: unregistered missing types.');
    return 1;
  }
  console.log('Components design coverage gate passed.');
  return 0;
}

function runWriteBaseline({ root, baselinePath }) {
  const discovered = discoverTypes(root);
  let existingEntries = [];
  if (existsSync(baselinePath)) {
    const baseline = readBaseline(baselinePath);
    if (!baseline.ok) {
      printBaselineErrors(baseline.errors);
      return 1;
    }
    existingEntries = baseline.entries;
  }
  const docsRoot = path.join(root, 'docs', 'components');
  const missing = [...new Set(discovered.types.filter((type) => isNonEmptyString(type)))]
    .sort()
    .filter((type) => !existsSync(path.join(docsRoot, type, 'design.md')));
  const document = buildBaselineDocument({ missingTypes: missing, existingEntries });
  writeFileSync(baselinePath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  const coverage = evaluateDesignCoverage({
    types: discovered.types,
    docsRoot,
    baselineEntries: document.entries,
  });
  printHeader(root, baselinePath);
  console.log(`  files scanned: ${discovered.filesScanned}`);
  printSummary(coverage);
  console.log(`  baseline written: ${baselinePath} (${document.entries.length} entries)`);
  return 0;
}

function printUsage(message) {
  if (message) console.error(message);
  console.error(
    'usage: node scripts/check-components-design-coverage.mjs [--root <dir>] [--baseline <file>] [--write-baseline]',
  );
}

function parseArgs(argv) {
  let root = defaultRoot;
  let baseline = null;
  let writeBaseline = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--root' || arg === '--baseline') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        printUsage(`${arg} requires a value`);
        return null;
      }
      if (arg === '--root') root = value;
      else baseline = value;
      index += 1;
    } else if (arg.startsWith('--root=')) {
      root = arg.slice('--root='.length);
    } else if (arg.startsWith('--baseline=')) {
      baseline = arg.slice('--baseline='.length);
    } else if (arg === '--write-baseline') {
      writeBaseline = true;
    } else {
      printUsage(`unknown argument: ${arg}`);
      return null;
    }
  }
  const resolvedRoot = path.resolve(root);
  return {
    root: resolvedRoot,
    baselinePath: path.resolve(baseline ?? path.join(resolvedRoot, BASELINE_REL)),
    writeBaseline,
  };
}

function main(argv) {
  const args = parseArgs(argv);
  if (!args) return 2;
  return args.writeBaseline ? runWriteBaseline(args) : runCoverage(args);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
