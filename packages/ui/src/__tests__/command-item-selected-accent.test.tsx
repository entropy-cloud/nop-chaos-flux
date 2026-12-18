import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Command, CommandItem, CommandList } from '../components/ui/command.js';

afterEach(() => {
  cleanup();
});

// G6-R2-视角10-01 (plan 489 Phase 1): CommandItem's selected state must join
// the accent-highlight family (Select/Combobox use bg-accent), not bg-muted.
describe('CommandItem selected highlight family parity', () => {
  it('uses bg-accent for the selected state and never bg-muted', () => {
    render(
      <Command>
        <CommandList>
          <CommandItem value="alpha">Alpha</CommandItem>
        </CommandList>
      </Command>,
    );

    const item = document.querySelector('[data-slot="command-item"]');
    expect(item).toBeTruthy();
    expect(item?.className).toContain('nop-ui-command-item');
    // M1-WI8: the selected-state skin lives in the components carrier.
    const css = readFileSync('src/styles/components.css', 'utf8');
    const rule = css.match(/\.nop-ui-command-item \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('data-selected:bg-accent');
    expect(rule).not.toContain('data-selected:bg-muted');
  });
});
