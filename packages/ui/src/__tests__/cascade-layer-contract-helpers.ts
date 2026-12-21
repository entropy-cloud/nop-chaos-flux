import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export const CANONICAL_LAYER_ORDER = [
  'properties',
  'theme',
  'base',
  'components',
  'skin',
  'utilities',
] as const;

export type CascadeLayerName = (typeof CANONICAL_LAYER_ORDER)[number];

export const LAYERS_CSS_PATH = 'packages/theme-tokens/src/layers.css';
export const COMPONENTS_CSS_PATH = 'packages/ui/src/styles/components.css';

export const SANCTIONED_IMPORTANT_FILES = {
  reducedMotion: 'packages/ui/src/styles/base.css',
  print: 'packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css',
} as const;

export const HISTORICAL_IMPORTANT_FILES = [
  // 'apps/playground/src/complex-pages/shared/replication.css' was retired by
  // the post-terminal remediation plan (audit C1): all 4 inline-winner flags
  // left the file, and the allowlist only ever shrinks.
  'packages/flow-designer-renderers/src/designer-theme.css',
  'apps/playground/src/styles-theme-utilities.css',
  'packages/spreadsheet-renderers/src/canvas-styles.css',
  'packages/flux-renderers-content/src/diff-view/diff-view.css',
] as const;

export const IMPORTANT_ALLOWED_FILES = [
  SANCTIONED_IMPORTANT_FILES.reducedMotion,
  SANCTIONED_IMPORTANT_FILES.print,
  ...HISTORICAL_IMPORTANT_FILES,
] as const;

const UTILITIES_LEGACY_FILES = [
  'apps/playground/src/styles-theme-utilities.css',
  'apps/playground/src/flow-designer-nodes.css',
  // M2-WI18: the flux-test-server viewer/console theme tokens.css compiles through
  // its own dual-pipeline Tailwind compile() input (build-console.mjs /
  // build-report-viewer.mjs); its rules live in @layer utilities as the last
  // source of that layer so the documented "scoped surface rule outranks the
  // utility" contracts stay intact (wi18 computed matrix probe evidence).
  'packages/flux-test-server/src/theme/tokens.css',
] as const;

const SOURCE_SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.turbo',
  'coverage',
  '.cache',
  'temp',
  'test-results',
  '.git',
]);

function normalizePath(relPath: string): string {
  return relPath.replaceAll('\\', '/').replace(/^\.\//, '');
}

function maskCssCommentsAndStrings(css: string): string {
  const masked = css.split('');
  let index = 0;

  while (index < css.length) {
    if (css[index] === '/' && css[index + 1] === '*') {
      masked[index] = ' ';
      masked[index + 1] = ' ';
      index += 2;
      while (index < css.length && !(css[index] === '*' && css[index + 1] === '/')) {
        if (css[index] !== '\n' && css[index] !== '\r') masked[index] = ' ';
        index += 1;
      }
      if (index < css.length) {
        masked[index] = ' ';
        if (index + 1 < css.length) masked[index + 1] = ' ';
        index += 2;
      }
      continue;
    }

    if (css[index] === '"' || css[index] === "'") {
      const quote = css[index];
      masked[index] = ' ';
      index += 1;
      while (index < css.length) {
        const char = css[index];
        if (char === '\\') {
          masked[index] = ' ';
          index += 1;
          if (index < css.length) {
            if (css[index] !== '\n' && css[index] !== '\r') masked[index] = ' ';
            index += 1;
          }
          continue;
        }
        if (char === quote) {
          masked[index] = ' ';
          index += 1;
          break;
        }
        if (char !== '\n' && char !== '\r') masked[index] = ' ';
        index += 1;
      }
      continue;
    }

    index += 1;
  }

  return masked.join('');
}

export interface LayerAtRule {
  kind: 'statement' | 'block' | 'malformed';
  names: string[];
  index: number;
  openBrace: number | null;
}

export function scanLayerAtRules(css: string): LayerAtRule[] {
  const masked = maskCssCommentsAndStrings(css);
  const events: LayerAtRule[] = [];
  const pattern = /@layer\b/gi;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(masked))) {
    let cursor = match.index + match[0].length;
    while (cursor < masked.length) {
      const char = masked[cursor];
      if (char === ';' || char === '{' || char === '}') break;
      cursor += 1;
    }

    const prelude = masked.slice(match.index + match[0].length, cursor).trim();
    const names = prelude
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    const terminator = masked[cursor];
    const kind = terminator === ';' ? 'statement' : terminator === '{' ? 'block' : 'malformed';
    events.push({
      kind,
      names,
      index: match.index,
      openBrace: kind === 'block' ? cursor : null,
    });
  }

  return events;
}

