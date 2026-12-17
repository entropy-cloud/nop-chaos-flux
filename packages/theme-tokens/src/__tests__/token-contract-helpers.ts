// Pure helpers for the M1-WI4 theme-token contract test (kept out of the test file for the 500-line budget).

export const EXPECTED_COLOR_KEYS = [
  'accent',
  'accent-foreground',
  'background',
  'border',
  'card',
  'card-foreground',
  'danger',
  'danger-foreground',
  'destructive',
  'destructive-foreground',
  'foreground',
  'info',
  'info-foreground',
  'input',
  'muted',
  'muted-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'ring',
  'secondary',
  'secondary-foreground',
  'secondary-surface',
  'secondary-surface-hover',
  'sidebar',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-ring',
  'success',
  'success-bg',
  'success-foreground',
  'warning',
  'warning-bg',
  'warning-foreground',
] as const;

export const THEME_SELECTORS = [
  ":root[data-theme='classic'][data-mode='light']",
  ":root[data-theme='classic'][data-mode='dark']",
  ":root[data-theme='glass'][data-mode='light']",
  ":root[data-theme='glass'][data-mode='dark']",
] as const;

export const BARE_HSL_CHANNEL = /^\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%$/;

function maskCss(css: string): string {
  const chars = css.split('');
  let index = 0;
  while (index < css.length) {
    if (css[index] === '/' && css[index + 1] === '*') {
      chars[index] = ' ';
      chars[index + 1] = ' ';
      index += 2;
      while (index < css.length && !(css[index] === '*' && css[index + 1] === '/')) {
        if (css[index] !== '\n' && css[index] !== '\r') chars[index] = ' ';
        index += 1;
      }
      if (index < css.length) {
        chars[index] = ' ';
        if (index + 1 < css.length) chars[index + 1] = ' ';
        index += 2;
      }
      continue;
    }
    if (css[index] === '"' || css[index] === "'") {
      const quote = css[index];
      chars[index] = ' ';
      index += 1;
      while (index < css.length) {
        if (css[index] === '\\') {
          chars[index] = ' ';
          index += 1;
          if (index < css.length) {
            if (css[index] !== '\n' && css[index] !== '\r') chars[index] = ' ';
            index += 1;
          }
          continue;
        }
        if (css[index] === quote) {
          chars[index] = ' ';
          index += 1;
          break;
        }
        if (css[index] !== '\n' && css[index] !== '\r') chars[index] = ' ';
        index += 1;
      }
      continue;
    }
    index += 1;
  }
  return chars.join('');
}

interface CssBlock {
  prelude: string;
  maskedPrelude: string;
  maskedBody: string;
}

