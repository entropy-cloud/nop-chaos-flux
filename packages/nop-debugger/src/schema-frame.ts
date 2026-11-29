import type { ComponentHandleDebugData } from '@nop-chaos/flux-core';

/**
 * cid→schema code frame (WT4): raw-schema fragment of the mounted node the cid
 * resolves to, via the existing `getHandleDebugData(cid)` bridge. Attached to
 * `NopComponentInspectResult.schemaFrame` by `buildInspectResult`; absent when
 * debugData has no templateNode schema (unmounted / kernel degraded — honest
 * absence, no fabrication).
 */
export interface NopSchemaFrameView {
  cid: number;
  nodeId?: string;
  rendererType?: string;
  regionPath?: string;
  /** JSON of the hit node's schema, `$schemaFrameHit` marker injected (cap 4000 chars). */
  schemaFragment?: string;
  /** Expression bindings on the hit node (`key: expr`), cap 8. */
  bindings?: string[];
  truncated?: boolean;
}

/** schemaFragment JSON char cap (WT4 Decision; over-cap slices with `truncated`). */
export const SCHEMA_FRAME_JSON_CAP = 4000;
/** bindings list cap (over-cap slices with `truncated`). */
export const SCHEMA_FRAME_BINDING_CAP = 8;

const META_RULE_KEYS = ['visible', 'hidden', 'disabled', 'visibleOn', 'hiddenOn'] as const;

function collectBindings(schema: Record<string, unknown>): string[] {
  const bindings: string[] = [];
  for (const [key, value] of Object.entries(schema)) {
    if (typeof value === 'string' && (value.includes('${') || (META_RULE_KEYS as readonly string[]).includes(key))) {
      bindings.push(`${key}: ${value}`);
    }
  }
  return bindings;
}

export function buildSchemaFrame(cid: number, debugData: ComponentHandleDebugData | undefined): NopSchemaFrameView | undefined {
  const templateNode = debugData?.nodeInstance?.templateNode;
  const schema = templateNode?.schema; // raw-schema: retained(#6)
  if (!schema || typeof schema !== 'object') {
    return undefined;
  }

  const schemaRecord = schema as Record<string, unknown>;
  const allBindings = collectBindings(schemaRecord);
  const bindings = allBindings.slice(0, SCHEMA_FRAME_BINDING_CAP);
  // Marker inserted first so it survives JSON-cap truncation (JSON.stringify
  // follows key insertion order).
  const marked: Record<string, unknown> = {
    $schemaFrameHit: templateNode.id ?? cid,
    ...JSON.parse(JSON.stringify(schemaRecord)),
  };
  const full = JSON.stringify(marked, null, 2);
  const truncatedByJson = full.length > SCHEMA_FRAME_JSON_CAP;
  const schemaFragment = truncatedByJson ? `${full.slice(0, SCHEMA_FRAME_JSON_CAP)}…` : full;
  const truncated = truncatedByJson || allBindings.length > SCHEMA_FRAME_BINDING_CAP;

  return {
    cid,
    ...(templateNode.id !== undefined ? { nodeId: templateNode.id } : {}),
    ...(templateNode.rendererType !== undefined ? { rendererType: templateNode.rendererType } : {}),
    ...((debugData?.path ?? templateNode.templatePath) !== undefined
      ? { regionPath: debugData?.path ?? templateNode.templatePath }
      : {}),
    schemaFragment,
    ...(bindings.length > 0 ? { bindings } : {}),
    ...(truncated ? { truncated: true } : {}),
  };
}
