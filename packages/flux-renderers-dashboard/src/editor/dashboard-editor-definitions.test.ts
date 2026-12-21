import { describe, expect, it } from 'vitest';
import { dashboardEditorRendererDefinition } from './dashboard-editor-definitions.js';
import { EDITOR_HANDLE_METHODS } from './use-dashboard-editor-handles.js';

describe('dashboard-editor componentCapabilityContracts', () => {
  it('declares a contract for every implemented handle method (getLayout arm9 R1)', () => {
    const declared = new Set(
      (dashboardEditorRendererDefinition.componentCapabilityContracts ?? []).map((c) => c.id),
    );
    for (const method of EDITOR_HANDLE_METHODS) {
      expect(declared.has(method), `missing contract for "${method}"`).toBe(true);
    }
  });

  it('declares getLayout with the implemented result shape (working.panels array)', () => {
    const getLayout = (dashboardEditorRendererDefinition.componentCapabilityContracts ?? []).find(
      (c) => c.id === 'getLayout',
    );
    expect(getLayout).toBeTruthy();
    expect(getLayout?.result?.kind).toBe('array');
    const item = getLayout?.result?.kind === 'array' ? getLayout.result.item : undefined;
    expect(item && item.kind === 'object' ? item.fields.id : undefined).toBeTruthy();
    expect(item && item.kind === 'object' ? item.fields.w : undefined).toMatchObject({
      kind: 'number',
    });
    expect(getLayout?.displayName).toBeTruthy();
    expect(getLayout?.description).toBeTruthy();
  });
});