function findBlockEnd(masked: string, open: number): number {
  let depth = 0;
  for (let index = open; index < masked.length; index += 1) {
    if (masked[index] === '{') depth += 1;
    else if (masked[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

export function scanCssBlocks(css: string, masked = maskCss(css)): CssBlock[] {
  const blocks: CssBlock[] = [];
  const walk = (start: number, end: number): void => {
    let index = start;
    let preludeStart = start;
    while (index < end) {
      const char = masked[index];
      if (char === '{') {
        const close = findBlockEnd(masked, index);
        if (close < 0 || close > end) {
          index += 1;
          continue;
        }
        blocks.push({
          prelude: css.slice(preludeStart, index).trim(),
          maskedPrelude: masked.slice(preludeStart, index).trim(),
          maskedBody: masked.slice(index + 1, close),
        });
        walk(index + 1, close);
        index = close + 1;
        preludeStart = index;
        continue;
      }
      if (char === ';' || char === '}') preludeStart = index + 1;
      index += 1;
    }
  };
  walk(0, masked.length);
  return blocks;
}

export function parseTokenDeclarations(maskedBody: string): Map<string, string> {
  const declarations = new Map<string, string>();
  let depth = 0;
  let current = '';
  const flush = (): void => {
    const colon = current.indexOf(':');
    if (colon >= 0) {
      const name = current.slice(0, colon).trim();
      if (/^--[a-z0-9-]+$/i.test(name)) declarations.set(name, current.slice(colon + 1).trim());
    }
    current = '';
  };
  for (const char of maskedBody) {
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    if (char === ';' && depth === 0) flush();
    else current += char;
  }
  flush();
  return declarations;
}

export function isGlobalRootSelector(prelude: string): boolean {
  return prelude.split(',').some((rawSelector) => {
    const selector = rawSelector.trim();
    if (!selector.startsWith(':root')) return false;
    const rest = selector.slice(':root'.length);
    return rest.length === 0 || /^(?:\[[^\]]*\]|:[a-z-]+(?:\([^)]*\))?)+$/i.test(rest);
  });
}

export function isThemeBlock(maskedPrelude: string): boolean {
  return /^@theme\b/.test(maskedPrelude);
}

export function colorMapping(maskedBody: string): Map<string, string> {
  const mapping = new Map<string, string>();
  for (const [name, value] of parseTokenDeclarations(maskedBody)) {
    if (name.startsWith('--color-')) mapping.set(name.slice('--color-'.length), value);
  }
  return mapping;
}

export function resolveTokenValue(
  state: Map<string, string>,
  token: string,
  stack: string[] = [],
): string | null {
  if (stack.includes(token)) return null;
  const raw = state.get(token);
  if (raw === undefined) return null;
  let failed = false;
  const value = raw.replace(/var\(\s*(--[a-z0-9-]+)\s*\)/gi, (_, reference: string) => {
    const resolved = resolveTokenValue(state, reference, [...stack, token]);
    if (resolved === null) {
      failed = true;
      return `var(${reference})`;
    }
    return resolved;
  });
  return failed ? null : value.replace(/\s+/g, ' ').trim();
}

export const SHARED_GEOMETRY =
  /^--(?:radius(?:-(?:sm|md|lg|xl))?|(?:shadow|space|table|overlay)-[a-z0-9-]+)$/;

const HOST_TOKEN = /^--host-[a-z0-9-]+$/;
const PAGE_TOKEN = /^--(?:at|nt|sd|repl|page)-[a-z0-9-]+$/;
// M1-WI5 sanctioned control-semantic tokens (geometry, density, typography).
// They may be overridden by a non-global host/page scope but never on :root.
const CONTROL_TOKEN = /^--(?:control|field|fieldset|selection|switch)-[a-z0-9-]+$/;
const SHARED_FIXTURE_NAMES = new Set([
  '--background',
  '--foreground',
  '--primary',
  '--radius',
  '--radius-sm',
  '--sidebar',
  '--sidebar-foreground',
]);

export function validateHostExtension(extension: {
  tokens: Record<string, string>;
  colorMappings: Record<string, string>;
}): string[] {
  const issues: string[] = [];
  const declared = new Set<string>();
  for (const [alias, token] of Object.entries(extension.tokens)) {
    if (!HOST_TOKEN.test(token)) issues.push(`host token ${alias} must use the --host-* namespace`);
    declared.add(token);
  }
  for (const [key, value] of Object.entries(extension.colorMappings)) {
    const full = /^var\((--[a-z0-9-]+)\)$/.exec(value);
    const channel = /^hsl\(var\((--[a-z0-9-]+)\)\)$/.exec(value);
    const reference = full?.[1] ?? channel?.[1];
    if (!reference) {
      issues.push(
        `host color mapping ${key} must be var(--host-*) or hsl(var(--host-*)) with an explicit format`,
      );
      continue;
    }
    if (!HOST_TOKEN.test(reference))
      issues.push(`host color mapping ${key} must reference --host-*`);
    if (!declared.has(reference)) {
      issues.push(`host color mapping ${key} references undeclared token ${reference}`);
    }
  }
  return issues;
}

export function validatePageSkinDeclaration(
  selector: string,
  declarations: Record<string, string>,
): string[] {
  const issues: string[] = [];
  const global = selector.split(',').some((candidate) => isGlobalRootSelector(candidate));
  for (const name of Object.keys(declarations)) {
    if (SHARED_FIXTURE_NAMES.has(name)) {
      issues.push(`${name} is a shared theme-tokens-owned token; page scopes may not redefine it`);
      continue;
    }
    if (CONTROL_TOKEN.test(name)) {
      if (global)
        issues.push(
          `control token ${name} must be scoped to a non-global host/page container; global :root overrides are forbidden`,
        );
      continue;
    }
    if (PAGE_TOKEN.test(name)) {
      if (global)
        issues.push(`new global brand token ${name} must be declared inside a page scope`);
      continue;
    }
    if (HOST_TOKEN.test(name)) {
      if (global) issues.push(`new global host token ${name} must be declared inside a host scope`);
      continue;
    }
    issues.push(`page skin token ${name} must use a page namespace prefix`);
  }
  return issues;
}
