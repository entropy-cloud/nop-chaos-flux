import type { ScopeRef } from '@nop-chaos/flux-core';

/**
 * WI3: the merged ProjectedScope implementation lives inside
 * `@nop-chaos/flux-runtime`'s state-kernel module and is reached through the
 * internal `project()` extension attached to runtime scopes (design §2.2
 * attachment mechanism). This adapter mirrors that internal contract
 * structurally for cross-package callers; there is no public export for the
 * factory itself, so the callback family is declared with method signatures
 * here rather than restating the kernel option shape verbatim.
 */
interface OwnerProjectionOptions {
  id: string;
  path: string;
  /** Recorded parent linkage; defaults to the base scope's parent. */
  parent?: ScopeRef;
  readOnly?: boolean;
  /** Keeps the historical rejection wording ("projected owner scope"). */
  readOnlyLabel?: string;
  getValue(): unknown;
  setValue(next: unknown): void;
  getExtraPayload?(): Record<string, unknown>;
  getNestedValue?(path: string): unknown;
  hasNestedValue?(path: string): boolean;
  setNestedValue?(path: string, next: unknown): void;
  getAdditionalPath?(path: string): unknown;
  hasAdditionalPath?(path: string): boolean;
  setAdditionalPath?(path: string, next: unknown): void;
  merge(data: unknown): void;
  replace(data: unknown): void;
}

interface ProjectedScopeRef extends ScopeRef {
  readonly readOnly: boolean;
  projection(): Record<string, unknown>;
  mapWritePath(path: string): string;
}

interface ProjectingScope extends ScopeRef {
  project(options: Record<string, unknown> & { base?: ScopeRef }): ProjectedScopeRef;
}

export function projectOwnerScope(
  parentScope: ScopeRef,
  options: OwnerProjectionOptions,
): ProjectedScopeRef {
  return (parentScope as ProjectingScope).project({
    base: parentScope,
    id: options.id,
    path: options.path,
    parent: options.parent ?? parentScope.parent,
    readOnly: options.readOnly,
    readOnlyLabel: options.readOnlyLabel ?? 'projected owner scope',
    owner: options,
  });
}
