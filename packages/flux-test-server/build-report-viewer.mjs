import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// TR4 viewer build pipeline (Decision recorded in the TR4 plan): esbuild iife
// bundle (same shape as build-console.mjs) + programmatic Tailwind v4 compile
// via the `compile()` API of the workspace-root `tailwindcss` devDependency —
// no new dependency (@tailwindcss/cli is not installed; the only other
// in-repo compile path is the playground's @tailwindcss/vite, which cannot
// emit CSS outside a Vite build).

const pkgDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(pkgDir, '../..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const tailwindIndexCss = require.resolve('tailwindcss/index.css');
const tw = require('tailwindcss');

const viewerSrc = path.join(pkgDir, 'src/reporters/viewer');
const uiSrc = path.join(repoRoot, 'packages/ui/src');

function collectFiles(dir, exts, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) collectFiles(full, exts, acc);
    else if (exts.some((ext) => entry.endsWith(ext))) acc.push(full);
  }
  return acc;
}

// Candidate extraction: Tailwind's compiler ignores tokens that are not valid
// utilities, so a broad token regex over the viewer sources + the ui component
// library is safe (same split Tailwind's own scanner applies, minus oxide).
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
  ...collectFiles(viewerSrc, ['.ts', '.tsx']),
  ...collectFiles(uiSrc, ['.tsx', '.ts', '.css']),
]);

// WT7: shared token source (same file as build-console.mjs) — without this
// the viewer dist css carries no shadcn HSL vars and bg-muted /
// text-muted-foreground resolve to undefined (the central Phase-1 gap).
const tokensCss = readFileSync(path.join(pkgDir, 'src/theme/tokens.css'), 'utf8');

const compiler = await tw.compile(["@import 'tailwindcss';", tokensCss].join('\n'), {
  base: pkgDir,
  loadStylesheet: async (id, base) => ({
    content: readFileSync(tailwindIndexCss, 'utf8'),
    path: tailwindIndexCss,
    base,
  }),
  onDependency: () => {},
});
const css = compiler.build(candidates);

await build({
  entryPoints: [path.join(viewerSrc, 'hydrate.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  jsx: 'automatic',
  outfile: path.join(pkgDir, 'dist/report-viewer-bundle.js'),
  alias: { '@nop-chaos/ui': path.join(repoRoot, 'packages/ui/src/index.ts') },
  logLevel: 'warning',
});

writeFileSync(path.join(pkgDir, 'dist/report-viewer.css'), css);
console.log(`report viewer: bundle + css built (${candidates.length} candidates, ${css.length} bytes css)`);
