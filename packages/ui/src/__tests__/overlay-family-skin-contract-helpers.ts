/**
 * Pure detectors for the M1-WI9 overlay-family skin contract.
 *
 * Kept separate from the test file so negative fixtures exercise the same
 * logic as the live assertions (a detector that never runs is not a contract).
 */

/** Strip CSS comments so a comment cannot satisfy or hide a declaration. */
export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

/** Return the first `selector { body }` rule for an exact selector. */
export function findRule(css: string, selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${escaped} \\{[^}]*\\}`).exec(stripComments(css))?.[0];
}

/**
 * All rule bodies whose selector prelude contains `fragment`. Handles grouped
 * `:is(...)` selectors; at-rule blocks (media/keyframes) are skipped because
 * their prelude starts with `@`.
 */
export function ruleBodiesFor(css: string, fragment: string): string[] {
  const bodies: string[] = [];
  for (const match of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1]!.trim();
    if (selector.startsWith('@')) continue;
    if (selector.includes(fragment)) bodies.push(match[2]!);
  }
  return bodies;
}

/** True when any rule containing `fragment` also contains `declaration`. */
export function familyHas(css: string, fragment: string, declaration: string): boolean {
  return ruleBodiesFor(css, fragment).some((body) => body.includes(declaration));
}

/** First selector prelude that contains every marker (grouped shared rules). */
export function selectorGroupContaining(css: string, markers: readonly string[]): string | undefined {
  for (const match of stripComments(css).matchAll(/([^{}]+)\{/g)) {
    const selector = match[1]!.trim();
    if (selector.startsWith('@')) continue;
    if (markers.every((marker) => selector.includes(marker))) return selector;
  }
  return undefined;
}

/** True when a declaration already carries the `!important` marker. */
export function hasImportant(css: string): boolean {
  // Both the legacy `!important` spelling and Tailwind's trailing `!`
  // important modifier count; the carrier forbids either.
  return /!\s*important|![;}\s]/.test(stripComments(css));
}

/** True when the carrier consumes a token directly or via `utility-(--token)`. */
export function tokenConsumed(css: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.includes(`var(${token})`) || new RegExp(`\\(${escaped}\\)`).test(css);
}

/** Remove JS/TS comments (keeping `https://`-style strings intact). */
export function stripSourceComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

const TOKEN_SPLIT = /\s+/;

function quoteEnd(source: string, start: number, quote: string): number {
  for (let i = start + 1; i < source.length; i++) {
    if (source[i] === '\\') {
      i++;
      continue;
    }
    if (source[i] === quote) return i;
  }
  return source.length;
}

/**
 * Quoted string literals that are actually class lists: everything inside
 * `cn(...)` / `cva(...)` and `className="..."` / `className={...}`. Scanning the
 * whole file would also pick up import paths, directives and prop values.
 */
