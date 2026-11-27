// M3 Phase 4 negative control (plan 2026-11-27-mmr-m3): compile-time
// `context.schema` (schemaValidator / slot.compile hooks) is the authoring
// boundary, NOT a runtime raw-schema read — it must not seed aliases.
interface ValidationContext {
  schema: Record<string, unknown>;
}

export function validate(context: ValidationContext) {
  const schema = context.schema as { count?: unknown };
  if (schema.count !== undefined && typeof schema.count !== 'number') {
    return 'count must be a number';
  }
  return undefined;
}
