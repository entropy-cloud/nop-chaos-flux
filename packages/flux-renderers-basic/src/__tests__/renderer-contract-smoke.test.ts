import { resolveDefinitionSlots, type RendererDefinition } from '@nop-chaos/flux-core';

const slotsOf = (d: RendererDefinition | undefined) => resolveDefinitionSlots(d ?? { type: '__none__' });
import { resolveRendererEventContracts } from '@nop-chaos/flux-core';
import { describe, expect, it } from 'vitest';
import { basicRendererBindings, basicRendererDefinitions } from '../index.js';

const LAYOUT_TYPES = ['page', 'container', 'flex', 'fragment'];
const SURFACE_TYPES = ['dialog', 'drawer'];

describe('renderer definition contract smoke tests', () => {
  it('every renderer binding pairs a typed definition with a callable component', () => {
    for (const binding of basicRendererBindings) {
      expect(binding.definition.type).toBeTruthy();
      expect(binding.component).toBeTypeOf('function');
    }
  });

  it('every renderer definition declares sourcePackage', () => {
    for (const def of basicRendererDefinitions) {
      expect(def.sourcePackage).toBe('@nop-chaos/flux-renderers-basic');
    }
  });

  it('layout renderers do not have rendererClass (they are not instance-renderers)', () => {
    for (const def of basicRendererDefinitions) {
      if (LAYOUT_TYPES.includes(def.type)) {
        expect(def.rendererClass).toBeUndefined();
      }
    }
  });

  it('button is the only instance-renderer in basic', () => {
    const instanceRenderers = basicRendererDefinitions.filter(
      (d) => d.rendererClass === 'instance-renderer',
    );
    expect(instanceRenderers.map((d) => d.type)).toEqual(['button']);
  });

  it('no renderer has hostContract (none are domain-host-renderers)', () => {
    for (const def of basicRendererDefinitions) {
      expect(def.hostContract).toBeUndefined();
    }
  });

  it('button has event contracts with onClick', () => {
    const button = basicRendererDefinitions.find((d) => d.type === 'button');
    expect(button).toBeTruthy();
    const events = resolveRendererEventContracts(button!);
    expect(events.onClick).toBeTruthy();
    expect(events.onClick?.displayName).toBeTruthy();
  });

  it('layout renderers have region fields', () => {
    const page = basicRendererDefinitions.find((d) => d.type === 'page');
    const container = basicRendererDefinitions.find((d) => d.type === 'container');
    const flex = basicRendererDefinitions.find((d) => d.type === 'flex');

    expect(page && slotsOf(page).some((s) => s.key === 'body' && s.kind === 'region')).toBe(true);
    expect(container && slotsOf(container).some((s) => s.key === 'body' && s.kind === 'region')).toBe(true);
    expect(flex && slotsOf(flex).some((s) => s.key === 'body' && s.kind === 'region')).toBe(true);
  });

  it('text renderer supports value-or-source fields', () => {
    const text = basicRendererDefinitions.find((d) => d.type === 'text');
    const textField = slotsOf(text).find((s) => s.key === 'text');
    expect(textField?.kind).toBe('prop');
    expect(textField && textField.kind === 'prop' ? textField.allowSource : undefined).toBe(true);
  });

  it('dialog and drawer have onOpen and onClose events', () => {
    for (const type of SURFACE_TYPES) {
      const def = basicRendererDefinitions.find((d) => d.type === type);
      expect(def && slotsOf(def).some((s) => s.key === 'onOpen' && s.kind === 'event')).toBe(true);
      expect(def && slotsOf(def).some((s) => s.key === 'onClose' && s.kind === 'event')).toBe(true);
    }
  });

  it('tabs renderer has onChange event', () => {
    const tabs = basicRendererDefinitions.find((d) => d.type === 'tabs');
    expect(tabs && slotsOf(tabs).some((s) => s.key === 'onChange' && s.kind === 'event')).toBe(true);
  });

  it('loop renderer declares params on body region', () => {
    const loop = basicRendererDefinitions.find((d) => d.type === 'loop');
    const bodyField = slotsOf(loop).find((s) => s.key === 'body');
    expect(bodyField?.kind).toBe('region');
    expect(bodyField && bodyField.kind === 'region' ? bodyField.params : undefined).toEqual(['item', 'index']);
  });

  it('loop renderer declares lazyEval on itemData', () => {
    const loop = basicRendererDefinitions.find((d) => d.type === 'loop');
    const itemDataField = slotsOf(loop).find((s) => s.key === 'itemData');
    expect(itemDataField && itemDataField.kind === 'prop' ? itemDataField.lazyEval : undefined).toBe(true);
    expect(itemDataField && itemDataField.kind === 'prop' ? itemDataField.params : undefined).toEqual(['item', 'index', 'key']);
  });

  it('page renderer has injectedLocals for $page', () => {
    const page = basicRendererDefinitions.find((d) => d.type === 'page');
    expect(page?.injectedLocals?.$page).toEqual({ kind: 'injected-local' });
  });

  it('reaction renderer declares dependsOn field (compileReaction + runtime consume it)', () => {
    const reaction = basicRendererDefinitions.find((d) => d.type === 'reaction');
    const dependsOnField = slotsOf(reaction).find((s) => s.key === 'dependsOn');
    expect(dependsOnField?.kind).toBe('prop');
  });

  it('recurse/reaction/dynamic-renderer declare defaultSchema (palette/insertion baseline)', () => {
    const recurse = basicRendererDefinitions.find((d) => d.type === 'recurse');
    const reaction = basicRendererDefinitions.find((d) => d.type === 'reaction');
    const dynamicRenderer = basicRendererDefinitions.find((d) => d.type === 'dynamic-renderer');

    expect(recurse?.defaultSchema?.type).toBe('recurse');
    expect(reaction?.defaultSchema?.type).toBe('reaction');
    expect(dynamicRenderer?.defaultSchema?.type).toBe('dynamic-renderer');
  });

  it('badge and icon declare defaultSchema (CX-3 class, C1.3 completion)', () => {
    const badge = basicRendererDefinitions.find((d) => d.type === 'badge');
    const icon = basicRendererDefinitions.find((d) => d.type === 'icon');

    expect(badge?.defaultSchema?.type).toBe('badge');
    expect(icon?.defaultSchema?.type).toBe('icon');
  });

  it('badge declares text/level fields', () => {
    const badge = basicRendererDefinitions.find((d) => d.type === 'badge');
    const keys = slotsOf(badge).map((s) => s.key);
    expect(keys).toContain('text');
    expect(keys).toContain('level');
  });

  it('button declares label/variant/size fields (authoring contract completeness)', () => {
    const button = basicRendererDefinitions.find((d) => d.type === 'button');
    const keys = slotsOf(button).map((s) => s.key);
    expect(keys).toContain('label');
    expect(keys).toContain('variant');
    expect(keys).toContain('size');
  });

  it('button declares countDownStorage as a prop field (host-injected adapter)', () => {
    const button = basicRendererDefinitions.find((d) => d.type === 'button');
    const storageField = slotsOf(button).find((s) => s.key === 'countDownStorage');
    expect(storageField?.kind).toBe('prop');
  });
});
