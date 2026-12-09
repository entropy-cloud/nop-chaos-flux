import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from './capability-contract-drift.js';
import type { CapabilityContract } from './types/renderer-definition-types.js';

const make = (id: string): CapabilityContract => ({ id, displayName: id });

describe('collectCapabilityContractDrift (arm10 R4)', () => {
  it('returns empty for aligned sets in the same order', () => {
    expect(
      collectCapabilityContractDrift([make('open'), make('close')], ['open', 'close']),
    ).toEqual([]);
  });

  it('reports missing contracts for dispatched methods without declarations', () => {
    const issues = collectCapabilityContractDrift([make('open')], ['open', 'close']);
    expect(issues).toEqual([
      {
        kind: 'missing-contract',
        method: 'close',
        detail: expect.stringContaining('close'),
      },
    ]);
  });

  it('reports extra contracts and order mismatch', () => {
    expect(collectCapabilityContractDrift([make('a'), make('b')], ['a']).map((i) => i.kind)).toEqual(
      ['extra-contract'],
    );
    expect(collectCapabilityContractDrift([make('a'), make('b')], ['b', 'a']).map((i) => i.kind)).toContain(
      'order-mismatch',
    );
  });

  it('tolerates an undefined contract face', () => {
    expect(collectCapabilityContractDrift(undefined, []).map((i) => i.kind)).toEqual([]);
    expect(collectCapabilityContractDrift(undefined, ['focus']).map((i) => i.kind)).toEqual([
      'missing-contract',
    ]);
  });
});
