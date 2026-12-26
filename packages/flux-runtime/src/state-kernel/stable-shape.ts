/**
 * Shared sorted-key stable-shape helpers (SD-01, plan 2026-12-26-code-health-wave-2).
 *
 * One "sorted keys + Object.is" shape/compare family for the projected-scope
 * binding versioning (`projected-scope.ts`) and the locals reference-stability
 * pruning (`locals.ts`). The "content-equal → keep the previous reference"
 * semantics stay at the call sites (② returns the old stable shape reference);
 * these helpers only build and compare shapes — they are NOT a general
 * shallow-equal for records (`shallowEqualRecords` stays in flux-core).
 *
 * INTERNAL to `@nop-chaos/flux-runtime`: must not be exported from the
 * package barrel.
 */

export interface StableShape {
  keys: string[];
  values: unknown[];
}

export function stableShapeOf(value: Record<string, unknown>): StableShape {
  const keys = Object.keys(value).sort();
  return { keys, values: keys.map((key) => value[key]) };
}

export function tokensEqual(left: readonly unknown[], right: readonly unknown[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (!Object.is(left[index], right[index])) {
      return false;
    }
  }
  return true;
}

export function stableShapeEquals(shape: StableShape, next: StableShape): boolean {
  return tokensEqual(shape.keys, next.keys) && tokensEqual(shape.values, next.values);
}
