import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * M1-WI15 remaining-pages / app-shell contract helpers (plan
 * docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md).
 *
 * Source contract for the eight non-pilot replicas and the app shell:
 * - a replica page declares its shared base tokens on the page root only, and
 *   every such declaration is a registered light-isolation / variant set;
 * - no `.xx-dialog` token block duplicates the `.xx-root` token block (real
 *   visual declarations on `.xx-dialog` stay; M1-WI6 portals inherit the scope);
 * - `!important` declarations, global `:root` brand tokens and shell overlay
 *   overrides only ever shrink and are registered with owner/reason/count;
 * - every `@layer utilities` vocabulary class is inventoried with its real
 *   consumers; zero-consumer entries are recorded, not silently deleted.
 *
 * Registered exceptions are deliberate debt, not a rubber stamp: lowering a
 * count means updating the registry in the same change.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
export const SRC = path.resolve(here, '../..');

// ── Minimal CSS parser (comments, nested conditional at-rules, declarations) ──

interface CssDeclaration {
  property: string;
  value: string;
  important: boolean;
}

interface CssRule {
  selectorText: string;
  selectors: string[];
  declarations: CssDeclaration[];
  line: number;
  /** Nearest named cascade layer (`@layer utilities` -> 'utilities'). */
  layer?: string;
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (chunk) => chunk.replace(/[^\n]/g, ' '));
}

function skipString(text: string, index: number): number {
  const quote = text[index];
  let i = index + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === quote) return i + 1;
    i += 1;
  }
  return i;
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
    i += 1;
  }
  parts.push(text.slice(start));
  return parts;
}

function normalizeSelector(selector: string): string {
  let out = '';
  let pendingSpace = false;
  let i = 0;
  while (i < selector.length) {
    const ch = selector[i];
    if (ch === '"' || ch === "'") {
      if (pendingSpace && out && !out.endsWith(' ')) out += ' ';
      pendingSpace = false;
      const next = skipString(selector, i);
      out += selector.slice(i, next);
      i = next;
      continue;
    }
    if (/\s/.test(ch)) {
      pendingSpace = true;
      i += 1;
      continue;
    }
    if (pendingSpace && out && !',>+~)'.includes(ch) && !',>+~'.includes(out[out.length - 1] ?? '')) {
      out += ' ';
    }
    pendingSpace = false;
    out += ch;
    i += 1;
  }
  return out.trim();
}

function parseDeclarations(body: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  for (const raw of splitTopLevel(body, ';')) {
    const chunk = raw.trim();
    if (!chunk) continue;
    const colon = chunk.indexOf(':');
    if (colon === -1) continue;
    const property = chunk.slice(0, colon).trim();
    let value = chunk.slice(colon + 1).trim();
    if (!/^(--[A-Za-z_][\w-]*|[A-Za-z][\w-]*)$/.test(property)) continue;
    const important = /!\s*important\s*$/i.test(value);
    if (important) value = value.replace(/!\s*important\s*$/i, '').trim();
    declarations.push({ property, value, important });
  }
  return declarations;
}

