import { describe, expect, it } from 'vitest';
import { toCompiledRendererContract } from './compiled-renderer-contract.js';
import type { RendererDefinition } from '../index.js';


function buttonDefinition(): RendererDefinition {
  return {
    type: 'button' as const,
    scopePolicy: 'inherit' as const,
    actionScopePolicy: 'inherit' as const,
    componentRegistryPolicy: 'inherit' as const,
    slots: {
      label: { key: 'label', kind: 'prop', shape: { kind: 'string' } },
    },
    validationDefaults: { validateWhenHidden: false } as never,
    compilation: { artifacts: [] } as never,
    wrap: true,
    frameRootTag: 'label' as const,
    frameWrap: 'label' as const,
    staticCapable: true,
  };
}

describe('toCompiledRendererContract (M1b-slimmed face)', () => {
  it('materializes exactly the contract key set — no more, no fewer', () => {
    const contract = toCompiledRendererContract(buttonDefinition());
    expect(Object.keys(contract).sort()).toEqual(
      [
        'actionScopePolicy',
        'componentRegistryPolicy',
        'validation',
      ].sort(),
    );
  });

  it('carries the definition as a non-enumerable identity reference (snapshot-lean)', () => {
    const definition = buttonDefinition();
    const contract = toCompiledRendererContract(definition);
    expect('definition' in contract).toBe(true);
    expect(contract.definition).toBe(definition);
    expect(Object.keys(contract)).not.toContain('definition');
  });

  it('keeps the policy members and the definition reference (read via component.definition.X at runtime)', () => {
    const definition = buttonDefinition();
    const contract = toCompiledRendererContract(definition);
    expect(contract.actionScopePolicy).toBe('inherit');
    expect(contract.componentRegistryPolicy).toBe('inherit');
    expect(contract.definition).toBe(definition);
    expect(contract.definition.type).toBe('button');
    expect(contract.definition.scopePolicy).toBe('inherit');
    expect(contract.definition.wrap).toBe(true);
  });

  it('copies channels by reference (no cloning — compiler relies on identity)', () => {
    const definition = buttonDefinition();
    const contract = toCompiledRendererContract(definition);
    expect(contract.validation).toBe(definition.validation);
    expect(contract.definition).toBe(definition);
  });

  it('an undefined validation channel stays undefined on the contract face', () => {
    const definition = buttonDefinition();
    const contract = toCompiledRendererContract(definition);
    expect('validation' in contract).toBe(true);
    expect(contract.validation).toBeUndefined();
  });

  it('a provided validation contributor is carried through verbatim', () => {
    const contributor = { validate: () => [] } as never;
    const definition = { ...buttonDefinition(), validation: contributor };
    const contract = toCompiledRendererContract(definition);
    expect(contract.validation).toBe(contributor);
  });

  it('optional channels left undefined stay undefined on the contract (no defaults are invented)', () => {
    const contract = toCompiledRendererContract({
      type: 'button',
    });
    expect(contract.actionScopePolicy).toBeUndefined();
    expect(contract.componentRegistryPolicy).toBeUndefined();
    expect(contract.validation).toBeUndefined();
  });

  it('does not re-materialize the deleted zero-reader Pick copies (M1b Phase 3 瘦身)', () => {
    const definition = buttonDefinition();
    const contract = toCompiledRendererContract(definition);
    expect('type' in contract).toBe(false);
    expect('scopePolicy' in contract).toBe(false);
    expect('fields' in contract).toBe(false);
    expect('slots' in contract).toBe(false);
    expect('validationDefaults' in contract).toBe(false);
    expect('compilation' in contract).toBe(false);
    expect('wrap' in contract).toBe(false);
    expect('frameRootTag' in contract).toBe(false);
    expect('frameWrap' in contract).toBe(false);
    expect('staticCapable' in contract).toBe(false);
  });

  it('does not leak non-contract shape members (rendererClass / hostContract stay off the face)', () => {
    const definition = {
      ...buttonDefinition(),
      rendererClass: 'widget' as never,
      hostContract: { actions: {} } as never,
      sourcePackage: 'test' as never,
    };
    const contract = toCompiledRendererContract(definition);
    expect('rendererClass' in contract).toBe(false);
    expect('hostContract' in contract).toBe(false);
    expect('sourcePackage' in contract).toBe(false);
  });
});
