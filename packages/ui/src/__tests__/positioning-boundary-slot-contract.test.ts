import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Post-terminal CSS audit B3: every rent-paying boundary wrapper in the ui
// library must declare its role with data-slot (renderer-markers-and-selectors.md
// Structural Flatness Contract). Positioner/Popup pairs are positioning
// boundaries (rent type 4) — the Popup side already declared slots; the
// Positioner side was the unnamed-wrapper defect.

const selectSource = readFileSync('src/components/ui/select.tsx', 'utf8');
const comboboxSource = readFileSync('src/components/ui/combobox.tsx', 'utf8');

describe('ui positioning-boundary slot contract (post-terminal audit B3)', () => {
  it('select Positioner declares data-slot="select-positioner"', () => {
    expect(selectSource).toMatch(/<SelectPrimitive\.Positioner\s+data-slot="select-positioner"/);
  });

  it('combobox Positioner declares data-slot="combobox-positioner"', () => {
    expect(comboboxSource).toMatch(
      /<ComboboxPrimitive\.Positioner\s+data-slot="combobox-positioner"/,
    );
  });
});