export function isAllowedLayerBlock(relPath: string, layerName: string): boolean {
  const path = normalizePath(relPath);
  if (path === LAYERS_CSS_PATH) return false;

  switch (layerName) {
    case 'base':
      return (
        (path.startsWith('packages/') && path.includes('/src/') && path.endsWith('.css')) ||
        path === 'apps/playground/src/styles-theme-utilities.css'
      );
    case 'components':
      return path.startsWith('packages/ui/src/styles/') && path.endsWith('.css');
    case 'skin':
      return path.startsWith('apps/') && path.endsWith('.css');
    case 'utilities':
      return (UTILITIES_LEGACY_FILES as readonly string[]).includes(path);
    default:
      return false;
  }
}

export function validateCanonicalLayerOrderCss(css: string): string[] {
  const issues: string[] = [];
  const masked = maskCssCommentsAndStrings(css);
  const canonical = `@layer ${CANONICAL_LAYER_ORDER.join(', ')};`;
  const normalized = masked.replace(/\s+/g, ' ').trim();

  if (/[{}]/.test(masked)) {
    issues.push('layers.css must not contain blocks or style rules');
  }
  if (normalized !== canonical) {
    issues.push(`layers.css must contain only the canonical order statement: ${canonical}`);
  }

  const events = scanLayerAtRules(css);
  const eventsCanonical =
    events.length === 1 &&
    events[0].kind === 'statement' &&
    events[0].names.length === CANONICAL_LAYER_ORDER.length &&
    new Set(events[0].names).size === CANONICAL_LAYER_ORDER.length &&
    events[0].names.join(',') === CANONICAL_LAYER_ORDER.join(',');
  if (!eventsCanonical) {
    issues.push('layers.css must declare the six unique canonical layer names in order');
  }

  return issues;
}

export function scanLayerOwnership(relPath: string, css: string): string[] {
  const path = normalizePath(relPath);
  const issues: string[] = [];

  for (const event of scanLayerAtRules(css)) {
    if (event.kind === 'malformed') {
      issues.push(`${path}: malformed @layer at-rule`);
      continue;
    }

    if (event.kind === 'statement') {
      if (path !== LAYERS_CSS_PATH) {
        issues.push(`${path}: @layer order statement is only allowed in ${LAYERS_CSS_PATH}`);
      } else if (event.names.join(',') !== CANONICAL_LAYER_ORDER.join(',')) {
        issues.push(`${path}: non-canonical @layer order statement`);
      }
      continue;
    }

    if (event.names.length !== 1) {
      issues.push(`${path}: @layer block must name exactly one layer`);
      continue;
    }

    const name = event.names[0];
    if (!(CANONICAL_LAYER_ORDER as readonly string[]).includes(name)) {
      issues.push(`${path}: unknown @layer ${name}`);
    } else if (!isAllowedLayerBlock(path, name)) {
      issues.push(`${path}: @layer ${name} is not owned by this source path`);
    }
  }

  return issues;
}

function walkCssFiles(root: string, top: string, acc: string[]): void {
  let entries;
  try {
    entries = readdirSync(join(root, top), { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SOURCE_SKIP_DIRS.has(entry.name)) {
        walkCssFiles(root, join(top, entry.name), acc);
      }
    } else if (entry.isFile() && entry.name.endsWith('.css')) {
      acc.push(normalizePath(relative(root, join(root, top, entry.name))));
    }
  }
}

