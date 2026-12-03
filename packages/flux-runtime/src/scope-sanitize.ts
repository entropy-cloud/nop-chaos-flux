export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function containsDangerousKey(value: unknown, seen?: Set<object>): boolean {
  if (value === null || value === undefined || typeof value !== 'object') {
    return false;
  }
  if (value instanceof Date || value instanceof RegExp) {
    return false;
  }
  if (seen) {
    if (seen.has(value)) {
      return false;
    }
    seen.add(value);
  }
  if (Array.isArray(value)) {
    const nextSeen = seen ?? new Set<object>([value]);
    for (let i = 0; i < value.length; i += 1) {
      if (containsDangerousKey(value[i], nextSeen)) {
        return true;
      }
    }
    return false;
  }
  if (value instanceof Map) {
    const nextSeen = seen ?? new Set<object>([value]);
    for (const [k, v] of value) {
      if (DANGEROUS_KEYS.has(String(k)) || containsDangerousKey(v, nextSeen)) {
        return true;
      }
    }
    return false;
  }
  if (value instanceof Set) {
    const nextSeen = seen ?? new Set<object>([value]);
    for (const item of value) {
      if (containsDangerousKey(item, nextSeen)) {
        return true;
      }
    }
    return false;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj);
  let nextSeen = seen;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (DANGEROUS_KEYS.has(key)) {
      return true;
    }
    const child = obj[key];
    if (child !== null && child !== undefined && typeof child === 'object') {
      if (!nextSeen) {
        nextSeen = new Set<object>([value]);
      }
      if (containsDangerousKey(child, nextSeen)) {
        return true;
      }
    }
  }
  return false;
}

export function sanitizeSnapshot(data: Record<string, any>): Record<string, any> {
  if (!containsDangerousKey(data)) {
    return data;
  }
  const seen = new WeakMap<object, unknown>();
  const result: Record<string, any> = {};
  seen.set(data, result);
  const keys = Object.keys(data);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!DANGEROUS_KEYS.has(key)) {
      result[key] = sanitizeValue(data[key], seen);
    }
  }
  return result;
}

function sanitizeValue(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') {
    if (Number.isNaN(value)) return null;
    if (value === Infinity || value === -Infinity) return null;
    return value;
  }
  if (seen.has(value)) {
    return seen.get(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Map) {
    const obj: Record<string, unknown> = {};
    seen.set(value, obj);
    for (const [k, v] of value) {
      const key = String(k);
      if (!DANGEROUS_KEYS.has(key)) {
        obj[key] = sanitizeValue(v, seen);
      }
    }
    return obj;
  }
  if (value instanceof Set) {
    const arr: unknown[] = [];
    seen.set(value, arr);
    for (const item of value) {
      arr.push(sanitizeValue(item, seen));
    }
    return arr;
  }
  if (Array.isArray(value)) {
    const arr: unknown[] = [];
    seen.set(value, arr);
    for (let i = 0; i < value.length; i += 1) {
      arr.push(sanitizeValue(value[i], seen));
    }
    return arr;
  }
  const obj = value as Record<string, any>;
  const keys = Object.keys(obj);
  let hasDangerous = false;
  let hasNestedObject = false;
  for (let i = 0; i < keys.length; i += 1) {
    if (DANGEROUS_KEYS.has(keys[i])) {
      hasDangerous = true;
    }
    const val = obj[keys[i]];
    if (val !== null && val !== undefined && typeof val === 'object') {
      hasNestedObject = true;
    }
  }
  if (!hasDangerous && !hasNestedObject) return value;
  const result: Record<string, any> = {};
  seen.set(value, result);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!DANGEROUS_KEYS.has(key)) {
      result[key] = sanitizeValue(obj[key], seen);
    }
  }
  return result;
}

export function isDangerousPathHead(path: string): boolean {
  const dotIndex = path.indexOf('.');
  const head = dotIndex === -1 ? path : path.slice(0, dotIndex);
  return DANGEROUS_KEYS.has(head);
}

export function safeCreate(parent: Record<string, any>): Record<string, any> {
  return Object.create(parent) as Record<string, any>;
}
