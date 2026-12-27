import type { ScopeDependencySet } from '../types/scope.js';
import { isPlainObject } from './object.js';

/** Keys that must never be copied from external data into an object (security R6). */
export const DANGEROUS_PATH_SEGMENTS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

const MAX_PARSE_PATH_CACHE_SIZE = 1000;
const parsePathCache = new Map<string, readonly string[]>();

// Adjudication P2-L: has->delete->set is the standard Map-based LRU
// recency-refresh idiom (Map.set on an existing key does not move the entry,
// so delete+set is required to move it to the tail); V8 Map delete/set are
// O(1) — no rehashing concern (plan 637).
function rememberParsedPath(path: string, segments: readonly string[]) {
  if (parsePathCache.has(path)) {
    parsePathCache.delete(path);
  } else if (parsePathCache.size >= MAX_PARSE_PATH_CACHE_SIZE) {
    const oldestKey = parsePathCache.keys().next().value;

    if (typeof oldestKey === 'string') {
      parsePathCache.delete(oldestKey);
    }
  }

  parsePathCache.set(path, segments);
}

export function parsePath(path: string): string[] {
  if (!path) {
    return [];
  }

  const cached = parsePathCache.get(path);

  // P14 (plan 2026-09-28-6): cache hits share the cached array instead of
  // copying — the mutation-surface audit found exactly one mutator
  // (resolveRelativePath), which has been rewritten to non-mutating form.
  if (cached !== undefined) {
    return cached as string[];
  }

  const segments: string[] = [];
  let current = '';
  let i = 0;

  while (i < path.length) {
    const ch = path[i];

    if (ch === '[') {
      // Quoted bracket: ["..."] or ['...']
      if (i + 1 < path.length && (path[i + 1] === '"' || path[i + 1] === "'")) {
        const quote = path[i + 1];
        const closePos = path.indexOf(quote + ']', i + 2);

        if (closePos !== -1) {
          if (current) {
            segments.push(current.trim());
            current = '';
          }

          segments.push(path.slice(i + 2, closePos));
          i = closePos + 2;
          continue;
        }
      }

      // Numeric bracket: [0], [1], etc.
      const closeBracket = path.indexOf(']', i + 1);

      if (closeBracket !== -1) {
        const content = path.slice(i + 1, closeBracket);

        if (/^\d+$/.test(content)) {
          if (current) {
            segments.push(current.trim());
            current = '';
          }

          segments.push(content);
          i = closeBracket + 1;
          continue;
        }
      }

      // Unrecognized bracket pattern — treat '[' as regular character
      current += ch;
      i++;
      continue;
    }

    if (ch === '.') {
      if (current) {
        segments.push(current.trim());
        current = '';
      }

      i++;
      continue;
    }

    current += ch;
    i++;
  }

  if (current) {
    segments.push(current.trim());
  }

  const result = segments.filter(Boolean);

  rememberParsedPath(path, result);

  // share the stored array (see the cache-hit branch: P14 copy elision)
  return result as string[];
}

export function normalizeRootPath(path: string): string | undefined {
  if (path === '*') {
    return '*';
  }

  const segments = parsePath(path);

  if (segments.length === 0) {
    return undefined;
  }

  return segments[0];
}

export function normalizeRootPaths(paths: readonly string[]): string[] {
  let wildcard = false;
  const roots = new Set<string>();

  for (const path of paths) {
    const root = normalizeRootPath(path);

    if (!root) {
      continue;
    }

    if (root === '*') {
      wildcard = true;
      break;
    }

    roots.add(root);
  }

  return wildcard ? ['*'] : Array.from(roots).sort();
}

/**
 * Shared wildcard tail of ScopeDependencySet construction (SD-14, plan
 * 2026-12-27-code-health-wave-3): the caller owns path normalization (none /
 * root / full are per-callsite contracts — kernel raw keys, dependsOn roots,
 * hook hint paths) and the wildcard verdict; this only collapses a positive
 * verdict into the canonical `paths: ['*']` / `broadAccess: true` tail and
 * otherwise passes the candidates through verbatim.
 */
