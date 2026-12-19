import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * M1-WI13 designer/editor CSS layering contract helpers.
 *
 * Discovery is package-scoped: the 14 designer/editor packages below are the
 * family universe and the expected 8-file set is hardcoded in the test, so a
 * new unlayered file appearing next to a wrapped one fails instead of silently
 * expanding the contract.
 *
 * The structural CSS parser is copied from the WI12 domain helper on purpose:
 * importing that helper would also import its hardcoded 8-package domain
 * discovery, which is the wrong closure here. WI12's own contract is untouched.
 */
const DESIGNER_EDITOR_CSS_PACKAGES = [
  'flow-designer-core',
  'flow-designer-renderers',
  'page-designer-core',
  'page-designer-renderers',
  'report-designer-core',
  'report-designer-nop-report',
  'report-designer-renderers',
  'spreadsheet-core',
  'spreadsheet-renderers',
  'word-editor-core',
  'word-editor-renderers',
  'flux-code-editor',
  'flux-xlang-debug',
  'flux-print-renderers',
] as const;

export const DESIGNER_EDITOR_HEADER =
  'M1-WI13: shipped defaults live in @layer base (WI3 contract).';

export const WRAPPED_DESIGNER_EDITOR_CSS_FILES = [
  'packages/flow-designer-renderers/src/designer-theme.css',
  'packages/page-designer-renderers/src/page-designer-tokens.css',
  'packages/report-designer-renderers/src/report-field-panel.css',
  'packages/spreadsheet-renderers/src/canvas-styles.css',
  'packages/word-editor-renderers/src/styles.css',
  'packages/flux-code-editor/src/code-editor-styles.css',
  'packages/flux-print-renderers/src/print-designer.css',
  'packages/flux-xlang-debug/src/xlang-debug.css',
].sort() as string[];

export const EXPECTED_DESIGNER_EDITOR_CSS_FILES = [...WRAPPED_DESIGNER_EDITOR_CSS_FILES];

interface RegisteredException {
  file: string;
  selector: string;
  owner: string;
  reason: string;
  /** Unlayered rule instances expected for this file+selector. */
  count: number;
  /** !important declarations inside the rule (identity, not an increment budget). */
  important: number;
}

/**
 * Rule-level keep-unlayered-registered allowlist. Every entry is a rule kept
 * outside the file's single `@layer base` block because the computed probe
 * proved the pre-migration winner cannot be preserved inside the layer:
 * unlayered vendor CSS (xyflow / CodeMirror style-mod) or the inverted
 * important cascade. Whole-file exceptions are not used.
 */
export const REGISTERED_EXCEPTIONS: RegisteredException[] = [
  {
    file: 'packages/flow-designer-renderers/src/designer-theme.css',
    selector: '.fd-xyflow-minimap.react-flow__minimap',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered @xyflow/react minimap background would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flow-designer-renderers/src/designer-theme.css',
    selector: '.nop-designer .react-flow__handle.connectingto.valid',
    owner: 'designer/editor shipped defaults',
    reason: 'important winner flips against utilities-layer !important inside @layer base',
    count: 1,
    important: 2,
  },
  {
    file: 'packages/flow-designer-renderers/src/designer-theme.css',
    selector: '.nop-designer .react-flow__handle.connectingto:not(.valid)',
    owner: 'designer/editor shipped defaults',
    reason: 'important winner flips and unlayered handle cursor would win inside @layer base',
    count: 1,
    important: 2,
  },
  {
    file: 'packages/spreadsheet-renderers/src/canvas-styles.css',
    selector: '.ss-cell[data-cell-drop-target]',
    owner: 'designer/editor shipped defaults',
    reason: 'important winner flips against utilities-layer !important inside @layer base',
    count: 1,
    important: 1,
  },
  {
    file: 'packages/spreadsheet-renderers/src/canvas-styles.css',
    selector: '.ss-cell[data-cell-fill-preview]',
    owner: 'designer/editor shipped defaults',
    reason: 'important winner flips against utilities-layer !important inside @layer base',
    count: 1,
    important: 1,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor:focus-within .cm-editor',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror focused outline would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-panels',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror panel skin would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-panel.cm-search',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror search-panel layout would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-panel.cm-search label',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror label typography would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-panel.cm-search input.cm-textfield',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror textfield skin would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-panel.cm-search button',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror button skin would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-panel.cm-search button:hover',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror hover skin would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-searchMatch',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror match highlight would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-code-editor/src/code-editor-styles.css',
    selector: '.nop-code-editor .cm-searchMatch-selected',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror selected-match highlight would win inside @layer base',
    count: 1,
    important: 0,
  },
  {
    file: 'packages/flux-xlang-debug/src/xlang-debug.css',
    selector: '.xlang-debug-editor-main:focus-within .cm-editor',
    owner: 'designer/editor shipped defaults',
    reason: 'unlayered CodeMirror focused outline would win inside @layer base',
    count: 1,
    important: 0,
  },
];

export const REGISTERED_EXCEPTION_FILES = [
  ...new Set(REGISTERED_EXCEPTIONS.map((entry) => entry.file)),
] as string[];

const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', 'coverage', '.cache']);

/** All *.css files under the 14 designer/editor packages' src trees, repo-relative. */
export function discoverDesignerEditorCssFiles(workspaceRoot: string): string[] {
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
  for (const pkg of DESIGNER_EDITOR_CSS_PACKAGES) walk(`packages/${pkg}/src`);
  return files.map((file) => file.replaceAll('\\', '/')).sort();
}

