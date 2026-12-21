/**
 * generate-types.mjs
 *
 * Reads RendererDefinition objects from the *registered in-memory* registry
 * (built dist/, via loadRegisteredDefinitions) and generates:
 *   1. flux-guide/flux-types/schema.d.ts  — TypeScript type definitions
 *   2. flux-guide/flux-types/index.ts      — exports + FluxSchema union & map
 *
 * Uses the executed registry (not source-text parsing), so every slot
 * (`slots` keyed record: shape + authoring) is fully resolved.
 *
 * Prerequisite: `pnpm build` so each package's dist/ exists.
 * Usage: node --experimental-loader ./scripts/css-stub.mjs scripts/generate-types.mjs
 *        (or: pnpm --dir flux-guide generate-types)
 */

import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE_TYPE_FIELDS,
  BOUND_FIELD_EXTRA,
  loadFluxCore,
  loadRegisteredDefinitions,
  shapeToTS,
  toPascalCase,
} from './shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const SCHEMA_DTS_PATH = resolve(REPO_ROOT, 'flux-guide/flux-types/schema.d.ts');
const INDEX_TS_PATH = resolve(REPO_ROOT, 'flux-guide/flux-types/index.ts');

// ─── Organize definitions by package ────────────────────────────────────────

const PACKAGE_CATEGORY = {
  'flux-renderers-basic': 'basic',
  'flux-renderers-layout': 'layout',
  'flux-renderers-form': 'form',
  'flux-renderers-form-advanced': 'form-advanced',
  'flux-renderers-data': 'data',
  'flux-renderers-content': 'content',
  'flux-renderers-mobile': 'mobile',
  'flux-code-editor': 'code-editor',
  'flux-renderers-scheduling': 'scheduling',
  'flux-renderers-3d': '3d',
  'flux-renderers-ai': 'ai',
  'flux-renderers-industrial': 'industrial',
  'flux-renderers-dashboard': 'dashboard',
  'flux-renderers-graph': 'graph',
  'flux-renderers-map': 'map',
  'flux-renderers-pivot': 'pivot',
  'report-designer-renderers': 'report-designer',
  'spreadsheet-renderers': 'spreadsheet',
  'word-editor-renderers': 'word-editor',
  'flow-designer-renderers': 'flow-designer',
};

const CATEGORY_COMMENTS = {
  basic: 'Basic — structural/display, flux-renderers-basic',
  layout: 'Layout — flux-renderers-layout',
  form: 'Form — flux-renderers-form',
  'form-advanced': 'Form Advanced — flux-renderers-form-advanced',
  data: 'Data — flux-renderers-data',
  content: 'Content/Display — flux-renderers-content',
  mobile: 'Mobile — flux-renderers-mobile',
  'code-editor': 'Code Editor — flux-code-editor (lazy-loaded CodeMirror)',
  scheduling: 'Scheduling — flux-renderers-scheduling',
  '3d': '3D — flux-renderers-3d (lazy-loaded three.js)',
  ai: 'AI — flux-renderers-ai',
  industrial: 'Industrial — flux-renderers-industrial',
  dashboard: 'Dashboard — flux-renderers-dashboard',
  graph: 'Graph — flux-renderers-graph',
  map: 'Map — flux-renderers-map',
  pivot: 'Pivot — flux-renderers-pivot',
  'report-designer': 'Report Designer — report-designer-renderers',
  spreadsheet: 'Spreadsheet — spreadsheet-renderers',
  'word-editor': 'Word Editor — word-editor-renderers',
  'flow-designer': 'Flow Designer — flow-designer-renderers',
};

const CATEGORY_ORDER = [
  'basic',
  'layout',
  'form',
  'form-advanced',
  'data',
  'content',
  'mobile',
  'code-editor',
  'scheduling',
  '3d',
  'ai',
  'industrial',
  'dashboard',
  'graph',
  'map',
  'pivot',
  'report-designer',
  'spreadsheet',
  'word-editor',
  'flow-designer',
];

// ─── Name overrides for TS interface names ──────────────────────────────────

