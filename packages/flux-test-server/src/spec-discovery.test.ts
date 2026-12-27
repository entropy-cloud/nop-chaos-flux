import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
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

describe('collectSpecFiles --dir discovery (regression: empty specs array)', () => {
  it('walks dir when spec is an empty array (parseArgs default)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-spec-'));
    try {
      fs.writeFileSync(path.join(tmp, 'a.flux-spec.ts'), '');
      fs.mkdirSync(path.join(tmp, 'nested'));
      fs.writeFileSync(path.join(tmp, 'nested', 'b.flux-spec.ts'), '');
      fs.writeFileSync(path.join(tmp, 'notes.txt'), '');
      const files = collectSpecFiles({ spec: [], dir: tmp });
      expect(files.map((f) => path.basename(f))).toEqual(['a.flux-spec.ts', 'b.flux-spec.ts']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('walks dir when spec is absent', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-spec-'));
    try {
      fs.writeFileSync(path.join(tmp, 'c.flux-spec.ts'), '');
      const files = collectSpecFiles({ dir: tmp });
      expect(files.map((f) => path.basename(f))).toEqual(['c.flux-spec.ts']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
