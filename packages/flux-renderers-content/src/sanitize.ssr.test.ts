import { afterEach, describe, expect, it, vi } from 'vitest';
import { sanitizeHtml } from './sanitize.js';

describe('sanitizeHtml SSR fallback nested-tag bypass guard (arm6 P0-MA2.2-002)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('strips nested-tag XSS payloads and escapes residual angle brackets when window is undefined', () => {
    vi.stubGlobal('window', undefined);

    const nested = sanitizeHtml('<<script>script>alert(1)<</script>/script>');
    expect(nested).not.toContain('<script');
    expect(nested).not.toContain('</script');
    expect(nested).not.toContain('<');
    expect(nested).not.toContain('>');

    const unclosed = sanitizeHtml('<img src=x onerror=alert(1)');
    expect(unclosed).not.toContain('<img');
    expect(unclosed).not.toContain('<');

    const safeText = sanitizeHtml('<p>Hello <b>World</b></p>');
    expect(safeText).toBe('Hello World');
  });
});
