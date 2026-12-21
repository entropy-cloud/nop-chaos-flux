/**
 * Pure detectors for the M1-WI7 control default-skin contract.
 *
 * Kept separate from the test file so the negative fixtures exercise the same
 * logic as the live assertions (a detector that never runs is not a contract).
 */

/** Return the first `selector { body }` rule for an exact selector. */
export function findRule(css: string, selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${escaped} \\{[^}]*\\}`).exec(css)?.[0];
}

/** True when the carrier consumes a token directly or via `utility-(--token)`. */
export function tokenConsumed(css: string, token: string): boolean {
  return (
    css.includes(`var(${token})`) ||
    new RegExp(`\\(${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`).test(css)
  );
}

/** True when a TSX source still carries a default Tailwind utility string. */
export function hasDefaultUtility(source: string): boolean {
  return /'(?:bg|text|h-\d|px|py|rounded|gap)-[\w.[-][^']*'/.test(source);
}

/** True when a rule line already contains the `!important` marker. */
export function hasImportant(css: string): boolean {
  return /!\s*important/.test(css);
}
