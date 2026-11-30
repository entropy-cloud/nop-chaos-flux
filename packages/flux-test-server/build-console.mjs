import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const pkgDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(pkgDir, '../..');

// WT5: TR4-style Tailwind v4 compile() pipeline for the console bundle. This
// file is pure ESM while `tailwindcss` is consumed CJS-side — the interop
// goes through createRequire anchored at the workspace root package.json
// (same precedent as build-report-viewer.mjs).
const require = createRequire(path.join(repoRoot, 'package.json'));
const tailwindIndexCss = require.resolve('tailwindcss/index.css');
const tw = require('tailwindcss');

const consoleSrc = path.join(pkgDir, 'src/console');
const uiSrc = path.join(repoRoot, 'packages/ui/src');

function collectFiles(dir, exts, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) collectFiles(full, exts, acc);
    else if (exts.some((ext) => entry.endsWith(ext))) acc.push(full);
  }
  return acc;
}

function extractCandidates(files) {
  const candidates = new Set();
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    // Tailwind utilities routinely carry variants and opacity modifiers
    // (`sm:grid-cols-4`, `bg-muted/40`, `hover:*`, `data-[state=open]:*`).
    // Excluding `:` or `/` from the token class silently drops every such
    // utility from the generated CSS — the class stays in the DOM with no
    // rule behind it (this shipped broken until the WT10 audit).
    // Suspect: arbitrary-value utilities (rounded-[min(var(--radius-md),12px)]) carry
    // brackets, parens and commas. Splitting on any of them truncates the
    // candidate and Tailwind silently emits nothing (buttons rendered with
    // radius 0). Pull bracket groups through as single tokens first.
    for (const match of content.matchAll(/[^\s"'`<>{};]+(?:\[[^\]]*\][^\s"'`<>{};]*)?/g)) {
      const candidate = match[0].trim();
      if (candidate) candidates.add(candidate);
    }
  }
  return [...candidates];
}

const candidates = extractCandidates([
  ...collectFiles(consoleSrc, ['.ts', '.tsx']),
  ...collectFiles(uiSrc, ['.tsx', '.ts', '.css']),
]);

// WT7: the @theme mapping + light/dark :root token blocks come from the single
// shared source src/theme/tokens.css (same file consumed by
// build-report-viewer.mjs) — CONSOLE_TOKEN_CSS no longer defines tokens.
const tokensCss = readFileSync(path.join(pkgDir, 'src/theme/tokens.css'), 'utf8');

const compiler = await tw.compile(["@import 'tailwindcss';", tokensCss].join('\n'), {
  base: pkgDir,
  loadStylesheet: async (id, base) => ({
    content: readFileSync(tailwindIndexCss, 'utf8'),
    path: tailwindIndexCss,
    base,
  }),
  onDependency: () => {},
  },
);
const css = compiler.build(candidates);

await build({
  entryPoints: [path.join(pkgDir, 'src/console/app.tsx')],
  bundle: true,
  format: 'iife',
  jsx: 'automatic',
  outfile: path.join(pkgDir, 'dist/console-bundle.js'),
  alias: { '@nop-chaos/ui': path.join(repoRoot, 'packages/ui/src/index.ts') },
  logLevel: 'warning',
});

writeFileSync(path.join(pkgDir, 'dist/console.css'), css);
console.log(`console: bundle + css built (${candidates.length} candidates, ${css.length} bytes css)`);
