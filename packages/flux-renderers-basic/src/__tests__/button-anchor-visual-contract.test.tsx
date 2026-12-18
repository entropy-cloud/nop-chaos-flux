import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { BaseSchema } from '@nop-chaos/flux-core';
import { createBasicSchemaRenderer, env, formulaCompiler } from '../test-support.js';

// [G1-R2-视角2-01] (R2 consistency audit, P2): the `href` anchor branch used to
// render a bare <a> with only schema meta classes — variant/size fell out of the
// visual contract and the control degraded to a UA-default hyperlink.

function renderButton(schema: BaseSchema) {
  const SchemaRenderer = createBasicSchemaRenderer();
  return render(
    <SchemaRenderer
      schemaUrl="test://button-anchor-visual-contract"
      schema={{ type: 'page', body: [schema] }}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

afterEach(() => cleanup());

describe('[G1-R2-视角2-01] href anchor branch keeps the button visual contract', () => {
  it('anchor carries the variant visual weight (danger)', () => {
    renderButton({
      type: 'button',
      label: 'Docs',
      href: 'https://example.com',
      variant: 'danger',
      testid: 'anchor-btn',
    } as BaseSchema);
    const anchor = screen.getByText('Docs').closest('a')!;
    expect(anchor.getAttribute('href')).toBe('https://example.com');
    // M1-WI7: variant weight rides the stable markers; the colored rules are
    // pinned against the components layer in the UI skin contract test.
    expect(anchor.getAttribute('data-variant')).toBe('danger');
    expect(anchor.className).toContain('nop-button-variant-danger');
  });

  it('anchor carries the size geometry (lg => --control-height-lg)', () => {
    renderButton({
      type: 'button',
      label: 'Docs',
      href: 'https://example.com',
      size: 'lg',
      testid: 'anchor-btn',
    } as BaseSchema);
    const anchor = screen.getByText('Docs').closest('a')!;
    expect(anchor.getAttribute('data-size')).toBe('lg');
    expect(anchor.className).toContain('nop-button-size-lg');
  });

  it('anchor keeps the shared button baseline (shape/focus/haptic tokens)', () => {
    renderButton({
      type: 'button',
      label: 'Docs',
      href: 'https://example.com',
      variant: 'outline',
      testid: 'anchor-btn',
    } as BaseSchema);
    const anchor = screen.getByText('Docs').closest('a')!;
    expect(anchor.className).toContain('nop-button');
    expect(anchor.className).toContain('nop-button-variant-outline');
    expect(anchor.className).toContain('nop-haptic');
  });

  it('regular button branch is unchanged (no regression)', () => {
    renderButton({ type: 'button', label: 'Plain', testid: 'plain-btn' });
    const button = screen.getByRole('button', { name: 'Plain' });
    expect(button.getAttribute('data-variant')).toBe('default');
    expect(button.getAttribute('data-size')).toBe('default');
    expect(button.className).toContain('nop-button-variant-default');
  });
});
