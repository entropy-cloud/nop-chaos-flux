/**
 * Pure detectors for the M1-WI8 selection/content/menu skin contract.
 *
 * Kept separate from the test file so the negative fixtures exercise the same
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

/** True when the carrier consumes a token directly or via `utility-(--token)`. */
export function tokenConsumed(css: string, token: string): boolean {
  return (
    css.includes(`var(${token})`) ||
    new RegExp(`\\(${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`).test(css)
  );
}

/** True when a rule line already contains the `!important` marker. */
export function hasImportant(css: string): boolean {
  // Both the legacy `!important` spelling and Tailwind's trailing `!`
  // important modifier count; the carrier forbids either.
  return /!\s*important|![;}\s]/.test(stripComments(css));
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
export function classStrings(source: string): string[] {
  const out = new Set<string>();
  const scanExpression = (start: number, open: string, close: string): void => {
    let depth = 0;
    for (let i = start; i < source.length; i++) {
      const char = source[i]!;
      if (char === "'" || char === '"' || char === '`') {
        // Skip the whole literal; quote state is unnecessary because the end
        // is resolved in one step.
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

/**
 * Menu skin selectors must be marker-first: a selector that starts from a
 * `[data-slot=...]` menu hook without any `nop-ui-*` marker is caller
 * overridable and therefore a regression.
 */
export function dataSlotOnlyMenuSelectors(css: string): string[] {
  const offenders: string[] = [];
  for (const match of stripComments(css).matchAll(/([^{}]+)\{/g)) {
    const selector = match[1]!.trim();
    if (selector.startsWith('@')) continue;
    if (!/\[data-slot[~|^$*]?=/.test(selector)) continue;
    if (!/data-slot[~|^$*]?=["']?(?:dropdown-menu|context-menu|menubar|command)/.test(selector)) {
      continue;
    }
    if (!selector.includes('nop-ui-')) offenders.push(selector);
  }
  return offenders;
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
