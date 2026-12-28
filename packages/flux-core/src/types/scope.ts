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
  setSnapshot(next: T, change?: ScopeChange): void;
  subscribe(listener: (change: ScopeChange) => void): () => void;
}

export interface EvalContext {
  resolve(path: string): unknown;
  has(path: string): boolean;
  materialize(): Record<string, unknown>;
  collector?: ScopeDependencyCollector;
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
