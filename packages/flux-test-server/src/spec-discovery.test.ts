import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectSpecFiles } from './spec-discovery.js';


describe('collectSpecFiles multi-spec', () => {
  it('resolves multiple spec paths deduped and sorted', () => {
    const files = collectSpecFiles({
      spec: ['z.flux-spec.ts', 'a.flux-spec.ts', 'z.flux-spec.ts'],
    });
    expect(files.length).toBe(2);
    expect(path.basename(files[0])).toBe('a.flux-spec.ts');
    expect(path.basename(files[1])).toBe('z.flux-spec.ts');
  });
});
