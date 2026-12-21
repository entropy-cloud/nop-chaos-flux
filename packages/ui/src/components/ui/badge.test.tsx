import React from 'react';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge, badgeVariants } from './badge.js';

describe('Badge', () => {
  it('renders text content as a span element', () => {
    render(<Badge>Test Badge</Badge>);

    const badge = screen.getByText('Test Badge');
    expect(badge).toBeTruthy();
    expect(badge.tagName.toLowerCase()).toBe('span');
  });

  it('applies variant class', () => {
    render(<Badge variant="destructive">Error</Badge>);

    const badge = screen.getByText('Error');
    expect(badge.className).toContain('destructive');
  });
});

// G6-视角7-01 (plan 489 Phase 1): badge success/warning variants must resolve
// through the design tokens (--success/--warning), never the raw emerald/amber
// palette classes. M1-WI8: the skin lives in the components carrier; the helper
// returns stable markers, so the token check reads the carrier rule.
const carrierCss = readFileSync('src/styles/components.css', 'utf8');
const carrierRule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return carrierCss.match(new RegExp(`${escaped} \\{[^}]*\\}`))?.[0] ?? '';
};

describe('Badge token variants', () => {
  it('success variant uses success token classes', () => {
    const classes = badgeVariants({ variant: 'success' });
    expect(classes).toContain('nop-ui-badge-variant-success');
    const rule = carrierRule('.nop-ui-badge-variant-success');
    expect(rule).toContain('bg-success/15');
    expect(rule).toContain('text-success');
    expect(rule).toContain('dark:bg-success/20');
    expect(classes).not.toMatch(/emerald/);
    expect(rule).not.toMatch(/emerald/);
  });

  it('warning variant uses warning token classes', () => {
    const classes = badgeVariants({ variant: 'warning' });
    expect(classes).toContain('nop-ui-badge-variant-warning');
    const rule = carrierRule('.nop-ui-badge-variant-warning');
    expect(rule).toContain('bg-warning/15');
    expect(rule).toContain('text-warning');
    expect(rule).toContain('dark:bg-warning/20');
    expect(classes).not.toMatch(/amber/);
    expect(rule).not.toMatch(/amber/);
  });

  it('renders success/warning badges without palette literals in the class attribute', () => {
    render(
      <>
        <Badge variant="success">ok</Badge>
        <Badge variant="warning">warn</Badge>
      </>,
    );
    for (const badge of screen.getAllByText(/^(ok|warn)$/)) {
      expect(badge.className).not.toMatch(/emerald|amber/);
    }
  });
});
