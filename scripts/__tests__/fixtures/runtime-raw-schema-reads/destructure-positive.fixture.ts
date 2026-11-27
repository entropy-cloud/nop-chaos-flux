// M3 Phase 4 discriminator (plan 2026-11-27-mmr-m3): destructuring entry —
// `const { schema } = props` reads the raw schema without ever spelling
// `props.schema` on the line.
interface RendererProps {
  schema?: unknown;
}

export function SomeRenderer(props: RendererProps) {
  const { schema } = props;
  return String((schema as { name?: string } | undefined)?.name ?? '');
}
