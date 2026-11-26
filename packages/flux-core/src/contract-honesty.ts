import type { RendererDefinition } from './types/index.js';
import { resolveExplicitFieldRules } from './renderer-definition-slots.js';

/**
 * Contract honesty guard utilities.
 *
 * A renderer that declares a `fields(kind:'event')` entry is advertising a
 * contract to schema authors. The guard verifies that every advertised event
 * key is actually referenced by the renderer implementation (its component
 * body), converting a recurring "lying contract" drift into a test-time
 * failure instead of relying on adversarial audits.
 *
 * Capability-handle honesty is no longer source-regex checked here: it moved
 * to the type-level binding between `Capability.id` and the implementing
 * `listMethods()` literal return types (`CapabilityBinding` / `AssertTrue` in
 * schema-diagnostics/manifest.ts, M1a plan).
 *
 * The analysis is pure (no filesystem access) so it stays safe for any build
 * target. Per-package tests gather their own component source text and pass it
 * to `findUnreferencedContracts`.
 *
 * Granularity contract (G15): each renderer definition is checked against the
 * source that is relevant to IT — never a whole-package blob merged across
 * sibling renderers — so a sibling renderer's usage cannot mask a missing
 * implementation. Comment-only references (`// events.onChange`) do not count.
 */
export interface ContractHonestyViolation {
  rendererType: string;
  unreferencedEventKeys: string[];
}

/**
 * Per-definition source(s) for a contract-honesty check.
 */
export interface ContractHonestySources {
  /**
   * The renderer's own implementation source. Event keys are checked against
   * this source only (per-renderer isolation; a sibling renderer's event usage
   * cannot mask a missing one).
   */
  componentSource: string;
}

/**
 * Either a single source blob (applied to every definition — useful for the
 * synthetic probe tests) or a per-definition resolver returning isolated
 * source(s) for each renderer.
 */
export type ContractHonestySourceResolver =
  | string
  | ((definition: RendererDefinition) => ContractHonestySources | string);

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

function escapeRegExp(value: string): string {
  return value.replace(REGEX_SPECIAL, '\\$&');
}

/**
 * Remove block comments (slash-asterisk ... asterisk-slash), full-line `//`
 * comments, and JSDoc continuation lines (` * ...`) so a comment that merely
 * mentions a contract key does not count as a reference. Only full-line comment
 * forms are stripped so a `//` inside a string literal (e.g. a URL) is left
 * intact.
 */
function stripComments(sourceText: string): string {
  return sourceText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '')
    .replace(/^[ \t]*\*.*$/gm, '');
}

/**
 * True when an event-contract key is referenced through the renderer event
 * channel, i.e. accessed via dot or bracket notation on an `events` channel,
 * regardless of the owning expression (`props.events.<key>`,
 * `owner.events.<key>`, `parentProps.events.<key>`, `props.events['<key>']`,
 * `props.events?.['<key>']`). These are the dominant access patterns in the
 * renderer packages. Comment-only references are ignored.
 */
export function isRendererEventKeyReferenced(key: string, sourceText: string): boolean {
  const escaped = escapeRegExp(key);
  const pattern = new RegExp(`events\\??(?:\\.${escaped}\\b|\\[['"]${escaped}['"]\\])`);
  return pattern.test(stripComments(sourceText));
}

/**
 * A package source file located by a test harness. The harness owns filesystem
 * access; the helpers below only index in-memory text, keeping the guard pure.
 */
export interface ContractHonestySourceFile {
  path: string;
  content: string;
}

const SOURCE_EXT = /\.(jsx?|tsx?)$/;

function stripSourceExt(spec: string): string {
  return spec.replace(SOURCE_EXT, '');
}

function normalizeRelativePath(p: string): string {
  const parts = p.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      out.pop();
      continue;
    }
    out.push(part);
  }
  return out.join('/');
}

interface ParsedImport {
  names: readonly string[];
  from: string;
}

/**
 * Parse the named/default imports of a source file. Only relative specifiers
 * (starting with `./` or `../`) are relevant for in-package resolution. Returns
 * the imported names and the raw specifier.
 */
