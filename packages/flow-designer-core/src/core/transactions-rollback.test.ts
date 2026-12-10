import { describe, expect, it } from 'vitest';
import { beginTransactionState, rollbackTransactionState, type DesignerTransaction } from './transactions.js';
import type { GraphDocument } from '../types.js';

const doc = () => ({ nodes: [], edges: [] } as unknown as GraphDocument);

describe('rollbackTransactionState (arm4 P1-MA1.3-002)', () => {
  it('collects every nested transaction id, outer first, innermost included, no duplicates', () => {
    let stack: DesignerTransaction[] = [];
    const outer = beginTransactionState(stack, doc(), undefined, 'outer', 'tx-outer');
    stack = outer.stack;
    const mid = beginTransactionState(stack, doc(), undefined, 'mid', 'tx-mid');
    stack = mid.stack;
    const inner = beginTransactionState(stack, doc(), undefined, 'inner', 'tx-inner');
    stack = inner.stack;

    const result = rollbackTransactionState(stack, 'tx-outer');
    expect(result).not.toBeNull();
    expect(result!.rolledBackIds).toEqual(['tx-outer', 'tx-mid', 'tx-inner']);
  });

  it('rolls back a single transaction with exactly its own id', () => {
    const { stack } = beginTransactionState([], doc(), undefined, 'only', 'tx-only');
    const result = rollbackTransactionState(stack, 'tx-only');
    expect(result!.rolledBackIds).toEqual(['tx-only']);
    expect(result!.stack).toEqual([]);
  });

  it('returns null for an unknown transaction id', () => {
    const { stack } = beginTransactionState([], doc(), undefined, 'a', 'tx-a');
    expect(rollbackTransactionState(stack, 'tx-missing')).toBeNull();
  });
});