const NAME_OVERRIDES = {
  'input-text': 'InputTextSchema',
  'input-password': 'InputPasswordSchema',
  'input-email': 'InputEmailSchema',
  'input-number': 'InputNumberSchema',
  'input-date': 'InputDateSchema',
  'input-datetime': 'InputDatetimeSchema',
  'input-time': 'InputTimeSchema',
  'input-month': 'InputMonthSchema',
  'input-quarter': 'InputQuarterSchema',
  'input-year': 'InputYearSchema',
  'input-file': 'InputFileSchema',
  'input-image': 'InputImageSchema',
  'input-tree': 'InputTreeSchema',
  'input-table': 'InputTableSchema',
  'tree-select': 'TreeSelectSchema',
  'data-source': 'DataSourceSchema',
  'markdown-editor': 'MarkdownEditorSchema',
  'dynamic-renderer': 'DynamicRendererSchema',
  input: 'InputSchema',
  'pull-refresh': 'PullRefreshSchema',
  'infinite-scroll': 'InfiniteScrollSchema',
  'swipe-cell': 'SwipeCellSchema',
  'notice-bar': 'NoticeBarSchema',
  'scope-debug': 'ScopeDebugSchema',
  'detail-view': 'DetailViewSchema',
  'detail-field': 'DetailFieldSchema',
  'object-field': 'ObjectFieldSchema',
  'array-field': 'ArrayFieldSchema',
  'variant-field': 'VariantFieldSchema',
  'button-group': 'ButtonGroupSchema',
  'dropdown-button': 'DropdownButtonSchema',
  'json-view': 'JsonViewSchema',
  qrcode: 'QrCodeSchema',
  'date-range': 'DateRangeSchema',
  'condition-builder': 'ConditionBuilderSchema',
  'input-period': 'InputPeriodSchema',
};

function getInterfaceName(type) {
  if (NAME_OVERRIDES[type]) return NAME_OVERRIDES[type];
  return toPascalCase(type) + 'Schema';
}

// Quote keys that are not valid TS identifiers (e.g. nested path `resources[].resources`)
function toTSKey(key) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

// ─── Slot → TypeScript type ─────────────────────────────────────────────────

function slotToTS(slot) {
  switch (slot.kind) {
    case 'region':
      return slot.valueFallback ? 'SchemaValue | SchemaInput' : 'SchemaInput';
    case 'event':
      return 'ActionSchema | ActionSchema[]';
    case 'reaction':
      return 'ActionSchema';
    case 'prop':
    case 'schema-def':
    case 'raw': {
      if (!slot.shape) return 'SchemaValue';
      const ts = shapeToTS(slot.shape);
      return ts === 'unknown' ? 'SchemaValue' : ts;
    }
    default:
      return 'SchemaValue';
  }
}

// ─── Generate schema interface for one definition ───────────────────────────

// Form-package renderers whose implementation does not bind a value through a
// required `name` (validation container creating its own owner; `name` is only
// an optional scopePath fallback — see detail-view.tsx). These must not
// inherit BoundFieldSchemaBase's required `name`.
const NON_BOUND_FIELD_EXCEPTIONS = new Set(['detail-view']);

function generateInterface(def) {
  const typeName = getInterfaceName(def.type);
  const isFormField =
    (def.category === 'form' || def.sourcePackage?.includes('flux-renderers-form')) &&
    !NON_BOUND_FIELD_EXCEPTIONS.has(def.type);
  const baseClass = isFormField ? 'BoundFieldSchemaBase' : 'BaseSchema';

  const lines = [];
  lines.push(`export interface ${typeName} extends ${baseClass} {`);
  lines.push(`  type: '${def.type}';`);

  // Generic (BaseSchema-face) keys keep their base types; `genericSlots` only
  // overrides how the compiler classifies them.
  const seenKeys = new Set(BASE_TYPE_FIELDS);
  if (isFormField) for (const k of BOUND_FIELD_EXTRA) seenKeys.add(k);

  for (const [key, slot] of Object.entries(def.slots || {})) {
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const optional = slot.required && slot.kind === 'prop' ? '' : '?';
    lines.push(`  ${toTSKey(key)}${optional}: ${slotToTS(slot)};`);
  }

  lines.push('}');
  return { typeName, lines: lines.join('\n') };
}