function parseRelativeImports(content: string): ParsedImport[] {
  const imports: ParsedImport[] = [];
  const importPattern =
    /import\s+(?:type\s+)?(?:([A-Za-z_$][\w$]*)(?:\s*,\s*)?|\*\s+as\s+[A-Za-z_$][\w$]*\s+)?(?:\{([^}]*)\})?\s*(?:,\s*\{([^}]*)\})?\s*from\s*['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = importPattern.exec(content)) !== null) {
    const defaultName = match[1];
    const namedA = match[2];
    const namedB = match[3];
    const from = match[4];
    if (!from.startsWith('.') && !from.startsWith('/')) continue;
    const names: string[] = [];
    if (defaultName) names.push(defaultName);
    for (const named of [namedA, namedB]) {
      if (!named) continue;
      for (const raw of named.split(',')) {
        const trimmed = raw.split(/\s+as\s+/)[0].trim();
        if (trimmed) names.push(trimmed);
      }
    }
    imports.push({ names, from });
  }
  return imports;
}

interface TypeComponentPair {
  type: string;
  componentRef: string | undefined;
}

/**
 * Walk a definition source and associate each declared `type: '...'` with the
 * `component: <Ref>` that belongs to the same definition object. The component
 * is taken as the first `component:` literal following the `type:` and preceding
 * the next `type:` (definition objects list `type` before `component`).
 *
 * M1a Phase 2 binding shape: definition files now pair components via
 * `bindComponent(<definition>, X)` / `{ definition, component: X }` instead of
 * an inline `component:` member — those component refs are collected too and
 * paired with the nearest preceding `type:` token.
 */
function associateTypeToComponent(content: string): TypeComponentPair[] {
  const stripped = stripComments(content);
  const tokenPattern = /\b(?:type|component)\s*:\s*(['"][^'"]+['"]|[A-Za-z_$][\w$]*)/g;
  const tokens: {
    kind: 'type' | 'component';
    origin: 'member' | 'bind';
    inline?: boolean;
    value: string;
    at: number;
  }[] = [];
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(stripped)) !== null) {
    const kind = match[0].startsWith('type') ? 'type' : 'component';
    let value = match[1];
    if (value[0] === '"' || value[0] === "'") value = value.slice(1, -1);
    tokens.push({ kind, origin: 'member', value, at: match.index });
  }
  // Binding-shape component refs: the identifier argument of a
  // `bindComponent(...)` pairing call — its definition object (and thus its
  // `type:` token) FOLLOWS the ref, so pairing walks forward, not backward.
  const bindPattern = /\bbindComponent\s*\(/g;
  while ((match = bindPattern.exec(stripped)) !== null) {
    const ref = trailingCallIdentifier(stripped, match.index + match[0].length - 1);
    if (ref) {
      // Inline (definition object / wrapper call opens the argument list) →
      // the `type:` token FOLLOWS the ref. Plain named definition → the type
      // token PRECEDES the ref.
      const head = stripped
        .slice(match.index + match[0].length, match.index + match[0].length + 80)
        .replace(/^\s*/, '');
      const wrapperCall = /^[A-Za-z_$][\w$]*\s*\(/.test(head) || head[0] === '{';
      tokens.push({
        kind: 'component',
        origin: 'bind',
        inline: wrapperCall,
        value: ref,
        at: match.index,
      });
    }
  }
  tokens.sort((a, b) => a.at - b.at);
  const pairsByType = new Map<string, string>();
  let lastType: string | undefined;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.kind === 'type') {
      lastType = token.value;
      continue;
    }
    if (token.origin === 'member') {
      if (lastType === undefined) continue;
      // `component: X` member sits inside its definition object → owning type
      // is the nearest preceding `type:` token.
      pairsByType.set(lastType, token.value);
    } else {
      // bindComponent(def, X). Inline-object form (first arg `{`): the ref
      // precedes its definition object → owning type is the nearest FOLLOWING
      // `type:` token. Named-definition form (`bindComponent(namedDef, X)`
      // after the const) has the type BEFORE the ref — pair backward, stopping
      // at the previous bind ref's claim.
      let paired = false;
      if (token.inline) {
        for (let j = i + 1; j < tokens.length; j += 1) {
          if (tokens[j].kind === 'type') {
            pairsByType.set(tokens[j].value, token.value);
            paired = true;
            break;
          }
          if (tokens[j].origin === 'bind') break; // another wrapper starts first
        }
      }
      if (!paired) {
        for (let j = i - 1; j >= 0; j -= 1) {
          if (tokens[j].origin === 'bind') break;
          if (tokens[j].kind === 'type') {
            pairsByType.set(tokens[j].value, token.value);
            break;
          }
        }
      }
    }
  }
  const pairs: TypeComponentPair[] = [];
  for (const [type, componentRef] of pairsByType) {
    pairs.push({ type, componentRef });
  }
  return pairs;
}

/**
 * For a call whose opening paren is at `openParenIndex`, return the trailing
 * identifier argument (`bindComponent(def, X)` → `X`) when the call has a
 * simple identifier as its last argument; otherwise undefined.
 */
