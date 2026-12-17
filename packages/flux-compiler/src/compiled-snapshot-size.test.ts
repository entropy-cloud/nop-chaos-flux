import { describe, expect, it } from 'vitest';
import type { SchemaDefinitionShape, RendererDefinition } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createSchemaCompiler } from './schema-compiler.js';

import { bindComponent, toRendererBindings, installBindings } from '@nop-chaos/flux-react-bindings';
/**
 * §5.3 / Cross-Cutting 2 machine gate (RM-14, plan 619): the per-node compiled
 * snapshot must not grow. A representative multi-node fixture is compiled and
 * the deterministic JSON serialization size of the resulting template node
 * (function values dropped by `JSON.stringify`) is asserted against a recorded
 * byte budget.
 *
 * Ratchet protocol: the baseline may only be raised DELIBERATELY when a change
 * legitimately needs more compiled payload — raise the constant and state the
 * reason in the commit message. Never lower it silently; never "fix" a red by
 * deleting fixture coverage.
 */

const panelFixtureDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'panel-fixture',
  displayName: 'Panel Fixture',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
      authoring: {
        displayName: 'Click',
        description: 'Panel clicked.',
      },
    },
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  genericSlots: {
    title: {
      key: 'title',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Title' },
    },
  },
} as unknown as RendererDefinition & SchemaDefinitionShape;

const textFieldFixtureDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'text-fixture',
  displayName: 'Text Fixture',
  slots: {
    value: {
      key: 'value',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      authoring: { displayName: 'Value' },
    },
  },
} as unknown as RendererDefinition & SchemaDefinitionShape;

const SNAPSHOT_FIXTURE_REGISTRY = installBindings(
  createRendererRegistry(),
  toRendererBindings([
    bindComponent(panelFixtureDefinition, () => null),
    bindComponent(textFieldFixtureDefinition, () => null),
  ]),
);

const SNAPSHOT_FIXTURE_SCHEMA = {
  type: 'panel-fixture',
  title: 'Snapshot budget fixture',
  onClick: { action: 'showToast', args: { message: 'clicked' } },
  body: [
    { type: 'text-fixture', value: 'one' },
    { type: 'text-fixture', value: '${1 + 1}' },
    {
      type: 'panel-fixture',
      title: 'nested',
      body: [{ type: 'text-fixture', value: 'deep' }],
    },
  ],
};

function compileSnapshotFixtureNode() {
  const compiler = createSchemaCompiler({ registry: SNAPSHOT_FIXTURE_REGISTRY });
  const panelRenderer = SNAPSHOT_FIXTURE_REGISTRY.get('panel-fixture')!;
  return compiler.compileNode(SNAPSHOT_FIXTURE_SCHEMA as never, {
    path: '$',
    renderer: panelRenderer,
  });
}

const dropFunctions = (_key: string, value: unknown): unknown =>
  typeof value === 'function' ? undefined : value;

function snapshotByteSize(): number {
  return JSON.stringify(compileSnapshotFixtureNode(), dropFunctions).length;
}

// Recorded on the current tree at RM-14 (plan 619). Ratchet: raise only with a
// deliberate, justified change to the compiled snapshot payload.
const COMPILED_SNAPSHOT_BYTE_BUDGET = 4_200; // measured 4,112 on the flux-delivery-hardening tree (2026-12-03 execution-provenance: every compiled action node now carries `sourceOrigin` {compiledPath, callSite{authorPointer, compiledPath, missingRevisionReason/schemaRevision, assetId?, position?}, definitionSite?} so the debugger can resolve author pointers instead of only logical paths; +154 bytes on the representative fixture over the prior 3,958 M2 measurement); prior 3,958 on the M2 tree (plan 2026-11-26-mmr-m2 Phase 4: `kind:'render'` discriminant members, +80 bytes over M1b); prior 3,878 on the M1b tree (plan 2026-11-23-mmr-m1b Phase 3 slimming: zero-reader component Pick copies deleted); prior 4,928 on RM-14 (plan 619); ratchet — raise only deliberately

describe('§5.3 compiled snapshot size budget (Cross-Cutting 2 ratchet)', () => {
  it('representative fixture compiles deterministically', () => {
    const a = JSON.stringify(compileSnapshotFixtureNode(), dropFunctions);
    const b = JSON.stringify(compileSnapshotFixtureNode(), dropFunctions);
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(0);
  });

  it('compiled snapshot payload stays within the recorded byte budget', () => {
    const size = snapshotByteSize();
    expect(
      size,
      `compiled snapshot grew to ${size} bytes (budget ${COMPILED_SNAPSHOT_BYTE_BUDGET}). ` +
        'If the growth is deliberate, raise COMPILED_SNAPSHOT_BYTE_BUDGET and justify it in the commit message.',
    ).toBeLessThanOrEqual(COMPILED_SNAPSHOT_BYTE_BUDGET);
  });
});
