import { describe, expect, it, vi } from 'vitest';
import { deepMergeInstanceProps } from './compound.js';
import type { ScadaSymbolProps } from './symbol-types.js';

vi.mock('leafer-ui', () => import('../test-support/leafer-ui-mock.js'));

describe('deepMergeInstanceProps prototype pollution guard (P1-MA2.2-005)', () => {
  it('ignores __proto__, constructor, and prototype keys at top-level and nested objects', () => {
    const payload = JSON.parse(
      '{"x":10,"__proto__":{"polluted":true},"constructor":{"prototype":{"pollutedCtor":true}},"prototype":{"pollutedProto":true},"custom":{"__proto__":{"nestedPolluted":true},"ok":1},"fresh":{"__proto__":{"freshPolluted":true},"v":2}}',
    ) as ScadaSymbolProps;

    const merged = deepMergeInstanceProps(
      { x: 0, y: 0, custom: { a: 1 } } as ScadaSymbolProps,
      payload,
    ) as unknown as Record<string, unknown>;

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).pollutedCtor).toBeUndefined();
    expect(({} as Record<string, unknown>).pollutedProto).toBeUndefined();
    expect(({} as Record<string, unknown>).nestedPolluted).toBeUndefined();
    expect(({} as Record<string, unknown>).freshPolluted).toBeUndefined();

    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(Object.hasOwn(merged, '__proto__')).toBe(false);
    expect(Object.hasOwn(merged, 'constructor')).toBe(false);
    expect(Object.hasOwn(merged, 'prototype')).toBe(false);
    expect(merged.x).toBe(10);
    expect(merged.custom).toEqual({ a: 1, ok: 1 });
    expect(Object.getPrototypeOf(merged.custom)).toBe(Object.prototype);
    expect(Object.hasOwn(merged.custom as object, '__proto__')).toBe(false);
    expect(merged.fresh).toEqual({ v: 2 });
    expect(Object.hasOwn(merged.fresh as object, '__proto__')).toBe(false);
  });

  it('uses Object.hasOwn when reading baseRecord so inherited keys are not merged', () => {
    const base = Object.create({ inheritedObj: { fromProto: true } }) as ScadaSymbolProps;
    const merged = deepMergeInstanceProps(
      base,
      { inheritedObj: { own: true } } as unknown as ScadaSymbolProps,
    ) as unknown as Record<string, unknown>;

    expect(merged.inheritedObj).toEqual({ own: true });
  });
});