export function parseCss(css: string): CssRule[] {
  const text = stripComments(css);
  const rules: CssRule[] = [];
  const walk = (chunk: string, offset: number, layer?: string): void => {
    let i = 0;
    let start = 0;
    while (i < chunk.length) {
      const ch = chunk[i];
      if (ch === '"' || ch === "'") {
        i = skipString(chunk, i);
        continue;
      }
      if (ch === '{') {
        const prelude = chunk.slice(start, i).trim();
        let depth = 0;
        let end = i;
        while (end < chunk.length) {
          if (chunk[end] === '{') depth += 1;
          else if (chunk[end] === '}') {
            depth -= 1;
            if (depth === 0) break;
          }
          end += 1;
        }
        const body = chunk.slice(i + 1, end);
        if (prelude.startsWith('@')) {
          const name = prelude.slice(1).split(/[\s(]/)[0].toLowerCase();
          const layerName = name === 'layer' ? prelude.slice(6).trim().split(',')[0].trim() || layer : layer;
          if (!['keyframes', 'font-face', 'property', 'page'].includes(name)) {
            walk(body, offset + i + 1, layerName);
          }
        } else {
          rules.push({
            selectorText: normalizeSelector(prelude),
            selectors: splitTopLevel(prelude, ',').map(normalizeSelector),
            declarations: parseDeclarations(body),
            line: text.slice(0, offset + start).split('\n').length,
            ...(layer ? { layer } : {}),
          });
        }
        i = end + 1;
        start = i;
        continue;
      }
      if (ch === ';') start = i + 1;
      i += 1;
    }
  };
  walk(text, 0);
  return rules;
}

export const readCss = (rel: string): CssRule[] => parseCss(readFileSync(path.join(SRC, rel), 'utf8'));

// ── Detectors ───────────────────────────────────────────────────────────────

/** `.xx-dialog`-only rules whose custom properties all repeat the `.xx-root` block. */
export function findDuplicateDialogTokenBlocks(
  rules: CssRule[],
  dialogClass: string,
  rootClass: string,
): string[] {
  const rootTokens = new Map<string, string>();
  for (const rule of rules) {
    if (!rule.selectors.every((selector) => selector.includes(`.${rootClass}`))) continue;
    for (const declaration of rule.declarations) {
      if (declaration.property.startsWith('--')) rootTokens.set(declaration.property, declaration.value);
    }
  }
  const violations: string[] = [];
  for (const rule of rules) {
    if (!rule.selectors.some((selector) => selector.includes(`.${dialogClass}`))) continue;
    if (!rule.declarations.length) continue;
    if (!rule.declarations.every((declaration) => declaration.property.startsWith('--'))) continue;
    const duplicated = rule.declarations.filter(
      (declaration) => rootTokens.get(declaration.property) === declaration.value,
    );
    if (duplicated.length === rule.declarations.length) {
      violations.push(`${rule.selectorText} (L${rule.line})`);
    }
  }
  return violations;
}

/** Shared base token declarations anywhere in the scanned files. */
export function findSharedTokenDeclarations(
  files: { rel: string; rules: CssRule[] }[],
  sharedTokens: string[],
): { rel: string; selector: string; token: string; line: number }[] {
  const out: { rel: string; selector: string; token: string; line: number }[] = [];
  for (const file of files) {
    for (const rule of file.rules) {
      for (const declaration of rule.declarations) {
        if (!declaration.property.startsWith('--')) continue;
        const token = declaration.property.slice(2);
        if (sharedTokens.includes(token)) {
          out.push({ rel: file.rel, selector: rule.selectorText, token, line: rule.line });
        }
      }
    }
  }
  return out;
}

/** `!important` declarations as `selector|property|value` entries. */
export function findImportantDeclarations(rules: CssRule[]): string[] {
  const out: string[] = [];
  for (const rule of rules) {
    for (const declaration of rule.declarations) {
      if (declaration.important) out.push(`${rule.selectorText}|${declaration.property}|${declaration.value}`);
    }
  }
  return out.sort();
}

/** Page-namespace or `--repl-*` tokens declared on a global `:root` block. */
export function findGlobalRootBrandTokens(rules: CssRule[]): string[] {
  const violations: string[] = [];
  for (const rule of rules) {
    if (!rule.selectors.some((selector) => selector === ':root' || selector.startsWith(':root['))) continue;
    for (const declaration of rule.declarations) {
      if (/^--(repl|[a-z]{2,4}-)/.test(declaration.property) && !/^--(background|foreground|card|popover|muted|accent|secondary|border|input|ring|primary|destructive|radius|sidebar|table|chart|success|warning|info|danger)/.test(declaration.property)) {
        violations.push(`${declaration.property} on ${rule.selectorText}`);
      }
    }
  }
  return violations.sort();
}

/** Selectors that restyle a shared UI control slot (or a raw input/textarea). */
export function findControlSkinSelectors(rules: CssRule[]): string[] {
  const out: string[] = [];
  for (const rule of rules) {
    for (const selector of rule.selectors) {
      const targetsSlot = /\[data-slot=/.test(selector);
      const targetsRawField = /\b(input|textarea)\b/.test(selector.replace(/:not\([^)]*\)/g, ''));
      if (targetsSlot || targetsRawField) out.push(selector);
    }
  }
  return out.sort();
}

/** Unlayered app-shell overlay color overrides by `data-slot`. */
export function findOverlayOverrides(rules: CssRule[]): string[] {
  const out: string[] = [];
  for (const rule of rules) {
    for (const selector of rule.selectors) {
      if (/\[data-slot=['"](dialog|drawer|sheet|alert-dialog)-overlay['"]\]/.test(selector)) out.push(selector);
    }
  }
  return out.sort();
}

/** Every class / data-slot name introduced by a utilities-layer rule. */
export function findUtilityVocabulary(rules: CssRule[]): string[] {
  const names = new Set<string>();
  for (const rule of rules) {
    if (rule.layer !== 'utilities') continue;
    for (const selector of rule.selectors) {
      for (const m of selector.matchAll(/\.([a-zA-Z_][\w-]*)/g)) names.add(m[1]);
      for (const m of selector.matchAll(/\[data-slot='([^']+)'\]/g)) names.add(`data-slot:${m[1]}`);
    }
  }
  return [...names].sort();
}


export const countBy = (items: string[]): Map<string, number> => {
  const map = new Map<string, number>();
  for (const item of items) map.set(item, (map.get(item) ?? 0) + 1);
  return map;
};
