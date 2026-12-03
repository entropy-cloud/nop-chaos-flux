export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeSnapshot(data: Record<string, any>): Record<string, any> {
  const keys = Object.keys(data);
  let hasDangerous = false;
  for (let i = 0; i < keys.length; i += 1) {
    if (DANGEROUS_KEYS.has(keys[i])) {
      hasDangerous = true;
      break;
    }
  }
  if (!hasDangerous) {
    return data;
  }
  const result: Record<string, any> = {};
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!DANGEROUS_KEYS.has(key)) {
      result[key] = sanitizeValue(data[key]);
    }
  }
  return result;
}

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') {
    if (Number.isNaN(value)) return null;
    if (value === Infinity || value === -Infinity) return null;
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Map) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of value) {
      obj[String(k)] = sanitizeValue(v);
    }
    return obj;
  }
  if (value instanceof Set) {
    return Array.from(value).map(sanitizeValue);
  }
  if (Array.isArray(value)) return value.map(sanitizeValue);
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
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!DANGEROUS_KEYS.has(key)) {
      result[key] = sanitizeValue(obj[key]);
    }
  }
  return result;
}

export function isDangerousPathHead(path: string): boolean {
  const dotIndex = path.indexOf('.');
  const head = dotIndex === -1 ? path : path.slice(0, dotIndex);
  return DANGEROUS_KEYS.has(head);
}