/** Discovery drift issues between the live set and the hardcoded expectation. */
export function discoveryIssues(actual: string[], expected: string[]): string[] {
  const issues: string[] = [];
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  for (const file of actual) {
    if (!expectedSet.has(file)) issues.push(`unexpected css file: ${file}`);
  }
  for (const file of expected) {
    if (!actualSet.has(file)) issues.push(`missing css file: ${file}`);
  }
  return issues;
}

/** Mask comments and string bodies while preserving length. */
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
  /** Rule body text (declarations). */
  body: string;
}

/**
 * Recursively scan style rules, descending into conditional at-rules
 * (@media/@supports/@container/...) and @layer blocks. Opaque at-rules
 * (@keyframes, @font-face, ...) are not style rules and are skipped.
 */
function scanStyleRules(css: string): ScannedStyleRule[] {
  const code = maskCssCommentsAndStrings(css);
  const rules: ScannedStyleRule[] = [];
  const walk = (
    start: number,
    end: number,
    context: { atRules: string[]; layerNames: string[] },
  ): void => {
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
            rules.push({
              selector: prelude,
              atRules: context.atRules,
              layerNames: context.layerNames,
              body: css.slice(i + 1, close),
            });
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

export function normalizeSelector(selector: string): string {
  return selector.replace(/\s+/g, ' ').trim();
}

export function countImportantDeclarations(css: string): number {
  const matches = maskCssCommentsAndStrings(css).match(/!\s*important\b/gi);
  return matches ? matches.length : 0;
}

/** Structural issues for one file that must be fully wrapped in a single base block. */
export function wrappedFileIssues(css: string, exceptions: RegisteredException[]): string[] {
  const issues: string[] = [];
  const events = scanLayerAtRules(css);
  const blocks = events.filter((event) => event.kind === 'block');
  if (blocks.length !== 1) issues.push(`expected exactly one @layer block, got ${blocks.length}`);
  else if (blocks[0].names.join(',') !== 'base') {
    issues.push(`block must be @layer base, got ${blocks[0].names.join(',')}`);
  }
  for (const event of events) {
    if (event.kind === 'statement')
      issues.push(`unexpected @layer statement: ${event.names.join(',')}`);
    if (event.kind === 'block' && event.names.length !== 1) {
      issues.push(`multi-name @layer block: ${event.names.join(',')}`);
    }
  }
  const expected = new Map<string, number>();
  for (const exception of exceptions) {
    expected.set(
      normalizeSelector(exception.selector),
      (expected.get(normalizeSelector(exception.selector)) ?? 0) + exception.count,
    );
  }
  const actual = new Map<string, number>();
  for (const rule of unlayeredStyleRules(css)) {
    const selector = normalizeSelector(rule.selector);
    actual.set(selector, (actual.get(selector) ?? 0) + 1);
    const location = rule.atRules.length ? ` under ${rule.atRules.join(' ')}` : '';
    if (!expected.has(selector)) issues.push(`unregistered unlayered rule${location}: ${selector}`);
  }
  for (const [selector, count] of expected) {
    if ((actual.get(selector) ?? 0) !== count) {
      issues.push(
        `registered exception ${selector}: expected ${count}, got ${actual.get(selector) ?? 0}`,
      );
    }
  }
  if (!css.includes(DESIGNER_EDITOR_HEADER)) issues.push('missing M1-WI13 header comment');
  return issues;
}

/** Layer at-rule scan (statement/block/malformed) for the six-name contract. */
interface LayerAtRuleScan {
  kind: 'statement' | 'block' | 'malformed';
  names: string[];
  index: number;
}

export function scanLayerAtRules(css: string): LayerAtRuleScan[] {
  const masked = maskCssCommentsAndStrings(css);
  const events: LayerAtRuleScan[] = [];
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
      .filter(Boolean);
    const terminator = masked[cursor];
    events.push({
      kind: terminator === ';' ? 'statement' : terminator === '{' ? 'block' : 'malformed',
      names,
      index: match.index,
    });
  }
  return events;
}

/** Overreaching layer names for a package source file (only `base` is owned). */
export function layerOwnershipIssues(relPath: string, css: string): string[] {
  const issues: string[] = [];
  for (const event of scanLayerAtRules(css)) {
    if (event.kind !== 'block') continue;
    if (event.names.length !== 1) {
      issues.push(`${relPath}: @layer block must name exactly one layer`);
      continue;
    }
    if (event.names[0] !== 'base') issues.push(`${relPath}: @layer ${event.names[0]} is not owned`);
  }
  return issues;
}

/** !important identity for one file: per-selector counts must match the allowlist. */
export function importantIdentityIssues(css: string, exceptions: RegisteredException[]): string[] {
  const issues: string[] = [];
  const expected = exceptions.reduce((total, entry) => total + entry.important, 0);
  const actual = countImportantDeclarations(css);
  if (actual !== expected) issues.push(`expected ${expected} !important, got ${actual}`);
  for (const rule of scanStyleRules(css)) {
    const selector = normalizeSelector(rule.selector);
    const registered = exceptions.find((entry) => normalizeSelector(entry.selector) === selector);
    const count = (rule.body.match(/!\s*important\b/gi) ?? []).length;
    if (registered) {
      if (count !== registered.important) {
        issues.push(`${selector}: expected ${registered.important} !important, got ${count}`);
      }
    } else if (count > 0) {
      issues.push(`${selector}: unregistered !important (${count})`);
    }
  }
  return issues;
}