function trailingCallIdentifier(source: string, openParenIndex: number): string | undefined {
  let depth = 0;
  let i = openParenIndex;
  const n = source.length;
  const commas: number[] = [];
  while (i < n) {
    const c = source[i];
    if (c === '(') depth += 1;
    else if (c === ')') {
      depth -= 1;
      if (depth === 0) break;
    } else if (c === '"' || c === "'" || c === '`') {
      const quote = c;
      i += 1;
      while (i < n && source[i] !== quote) {
        if (source[i] === '\\') i += 1;
        i += 1;
      }
    } else if (c === ',' && depth === 1) {
      commas.push(i);
    }
    i += 1;
  }
  if (depth !== 0 || commas.length === 0) return undefined;
  // Split the top-level arguments and take the last NON-EMPTY one: Prettier's
  // multiline form leaves a trailing comma (`bindComponent(definition, X,)` —
  // the M1b codemod reflow), which would make the naive last-comma read yield
  // an empty segment.
  let start = openParenIndex + 1;
  const args: string[] = [];
  for (const comma of commas) {
    args.push(source.slice(start, comma));
    start = comma + 1;
  }
  args.push(source.slice(start, i));
  for (let k = args.length - 1; k >= 0; k -= 1) {
    const tail = args[k].trim();
    if (tail.length > 0) {
      return /^[A-Za-z_$][\w$]*$/.test(tail) ? tail : undefined;
    }
  }
  return undefined;
}

/**
 * Build a G15 per-definition source resolver for a renderer package.
 *
 * EVENTS are checked against each renderer's OWN component implementation source
 * only — never a whole-package blob — so a sibling renderer's event usage can no
 * longer mask a missing implementation (H7).
 *
 * The implementation source is resolved uniformly across package conventions:
 *  - co-located (definition + component in one file): the definition's
 *    `component: LocalComponent` references a component defined in the SAME
 *    file, so that file is the implementation source;
 *  - split (definitions imported into a `*-definitions.ts`, components in
 *    separate files): the definition's `component: ImportedComponent` is
 *    resolved through the file's relative imports to the component file.
 *
 * PURE: harnesses walk their package (filesystem) and pass the file list and
 * the declared renderer `type` strings.
 */
