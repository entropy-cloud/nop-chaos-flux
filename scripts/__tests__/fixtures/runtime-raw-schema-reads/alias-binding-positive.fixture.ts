// M3 Phase 4 discriminator (plan 2026-11-27-mmr-m3): renamed-binding
// propagation. The alias declaration carries `props.schema` (line-shape rule
// face); the downstream use through the alias (`s.name`) is the propagation
// face that only the alias rule can see.
interface RendererProps {
  schema?: unknown;
}

export function SomeRenderer(props: RendererProps) {
  const s = props.schema as { name?: string } | undefined;
  return String(s?.name ?? '');
}
