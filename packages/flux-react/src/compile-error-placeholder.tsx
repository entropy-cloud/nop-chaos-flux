import React, { useEffect } from 'react';
import type { CompiledNode } from '@nop-chaos/flux-core';
import { MonitorContext } from './contexts.js';
import { emitMonitorError } from './monitor-emit.js';

type CompiledErrorNode = Extract<CompiledNode, { kind: 'error' }>;

/**
 * Production placeholder for a root-level compile failure (M2 Phase 3
 * consumer contract, roadmap r6 three branches — prod leg): renders the
 * `data-flux-compile-error` anchor with diagnostic data-* attributes and
 * emits the RendererMonitor error variant (phase 'compile') exactly once per
 * mount. The dev/strict fail-fast leg throws in the render path before this
 * component ever mounts.
 */
export function CompileErrorPlaceholder({ errorNode }: { errorNode: CompiledErrorNode }) {
  const monitor = React.useContext(MonitorContext);

  useEffect(() => {
    emitMonitorError(monitor, {
      type: 'error',
      phase: 'compile',
      error: new Error(
        `Schema compile failed at ${errorNode.path}: ` +
          errorNode.diagnostics.map((d) => `${d.code} ${d.message}`).join('; '),
      ),
      path: errorNode.path,
      details: { diagnostics: [...errorNode.diagnostics] },
    });
    // Re-emits only when a different error node mounts on this placeholder
    // (identity-keyed); diagnostics arrays are compile-frozen per node.
  }, [monitor, errorNode]);

  return (
    <div
      data-flux-compile-error=""
      data-flux-compile-error-path={errorNode.path}
      data-flux-compile-error-codes={errorNode.diagnostics.map((d) => d.code).join(',')}
    />
  );
}
