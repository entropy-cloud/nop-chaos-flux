/**
 * validate.mjs
 *
 * Validates ```json / ```jsonc blocks from flux-guide markdown files
 * using the actual Flux SchemaCompiler.validateSchema().
 *
 * Usage: node flux-guide/scripts/validate.mjs
 */

import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildRegistry, REGISTER_PACKAGES, GUIDE_EXTRA_PACKAGES } from './shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');

// ─── Real Flux registry (from dist) ─────────────────────────────────────────
// shared.mjs REGISTER_PACKAGES (the set validate-pages.mjs and the playground
// gate use) + host-app renderer packages (3d / dashboard / graph / map / pivot
// / designers), so guide examples never hit `unknown-renderer-type` false
// positives for real renderers.

// --guide-only  validate flux-guide markdown only (skip docs/components)
// --strict      additionally (1) fail on `unknown-property` warnings in
//               flux-guide and (2) turn on the compiler's strict mode, which
//               is the only way `open` renderers (unknownPropPolicy not
//               'closed') get unknown-property diagnostics at all. Under
//               --strict, blocks that cannot be fully validated out of context
//               (elisions `...`, `$slot.*`, `$Arr.*`, `xui:roles`) still get a
//               loose scan that reports `unknown-property` only: that
//               diagnostic is context independent, so a stale prop cannot hide
//               in a skipped block.
const GUIDE_ONLY = process.argv.includes('--guide-only');
const STRICT = process.argv.includes('--strict');
const COMPILE_OPTIONS = STRICT ? { validation: { strictMode: true } } : undefined;

const registry = await buildRegistry([...REGISTER_PACKAGES, ...GUIDE_EXTRA_PACKAGES]);
const { validateSchema } = await import(resolve(REPO_ROOT, 'packages/flux-compiler/dist/index.js'));
const { BUILT_IN_ACTION_NAMES } = await import(
  resolve(REPO_ROOT, 'packages/flux-core/dist/index.js')
);

// ─── JSONC → JSON (comments, single quotes, trailing commas, unquoted keys) ─

function jsoncToJSON(raw) {
  const chars = [...raw];
  const out = [];
  let inString = null;
  let i = 0;

  while (i < chars.length) {
    const c = chars[i],
      n = chars[i + 1];

    if (!inString && c === '/' && n === '/') {
      while (i < chars.length && chars[i] !== '\n') i++;
      continue;
    }
    if (!inString && c === '/' && n === '*') {
      i += 2;
      while (i < chars.length && !(chars[i] === '*' && chars[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      if (!inString) {
        inString = c;
        out.push('"');
        i++;
        continue;
      }
      if (c === inString) {
        inString = null;
        out.push('"');
        i++;
        continue;
      }
      out.push(c);
      i++;
      continue;
    }
    if (c === '\\' && inString) {
      out.push(c);
      if (i + 1 < chars.length) {
        out.push(chars[i + 1]);
        i++;
      }
      i++;
      continue;
    }
    // Trailing comma before } or ] (whitespace and comments may sit between)
    if (!inString && c === ',') {
      let j = i + 1;
      for (;;) {
        while (j < chars.length && /\s/.test(chars[j])) j++;
        if (chars[j] === '/' && chars[j + 1] === '/') {
          while (j < chars.length && chars[j] !== '\n') j++;
          continue;
        }
        if (chars[j] === '/' && chars[j + 1] === '*') {
          j += 2;
          while (j < chars.length && !(chars[j] === '*' && chars[j + 1] === '/')) j++;
          j += 2;
          continue;
        }
        break;
      }
      if (j < chars.length && (chars[j] === '}' || chars[j] === ']')) {
        i = j;
        continue;
      }
    }
    // Unquoted property name: identifier followed by ':'
    if (!inString && /[a-zA-Z_$]/.test(c)) {
      const s = i;
      while (i < chars.length && /[a-zA-Z0-9_$]/.test(chars[i])) i++;
      const ident = chars.slice(s, i).join('');
      let j = i;
      while (j < chars.length && /\s/.test(chars[j])) j++;
      if (j < chars.length && chars[j] === ':') {
        out.push(`"${ident}"`);
        i = j;
        continue;
      }
      out.push(ident);
      continue;
    }
    out.push(c);
    i++;
  }
  return out.join('');
}

// ─── Split block into individual JSON values ────────────────────────────────

function splitValues(cleaned) {
  const results = [];
  let depth = 0,
    bDepth = 0,
    inStr = false,
    start = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (inStr) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') {
      inStr = true;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') depth--;
    if (c === '[') bDepth++;
    if (c === ']') bDepth--;
    if (depth === 0 && bDepth === 0 && (c === '\n' || c === ';')) {
      const seg = cleaned.slice(start, i).trim();
      if (seg) results.push(seg);
      start = i + 1;
    }
  }
  const last = cleaned.slice(start).trim();
  if (last) results.push(last);
  return results;
}

// ─── File finders ───────────────────────────────────────────────────────────

function findMdFiles(dir) {
  const results = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.name === 'node_modules') continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) results.push(full);
    }
  }
  walk(resolve(REPO_ROOT, dir));
  return results;
}

