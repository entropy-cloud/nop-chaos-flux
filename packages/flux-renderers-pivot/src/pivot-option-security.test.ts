import { describe, expect, it } from 'vitest';
import { mergeThemeOverrides } from './pivot-option.js';

describe('mergeThemeOverrides prototype pollution guard (P1-MA2.2-005)', () => {
  it('ignores __proto__, constructor, and prototype keys in theme overrides', () => {
    const base = {
      underlayBackgroundColor: '#ffffff',
      headerStyle: { bgColor: '#f5f5f5', color: '#111111' },
    };
    const malicious = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"pollutedCtor":true}},"prototype":{"pollutedProto":true},"headerStyle":{"__proto__":{"innerPolluted":true},"bgColor":"#222222"},"bodyStyle":{"__proto__":{"freshPolluted":true},"color":"#333333"}}',
    ) as Record<string, unknown>;

    const merged = mergeThemeOverrides(base, malicious) as Record<string, unknown>;

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).pollutedCtor).toBeUndefined();
    expect(({} as Record<string, unknown>).pollutedProto).toBeUndefined();
    expect(({} as Record<string, unknown>).innerPolluted).toBeUndefined();
    expect(({} as Record<string, unknown>).freshPolluted).toBeUndefined();

    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(Object.hasOwn(merged, '__proto__')).toBe(false);
    expect(Object.hasOwn(merged, 'constructor')).toBe(false);
    expect(Object.hasOwn(merged, 'prototype')).toBe(false);
    expect(merged.headerStyle).toEqual({ bgColor: '#222222', color: '#111111' });
    expect(Object.hasOwn(merged.headerStyle as object, '__proto__')).toBe(false);
    expect(merged.bodyStyle).toEqual({ color: '#333333' });
    expect(Object.hasOwn(merged.bodyStyle as object, '__proto__')).toBe(false);
  });

  it('uses Object.hasOwn when checking base theme sections', () => {
    const baseWithProto = Object.create({
      inheritedSection: { fromProto: true },
    }) as Record<string, unknown>;
    baseWithProto.underlayBackgroundColor = '#fff';

    const merged = mergeThemeOverrides(baseWithProto, {
      inheritedSection: { own: true },
    }) as Record<string, unknown>;

    expect(merged.inheritedSection).toEqual({ own: true });
  });
});
