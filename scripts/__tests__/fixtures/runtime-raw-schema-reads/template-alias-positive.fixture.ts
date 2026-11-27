// M3 Phase 4 discriminator (plan 2026-11-27-mmr-m3): templateNode midpoint
// alias — the alias hides the `templateNode` identifier, so the later
// `<alias>.schema` read matches none of the line-shape patterns.
interface NodeLike {
  templateNode?: { schema?: unknown };
}

export function SomeRenderer(node: NodeLike) {
  const tn = node.templateNode;
  return String((tn?.schema as { name?: string } | undefined)?.name ?? '');
}
