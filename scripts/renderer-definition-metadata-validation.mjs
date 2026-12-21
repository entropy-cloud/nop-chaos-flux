// Pure validation helpers for check-renderer-definition-metadata.mjs.

export const VALID_PLATFORMS = Object.freeze(['web', 'mobile']);
export const VALID_SUPPORT_LEVELS = Object.freeze(['full', 'adapted', 'readonly', 'unsupported']);

export function finding(code, message, details = {}) {
  return { code, message, ...details };
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateSupport(support) {
  const reasons = [];
  if (support === null || typeof support !== 'object' || Array.isArray(support)) {
    return ['support must be an object'];
  }
  for (const key of Object.keys(support)) {
    if (key !== 'platforms' && key !== 'levels') reasons.push(`unknown support key "${key}"`);
  }
  const platforms = support.platforms;
  if (!Array.isArray(platforms) || platforms.length === 0) {
    reasons.push('support.platforms must be a non-empty array');
  } else {
    for (const platform of platforms) {
      if (!VALID_PLATFORMS.includes(platform)) {
        reasons.push(`support.platforms contains invalid platform ${JSON.stringify(platform)}`);
      }
    }
  }
  if (support.levels !== undefined) {
    if (
      support.levels === null ||
      typeof support.levels !== 'object' ||
      Array.isArray(support.levels)
    ) {
      reasons.push('support.levels must be an object');
    } else if (Array.isArray(platforms)) {
      for (const [platform, level] of Object.entries(support.levels)) {
        if (!platforms.includes(platform)) {
          reasons.push(`support.levels key "${platform}" is not in support.platforms`);
        }
        if (!VALID_SUPPORT_LEVELS.includes(level)) {
          reasons.push(`support.levels["${platform}"] has invalid level ${JSON.stringify(level)}`);
        }
      }
    }
  }
  return reasons;
}

function definitionLocation(definition) {
  return definition.file ? `${definition.file}:${definition.line ?? 0}` : '<registry>';
}

/**
 * Validate collected definitions (source-discovery output or live registry
 * definitions). Returns findings plus the coverage buckets printed by the CLI.
 */
export function validateRendererDefinitions(definitions) {
  const findings = [];
  const missingDisplayName = [];
  const missingCategory = [];
  const invalidDisplayName = [];
  const invalidCategory = [];
  const invalidSupport = [];
  const invalidA11yPattern = [];
  const uncertain = [];
  const byType = new Map();

  if (!Array.isArray(definitions) || definitions.length === 0) {
    findings.push(finding('no-definitions', 'zero renderer definitions were discovered'));
  }

  for (const definition of definitions) {
    const label =
      typeof definition.type === 'string' && definition.type ? definition.type : '<unknown>';
    const declared = definition.declaredFields ? new Set(definition.declaredFields) : null;
    const unresolved = definition.unresolved ?? {};
    const hasField = (field) => (declared ? declared.has(field) : definition[field] !== undefined);

    if (unresolved.type) {
      uncertain.push(label);
      findings.push(
        finding(
          'uncertain-type',
          `${label}: cannot statically resolve "type" (${unresolved.type})`,
          {
            type: label,
            file: definition.file,
            line: definition.line,
          },
        ),
      );
    } else if (!hasField('type')) {
      findings.push(
        finding('missing-type', `${label}: missing "type"`, {
          type: label,
          file: definition.file,
          line: definition.line,
        }),
      );
    } else if (!isNonEmptyString(definition.type)) {
      findings.push(
        finding('invalid-type', `${label}: "type" must be a non-empty string`, {
          type: label,
          file: definition.file,
          line: definition.line,
        }),
      );
    }

    for (const [field, bucket, missingBucket] of [
      ['displayName', 'invalid-displayName', missingDisplayName],
      ['category', 'invalid-category', missingCategory],
    ]) {
      if (unresolved[field]) {
        uncertain.push(label);
        findings.push(
          finding(
            `uncertain-${field}`,
            `${label}: cannot statically resolve "${field}" (${unresolved[field]})`,
            {
              type: label,
              field,
              file: definition.file,
              line: definition.line,
            },
          ),
        );
        continue;
      }
      if (!hasField(field)) {
        missingBucket.push(label);
        findings.push(
          finding(
            `missing-${field}`,
            `${label}: missing "${field}" (${definitionLocation(definition)})`,
            {
              type: label,
              field,
              file: definition.file,
              line: definition.line,
            },
          ),
        );
        continue;
      }
      if (!isNonEmptyString(definition[field])) {
        (field === 'displayName' ? invalidDisplayName : invalidCategory).push(label);
        findings.push(
          finding(
            bucket,
            `${label}: "${field}" must be a non-empty string (${definitionLocation(definition)})`,
            {
              type: label,
              field,
              file: definition.file,
              line: definition.line,
            },
          ),
        );
      }
    }

    const supportUnresolved = unresolved.support;
    const supportPresent = hasField('support') || supportUnresolved;
    if (supportUnresolved) {
      uncertain.push(label);
      findings.push(
        finding(
          'uncertain-support',
          `${label}: cannot statically resolve "support" (${supportUnresolved})`,
          {
            type: label,
            field: 'support',
            file: definition.file,
            line: definition.line,
          },
        ),
      );
    } else if (supportPresent && definition.support !== undefined) {
      const reasons = validateSupport(definition.support);
      if (reasons.length > 0) {
        invalidSupport.push(label);
        for (const reason of reasons) {
          findings.push(
            finding('invalid-support', `${label}: invalid support: ${reason}`, {
              type: label,
              field: 'support',
              file: definition.file,
              line: definition.line,
            }),
          );
        }
      }
    }

    const a11yUnresolved = unresolved.a11yPattern;
    const a11yPresent = hasField('a11yPattern') || a11yUnresolved;
    if (a11yUnresolved) {
      uncertain.push(label);
      findings.push(
        finding(
          'uncertain-a11yPattern',
          `${label}: cannot statically resolve "a11yPattern" (${a11yUnresolved})`,
          {
            type: label,
            field: 'a11yPattern',
            file: definition.file,
            line: definition.line,
          },
        ),
      );
    } else if (a11yPresent && definition.a11yPattern !== undefined) {
      if (!isNonEmptyString(definition.a11yPattern)) {
        invalidA11yPattern.push(label);
        findings.push(
          finding('invalid-a11yPattern', `${label}: "a11yPattern" must be a non-empty string`, {
            type: label,
            field: 'a11yPattern',
            file: definition.file,
            line: definition.line,
          }),
        );
      }
    }

    if (typeof definition.type === 'string' && definition.type) {
      const entries = byType.get(definition.type) ?? [];
      entries.push(definition);
      byType.set(definition.type, entries);
    }
  }

  const duplicateTypes = [];
  for (const [type, entries] of byType) {
    if (entries.length < 2) continue;
    duplicateTypes.push(type);
    findings.push(
      finding(
        'duplicate-type',
        `duplicate renderer type "${type}" declared ${entries.length} times: ${entries
          .map((entry) => definitionLocation(entry))
          .join(', ')}`,
        { type, locations: entries.map((entry) => definitionLocation(entry)) },
      ),
    );
  }

  return {
    ok: findings.length === 0,
    total: Array.isArray(definitions) ? definitions.length : 0,
    findings,
    missingDisplayName,
    missingCategory,
    invalidDisplayName,
    invalidCategory,
    invalidSupport,
    invalidA11yPattern,
    uncertain,
    duplicateTypes,
  };
}

/**
 * Compare source-discovered and built-registry type sequences. Any missing or
 * extra type fails, and sequence order must match exactly.
 */
export function compareSourceAndRegistryTypes(sourceTypes, registryTypes) {
  const sourceSet = new Set(sourceTypes);
  const registrySet = new Set(registryTypes);
  const missingFromRegistry = sourceTypes.filter((type) => !registrySet.has(type));
  const extraInRegistry = registryTypes.filter((type) => !sourceSet.has(type));
  const orderMismatch =
    missingFromRegistry.length === 0 &&
    extraInRegistry.length === 0 &&
    (sourceTypes.length !== registryTypes.length ||
      sourceTypes.some((type, index) => type !== registryTypes[index]));
  return {
    ok: missingFromRegistry.length === 0 && extraInRegistry.length === 0 && !orderMismatch,
    missingFromRegistry,
    extraInRegistry,
    orderMismatch,
    sourceTypes: [...sourceTypes],
    registryTypes: [...registryTypes],
  };
}