export function classStrings(rawSource: string): string[] {
  const source = stripSourceComments(rawSource);
  const out = new Set<string>();
  const scanExpression = (start: number, open: string, close: string): void => {
    let depth = 0;
    for (let i = start; i < source.length; i++) {
      const char = source[i]!;
      if (char === "'" || char === '"' || char === '`') {
        const end = quoteEnd(source, i, char);
        out.add(source.slice(i + 1, end));
        i = end;
        continue;
      }
      if (char === open) depth++;
      else if (char === close) {
        depth--;
        if (depth === 0) return;
      }
    }
  };
  for (const match of source.matchAll(/\b(?:cn|cva)\(/g)) {
    scanExpression(match.index! + match[0].length - 1, '(', ')');
  }
  for (const match of source.matchAll(/className=/g)) {
    let i = match.index! + match[0].length;
    while (/\s/.test(source[i] ?? '')) i++;
    if (source[i] === '{') scanExpression(i, '{', '}');
    else if (source[i] === "'" || source[i] === '"' || source[i] === '`') {
      const end = quoteEnd(source, i, source[i]!);
      out.add(source.slice(i + 1, end));
    }
  }
  return [...out];
}

/**
 * Class-like tokens, excluding project markers (`nop-*`), state markers
 * (`peer`, `group/*`) and data attribute names. Everything else must be
 * explicitly allowlisted by the caller.
 */
export function classTokens(source: string): string[] {
  const tokens = new Set<string>();
  for (const classes of classStrings(source)) {
    for (const token of classes.split(TOKEN_SPLIT)) {
      if (!token) continue;
      if (/^nop-[a-z0-9-]+$/.test(token)) continue;
      if (token === 'peer' || token === 'group' || /^group\/[a-z0-9-]+$/.test(token)) continue;
      if (/^(?:data|aria)-/.test(token)) continue;
      tokens.add(token);
    }
  }
  return [...tokens].sort();
}

/** Tokens in a source file that are neither markers nor explicitly allowed. */
export function disallowedUtilities(source: string, allowed: readonly string[]): string[] {
  const allow = new Set(allowed);
  return classTokens(source).filter((token) => !allow.has(token));
}

/** Every `!`-important class token in a source file (per-occurrence table). */
export function importantTokens(source: string): string[] {
  const tokens = new Set<string>();
  for (const classes of classStrings(source)) {
    for (const token of classes.split(TOKEN_SPLIT)) {
      if (token.endsWith('!')) tokens.add(token);
    }
  }
  return [...tokens].sort();
}

/**
 * Overlay skin selectors must be marker-first: a selector that starts from a
 * `[data-slot=...]` overlay hook without any `nop-ui-*` marker is caller
 * overridable and therefore a regression.
 */
export function dataSlotOnlyOverlaySelectors(css: string): string[] {
  const offenders: string[] = [];
  for (const match of stripComments(css).matchAll(/([^{}]+)\{/g)) {
    const selector = match[1]!.trim();
    if (selector.startsWith('@')) continue;
    if (!/\[data-slot[~|^$*]?=/.test(selector)) continue;
    if (
      !/data-slot[~|^$*]?=["']?(?:dialog|sheet|drawer|alert-dialog|popover|hover-card|tooltip|navigation-menu)/.test(
        selector,
      )
    ) {
      continue;
    }
    if (!selector.includes('nop-ui-')) offenders.push(selector);
  }
  return offenders;
}

const PRESET_DEPENDENT =
  /^(?:rounded(?:-[a-z]{1,2})?-(?:sm|md|lg|xl)|shadow(?:-(?:xs|sm|md|lg|xl|primary|primary-md))?)$/;

/**
 * Bare radius/shadow utilities inside `@apply` lists. The carrier references
 * only tailwindcss + theme-tokens, so preset-overridden values silently fall
 * back to Tailwind defaults; explicit resolved values are required instead.
 */
export function presetDependentUtilityTokens(css: string): string[] {
  const found = new Set<string>();
  for (const match of stripComments(css).matchAll(/@apply\s+([^;]+);/g)) {
    for (const token of match[1]!.split(TOKEN_SPLIT)) {
      if (PRESET_DEPENDENT.test(token)) found.add(token);
    }
  }
  return [...found].sort();
}

/**
 * Members of the first grouped selector (`:is(...)` / `:where(...)`) whose
 * prelude contains `fragment`. Used to pin exactly which families share a
 * grouped rule (a family added to the wrong group is detected).
 */
export function groupedSelectorMembers(css: string, fragment: string): string[] {
  for (const match of stripComments(css).matchAll(/([^{}]+)\{/g)) {
    const selector = match[1]!.trim();
    if (selector.startsWith('@') || !selector.includes(fragment)) continue;
    const group = /:(?:is|where)\(([^)]*)\)/.exec(selector);
    if (!group) continue;
    return group[1]!
      .split(',')
      .map((member) => member.trim())
      .filter(Boolean);
  }
  return [];
}

/** Marker names declared in a source file (`nop-ui-*` only). */
export function uiMarkers(source: string): string[] {
  const markers = new Set<string>();
  for (const match of source.matchAll(/nop-ui-[a-z0-9-]+/g)) markers.add(match[0]);
  return [...markers].sort();
}
