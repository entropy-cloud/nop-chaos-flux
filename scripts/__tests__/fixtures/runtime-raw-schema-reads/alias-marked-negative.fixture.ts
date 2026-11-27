// M3 Phase 4 negative control (plan 2026-11-27-mmr-m3): an alias whose
// declaration carries the retained-channel marker is adjudicated by the
// register row — downstream uses through the alias are exempt (no per-use
// marker needed).
interface RendererProps {
  schema?: unknown;
}

export function compileBoundary(props: RendererProps) {
  const input = props.schema; // raw-schema: retained(#1)
  return compile(input);
}

function compile(input: unknown) {
  return String((input as { name?: string } | undefined)?.name ?? '');
}
