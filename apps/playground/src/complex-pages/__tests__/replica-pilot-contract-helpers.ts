import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * M1-WI14 replica-pilot contract helpers (plan
 * docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md).
 *
 * Source contract for the three pilot replicas (airtable / notion / sundial):
 * - shared base tokens in a pilot scope are only the registered light-isolation
 *   sets (a light-only replica pins them so global dark cannot repaint it);
 * - no `.xx-dialog` token block duplicates the `.xx-root` token block (real
 *   visual declarations on `.xx-dialog` stay; M1-WI6 portals inherit the scope);
 * - `!important` declarations and recreated shared-control selectors only ever
 *   shrink: every live entry must be registered below with owner/reason/count;
 * - no global `:root` brand tokens.
 *
 * Registered exceptions are deliberate debt, not a rubber stamp: lowering a
 * count means updating the registry and its frozen total in the same change.
 */

import { SHARED_BASE_TOKENS, type PilotId } from './replica-pilot-contract-registry';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SRC = path.resolve(here, '../..');

export const PILOT_FILES: Record<PilotId, { css: string; rootClass: string; dialogClass: string }> =
  {
    airtable: {
      css: 'airtable-replica/airtable-replica.css',
      rootClass: 'at-root',
      dialogClass: 'at-dialog',
    },
    notion: {
      css: 'notion-replica/notion-replica.css',
      rootClass: 'nt-root',
      dialogClass: 'nt-dialog',
    },
    sundial: {
      css: 'sundial-replica/sundial-replica.css',
      rootClass: 'sd-root',
      dialogClass: 'sd-dialog',
    },
  };

// ── Minimal CSS parser (comments, nested conditional at-rules, declarations) ──

export interface CssDeclaration {
  property: string;
  value: string;
  important: boolean;
}

export interface CssRule {
  selectorText: string;
  selectors: string[];
  declarations: CssDeclaration[];
  line: number;
}

export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (chunk) => chunk.replace(/[^\n]/g, ' '));
}

export function skipString(text: string, index: number): number {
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

export function splitTopLevel(text: string, separator: string): string[] {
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

export function normalizeSelector(selector: string): string {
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
    if (
      pendingSpace &&
      out &&
      !',>+~)'.includes(ch) &&
      !',>+~'.includes(out[out.length - 1] ?? '')
    ) {
      out += ' ';
    }
    pendingSpace = false;
    out += ch;
    i += 1;
  }
  return out.trim();
}

export function parseDeclarations(body: string): CssDeclaration[] {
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
  const walk = (chunk: string, offset: number): void => {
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
          if (!['keyframes', 'font-face', 'property', 'page'].includes(name)) {
            walk(body, offset + i + 1);
          }
        } else {
          rules.push({
            selectorText: normalizeSelector(prelude),
            selectors: splitTopLevel(prelude, ',').map(normalizeSelector),
            declarations: parseDeclarations(body),
            line: text.slice(0, offset + start).split('\n').length,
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

export const readPilotCss = (id: PilotId): CssRule[] =>
  parseCss(readFileSync(path.join(SRC, PILOT_FILES[id].css), 'utf8'));

// ── Registry ─────────────────────────────────────────────────────────────────

// ── Detectors ───────────────────────────────────────────────────────────────

export const sum = (entries: [string, number, ...unknown[]][]): number =>
  entries.reduce((total, [, count]) => total + count, 0);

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
      if (declaration.property.startsWith('--')) {
        rootTokens.set(declaration.property, declaration.value);
      }
    }
  }
  const violations: string[] = [];
  for (const rule of rules) {
    // A re-introduced block may be combined (`.at-root, .at-dialog { … }`):
    // flag when ANY alternative targets the dialog scope.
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

/** Shared base token declarations anywhere in a pilot file. */
export function findSharedBaseTokenDeclarations(
  rules: CssRule[],
): { selector: string; token: string; line: number }[] {
  const out: { selector: string; token: string; line: number }[] = [];
  for (const rule of rules) {
    for (const declaration of rule.declarations) {
      if (!declaration.property.startsWith('--')) continue;
      const token = declaration.property.slice(2);
      if (SHARED_BASE_TOKENS.includes(token)) {
        out.push({ selector: rule.selectorText, token, line: rule.line });
      }
    }
  }
  return out;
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
  return out;
}

export function findImportantDeclarations(rules: CssRule[]): string[] {
  const out: string[] = [];
  for (const rule of rules) {
    for (const declaration of rule.declarations) {
      if (declaration.important) out.push(rule.selectorText);
    }
  }
  return out;
}

/** Brand tokens declared on a global `:root` (the theme-tokens-owned root). */
export function findGlobalBrandTokenDeclarations(rules: CssRule[]): string[] {
  const violations: string[] = [];
  for (const rule of rules) {
    if (!rule.selectors.some((selector) => selector === ':root' || selector.startsWith(':root['))) {
      continue;
    }
    for (const declaration of rule.declarations) {
      if (/^--(at|nt|sd)-/.test(declaration.property)) {
        violations.push(`${declaration.property} on ${rule.selectorText}`);
      }
    }
  }
  return violations;
}

export const multiset = (entries: [string, number, ...unknown[]][]): string[] =>
  entries.flatMap(([selector, count]) => Array.from({ length: count }, () => selector)).sort();