export function toDependencySetWildcardTail(
  paths: readonly string[],
  wildcard: boolean,
): ScopeDependencySet {
  if (wildcard) {
    return { paths: ['*'], wildcard: true, broadAccess: true };
  }
  return { paths, wildcard: false, broadAccess: false };
}

export function resolveRelativePath(currentPath: string, relativePath: string): string {
  if (!relativePath.startsWith('../') && relativePath !== '..') {
    return relativePath;
  }

  // P14: non-mutating — parsePath now shares its cached array, so the upward
  // walk tracks an end index instead of popping the parsed segments.
  const segments = parsePath(currentPath);
  let remaining = relativePath;
  let end = segments.length;

  while (remaining.startsWith('../') || remaining === '..') {
    if (end > 0) {
      end -= 1;
    }

    if (remaining === '..') {
      remaining = '';
      break;
    }

    remaining = remaining.slice(3);
  }

  if (end === 0) {
    return remaining;
  }

  const kept = end === segments.length ? segments : segments.slice(0, end);
  return `${kept.join('.')}${remaining ? `.${remaining}` : ''}`;
}

export function getIn(input: unknown, path: string): unknown {
  if (!path) {
    return input;
  }

  return parsePath(path).reduce<unknown>((current, segment) => {
    if (DANGEROUS_PATH_SEGMENTS.has(segment)) {
      return undefined;
    }
    if (current == null || typeof current !== 'object') {
      return undefined;
    }

    return (current as Record<string, unknown>)[segment];
  }, input);
}

/**
 * Own-property existence drill over pre-parsed segments (callers that already
 * hold parsed segments skip the double parsePath). Empty segments drill
 * nothing and return true; every step must exist as an own property
 * (prototype-chain values do not count).
 */
export function hasOwnSegments(base: unknown, segments: readonly string[]): boolean {
  let current: unknown = base;

  for (const segment of segments) {
    if (current == null || typeof current !== 'object') {
      return false;
    }

    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return false;
    }

    current = (current as Record<string, unknown>)[segment];
  }

  return true;
}

export function setIn(
  input: Record<string, any>,
  path: string,
  value: unknown,
): Record<string, any> {
  if (!path) {
    return isPlainObject(value) ? value : input;
  }

  const segments = parsePath(path);
  for (const seg of segments) {
    if (DANGEROUS_PATH_SEGMENTS.has(seg)) {
      throw new Error(`Path segment '${seg}' is not allowed`);
    }
  }
  const clone = Array.isArray(input) ? [...input] : { ...input };
  let cursor: any = clone;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const nextSegment = segments[index + 1];
    const shouldCreateArray = nextSegment != null && /^\d+$/.test(nextSegment);

    if (index === segments.length - 1) {
      cursor[segment] = value;
      break;
    }

    const next = cursor[segment];
    const nextClone = Array.isArray(next)
      ? [...next]
      : isPlainObject(next)
        ? { ...next }
        : shouldCreateArray
          ? []
          : {};
    cursor[segment] = nextClone;
    cursor = nextClone;
  }

  return clone;
}


function escapeJsonPointerSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * Dot/split schema path -> JSON pointer (RFC 6901): `$` root is dropped,
 * segments are escaped, empty output collapses to `''`. Callers pass extra
 * segments (property names, indices) that are appended and escaped as-is.
 */
export function toJsonPointer(path: string, ...segments: Array<string | number>): string {
  const parts = parsePath(path)
    .filter((segment) => segment !== '$')
    .concat(segments.map((segment) => String(segment)));

  if (parts.length === 0) {
    return '';
  }

  return `/${parts.map(escapeJsonPointerSegment).join('/')}`;
}

/**
 * Append raw segments to an already-pointer-shaped path (no parsePath, no
 * `$` filtering, no escaping of the incoming path). For validators whose
 * context.path is already a JSON pointer.
 */
export function appendToJsonPointer(path: string, ...segments: Array<string | number>): string {
  const suffix = segments.map((segment) => `/${String(segment)}`).join('');
  return `${path}${suffix}`;
}
