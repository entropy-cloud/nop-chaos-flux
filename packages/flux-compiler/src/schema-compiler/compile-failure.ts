import type { SchemaDiagnostic, SchemaPath } from '@nop-chaos/flux-core';

/**
 * Compile failure with a locatable schema path (M2 Phase 3 error domain
 * split, roadmap §3 M2). `compile()` converts these into `error` CompiledNodes
 * instead of letting them escape as opaque throws; failures without a
 * locatable path (assembly/contract defects) keep throwing raw.
 */
export class SchemaCompileFailureError extends Error {
  readonly path: SchemaPath;
  readonly diagnostics: readonly SchemaDiagnostic[];

  constructor(path: SchemaPath, diagnostics: readonly SchemaDiagnostic[]) {
    const first = diagnostics[0];
    super(
      first ? `${first.path} ${first.code} ${first.message}` : `Schema compile failed at ${path}`,
    );
    this.name = 'SchemaCompileFailureError';
    this.path = path;
    this.diagnostics = diagnostics;
  }
}
