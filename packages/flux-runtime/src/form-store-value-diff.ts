import type { FieldState } from '@nop-chaos/flux-core';
import { parsePath, validationErrorsEqual } from '@nop-chaos/flux-core';

export function fieldStateEqual(left: FieldState | undefined, right: FieldState | undefined): boolean {
  if (left === right) {
    return true;
  }

  if (!left || !right) {
    return false;
  }

  return (
    left.touched === right.touched &&
    left.dirty === right.dirty &&
    left.visited === right.visited &&
    left.validating === right.validating &&
    validationErrorsEqual(left.errors, right.errors)
  );
}

export function collectChangedValuePaths(
  before: unknown,
  after: unknown,
  changed: Set<string>,
  basePath?: string,
) {
  if (Object.is(before, after)) {
    return;
  }

  const beforeIsObject = typeof before === 'object' && before !== null;
  const afterIsObject = typeof after === 'object' && after !== null;

  if (!beforeIsObject || !afterIsObject || Array.isArray(before) || Array.isArray(after)) {
    if (basePath) {
      changed.add(basePath);
    }
    return;
  }

  const beforeRecord = before as Record<string, unknown>;
  const afterRecord = after as Record<string, unknown>;
  const keys = new Set([...Object.keys(beforeRecord), ...Object.keys(afterRecord)]);

  if (keys.size === 0 && basePath) {
    changed.add(basePath);
    return;
  }

  for (const key of keys) {
    const nextPath = basePath ? `${basePath}.${key}` : key;
    collectChangedValuePaths(beforeRecord[key], afterRecord[key], changed, nextPath);
  }
}

// setValue diff: the write path is known, so only the write spine can
// differ (setIn clones exactly the spine and shares every other subtree by
// reference). Walking the spine and applying the same leaf/object rules as
// the full deep diff produces the identical changed-path set without the
// per-level sibling-key Set allocations across a flat record (plan
// 2026-09-29-3 R2-P19; batchUpdate/setValues keep the full deep diff).
export function collectWriteSpineChangedPaths(
  before: Record<string, any>,
  after: Record<string, any>,
  path: string,
  changed: Set<string>,
) {
  // P1-MA1.2-001: normalize bracket notation to the canonical dot form so the
  // produced changed-path keys match dot-form listeners and commit capture
  // (setIn/parsePath already accept both notations for the actual write).
  const normalizedPath = parsePath(path).join('.');
  const segments = parsePath(path);
  let b: unknown = before;
  let a: unknown = after;
  let currentPath = '';
  for (let i = 0; i < segments.length; i++) {
    const bWalkable = typeof b === 'object' && b !== null && !Array.isArray(b);
    const aWalkable = typeof a === 'object' && a !== null && !Array.isArray(a);
    if (!bWalkable || !aWalkable) {
      // The full diff would have added the current ancestor as a changed
      // leaf and never descended past a non-object/array boundary.
      if (currentPath) {
        changed.add(currentPath);
      }
      return;
    }
    const key = segments[i]!;
    currentPath = currentPath ? `${currentPath}.${key}` : key;
    b = (b as Record<string, unknown>)[key];
    a = (a as Record<string, unknown>)[key];
  }
  collectChangedValuePaths(b, a, changed, normalizedPath);
}
