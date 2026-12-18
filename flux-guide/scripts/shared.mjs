import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');

/**
 * Renderer packages whose `register*` functions populate the shared registry.
 * Order controls category grouping fallback and dedup precedence.
 */
export const REGISTER_PACKAGES = [
  { pkg: 'flux-renderers-basic', fn: 'registerBasicRenderers' },
  { pkg: 'flux-renderers-layout', fn: 'registerLayoutRenderers' },
  { pkg: 'flux-renderers-form', fn: 'registerFormRenderers' },
  { pkg: 'flux-renderers-form-advanced', fn: 'registerFormAdvancedRenderers' },
  { pkg: 'flux-renderers-data', fn: 'registerDataRenderers' },
  { pkg: 'flux-renderers-content', fn: 'registerContentRenderers' },
  { pkg: 'flux-renderers-mobile', fn: 'registerMobileRenderers' },
  { pkg: 'flux-code-editor', fn: 'registerCodeEditorRenderers' },
  { pkg: 'flux-renderers-scheduling', fn: 'registerSchedulingRenderers' },
  { pkg: 'flow-designer-renderers', fn: 'registerFlowDesignerRenderers' },
  { pkg: 'flux-renderers-ai', fn: 'registerAiRenderers' },
  { pkg: 'flux-renderers-industrial', fn: 'registerScadaRenderers' },
];

/**
 * Renderer packages registered by host applications rather than the default
 * set. `flux-guide` validate + generate-types include them so guide examples
 * and generated types cover every registered type.
 */
export const GUIDE_EXTRA_PACKAGES = [
  { pkg: 'flux-renderers-3d', fn: 'registerThreeRenderers' },
  // Default-registered by @nop-chaos/flux (lazy chunk on first node render).
  {
    pkg: 'flux-xlang-debug',
    fn: 'registerXlangDebugEditorRenderers',
    // The light registration module only (the package root re-exports the
    // parser chain, whose extensionless relative imports Node ESM cannot load).
    dist: 'assembly/renderer.js',
  },
  // Host-registered through the `@nop-chaos/flux-renderers-industrial/editor`
  // subpath. `dist` is the entry file relative to `packages/<pkg>/dist/`.
  {
    pkg: 'flux-renderers-industrial',
    fn: 'registerScadaEditorRenderers',
    dist: 'editor/index.js',
  },
  { pkg: 'flux-renderers-dashboard', fn: 'registerDashboardRenderers' },
  { pkg: 'flux-renderers-graph', fn: 'registerGraphRenderers' },
  { pkg: 'flux-renderers-map', fn: 'registerMapRenderers' },
  { pkg: 'flux-renderers-pivot', fn: 'registerPivotRenderers' },
  { pkg: 'report-designer-renderers', fn: 'registerReportDesignerRenderers' },
  { pkg: 'spreadsheet-renderers', fn: 'registerSpreadsheetRenderers' },
  { pkg: 'word-editor-renderers', fn: 'registerWordEditorRenderers' },
];

/**
 * Load renderer definitions from the *registered in-memory* registry (built
 * `dist/`). This executes each package's registration code, so shared slot
 * spreads (`...formFieldSlots`) are fully resolved — no source-text parsing.
 * This is the authoritative source for type generation and validation.
 *
 * Requires `pnpm build` (or per-package build) so `dist/` exists.
 *
 * Note: importing renderer dist pulls in `.css` imports; run under the
 * `scripts/css-stub.mjs` loader (see package.json `generate-types` script).
 */
export async function buildRegistry(packages = REGISTER_PACKAGES) {
  const core = await import(`${REPO_ROOT}/packages/flux-core/dist/index.js`);
  const registry = core.createRendererRegistry();

  for (const entry of packages) {
    const { pkg, fn } = entry;
    let mod;
    try {
      mod = await import(`${REPO_ROOT}/packages/${pkg}/dist/${entry.dist ?? 'index.js'}`);
    } catch (e) {
      throw new Error(`Failed to import ${pkg}/dist — run \`pnpm build\` first. (${e.message})`);
    }
    if (typeof mod[fn] !== 'function') {
      throw new Error(`${pkg} does not export ${fn}`);
    }
    mod[fn](registry);
  }

  return registry;
}

/** Default registry (REGISTER_PACKAGES only) — validate-pages builds on this. */
export function buildFullRegistry() {
  return buildRegistry();
}

export async function loadFluxCore() {
  return import(`${REPO_ROOT}/packages/flux-core/dist/index.js`);
}

/** Definitions for every flux-guide-covered type (default + host-app packages). */
export async function loadRegisteredDefinitions() {
  const registry = await buildRegistry([...REGISTER_PACKAGES, ...GUIDE_EXTRA_PACKAGES]);
  return registry.list();
}

/**
 * Generic (BaseSchema-face) keys shared by every node; documented once in
 * flux-guide/README.md §跨组件共性 instead of on each component page.
 */
export const BASE_TYPE_FIELDS = new Set([
  'type',
  'id',
  'name',
  'label',
  'title',
  'className',
  'frameClassName',
  'classAliases',
  'when',
  'visible',
  'hidden',
  'disabled',
  'testid',
  'frameWrap',
  'validateOn',
  'showErrorOn',
  'onMount',
  'onUnmount',
  'xui:imports',
]);

/** Extra generic keys shared by bound form fields (`BoundFieldSchemaBase`). */
export const BOUND_FIELD_EXTRA = new Set([
  'readOnly',
  'required',
  'mode',
  'labelAlign',
  'labelWidth',
  'hint',
  'description',
  'remark',
  'labelRemark',
  'labelClassName',
  'inputClassName',
  'descriptionClassName',
  'format',
]);

/**
 * Registry keys that many renderers declare but that are documented once in a
 * central chapter (06-form-validation.md / README.md) rather than on every
 * canonical page. audit.mjs exempts exactly these from the coverage check.
 */
export const CENTRALLY_DOCUMENTED_KEYS = new Set([
  'equalsField',
  'notEqualsField',
  'requiredWhen',
  'requiredUnless',
  'validate',
]);

/**
 * Convert a FluxValueShape to a TypeScript type string.
 */
export function shapeToTS(shape) {
  switch (shape.kind) {
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'unknown':
      return 'unknown';
    case 'literal':
      return JSON.stringify(shape.value);
    case 'schema-definition':
      return 'Record<string, unknown>';
    case 'array':
      return `(${shapeToTS(shape.item)})[]`;
    case 'record':
      return `Record<string, ${shapeToTS(shape.value)}>`;
    case 'union': {
      const parts = shape.anyOf.map((s) => shapeToTS(s));
      return parts.join(' | ');
    }
    case 'object': {
      const entries = Object.entries(shape.fields || {});
      if (entries.length === 0) return 'Record<string, unknown>';
      const optSet = new Set(shape.optional || []);
      const lines = entries.map(([k, v]) => {
        const opt = optSet.has(k) ? '?' : '';
        return `    ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${opt}: ${shapeToTS(v)};`;
      });
      return `{\n${lines.join('\n')}\n  }`;
    }
    default:
      return 'unknown';
  }
}

export function toPascalCase(str) {
  return str
    .replace(/[-:](.)/g, (_, c) => c.toUpperCase())
    .replace(/^(\w)/, (c) => c.toUpperCase())
    .replace(/^(\d+)/, '') // strip leading digits
    .replace(/[^a-zA-Z0-9]/g, '');
}
