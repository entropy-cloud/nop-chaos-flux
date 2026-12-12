import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from '@nop-chaos/flux-core';
import { crudComponentCapabilityContracts } from '../crud-definition/contracts.js';
import { crudRendererDefinition } from '../crud-definition/core.js';

/**
 * P3-MA1.1-002 (arm11 R6) drift pin: the crud family keeps its declaration
 * face (crud-definition/contracts.ts) and its dispatch face
 * (crud-renderer-state.ts, hand-maintained `methods` array) as two fully
 * independent literals — the arm10 R4 "single source + derived methods"
 * pattern does not apply here. Both faces must stay aligned: a method
 * dispatched but undeclared reintroduces unvalidated component targets; a
 * declared but never-dispatched contract silently kills the capability.
 *
 * The dispatch face is not exported (it is built inside a useEffect), so the
 * pin reads the literals straight from the source file, exactly like the X1
 * precedent pins declaration face against literal expectations.
 */

const stateSource = readFileSync(
  join(import.meta.dirname, '../crud-renderer-state.ts'),
  'utf8',
);

function extractDispatchFace(source: string): string[] {
  const base = source.match(/const methods = \[([^\]]*)\]/);
  expect(base, 'dispatch base literal `const methods = [...]` not found in crud-renderer-state.ts').toBeTruthy();
  const baseMethods = (base![1] ?? '')
    .split(',')
    .map((entry) => entry.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
  const pushed = [...source.matchAll(/methods\.push\(['"]([\w-]+)['"]\)/g)].map((m) => m[1]);
  expect(pushed.length, 'conditional push literals not found').toBeGreaterThan(0);
  return [...baseMethods, ...pushed];
}

const dispatchFace = extractDispatchFace(stateSource);

describe('crud family capability declaration ↔ dispatch drift (P3-MA1.1-002)', () => {
  it('declaration face membership is locked (X1-style literal snapshot)', () => {
    expect([...crudComponentCapabilityContracts.map((contract) => contract.id)]).toEqual([
      'refresh',
      'querySubmit',
      'queryReset',
      'getSelection',
      'clearSelection',
      'setSelection',
      'toggleSelection',
      'loadMore',
    ]);
  });

  it('the crud definition references the shared contract constant, not a re-declared literal', () => {
    expect(crudRendererDefinition.componentCapabilityContracts).toBe(crudComponentCapabilityContracts);
  });

  it('dispatch face literals are exactly the declaration face (no drift)', () => {
    expect(dispatchFace.sort()).toEqual(
      [...crudComponentCapabilityContracts.map((contract) => contract.id)].sort(),
    );
  });

  it('dispatch face passes the arm10 R4 drift helper against the declaration face', () => {
    // The two faces are independently ordered literals and crud capability
    // semantics are order-free (hasMethod uses membership), so the helper is
    // invoked with a sorted dispatch face — only membership drift
    // (missing-contract / extra-contract) is pinned here; raw-order
    // comparison would red on the live tree without a product-code reorder.
    const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    expect(
      collectCapabilityContractDrift(
        [...crudComponentCapabilityContracts].sort(byId),
        [...dispatchFace].sort(),
      ),
    ).toEqual([]);
  });
});
