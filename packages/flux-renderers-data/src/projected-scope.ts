import type { ScopeChange, ScopeRef } from '@nop-chaos/flux-core';

/**
 * WI3: the merged ProjectedScope implementation lives inside
 * `@nop-chaos/flux-runtime`'s state-kernel module and is reached through the
 * internal `project()` extension attached to runtime scopes (design §2.2
 * attachment mechanism). This adapter mirrors that internal contract
 * structurally for cross-package callers; there is no public export for the
 * factory itself.
 */
interface BindingFlavor {
  key: string;
  getSummary(): unknown;
  getExtraBindings?(): Record<string, unknown>;
}

interface ProjectionFlavor {
  id?: string;
  path?: string;
  /** Copy identity/inherited members from the base scope first. */
  spreadParent?: boolean;
  readOnly?: boolean;
  /** Recompute the projection on every read (draft snapshots mutate in place). */
  cache?: boolean;
  /** Optional: the readonly binding flavor supplies the overlay projection. */
  projection?(): Record<string, unknown>;
  /** Local store mode: subscribers are notified via `notifyChange`. */
  localStore?: boolean;
}

export interface ProjectedScopeRef extends ScopeRef {
  readonly readOnly: boolean;
  /** Own-snapshot view (kernel contract §2.2). */
  projection(): Record<string, unknown>;
  /** Projection-local path → base-scope write path. */
  mapWritePath(path: string): string;
  /** Present only for localStore projections. */
  notifyChange?(change: ScopeChange): void;
}

interface ProjectingScope extends ScopeRef {
  project(options: Record<string, unknown> & { base?: ScopeRef }): ProjectedScopeRef;
}

export function projectScope(
  base: ScopeRef,
  options: ProjectionFlavor & Partial<ScopeRef> & { binding?: BindingFlavor },
): ProjectedScopeRef {
  return (base as ProjectingScope).project({ ...options, base });
}

export function projectBinding(
  base: ScopeRef,
  binding: BindingFlavor,
): ProjectedScopeRef {
  return (base as ProjectingScope).project({ base, spreadParent: true, binding });
}
