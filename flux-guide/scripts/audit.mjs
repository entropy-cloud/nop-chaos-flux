/**
 * audit.mjs
 *
 * Keeps the flux-guide component index (flux-guide/README.md §「组件索引」) in
 * sync with the registered renderer surface:
 *   1. every registered renderer type must have an index row;
 *   2. every indexed type must be registered, and its linked doc must exist
 *      and mention the type;
 *   3. every flux-guide markdown file must be reachable from README.md
 *      (directly, or through the design-patterns/ / mobile/ / examples/
 *      index rows), so no page is orphaned, and every markdown link /
 *      `#anchor` must resolve.
 *
 * Usage: pnpm --dir flux-guide audit   (requires `pnpm build` for dist/)
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegisteredDefinitions } from './shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GUIDE_ROOT = resolve(__dirname, '..');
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
    if (!reachable.has(target)) {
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

console.log(
  `Registry: ${registered.size} renderer types; index rows: ${indexed.size}; guide pages: ${walk(GUIDE_ROOT).length - 1}`,
);
if (errors.length) {
  for (const error of errors) console.error(`  ERR: ${error}`);
  console.error(`\naudit failed: ${errors.length} problem(s)`);
  process.exit(1);
}
console.log('audit passed');
