import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Post-terminal CSS audit A8: the repo dark trigger is defined twice by
// necessity — the preset owns the JS config (`darkMode: ['selector', …]`)
// while components.css must re-state it as a `@custom-variant` because
// `@reference` does not carry JS config into the compiled carrier. Nothing
// else syncs the two; this contract fails if either side drifts.

const uiRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(uiRoot, '../..');

const carrierCss = readFileSync(join(uiRoot, 'styles/components.css'), 'utf8');
const presetSource = readFileSync(join(repoRoot, 'tailwind-preset/src/index.ts'), 'utf8');

describe('dark trigger dual-definition sync contract (post-terminal audit A8)', () => {
  it('keeps the preset JS config on the data-mode attribute trigger', () => {
    expect(presetSource).toContain("darkMode: ['selector', '[data-mode=\"dark\"]']");
  });

  it('keeps the components.css @custom-variant on the same data-mode trigger', () => {
    const customVariant = carrierCss
      .split('\n')
      .find((line) => line.includes('@custom-variant dark'));
    expect(customVariant, 'missing @custom-variant dark in components.css').toBeDefined();
    expect(customVariant).toContain("[data-mode='dark']");
  });

  it('uses the data-mode attribute with the same value on both sides (quote-style agnostic)', () => {
    const presetTrigger = presetSource.match(/darkMode:\s*\['selector',\s*'([^']+)'/)?.[1];
    const carrierTrigger = carrierCss
      .match(/@custom-variant dark\s*\(&[^;]*\[data-mode='([^']+)'\]/)?.[1];
    expect(presetTrigger).toBe('[data-mode="dark"]');
    expect(carrierTrigger).toBe('dark');
    expect(presetTrigger).toContain(`"${carrierTrigger}"`);
    expect(carrierCss.match(/@custom-variant dark/g)?.length).toBe(1);
  });
});
