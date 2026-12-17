import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * P1-MA1.2-001 / P3-MA1.2-002 (arm11 R2) mechanical reconciliation pin.
 *
 * Every literal `componentId` value authored in playground schemas (ts/tsx AND
 * json faces) must be paired with a node-level `id:` of the same value in the
 * same source tree: `collectComponentTargetsInto` (flux-compiler) only
 * registers component targets from `schema.id`, so an unpaired componentId
 * turns every future `component:<method>` action into a strict-mode
 * `unvalidated-component-target` error.
 *
 * Method: the deduplicated-value sweep from the MA1.2 review (73 values at
 * audit time) — enumerate componentId literals on both faces, enumerate
 * node-level id anchors (`id: 'x'` / `"id": "x"`), require every componentId
 * to be anchored somewhere in apps/playground/src.
 *
 * Allowlist: values whose target lives in a different compile tree (e.g. the
 * flow-designer demo tree nodes referencing a nested page schema, per the
 * MA1.2 false-positive exclusion of `userForm`).
 */

const SRC_ROOT = join(import.meta.dirname, '.');

const EXCLUDED_VALUES = new Set<string>(['userForm']);

const TS_COMPONENT_ID = /(^|[^\w-])componentId\s*:\s*['"]([^'"]+)['"]/g;
const JSON_COMPONENT_ID = /['"]componentId['"]\s*:\s*['"]([^'"]+)['"]/g;
const TS_NODE_ID = /(^|[^\w-])id\s*:\s*['"]([^'"]+)['"]/g;
const JSON_NODE_ID = /['"]id['"]\s*:\s*['"]([^'"]+)['"]/g;

function collectSchemaFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectSchemaFiles(p));
    else if (/\.(ts|tsx|json)$/.test(entry.name)) files.push(p);
  }
  return files;
}

describe('P1-MA1.2-001 — componentId ↔ node id pairing sweep (ts + json faces)', () => {
  it('anchors every literal componentId value with a node-level id of the same value', () => {
    const componentIds = new Set<string>();
    const nodeIds = new Set<string>();

    for (const file of collectSchemaFiles(SRC_ROOT)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(TS_COMPONENT_ID)) componentIds.add(m[2]);
      for (const m of text.matchAll(JSON_COMPONENT_ID)) componentIds.add(m[1]);
      for (const m of text.matchAll(TS_NODE_ID)) nodeIds.add(m[2]);
      for (const m of text.matchAll(JSON_NODE_ID)) nodeIds.add(m[1]);
    }

    expect(componentIds.size).toBeGreaterThan(0);

    const unpaired = [...componentIds]
      .filter((cid) => !EXCLUDED_VALUES.has(cid) && !nodeIds.has(cid))
      .sort();

    expect(unpaired).toEqual([]);
  });
});