export function listSourceCssFiles(root: string): string[] {
  const files: string[] = [];
  for (const top of ['packages', 'apps']) {
    walkCssFiles(root, top, files);
  }
  return files.sort();
}

interface CssBlockRange {
  prelude: string;
  openBrace: number;
  end: number;
}

function findMatchingBrace(masked: string, openBrace: number): number {
  let depth = 0;
  for (let index = openBrace; index < masked.length; index += 1) {
    if (masked[index] === '{') {
      depth += 1;
    } else if (masked[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function collectAtRuleBlockRanges(masked: string, atRuleName: string): CssBlockRange[] {
  const ranges: CssBlockRange[] = [];
  const pattern = new RegExp(`@${atRuleName}\\b`, 'gi');
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(masked))) {
    let cursor = match.index + match[0].length;
    while (cursor < masked.length) {
      const char = masked[cursor];
      if (char === '{' || char === ';' || char === '}') break;
      cursor += 1;
    }
    if (masked[cursor] !== '{') continue;

    const end = findMatchingBrace(masked, cursor);
    if (end < 0) continue;
    ranges.push({
      prelude: masked.slice(match.index + match[0].length, cursor).trim(),
      openBrace: cursor,
      end,
    });
  }

  return ranges;
}

interface ImportantOccurrence {
  index: number;
  layerNames: string[];
  mediaQueries: string[];
}

function normalizePrelude(prelude: string): string {
  return prelude.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function collectImportantOccurrences(css: string): ImportantOccurrence[] {
  const masked = maskCssCommentsAndStrings(css);
  const layerRanges = collectAtRuleBlockRanges(masked, 'layer');
  const mediaRanges = collectAtRuleBlockRanges(masked, 'media');
  const occurrences: ImportantOccurrence[] = [];
  const pattern = /!\s*important\b/gi;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(masked))) {
    const index = match.index;
    const layerNames = new Set<string>();
    const mediaQueries = new Set<string>();

    for (const range of layerRanges) {
      if (index > range.openBrace && index < range.end) {
        for (const name of range.prelude.split(',')) {
          if (name.trim()) layerNames.add(name.trim());
        }
      }
    }
    for (const range of mediaRanges) {
      if (index > range.openBrace && index < range.end) {
        mediaQueries.add(normalizePrelude(range.prelude));
      }
    }

    occurrences.push({
      index,
      layerNames: [...layerNames],
      mediaQueries: [...mediaQueries],
    });
  }

  return occurrences;
}

export function evaluateImportantPolicy(relPath: string, css: string): string[] {
  const path = normalizePath(relPath);
  const occurrences = collectImportantOccurrences(css);
  const issues: string[] = [];
  if (occurrences.length === 0) return issues;

  if (!(IMPORTANT_ALLOWED_FILES as readonly string[]).includes(path)) {
    issues.push(`${path}: !important is outside the approved file allowlist`);
  }

  for (const occurrence of occurrences) {
    for (const layerName of occurrence.layerNames) {
      if (layerName === 'components' || layerName === 'skin') {
        issues.push(`${path}: !important is forbidden inside @layer ${layerName}`);
      }
    }
  }

  if (path === SANCTIONED_IMPORTANT_FILES.reducedMotion) {
    const allowedMedia = '(prefers-reduced-motion: reduce)';
    for (const occurrence of occurrences) {
      if (!occurrence.mediaQueries.includes(allowedMedia)) {
        issues.push(`${path}: !important must stay inside @media ${allowedMedia}`);
      }
    }
  }

  if (path === SANCTIONED_IMPORTANT_FILES.print) {
    for (const occurrence of occurrences) {
      if (!occurrence.mediaQueries.includes('print')) {
        issues.push(`${path}: !important must stay inside @media print`);
      }
    }
  }

  return issues;
}
