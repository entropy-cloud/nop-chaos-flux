import type { RendererDefinition, RendererPlugin } from '@nop-chaos/flux-core';
import {
  BASE_SCHEMA_FIELDS,
  COMMON_EVENT_FIELDS,
  META_FIELDS,
  resolveExplicitFieldRules,
} from '@nop-chaos/flux-core';

export function applyWrapComponentPlugins(
  renderer: RendererDefinition,
  plugins?: RendererPlugin[],
): RendererDefinition {
  return (plugins ?? []).reduce(
    (current, plugin) => plugin.wrapComponent?.(current) ?? current,
    renderer,
  );
}

export function isNamespacedSchemaKey(key: string): boolean {
  const separatorIndex = key.indexOf(':');
  return separatorIndex > 0;
}

export function getSchemaNamespace(key: string): string | undefined {
  if (!isNamespacedSchemaKey(key)) {
    return undefined;
  }

  return key.slice(0, key.indexOf(':'));
}

export function getAcceptedSchemaKeys(renderer: RendererDefinition): Set<string> {
  const keys = new Set<string>(['type']);

  for (const key of META_FIELDS) {
    keys.add(key);
  }

  for (const key of BASE_SCHEMA_FIELDS) {
    keys.add(key);
  }

  for (const key of COMMON_EVENT_FIELDS) {
    keys.add(key);
  }

  for (const key of Object.keys(renderer.defaultSchema ?? {})) {
    keys.add(key);
  }

  // M1b Phase 1: explicit declarations read through the dual-source view
  // (slots → genericSlots → fields).
  for (const rule of resolveExplicitFieldRules(renderer)) {
    if (rule.key) {
      keys.add(rule.key);
    }
  }

  return keys;
}