function categorizeDef(def) {
  const pkg = def.sourcePackage || '';
  for (const [prefix, cat] of Object.entries(PACKAGE_CATEGORY)) {
    if (pkg.includes(prefix)) return cat;
  }
  // Fallback - check type patterns
  if (def.type === 'data-source') return 'data';
  if (def.type === 'service' || def.type === 'pagination') return 'data';
  if (def.type === 'dialog' || def.type === 'drawer') return 'basic';
  if (['wizard', 'grid', 'collapse'].includes(def.type)) return 'layout';
  if (
    [
      'input-text',
      'input-password',
      'input-number',
      'textarea',
      'select',
      'checkbox',
      'switch',
      'radio-group',
      'form',
      'fieldset',
      'input-date',
      'input-datetime',
      'input-time',
      'date-range',
      'input-file',
      'input-image',
    ].includes(def.type)
  )
    return 'form';
  return 'basic';
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  console.log('Loading registered renderer definitions from dist...');
  const core = await loadFluxCore();
  if (typeof core.resolveRendererPropContracts !== 'function') {
    throw new Error(
      'flux-core no longer exports resolveRendererPropContracts — update generate-types.mjs',
    );
  }
  const defs = await loadRegisteredDefinitions();
  console.log(`  Loaded ${defs.length} definition(s)`);

  // Group by category
  const grouped = {};
  for (const def of defs) {
    const cat = categorizeDef(def);
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(def);
  }

  // ── Write schema.d.ts ──
  const lines = [];
  lines.push('/* eslint-disable max-lines */');
  lines.push('/**');
  lines.push(' * AUTO-GENERATED by flux-guide/scripts/generate-types.mjs');
  lines.push(' * Do not edit manually. Regenerate with: pnpm --dir flux-guide generate-types');
  lines.push(' *');
  lines.push(' * Based on the registered RendererDefinition `slots` (shape + authoring)');
  lines.push(' * executed from each renderer package dist/.');
  lines.push(' *');
  lines.push(' * NOTE: `genericSlots` declarations (title/label region aliases shared across');
  lines.push(' * renderers, e.g. card.title / result.title / separator.label) are intentionally');
  lines.push(' * NOT emitted per interface — they resolve to the BaseSchema `title` field at');
  lines.push(' * runtime. Component pages in flux-guide document them; absence here does not');
  lines.push(' * mean the prop is unsupported.');
  lines.push(' */');
  lines.push('');
  lines.push('import type {');
  lines.push('  BaseSchema,');
  lines.push('  BoundFieldSchemaBase,');
  lines.push('  SchemaInput,');
  lines.push('  ActionSchema,');
  lines.push("} from './common';");
  lines.push('');

  const typeNameMap = {};

  for (const cat of CATEGORY_ORDER) {
    const catDefs = grouped[cat];
    if (!catDefs || catDefs.length === 0) continue;

    lines.push('// ============================================================================');
    lines.push(`// ${CATEGORY_COMMENTS[cat] || cat}`);
    lines.push('// ============================================================================');
    lines.push('');

    for (const def of catDefs) {
      const result = generateInterface(def);
      typeNameMap[def.type] = result.typeName;
      lines.push(result.lines);
      lines.push('');
    }
  }

  // Definitions in categories outside CATEGORY_ORDER would be dropped silently.
  const ungrouped = Object.keys(grouped).filter((cat) => !CATEGORY_ORDER.includes(cat));
  if (ungrouped.length)
    throw new Error(`Uncategorized renderer definitions: ${ungrouped.join(', ')}`);

  const output = lines.join('\n');
  writeFileSync(SCHEMA_DTS_PATH, output, 'utf-8');
  console.log(`  Wrote ${SCHEMA_DTS_PATH} (${output.length} bytes)`);

  // ── Write index.ts ──
  generateIndex(defs, typeNameMap);
}

function generateIndex(defs, typeNameMap) {
  const schemaTypeNames = Object.values(typeNameMap)
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort();

  const fluxSchemaTypes = defs.map((d) => `  | ${typeNameMap[d.type]}`);
  const fluxSchemaByTypeEntries = defs.map((d) => `  '${d.type}': ${typeNameMap[d.type]};`);

  const content = `// ── AUTO-GENERATED by flux-guide/scripts/generate-types.mjs ──
// Do not edit manually. Regenerate with: pnpm --dir flux-guide generate-types

import type {
${schemaTypeNames.map((n) => `  ${n},`).join('\n')}
} from './schema';

export type FluxSchema =
${fluxSchemaTypes.join('\n')};

export interface FluxSchemaByType {
${fluxSchemaByTypeEntries.join('\n')}
}

export type {
${schemaTypeNames.map((n) => `  ${n},`).join('\n')}
} from './schema';
`;

  writeFileSync(INDEX_TS_PATH, content, 'utf-8');
  console.log(`  Wrote ${INDEX_TS_PATH}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
