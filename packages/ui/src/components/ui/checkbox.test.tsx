import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Checkbox } from './checkbox.js';

afterEach(cleanup);

describe('Checkbox', () => {
  it('renders with checkbox role and data-slot', () => {
    render(<Checkbox />);

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toBeTruthy();
    expect(checkbox.getAttribute('data-slot')).toBe('checkbox');
  });

  it('defaults to square shape', () => {
    render(<Checkbox />);
    expect(screen.getByRole('checkbox').getAttribute('data-shape')).toBe('square');
  });

  it('renders circle shape with data-shape attribute', () => {
    render(<Checkbox shape="circle" />);
    const el = screen.getByRole('checkbox');
    expect(el.getAttribute('data-shape')).toBe('circle');
    // M1-WI8: the shape skin lives in the components carrier.
    const css = readFileSync('src/styles/components.css', 'utf8');
    expect(css).toMatch(/\.nop-ui-checkbox\[data-shape='circle'\] \{[^}]*rounded-full/);
  });
});