function findExampleJsonFiles() {
  const results = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.name === 'node_modules') continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'example.json') results.push(full);
    }
  }
  walk(resolve(REPO_ROOT, 'docs/components'));
  return results;
}

function extractMdBlocks(filePath) {
  const content = readFileSync(filePath, 'utf-8');
  const blocks = [];
  const re = /```(jsonc?)\s*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    blocks.push({
      raw: m[2].trim(),
      line: content.slice(0, m.index).split('\n').length,
    });
  }
  return blocks;
}

// ─── Action-object shape lint ───────────────────────────────────────────────
// Built-in executors only read `args` (flux-compiler action-compiler.ts
// compilePayload). Any other top-level key on an action object is silently
// dropped at run time while validateSchema accepts it, so guide examples must
// never show flat parameters (`{ action: 'setValue', path, value }`).
// Exceptions follow the registry: `kind: 'reaction'` slots (e.g. crud
// loadAction) take `dependsOn` / `ignoreWritesTo` on the action itself.

const ACTION_TOP_LEVEL_KEYS = new Set([
  'action',
  '_targetCid',
  '_targetTemplateId',
  'targetId',
  'componentId',
  'dialogId',
  'surfaceId',
  'args',
  'control',
  'timeout',
  'retry',
  'debounce',
  'when',
  'preventDefault',
  'stopPropagation',
  'parallel',
  'continueOnError',
  'then',
  'onError',
  'onSettled',
  'messages',
  'confirmText',
]);
const REACTION_ONLY_KEYS = new Set(['dependsOn', 'ignoreWritesTo']);
const ACTION_SHAPE_HINT_KEYS = ['args', 'then', 'onError', 'onSettled', 'parallel', 'when'];
const BUILT_IN_ACTIONS = new Set(BUILT_IN_ACTION_NAMES);

function slotKind(def, key) {
  const slot = def?.slots?.[key];
  return slot ? (typeof slot === 'string' ? slot : slot.kind) : undefined;
}

function lintActionObjects(node, path, label, errs, reactionSlot = false, sourceAction = false) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => lintActionObjects(item, `${path}/${i}`, label, errs, reactionSlot));
    return;
  }
  if (!node || typeof node !== 'object') return;

  if (typeof node.action === 'string' && !('type' in node)) {
    const looksLikeAction =
      BUILT_IN_ACTIONS.has(node.action) ||
      node.action.startsWith('component:') ||
      ACTION_SHAPE_HINT_KEYS.some((k) => k in node);
    if (looksLikeAction) {
      const extra = Object.keys(node).filter((k) => {
        if (ACTION_TOP_LEVEL_KEYS.has(k)) return false;
        if (reactionSlot && REACTION_ONLY_KEYS.has(k)) return false;
        if (sourceAction && k === 'formula') return false;
        return true;
      });
      if (extra.length) {
        console.log(
          `  ERR: ${label} ${path} action "${node.action}" — top-level ${extra.map((k) => `"${k}"`).join(', ')} ${extra.length > 1 ? 'are' : 'is'} not read at run time; put parameters inside "args"`,
        );
        errs.n++;
      }
    }
  }

  const def = typeof node.type === 'string' ? registry.get(node.type) : undefined;
  for (const [k, v] of Object.entries(node)) {
    // Branch children and renderer subtrees are plain actions again.
    const childReaction = !('action' in node) && slotKind(def, k) === 'reaction';
    const childSource = node.type === 'data-source' && k === 'action';
    lintActionObjects(v, `${path}/${k}`, label, errs, childReaction, childSource);
  }
}

// ─── Data-valued prop literal lint ─────────────────────────────────────────
// Data props are evaluated values, not URLs: `"source": "/r/users"` passes the
// compiler (no diagnostics even in strict mode) and silently renders a static
// string. The correct form is a `data-source` plus `"source": "${users}"`.
// The compiler cannot tell the two apart, so the guide lints it textually.
const DATA_VALUED_KEYS = new Set([
  'source',
  'data',
  'options',
  'items',
  'columns',
  'value',
  'defaultValue',
  'values',
  'records',
  'list',
  'rows',
  'tableData',
]);
const URL_LITERAL = /^(?:https?:)?\/\/\S|^\/[^\s$]*$/;
// `type.key` pairs whose value legitimately is a URL string.
const URL_LITERAL_ALLOWED = new Set(['qrcode.value']);

function lintDataValuedUrlLiterals(node, path, label, errs) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => lintDataValuedUrlLiterals(item, `${path}/${i}`, label, errs));
    return;
  }
  if (!node || typeof node !== 'object') return;
  const type = typeof node.type === 'string' ? node.type : undefined;
  for (const [key, value] of Object.entries(node)) {
    if (
      type &&
      DATA_VALUED_KEYS.has(key) &&
      typeof value === 'string' &&
      !value.includes('${') &&
      URL_LITERAL.test(value) &&
      !URL_LITERAL_ALLOWED.has(`${type}.${key}`)
    ) {
      console.log(
        `  ERR: ${label} ${path}/${key} "${key}" of "${type}" receives a URL literal; data props take evaluated values — load with data-source and reference by expression`,
      );
      errs.n++;
    }
    if (value && typeof value === 'object')
      lintDataValuedUrlLiterals(value, `${path}/${key}`, label, errs);
  }
}

// ─── Loose scan for partially validatable blocks ──────────────────────────
// Elided snippets (`...`) cannot be parsed as-is; drop the elisions so the
// remaining nodes can still be checked.
function normalizeElisions(raw) {
  return raw
    .replace(/,\s*\.\.\.[\w.[\]]*\s*(?=[,}\]])/g, '')
    .replace(/^[\t ]*\.\.\.[\w.[\]]*[\t ]*,?[\t ]*$/gm, '')
    .replace(/:\s*\.\.\.[\w.[\]]*\s*(?=[,}\]])/g, ': null')
    .replace(/\[\s*\.\.\.[\w.[\]]*\s*\]/g, '[]');
}

function scanUnknownProperties(parsed, label, errs) {
  const node =
    Array.isArray(parsed) && parsed.length > 1
      ? { type: 'page', body: parsed }
      : Array.isArray(parsed)
        ? parsed[0]
        : parsed;
  if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
  if (!registry.get(node.type)) return;
  let diags;
  try {
    diags = validateSchema({ schema: node, registry, options: COMPILE_OPTIONS });
  } catch {
    return;
  }
  for (const d of diags) {
    if (d.code !== 'unknown-property') continue;
    // Same severity policy as the main path: closed models error on their own;
    // open models only fail for flux-guide under --strict.
    const isError = d.severity === 'error' || (STRICT && label.startsWith('flux-guide/'));
    console.log(
      `  ${isError ? 'ERR' : 'WARN'}: ${label} ${d.path || '/'} ${d.message} (loose scan)`,
    );
    if (isError) errs.n++;
    else warns.n++;
  }
}

// ─── Validate one parsed JSON value ─────────────────────────────────────────

function validateParsed(parsed, label, errs, warns) {
  if (label.startsWith('flux-guide/')) {
    lintActionObjects(parsed, '', label, errs);
    lintDataValuedUrlLiterals(parsed, '', label, errs);
  }
  const toValidate =
    Array.isArray(parsed) && parsed.length > 1
      ? { type: 'page', body: parsed }
      : Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && typeof parsed.type === 'string'
          ? parsed
          : null;
  if (!toValidate) return;

  // Skip roots whose type is not a known renderer (e.g. condition-builder field configs)
  if (!Array.isArray(toValidate) && !registry.get(toValidate.type)) return;

  // Skip blocks demonstrating runtime-only references (cannot be statically verified):
  //  - $slot.* : row/card context, resolved by regions at render time
  //  - $Arr.*  : host-registered aggregation namespace (see 11-host-integration.md)
  const refs = JSON.stringify(toValidate);
  if (refs.includes('$slot.') || refs.includes('$Arr.')) {
    if (STRICT) scanUnknownProperties(toValidate, label, errs);
    return;
  }

  // Skip blocks demonstrating plugin-processed convention keys that are not
  // compiler-known renderer properties (e.g. xui:roles handled by a beforeCompile plugin).
  if (JSON.stringify(toValidate).includes('xui:roles')) {
    if (STRICT) scanUnknownProperties(toValidate, label, errs);
    return;
  }

  try {
    const diags = validateSchema({ schema: toValidate, registry, options: COMPILE_OPTIONS });
    for (const d of diags) {
      const unknownProp = d.code === 'unknown-property' || /^Unknown property/.test(d.message);
      // Snippets often show only the caller of a `component:<method>` action;
      // without the target node in the same block the compiler cannot resolve
      // the method contract. The selector family itself is already validated,
      // so this stays a warning even under --strict.
      const unverifiable = d.code === 'unvalidated-component-target';
      const isError =
        !unverifiable &&
        (d.severity === 'error' || (STRICT && unknownProp && label.startsWith('flux-guide/')));
      const tag = isError ? 'ERR' : d.severity === 'warning' ? 'WARN' : 'INFO';
      if (isError) errs.n++;
      else if (d.severity === 'warning') warns.n++;
      console.log(`  ${tag}: ${label} ${d.path || '/'} ${d.message}`);
    }
  } catch (e) {
    console.log(`  THROW: ${label} ${e.message}`);
    errs.n++;
  }
}

// ─── Main ───────────────────────────────────────────────────────────────────

function main() {
  console.log(`Registry: ${registry.list().length} renderer types`);

  let blocks = 0,
    nodes = 0;
  const errs = { n: 0 },
    warns = { n: 0 };

  // ── flux-guide markdown blocks ──
  for (const fp of findMdFiles('flux-guide')) {
    const rel = relative(REPO_ROOT, fp);
    for (const block of extractMdBlocks(fp)) {
      blocks++;
      const cleaned = jsoncToJSON(block.raw).trim();
      if (/\.\.\.\s*[}\]]/.test(cleaned)) {
        // Elided snippet: not fully validatable, but unknown properties are
        // still worth catching (strict mode only).
        if (!STRICT) continue;
        for (const seg of splitValues(jsoncToJSON(normalizeElisions(block.raw)).trim())) {
          let parsed;
          try {
            parsed = JSON.parse(seg);
          } catch {
            continue;
          }
          scanUnknownProperties(parsed, `${rel}:${block.line}`, errs);
        }
        continue;
      }

      for (const seg of splitValues(cleaned)) {
        let parsed;
        try {
          parsed = JSON.parse(seg);
        } catch (e) {
          console.log(`  PARSE ERROR: ${rel}:${block.line} ${e.message}`);
          errs.n++;
          continue;
        }
        nodes++;
        validateParsed(parsed, `${rel}:${block.line}`, errs, warns);
      }
    }
  }

  if (GUIDE_ONLY) return report(blocks, nodes, errs, warns);

  // ── docs/components/*/example.json ──
  // Skip packages whose renderers aren't registered in this script
  const skipPackages = new Set([
    'designer-canvas',
    'designer-edge-row',
    'designer-field',
    'designer-node-card',
    'designer-page',
    'designer-palette',
    'report-designer-page',
    'report-field-panel',
    'report-inspector',
    'report-inspector-shell',
    'report-toolbar',
    'spreadsheet-page',
    'word-editor-page',
    'code-editor',
  ]);

  for (const fp of findExampleJsonFiles()) {
    blocks++;
    const rel = relative(REPO_ROOT, fp);
    const dirName = rel.split('/')[2]; // docs/components/<name>/example.json
    if (skipPackages.has(dirName)) {
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(readFileSync(fp, 'utf-8'));
    } catch (e) {
      console.log(`  PARSE ERROR: ${rel} ${e.message}`);
      errs.n++;
      continue;
    }
    nodes++;
    validateParsed(parsed, rel, errs, warns);
  }

  // ── docs/components/*/design.md blocks ──
  for (const fp of findMdFiles('docs/components')) {
    const rel = relative(REPO_ROOT, fp);
    const dirName = rel.split('/')[2]; // docs/components/<name>/design.md
    if (skipPackages.has(dirName)) continue;

    for (const block of extractMdBlocks(fp)) {
      blocks++;
      const cleaned = jsoncToJSON(block.raw).trim();
      if (/\.\.\.\s*[}\]]/.test(cleaned)) continue;

      for (const seg of splitValues(cleaned)) {
        let parsed;
        try {
          parsed = JSON.parse(seg);
        } catch (e) {
          console.log(`  PARSE ERROR: ${rel}:${block.line} ${e.message}`);
          errs.n++;
          continue;
        }
        nodes++;
        validateParsed(parsed, `${rel}:${block.line}`, errs, warns);
      }
    }
  }

  report(blocks, nodes, errs, warns);
}

function report(blocks, nodes, errs, warns) {
  console.log(
    `\nResults:  blocks=${blocks}  nodes=${nodes}  errors=${errs.n}  warnings=${warns.n}${STRICT ? '  (strict: guide unknown-property = error)' : ''}`,
  );
  if (errs.n > 0) process.exit(1);
}

main();
