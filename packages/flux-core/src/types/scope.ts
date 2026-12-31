export interface ScopeChange {
  paths: readonly string[];
  sourceScopeId?: string;
  kind?: 'update' | 'merge' | 'replace';
  revision?: number;
  commitId?: string;
  runtimeId?: string;
  origin?: import('./provenance.js').CommitWriteOrigin;
  execution?: import('./provenance.js').ExecutionAttemptRef;
  pathAttributions?: Readonly<Record<string, import('./provenance.js').PathAttributionEntry>>;
  lateWrite?: boolean;
}

export interface ScopeDependencySet {
  paths: readonly string[];
  wildcard: boolean;
  broadAccess: boolean;
}

export interface ScopeDependencyCollector {
  recordPath(path: string): void;
  recordWildcard(): void;
}

export interface ScopeStore<T = Record<string, unknown>> {
  getSnapshot(): T;
  getLastChange(): ScopeChange | undefined;
  /**
   * FW-10: optional untracked last-change read. Unlike `getLastChange()`,
   * implementations backed by a read-tracked kernel must NOT route this
   * through the tracking read channel — it exists so the FW-10 leaf gate can
   * peek the change without polluting an enclosing kernel tracker's recorded
   * dependency set. Absent → readers fall back to `getLastChange()`.
  */
  peekLastChange?(): ScopeChange | undefined;
  /**
   * FW-10: whether `getLastChange()` observes EVERY store write with a
   * strictly advancing revision — i.e. an unchanged revision provably means
   * nothing was written, and the change observed at revision R−1→R is
   * provably the ONLY change in that window (kernel scope stores: true).
   * Stores that can commit changes without advancing the revision
   * (form-signal adapter channels) or that interleave independent child/
   * parent revision counters (composite stores) are explicitly NOT
   * last-change-tracked: on such stores the FW-10 leaf gate is fully
   * disabled (pre-gate behavior). Absent/undefined is treated as false
   * (conservative).
   */
  lastChangeTracksWrites?: boolean;
  setSnapshot(next: T, change?: ScopeChange): void;
  subscribe(listener: (change: ScopeChange) => void): () => void;
}

export interface EvalContext {
  resolve(path: string): unknown;
  has(path: string): boolean;
  materialize(): Record<string, unknown>;
  collector?: ScopeDependencyCollector;
  /**
   * FW-10: optional peek at the scope store's last change, powering the
   * leaf-level dependency gate in evaluateLeaf. `tracksWrites` mirrors the
   * store's `lastChangeTracksWrites` face (the gate is only active on
   * stores whose change feed observes every write). Absent → the gate is inert (pre-gate
   * evaluation behavior, byte-identical).
   */
  peekChange?(): { change: ScopeChange; tracksWrites: boolean } | undefined;
  /**
   * FW-10: optional dependency re-recording face used by the leaf gate's
   * skip branch. A skipped leaf performs no scope reads, so an enclosing
   * read-tracker (kernel computed/watch tracker) would otherwise record a
   * shrunk dependency set that no longer matches writes on the leaf's real
   * dependency roots. Implemented by `createEvalContext` (routes to the
   * scope store kernel's read tracker when present, else to the ambient
   * collector); hand-assembled contexts may omit it.
   */
  recordDependency?(path: string): void;
}

export interface ScopeRef {
  id: string;
  path: string;
  parent?: ScopeRef;
  isolate?: boolean;
  store?: ScopeStore;
  readonly value: Record<string, unknown>;
  /**
   * Kind of scope as created (`CreateScopeOptions.source`). Used by consumers
   * that need to branch on scope lineage — e.g. forms rendered inside a
   * dialog/drawer surface seed their initial values from the surface data.
   */
  source?: 'root' | 'row' | 'dialog' | 'drawer' | 'form' | 'fragment' | 'custom';
  get(path: string): unknown;
  has(path: string): boolean;
  readOwn(): Record<string, unknown>;
  readVisible(): Record<string, unknown>;
  materializeVisible(): Record<string, unknown>;
  update(path: string, value: unknown, meta?: import('./provenance.js').ScopeWriteMeta): void;
  merge(data: Record<string, unknown>, meta?: import('./provenance.js').ScopeWriteMeta): void;
  replace?(data: Record<string, unknown>, meta?: import('./provenance.js').ScopeWriteMeta): void;
}

export interface CreateScopeOptions {
  pathSuffix?: string;
  isolate?: boolean;
  scopeKey?: string;
  source?: 'root' | 'row' | 'dialog' | 'drawer' | 'form' | 'fragment' | 'custom';
  /** bug 163 (P1-MA4.1-007): child scope delegates update() to parent — transparent overlay writes. */
  delegateWrites?: boolean;
  /**
   * FW-6: scope writes stay synchronous even inside an armed action-write
   * window. INTERNAL runtime field for render-cascade machinery (host
   * projection scopes) whose subscribers attach/detach per commit and must
   * observe every write — action-driven business scopes keep the default
   * (deferred) batching.
   */
  syncWritesInActionWindow?: boolean;
}
