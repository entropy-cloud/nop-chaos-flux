import { readdirSync, statSync, readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = join(__dirname, '..');

// P1-MA2.2-001 (arm9 R2, 2026-12-07): forbid the "dead keyboard" overlay mask
// idiom — `role="button"` + `tabIndex={-1}` + `onKeyDown` on the same element.
// A tabIndex={-1} element never enters the tab order, so its keydown handler
// is unreachable for keyboard users. Overlay Esc must live on window-level
// listeners with real dialog semantics (see
// packages/flux-renderers-mobile/src/hooks/use-overlay-semantics.ts;
// precedent: image-viewer, P1-MA3.4-002).
// Rule scope: elements carrying `role="button"` AND `tabIndex={-1}` AND an
// `onKeyDown` prop in the same opening tag. Non-interactive roving/option
// patterns (`role="option"`, sr-only inputs, canvas regions) are out of scope.

function collectTsxFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === 'dist' || entry === 'node_modules' || entry === '__tests__') continue;
      collectTsxFiles(full, out);
    } else if (/\.tsx$/.test(entry) && !/\.(test|spec)\.tsx$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

// Extract the opening tag containing `anchorIndex`, respecting strings and
// nested braces (arrow-function props contain `>` characters).
function openingTagSpan(source, anchorIndex) {
  const start = source.lastIndexOf('<', anchorIndex);
  if (start === -1) return null;
  let depth = 0;
  let quote = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    } else if (ch === '>' && depth === 0) {
      return { start, end: i };
    }
  }
  return null;
}

function lineOf(source, index) {
  return source.slice(0, index).split('\n').length;
}

const packagesDir = join(rootDir, 'packages');
const violations = [];
for (const dir of readdirSync(packagesDir)) {
  const full = join(packagesDir, dir, 'src');
  let files;
  try {
    statSync(full);
  } catch {
    continue;
  }
  for (const file of collectTsxFiles(full)) {
    const source = readFileSync(file, 'utf8');
    const pattern = /tabIndex=\{-1\}/g;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const span = openingTagSpan(source, match.index);
      if (!span) continue;
      const tag = source.slice(span.start, span.end + 1);
      if (tag.includes('onKeyDown') && /role\s*=\s*["']button["']/.test(tag)) {
        violations.push(`${file.replace(rootDir + '/', '')}:${lineOf(source, span.start)}`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error(
    `[check-overlay-mask-keyboard-idiom] dead-keyboard mask idiom detected (role="button" + tabIndex={-1} + onKeyDown on one element):`,
  );
  for (const v of violations) console.error(`  - ${v}`);
  console.error(
    '  Use window-level Esc + dialog semantics (packages/flux-renderers-mobile/src/hooks/use-overlay-semantics.ts) instead.',
  );
  process.exit(1);
}
console.log('[check-overlay-mask-keyboard-idiom] ok');
