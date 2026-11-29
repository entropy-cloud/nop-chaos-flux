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
    for (const match of content.matchAll(/[^\s"'`<>(){}:;/]+/g)) {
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

const compiler = await tw.compile(
  [
    "@import 'tailwindcss';",
    '/* shadcn semantic tokens → Tailwind color utilities; runtime values come from the shell :root block in console-server.ts (playground styles.css precedent) */',
    '@theme {',
    '  --color-background: hsl(var(--background));',
    '  --color-foreground: hsl(var(--foreground));',
    '  --color-card: hsl(var(--card));',
    '  --color-card-foreground: hsl(var(--card-foreground));',
    '  --color-popover: hsl(var(--popover));',
    '  --color-popover-foreground: hsl(var(--popover-foreground));',
    '  --color-muted: hsl(var(--muted));',
    '  --color-muted-foreground: hsl(var(--muted-foreground));',
    '  --color-accent: hsl(var(--accent));',
    '  --color-accent-foreground: hsl(var(--accent-foreground));',
    '  --color-border: hsl(var(--border));',
    '  --color-input: hsl(var(--input));',
    '  --color-ring: hsl(var(--ring));',
    '  --color-primary: hsl(var(--primary));',
    '  --color-primary-foreground: hsl(var(--primary-foreground));',
    '  --color-secondary: hsl(var(--secondary));',
    '  --color-secondary-foreground: hsl(var(--secondary-foreground));',
    '  --color-destructive: hsl(var(--destructive));',
    '  --color-destructive-foreground: hsl(var(--destructive-foreground));',
    '}',
  ].join('\n'),
  {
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