export function buildPerRendererSourceResolver(
  files: readonly ContractHonestySourceFile[],
  types: readonly string[],
): ContractHonestySourceResolver {
  const fileByStem = new Map<string, ContractHonestySourceFile>();
  const fileByPath = new Map<string, ContractHonestySourceFile>();
  for (const file of files) {
    fileByPath.set(file.path, file);
    fileByStem.set(stripSourceExt(file.path), file);
  }

  /**
   * Resolve a relative import specifier from an importer file to its source
   * file, if present in the package.
   */
  const resolveImport = (importer: ContractHonestySourceFile, spec: string) => {
    const dir = importer.path.includes('/')
      ? importer.path.slice(0, importer.path.lastIndexOf('/'))
      : '';
    const resolved = normalizeRelativePath(`${dir ? `${dir}/` : ''}${stripSourceExt(spec)}`);
    return fileByStem.get(resolved);
  };

  const typeSet = new Set(types);

  /**
   * All relative imports (static + dynamic) of a file, resolved to package
   * paths. Dynamic imports matter for lazily-loaded components (e.g. chart).
   */
  const importsByFile = new Map<string, string[]>();
  for (const file of files) {
    const code = stripComments(file.content);
    const specs = new Set<string>();
    for (const imp of parseRelativeImports(code)) specs.add(imp.from);
    const dynamicPattern = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    let dm: RegExpExecArray | null;
    while ((dm = dynamicPattern.exec(code)) !== null) {
      if (dm[1].startsWith('.')) specs.add(dm[1]);
    }
    const resolved: string[] = [];
    for (const spec of specs) {
      const target = resolveImport(file, spec);
      if (target) resolved.push(target.path);
    }
    importsByFile.set(file.path, resolved);
  }

  // Which renderer types each file DECLARES (only files with a RendererDefinition
  // annotation). Used to exclude sibling renderer files from a renderer's own
  // implementation tree so a sibling's event/handle usage cannot mask a missing
  // implementation.
  const declaredTypesByFile = new Map<string, Set<string>>();
  for (const file of files) {
    const declared = new Set<string>();
    for (const pair of associateTypeToComponent(file.content)) {
      if (typeSet.has(pair.type)) declared.add(pair.type);
    }
    if (declared.size > 0) declaredTypesByFile.set(file.path, declared);
  }

  const implFilesByType = new Map<string, ContractHonestySourceFile[]>();

  for (const file of files) {
    // Declaration gate: a file "declares" when its type/component pairing
    // yields at least one pair — wrapper builders (`defineRendererFamily`) and
    // plain binding arrays don't spell `RendererDefinition` literally.
    const pairs = associateTypeToComponent(file.content);
    if (pairs.length === 0) continue;

    const importedByName = new Map<string, string>();
    for (const imp of parseRelativeImports(stripComments(file.content))) {
      const target = resolveImport(file, imp.from);
      if (!target) continue;
      for (const name of imp.names) importedByName.set(name, target.path);
    }

    for (const { type, componentRef } of pairs) {
      if (!typeSet.has(type)) continue;
      let implFile: ContractHonestySourceFile | undefined;
      if (componentRef && importedByName.has(componentRef)) {
        implFile = fileByPath.get(importedByName.get(componentRef)!);
      } else {
        // Co-located: component is defined in this same file.
        implFile = file;
      }
      if (!implFile) continue;
      const list = implFilesByType.get(type) ?? [];
      if (!list.includes(implFile)) list.push(implFile);
      implFilesByType.set(type, list);
    }
  }

  const basename = (p: string) => {
    const slash = p.lastIndexOf('/');
    const tail = slash >= 0 ? p.slice(slash + 1) : p;
    return tail.replace(SOURCE_EXT, '');
  };

  /**
   * The full implementation tree of a renderer: its component file(s) plus every
   * file reachable through (static or dynamic) relative imports, EXCLUDING
   * barrel `index` modules and files that declare a DIFFERENT renderer type
   * (sibling renderers). This is the renderer's own implementation graph, so a
   * sibling's event/handle usage can never leak in (H7/G15).
   */
  const reachableByType = new Map<string, ContractHonestySourceFile[]>();
  for (const type of types) {
    const seeds = implFilesByType.get(type) ?? [];
    const visited = new Set<string>();
    const ordered: ContractHonestySourceFile[] = [];
    const queue: ContractHonestySourceFile[] = [];
    for (const seed of seeds) {
      if (visited.has(seed.path)) continue;
      visited.add(seed.path);
      ordered.push(seed);
      queue.push(seed);
    }
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const nextPath of importsByFile.get(current.path) ?? []) {
        if (visited.has(nextPath)) continue;
        const next = fileByPath.get(nextPath);
        if (!next) continue;
        if (basename(next.path) === 'index') continue;
        const declared = declaredTypesByFile.get(nextPath);
        if (declared && declared.size > 0 && !declared.has(type)) continue;
        visited.add(nextPath);
        ordered.push(next);
        queue.push(next);
      }
    }
    reachableByType.set(type, ordered);
  }

  return (definition) => {
    const reachable = reachableByType.get(definition.type) ?? [];
    const componentSource = reachable.map((f) => f.content).join('\n');
    return { componentSource };
  };
}

/**
 * Returns every declared event contract that is not referenced in the resolved
 * source for that definition.
 *
 * `source` may be a single blob (applied to every definition — used by the
 * synthetic probe tests) or a per-definition resolver. Production package tests
 * should pass a resolver that returns each renderer's own implementation source
 * so a sibling renderer's usage cannot mask a missing implementation. The
 * resolver source must be renderer implementation source, NOT
 * renderer-definition files (those declare the contracts and would otherwise
 * make every contract look referenced).
 */
export function findUnreferencedContracts(
  definitions: readonly RendererDefinition[],
  source: ContractHonestySourceResolver,
): ContractHonestyViolation[] {
  const violations: ContractHonestyViolation[] = [];

  for (const definition of definitions) {
    const resolved = typeof source === 'function' ? source(definition) : source;
    const componentSource = typeof resolved === 'string' ? resolved : resolved.componentSource;

    const eventKeys = new Set<string>();
    // RM-5 (plan 607): explicit declarations are the single event-declaration
    // source — read through the M1b dual-source view (slots → genericSlots →
    // fields); the former `eventContracts` record merge is gone.
    for (const field of resolveExplicitFieldRules(definition)) {
      if (field.kind === 'event' && field.key) {
        eventKeys.add(field.key);
      }
    }

    const unreferencedEventKeys = [...eventKeys].filter(
      (key) => !isRendererEventKeyReferenced(key, componentSource),
    );

    if (unreferencedEventKeys.length > 0) {
      violations.push({
        rendererType: definition.type,
        unreferencedEventKeys,
      });
    }
  }

  return violations;
}
