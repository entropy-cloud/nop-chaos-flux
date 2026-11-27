import type { CompiledRuntimeValue, StaticValueNode } from '../types/compiled-value-types.js';

/**
 * Compile-time verbatim value capture (M3 plan 2026-11-27-mmr-m3 Phase 3,
 * definition-level raw-slot migration channel). Returns the value wrapped as a
 * static compiled runtime value: `evaluateValue` returns it by reference
 * without expression evaluation, so template strings inside action schemas
 * (e.g. echarts `events` args `${event.*}`) survive to dispatch time.
 *
 * The raw value is only ever seen by the definition's `compile` hook — the
 * runtime reads the captured value back through the compiled props channel
 * (`props.props.<key>`), never through `props.schema`.
 */
export function captureVerbatimValue<T>(value: T): CompiledRuntimeValue<T> {
  const node: StaticValueNode<T> = { kind: 'static-node', value };
  return {
    kind: 'static',
    isStatic: true,
    node,
    value,
  };
}
