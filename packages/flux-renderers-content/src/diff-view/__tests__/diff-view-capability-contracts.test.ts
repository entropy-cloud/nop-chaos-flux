import { describe, expect, it } from 'vitest';
import { diffViewRendererBinding } from '../diff-view-definition.js';

const contracts = diffViewRendererBinding.definition.componentCapabilityContracts ?? [];

describe('diff-view componentCapabilityContracts', () => {
  it('declares a contract for every exposed handle method (invoke switch parity)', () => {
    // The ComponentHandle.invoke switch in diff-view-renderer.tsx exposes
    // exactly these four methods via hasMethod/listMethods; the definition
    // must advertise the same set.
    expect(contracts.map((c) => c.id)).toEqual([
      'toggleViewType',
      'setViewType',
      'expandAll',
      'collapseAll',
    ]);
  });

  it('setViewType declares the split|unified args union and both view methods declare the viewType result', () => {
    const setViewType = contracts.find((c) => c.id === 'setViewType');
    expect(setViewType?.args?.kind).toBe('object');
    const viewType =
      setViewType?.args?.kind === 'object' ? setViewType.args.fields.viewType : undefined;
    expect(viewType?.kind).toBe('union');
    expect(
      viewType?.kind === 'union' ? viewType.anyOf.map((v) => (v as { value: string }).value) : [],
    ).toEqual(['split', 'unified']);

    for (const id of ['toggleViewType', 'setViewType']) {
      const contract = contracts.find((c) => c.id === id);
      expect(contract?.result?.kind).toBe('object');
      expect(
        contract?.result?.kind === 'object' ? contract.result.fields.viewType : undefined,
      ).toMatchObject({ kind: 'string' });
    }
  });

  it('every contract carries displayName and description', () => {
    for (const contract of contracts) {
      expect(contract.displayName).toBeTruthy();
      expect(contract.description).toBeTruthy();
    }
  });
});
