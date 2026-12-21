import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// vitest cwd = packages/ui; resolve repo-relative paths from there.
const readRepo = (relPath: string) => readFileSync(join('../../', relPath), 'utf8');
import { describe, expect, it } from 'vitest';
import { scanLayerAtRules } from './cascade-layer-contract-helpers.js';

/**
 * M1-WI11: package-owned shipped defaults live in @layer base, shared UI
 * primitives in @layer components. This contract pins the seven migrated files
 * and the wrapping invariants (single layer block, no unlayered top-level
 * rules, no extra multi-name layer statements).
 */
const MIGRATED: Record<string, 'base' | 'components'> = {
  'packages/flux-renderers-form/src/styles.css': 'base',
  'packages/flux-renderers-content/src/styles.css': 'base',
  'packages/flux-renderers-content/src/diff-view/diff-view.css': 'base',
  'packages/flux-renderers-layout/src/styles.css': 'base',
  'packages/flux-renderers-form-advanced/src/styles.css': 'base',
  'packages/ui/src/styles/table.css': 'components',
  'packages/ui/src/styles/mobile.css': 'components',
};

function masked(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''");
}

function topLevelUnlayeredRules(source: string): string[] {
  const text = masked(source);
  let depth = 0;
  let inLayer = 0;
  const found: string[] = [];
  let buffer = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const prelude = buffer.trim();
      buffer = '';
      depth += 1;
      const isLayer = /^@layer\b/.test(prelude.split('\n').pop()?.trim() ?? '');
      if (isLayer) inLayer += 1;
      else if (depth === 1 && prelude && !prelude.startsWith('@')) found.push(prelude);
    } else if (ch === '}') {
      depth -= 1;
      if (depth < 1) depth = 0;
      if (inLayer > 0 && depth < inLayer) inLayer = depth;
      buffer = '';
    } else if (ch === ';') {
      buffer = '';
    } else {
      buffer += ch;
    }
  }
  return found;
}

describe('M1-WI11 renderer/UI CSS layering contract', () => {
  it('wraps each migrated file in exactly one approved @layer block', () => {
    for (const [path, layer] of Object.entries(MIGRATED)) {
      const source = readRepo(path);
      const events = scanLayerAtRules(source);
      const blocks = events.filter((event) => event.kind === 'block');
      expect(blocks, path).toHaveLength(1);
      expect(blocks[0].names, path).toEqual([layer]);
      // no multi-name statement and no second layer statement
      expect(events.filter((event) => event.kind === 'statement'), path).toEqual([]);
      expect(source, path).toContain('M1-WI11: shipped defaults live in @layer');
    }
  });

  it('leaves no unlayered top-level rules in the migrated files', () => {
    for (const path of Object.keys(MIGRATED)) {
      expect(topLevelUnlayeredRules(readRepo(path)), path).toEqual([]);
    }
  });

  it('rejects unlayered / multi-name fixture shapes (negative)', () => {
    expect(topLevelUnlayeredRules('.x { color: red; }')).toEqual(['.x']);
    expect(topLevelUnlayeredRules('@layer base { .x { color: red; } }')).toEqual([]);
    const multi = scanLayerAtRules('@layer base, components;\n@layer base { .x {} }');
    expect(multi.filter((event) => event.kind === 'statement')[0].names).toEqual([
      'base',
      'components',
    ]);
  });

  it('does not add !important beyond the registered diff-view occurrence', () => {
    const occurrences = Object.keys(MIGRATED).flatMap((path) => {
      const count = (masked(readRepo(path)).match(/!\s*important/g) ?? []).length;
      return count > 0 ? [{ path, count }] : [];
    });
    expect(occurrences).toEqual([
      { path: 'packages/flux-renderers-content/src/diff-view/diff-view.css', count: 1 },
    ]);
  });
});
