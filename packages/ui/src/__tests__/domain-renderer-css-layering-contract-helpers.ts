import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * M1-WI12 domain renderer CSS layering contract helpers.
 *
 * Discovery is package-scoped (the eight domain renderer packages) and the
 * expected 14-file set is hardcoded in the test, so a graph-style drift (a new
 * unlayered file appearing next to a wrapped one) fails instead of silently
 * expanding the contract.
 */
const DOMAIN_CSS_PACKAGES = [
  'flux-renderers-ai',
  'flux-renderers-mobile',
  'flux-renderers-scheduling',
  'flux-renderers-industrial',
  'flux-renderers-map',
  'flux-renderers-graph',
  'flux-renderers-pivot',
  'flux-renderers-dashboard',
] as const;

export const GRAPH_CSS_PATH = 'packages/flux-renderers-graph/src/styles.css';
export const SCHEDULING_MANIFEST_PATH = 'packages/flux-renderers-scheduling/src/styles.css';
export const CALENDAR_PRINT_PATH =
  'packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css';

export const WRAPPED_DOMAIN_CSS_FILES = [
  'packages/flux-renderers-ai/src/styles.css',
  'packages/flux-renderers-mobile/src/styles.css',
  'packages/flux-renderers-scheduling/src/calendar/calendar.css',
  'packages/flux-renderers-scheduling/src/gantt/gantt.css',
  'packages/flux-renderers-scheduling/src/kanban/kanban.css',
  'packages/flux-renderers-scheduling/src/barcode-input/barcode-input.css',
  'packages/flux-renderers-industrial/src/styles.css',
  'packages/flux-renderers-industrial/src/editor/styles.css',
  'packages/flux-renderers-map/src/styles.css',
  'packages/flux-renderers-pivot/src/styles.css',
  'packages/flux-renderers-dashboard/src/styles.css',
] as const;

export const EXPECTED_DOMAIN_CSS_FILES = [
  ...WRAPPED_DOMAIN_CSS_FILES,
  GRAPH_CSS_PATH,
  SCHEDULING_MANIFEST_PATH,
  CALENDAR_PRINT_PATH,
].sort() as string[];

export const GRAPH_ORIGINAL_UNLAYERED_SELECTORS = [
  '.nop-graph .nop-graph-viewport',
  '.nop-graph .react-flow__node',
  '.nop-graph-node',
  ".nop-graph-node[data-selected='true']",
  ".nop-graph-node[data-matching='true']",
  ".nop-graph-node[data-level='danger']",
  ".nop-graph-node[data-level='warning']",
  ".nop-graph-node[data-level='success']",
  ".nop-graph-node[data-level='info']",
  '.nop-graph-node-label',
] as const;

const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', 'coverage', '.cache']);

/** All *.css files under the eight domain packages' src trees, repo-relative and sorted. */
export function discoverDomainCssFiles(workspaceRoot: string): string[] {
  const files: string[] = [];
  const walk = (packageDir: string): void => {
    let entries;
    try {
      entries = readdirSync(join(workspaceRoot, packageDir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = `${packageDir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(rel);
      } else if (entry.isFile() && entry.name.endsWith('.css')) {
        files.push(rel);
      }
    }
  };
  for (const pkg of DOMAIN_CSS_PACKAGES) walk(`packages/${pkg}/src`);
  return files
    .map((file) => relative('.', file).replaceAll('\\', '/'))
    .sort();
}

/** Mask comments and string bodies while preserving length (structural scans stay aligned). */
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

function findBlockClose(code: string, openIndex: number, end: number): number {
  let depth = 0;
  let paren = 0;
  let bracket = 0;
  let quote = '';
  for (let i = openIndex; i < end; i += 1) {
    const ch = code[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '[') bracket += 1;
    else if (ch === ']' && bracket > 0) bracket -= 1;
    if (ch === '(') paren += 1;
    else if (ch === ')' && paren > 0) paren -= 1;
    if (paren === 0 && bracket === 0) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return i;
      }
    }
  }
  return end;
}

interface ScannedStyleRule {
  selector: string;
  /** Conditional at-rule preludes enclosing this rule (@media/@supports/...). */
  atRules: string[];
  /** Enclosing @layer block names (empty when unlayered). */
  layerNames: string[];
}

/**
 * Recursively scan style rules, descending into conditional at-rules
 * (@media/@supports/@container/...) and @layer blocks. Opaque at-rules
 * (@keyframes, @font-face, ...) are not style rules and are skipped.
 */
export function scanStyleRules(css: string): ScannedStyleRule[] {
  const code = maskCssCommentsAndStrings(css);
  const rules: ScannedStyleRule[] = [];
  const walk = (start: number, end: number, context: { atRules: string[]; layerNames: string[] }): void => {
    // The masked text preserves length, so the raw prelude can be sliced from
    // the original css (masking would otherwise blank attribute values).
    let bufferStart = start;
    let i = start;
    let paren = 0;
    let bracket = 0;
    let quote = '';
    while (i < end) {
      const ch = code[i];
      if (quote) {
        if (ch === '\\') i += 1;
        else if (ch === quote) quote = '';
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        i += 1;
        continue;
      }
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '[') bracket += 1;
      else if (ch === ']' && bracket > 0) bracket -= 1;
      if (ch === '(') paren += 1;
      else if (ch === ')' && paren > 0) paren -= 1;
      if (paren === 0 && bracket === 0) {
        if (ch === ';') {
          i += 1;
          bufferStart = i;
          continue;
        }
        if (ch === '{') {
          const prelude = css
            .slice(bufferStart, i)
            .replace(/\/\*[\s\S]*?\*\//g, ' ')
            .trim();
          const close = findBlockClose(code, i, end);
          if (prelude.startsWith('@')) {
            const name = (/^@([a-zA-Z-]+)/.exec(prelude)?.[1] ?? '').toLowerCase();
            if (name === 'layer') {
              const names = prelude
                .slice('@layer'.length)
                .split(',')
                .map((entry) => entry.trim())
                .filter(Boolean);
              walk(i + 1, close, {
                atRules: context.atRules,
                layerNames: [...context.layerNames, ...names],
              });
            } else if (['media', 'supports', 'container', 'scope', 'document'].includes(name)) {
              walk(i + 1, close, { ...context, atRules: [...context.atRules, prelude] });
            }
          } else if (prelude) {
            rules.push({ selector: prelude, atRules: context.atRules, layerNames: context.layerNames });
            walk(i + 1, close, context);
          }
          i = close + 1;
          bufferStart = i;
          continue;
        }
        if (ch === '}') {
          i += 1;
          bufferStart = i;
          continue;
        }
      }
      i += 1;
    }
  };
  walk(0, code.length, { atRules: [], layerNames: [] });
  return rules;
}

/** Style rules that are not inside any @layer block (including @media-nested ones). */
export function unlayeredStyleRules(css: string): ScannedStyleRule[] {
  return scanStyleRules(css).filter((rule) => rule.layerNames.length === 0);
}

/** True when the stylesheet contains only @import statements (no rules/blocks). */
export function isImportOnlyManifest(css: string): boolean {
  const code = maskCssCommentsAndStrings(css).trim();
  if (!code) return false;
  if (/[{}]/.test(code)) return false;
  const statements = code.split(';').map((entry) => entry.trim()).filter(Boolean);
  return statements.length > 0 && statements.every((statement) => /^@import\b/.test(statement));
}
