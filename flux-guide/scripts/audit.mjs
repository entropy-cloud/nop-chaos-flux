/**
 * audit.mjs
 *
 * Keeps flux-guide structurally in sync with the renderer registry:
 *   1. every registered renderer type must have an index row;
 *   2. every indexed type must be registered, and its linked doc must exist
 *      and mention the type;
 *   3. every flux-guide markdown file must be reachable from README.md
 *      (directly, or through the design-patterns/ / mobile/ / examples/
 *      index rows), so no page is orphaned, and every markdown link /
 *      `#anchor` must resolve;
 *   4. every backticked source path in prose must resolve to a real file or
 *      directory, and be repo-rooted (`packages/…`, not `flux-core/src/…`);
 *   5. every registry key a renderer declares (props / events / regions /
 *      reactions / component methods / injected locals) must be mentioned on
 *      the type's index page, unless it is documented centrally (README.md
 *      §跨组件共性, 06-form-validation.md);
 *   6. no page may reach the 50 KB split limit (40 KB prints a warning).
 *
 * Usage: pnpm --dir flux-guide run audit   (requires `pnpm build` for dist/;
 *          `run` is mandatory — bare `pnpm audit` is pnpm's security audit)
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE_TYPE_FIELDS,
  BOUND_FIELD_EXTRA,
  CENTRALLY_DOCUMENTED_KEYS,
  loadRegisteredDefinitions,
} from './shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GUIDE_ROOT = resolve(__dirname, '..');
const REPO_ROOT = resolve(GUIDE_ROOT, '..');
const README = join(GUIDE_ROOT, 'README.md');

const defs = await loadRegisteredDefinitions();
const registered = new Map(defs.map((d) => [d.type, d]));

const readme = readFileSync(README, 'utf8');
const heading = readme.match(/^## (?:\d+\.?\s*)?组件索引\s*$/m);
if (!heading) throw new Error('README.md has no "## 组件索引" section');
const indexStart = heading.index;
const nextSection = readme.slice(indexStart + heading[0].length).search(/^## /m);
const indexEnd = nextSection === -1 ? -1 : indexStart + heading[0].length + nextSection;
const indexText = readme.slice(indexStart, indexEnd === -1 ? undefined : indexEnd);

const rowRe = /^\|\s*`([a-z0-9-]+)`\s*\|[^|]*\|\s*(?:\[([^\]]*)\]\(([^)]+)\)|`([^`]+)`)\s*\|/gm;
const indexed = new Map();
let m;
while ((m = rowRe.exec(indexText)) !== null) {
  indexed.set(m[1], resolve(GUIDE_ROOT, m[3] ?? m[4]));
}

const errors = [];
const warnings = [];

for (const type of registered.keys()) {
  if (!indexed.has(type)) errors.push(`registered renderer not in index: ${type}`);
}
for (const [type, file] of indexed) {
  if (!registered.has(type)) errors.push(`index row for unregistered type: ${type}`);
  if (!existsSync(file)) {
    errors.push(`index link target missing: ${type} -> ${relative(GUIDE_ROOT, file)}`);
    continue;
  }
  if (!readFileSync(file, 'utf8').includes(type)) {
    errors.push(
      `index link target never mentions its type: ${type} -> ${relative(GUIDE_ROOT, file)}`,
    );
  }
}

// Reachability: every guide page should be reachable from README.md through
// markdown links (directory index pages count as hops). `#anchor` links must
// match a heading slug in the target file (GitHub-style). Fenced code blocks
// are skipped: `toast[level](message)` is not a link.
function stripFences(md) {
  return md.replace(/```[\s\S]*?```/g, '');
}

function slugify(text) {
  return text
    .replace(/`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function headingAnchors(file) {
  const md = stripFences(readFileSync(file, 'utf8'));
  const seen = new Set();
  const anchors = new Set();
  for (const m of md.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = slugify(m[1]);
    let n = 0;
    let slug = base;
    while (seen.has(slug)) slug = `${base}-${++n}`;
    seen.add(slug);
    anchors.add(slug);
  }
  return anchors;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}
const linkRe = /\]\(([^)\s]+)\)/g;
const broken = new Set();
const reachable = new Set([README]);
const queue = [README];
while (queue.length) {
  const file = queue.shift();
  const md = stripFences(readFileSync(file, 'utf8'));
  for (const match of md.matchAll(linkRe)) {
    const href = match[1];
    if (/^(https?:|mailto:)/.test(href)) continue;
    const hashAt = href.indexOf('#');
    const pathPart = hashAt === -1 ? href : href.slice(0, hashAt);
    const anchor = hashAt === -1 ? '' : href.slice(hashAt + 1);
    const target = pathPart ? resolve(dirname(file), pathPart) : file;
    if (!existsSync(target)) {
      broken.add(`${relative(GUIDE_ROOT, file)} -> ${href}`);
      continue;
    }
    if (
      anchor &&
      target.endsWith('.md') &&
      !headingAnchors(target).has(decodeURIComponent(anchor).toLowerCase())
    ) {
      broken.add(`${relative(GUIDE_ROOT, file)} -> ${href} (anchor not found)`);
    }
    // Targets outside flux-guide/ (e.g. docs/architecture/*.md) only need to
    // exist; their own links belong to the repo docs checks, not this audit.
    if (!reachable.has(target) && target.startsWith(GUIDE_ROOT)) {
      reachable.add(target);
      queue.push(target);
    }
  }
}
for (const entry of broken) errors.push(`broken link: ${entry}`);
for (const file of walk(GUIDE_ROOT)) {
  if (!reachable.has(file))
    errors.push(`page not reachable from README.md: ${relative(GUIDE_ROOT, file)}`);
}

// ── 4. Source paths in prose must resolve and be repo-rooted ─────────────────
// A path an AI cannot open verbatim is a dead pointer: `flux-core/src/x.ts`
// and `schema-compiler/x.ts` force a search, and a renamed file silently
// turns into a stale reference. Templates (`<pkg>`), globs (`*`, `{a,b}`) and
// placeholders are out of scope.
const REPO_ROOTED = /^(packages|apps|scripts|docs|tests|tools|flux-guide)\//;
const PACKAGE_RELATIVE =
  /^(flux-[a-z0-9-]+|report-designer-[a-z-]+|spreadsheet-[a-z-]+|word-editor-[a-z-]+|flow-designer-[a-z-]+|page-designer-[a-z-]+|theme-tokens|tailwind-preset|ui|editor-core|nop-debug(?:ger)?(?:-ai)?)\//;
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|json|css|scss|md|ya?ml|html|svg|png)$/;
const isDirectoryLike = (token) => /\/$/.test(token) || /\/src(\/|$)/.test(token);

function checkSourcePaths(file, prose) {
  for (const match of prose.matchAll(/`([^`\n]+)`/g)) {
    const token = match[1].trim().replace(/:\d+(?:-\d+)?$/, '');
    if (!token.includes('/')) continue;
    if (/@/.test(token) || /[*{<>()|…\s]/.test(token)) continue;
    if (!SOURCE_FILE.test(token) && !isDirectoryLike(token)) continue;
    const candidates = [
      resolve(REPO_ROOT, token),
      resolve(GUIDE_ROOT, token),
      resolve(dirname(file), token),
    ];
    if (candidates.some((p) => existsSync(p))) continue;
    const where = relative(GUIDE_ROOT, file);
    if (PACKAGE_RELATIVE.test(token)) {
      errors.push(`package-relative path (prefix with packages/): ${where}: \`${token}\``);
    } else if (REPO_ROOTED.test(token)) {
      errors.push(`source path does not exist: ${where}: \`${token}\``);
    } else {
      errors.push(`ambiguous source path (use a repo-rooted path): ${where}: \`${token}\``);
    }
  }
}

// ── 5. Registry surface must be covered on the canonical page ────────────────
// `here` = the key appears as a whole identifier inside an inline-code span of
// the page prose, or as a `"key":` in one of its fenced examples.
const EXEMPT_KEYS = new Set([
  ...BASE_TYPE_FIELDS,
  ...BOUND_FIELD_EXTRA,
  ...CENTRALLY_DOCUMENTED_KEYS,
]);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function mentions(page, key) {
  const escaped = escapeRe(key);
  if (new RegExp('`[^`\\n]*?(?<![\\w$])' + escaped + '(?![\\w$])[^`\\n]*?`').test(page.prose)) {
    return true;
  }
  return new RegExp('"' + escaped + '"\\s*:').test(page.code);
}

function checkSurfaceCoverage() {
  const pageCache = new Map();
  const pageOf = (file) => {
    if (!pageCache.has(file)) {
      const raw = readFileSync(file, 'utf8');
      pageCache.set(file, {
        prose: stripFences(raw),
        code: [...raw.matchAll(/```[\s\S]*?```/g)].map((m) => m[0]).join('\n'),
      });
    }
    return pageCache.get(file);
  };
  for (const def of registered.values()) {
    const file = indexed.get(def.type);
    if (!file || !existsSync(file)) continue; // already reported above
    const page = pageOf(file);
    const missing = [];
    for (const key of Object.keys(def.slots || {})) {
      if (EXEMPT_KEYS.has(key)) continue;
      if (!mentions(page, key)) missing.push(key);
    }
    for (const contract of def.componentCapabilityContracts || []) {
      if (!mentions(page, contract.id)) missing.push(`component:${contract.id}`);
    }
    for (const key of Object.keys(def.injectedLocals || {})) {
      if (!mentions(page, key)) missing.push(`local ${key}`);
    }
    if (missing.length) {
      errors.push(
        `undocumented registry surface: ${def.type} -> ${relative(GUIDE_ROOT, file)} lacks ${missing.join(', ')}`,
      );
    }
  }
}

// ── 6. Page size ─────────────────────────────────────────────────────────────
const SIZE_WARN = 40 * 1024;
const SIZE_FAIL = 50 * 1024;

function checkPageSize(file) {
  const bytes = statSync(file).size;
  if (bytes >= SIZE_FAIL)
    errors.push(
      `page exceeds ${SIZE_FAIL / 1024} KB, split it: ${relative(GUIDE_ROOT, file)} (${bytes} bytes)`,
    );
  else if (bytes > SIZE_WARN)
    warnings.push(
      `page over ${SIZE_WARN / 1024} KB: ${relative(GUIDE_ROOT, file)} (${bytes} bytes)`,
    );
}

const allPages = walk(GUIDE_ROOT);
for (const file of allPages) {
  checkSourcePaths(file, stripFences(readFileSync(file, 'utf8')));
  checkPageSize(file);
}
checkSurfaceCoverage();

console.log(
  `Registry: ${registered.size} renderer types; index rows: ${indexed.size}; guide pages: ${allPages.length - 1}`,
);
for (const warning of warnings) console.log(`  WARN: ${warning}`);
if (errors.length) {
  for (const error of errors) console.error(`  ERR: ${error}`);
  console.error(`\naudit failed: ${errors.length} problem(s)`);
  process.exit(1);
}
console.log('audit passed');
