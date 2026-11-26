import type {
  BaseSchema,
  RendererSchemaValidationContext,
  ValidationRule,
} from '@nop-chaos/flux-core';
import { validateHiddenFieldPolicySchema } from './hidden-field-policy-schema.js';
import type { InputSchema } from '../schemas.js';

export function validateInputFieldSchema(context: RendererSchemaValidationContext<BaseSchema>) {
  validateHiddenFieldPolicySchema(context);
}

export function createFieldValidation(
  nameResolver?: (schema: InputSchema) => string | undefined,
  email?: boolean,
) {
  return {
    kind: 'field' as const,
    valueKind: 'scalar' as const,
    getFieldPath(schema: InputSchema) {
      return nameResolver ? nameResolver(schema) : schema.name;
    },
    collectRules(schema: InputSchema) {
      const rules: Array<
        | { kind: 'email' }
        | { kind: 'url' }
        | { kind: 'integer' }
        | { kind: 'format'; value: string }
        | {
            kind: 'async';
            action: import('@nop-chaos/flux-core').ActionSchema;
            debounce?: number;
            message?: string;
          }
      > = email ? [{ kind: 'email' }] : [];

      // Support format property for validation
      const format = (schema as { format?: string }).format;
      if (format) {
        rules.push({ kind: 'format', value: format });
      }

      if (schema.validate?.action) {
        rules.push({
          kind: 'async',
          action: schema.validate.action,
          debounce: schema.validate.debounce,
          message: schema.validate.message,
        });
      }

      return rules;
    },
  };
}

/**
 * Field validation for delimited range fields (e.g. date-range). In addition to
 * the base field rules, when the schema is `required` it contributes a
 * range-aware `requiredRange` rule: a partial range (one bound filled, the other
 * empty — value shaped like `'2024-06-01,'`) must fail required, while the
 * generic `required` rule handles the fully-empty case. Both rules are
 * mutually exclusive in practice (partial → requiredRange, empty → required).
 */
export function createRangeFieldValidation() {
  const base = createFieldValidation();
  return {
    kind: 'field' as const,
    valueKind: 'scalar' as const,
    getFieldPath: base.getFieldPath,
    collectRules(schema: BaseSchema) {
      const rules: ValidationRule[] = [...(base.collectRules?.(schema as InputSchema) ?? [])];
      const rangeSchema = schema as { required?: boolean; delimiter?: string };
      if (rangeSchema.required) {
        rules.push({ kind: 'requiredRange', delimiter: rangeSchema.delimiter ?? ',' });
      }
      return rules;
    },
  };
}
