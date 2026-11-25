import { describe, expect, it } from 'vitest';
import { buildAxeRunExpression, resolveAxeSource, resetAxeSourceCache } from './axe-runner.js';

describe('axe-runner (ft.axe bridge)', () => {
  it('resolves the axe-core bundle through the explicit devDependency (pnpm-safe)', () => {
    resetAxeSourceCache();
    const source = resolveAxeSource();
    expect(source.length).toBeGreaterThan(100_000);
    expect(source).toContain('axe');
  });

  it('buildAxeRunExpression withTags → runOnly tags', () => {
    const expr = buildAxeRunExpression({ withTags: ['wcag2a', 'wcag2aa'] });
    expect(expr).toContain("type: 'tags'");
    expect(expr).toContain('"wcag2a"');
    expect(expr).toContain('axe.run(document');
    expect(expr).toContain('nodeCount: v.nodes.length');
  });

  it('buildAxeRunExpression withRules wins over withTags (AxeBuilder parity)', () => {
    const expr = buildAxeRunExpression({ withTags: ['wcag2a'], withRules: ['image-alt'] });
    expect(expr).toContain("type: 'rule'");
    expect(expr).toContain('"image-alt"');
    expect(expr).not.toContain("type: 'tags'");
  });

  it('buildAxeRunExpression without options omits runOnly', () => {
    expect(buildAxeRunExpression({})).not.toContain('runOnly');
  });
});
