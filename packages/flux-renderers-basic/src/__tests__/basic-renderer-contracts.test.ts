import { resolveDefinitionSlots } from '@nop-chaos/flux-core';
import { describe, expect, it } from 'vitest';
import { resolveRendererEventContracts, resolveRendererPropContracts } from '@nop-chaos/flux-core';
import { basicRendererDefinitions } from '../index.js';

describe('basic renderer static contracts', () => {
  it('declares button as an instance renderer with prop and event contracts', () => {
    const button = basicRendererDefinitions.find((definition) => definition.type === 'button');

    expect(button?.rendererClass).toBe('instance-renderer');
    expect(button?.rendererTraits).toContain('trigger');
    expect(resolveRendererPropContracts(button!)?.label?.shape.kind).toBe('string');
    expect(resolveRendererEventContracts(button!).onClick?.displayName).toBe('Click');
    expect(button?.hostContract).toBeUndefined();
  });

  it('declares tabs finite option prop contracts', () => {
    const tabs = basicRendererDefinitions.find((definition) => definition.type === 'tabs');

    const tabsContracts = resolveRendererPropContracts(tabs!);
    expect(tabsContracts?.variant?.shape.kind).toBe('union');
    expect(tabsContracts?.orientation?.shape.kind).toBe('union');
  });

  it('publishes tabs component capability contracts for the view-management handle family', () => {
    const tabs = basicRendererDefinitions.find((definition) => definition.type === 'tabs');

    expect(tabs?.componentCapabilityContracts?.map((item) => item.id)).toEqual([
      'setValue',
      'getValue',
      'addTab',
      'removeTab',
      'renameTab',
      'moveTab',
    ]);
    expect(tabs?.componentCapabilityContracts?.[0]?.args?.kind).toBe('object');
    expect(tabs?.componentCapabilityContracts?.[1]?.result?.kind).toBe('string');
  });

  it('registers text tag as a resolved prop field', () => {
    const text = basicRendererDefinitions.find((definition) => definition.type === 'text');

    // M1b: the declaration carrier is slots + genericSlots (generic keys like
    // name/label live in genericSlots, appended after slots) — assert the key
    // SET; the fields-array declaration order no longer exists.
    expect(
      resolveDefinitionSlots(text ?? { type: 'text' }).map((field) => field.key).sort(),
    ).toEqual([
      'body',
      'copyable',
      'label',
      'maxLine',
      'maxLineToggle',
      'name',
      'readOnly',
      'required',
      'tag',
      'text',
      'value',
    ]);
  });
});
