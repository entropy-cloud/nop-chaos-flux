import { readFileSync } from 'node:fs';
import { familyHas } from '../../__tests__/overlay-family-skin-contract-helpers.js';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/components/ui/alert-dialog.tsx', 'utf8');
const carrierCss = readFileSync('src/styles/components.css', 'utf8');

describe('AlertDialog overlay token contract', () => {
  it('uses token-backed overlay chrome instead of hardcoded black alpha', () => {
    expect(source).toContain('nop-ui-alert-dialog-overlay');
    expect(source).not.toContain('bg-surface-overlay');
    expect(source).not.toContain('bg-black/10');
    expect(familyHas(carrierCss, '.nop-ui-alert-dialog-overlay', 'background-color: var(--surface-overlay)')).toBe(true);
  });
});
