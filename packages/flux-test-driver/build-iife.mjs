// Prebuild the in-page driver as a browser IIFE exposing `flux_test_driver`.
//
// The runner injects this prebuilt text into the page (no per-run esbuild for
// the driver): see flux-test-server runner `driverBundlePath`. Spec files are
// still bundled on every run (they are TS sources), and they still resolve
// `@nop-chaos/flux-test-driver` through the spec-loader alias.
//
// Output: dist/index.iife.js (globalName: flux_test_driver, platform: browser,
// target: chrome120 — match spec-loader's bundle target so both sides agree).
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = dirname(fileURLToPath(import.meta.url));
const entry = resolve(pkgDir, 'dist/index.js');
const outfile = resolve(pkgDir, 'dist/index.iife.js');
if (!existsSync(entry)) {
  console.error(`build-iife: missing ${entry} — run tsc first`);
  process.exit(1);
}

// esbuild is not a dependency of this package; resolve the workspace-root
// binary (hoisted) or an explicit ESBUILD_BIN override.
const esbuildBin = process.env.ESBUILD_BIN ?? resolve(pkgDir, '../../node_modules/.bin/esbuild');
if (!existsSync(esbuildBin)) {
  console.error(`build-iife: esbuild binary not found at ${esbuildBin} (set ESBUILD_BIN)`);
  process.exit(1);
}

execFileSync(
  esbuildBin,
  [
    entry,
    '--bundle',
    '--format=iife',
    '--global-name=flux_test_driver',
    '--platform=browser',
    '--target=chrome120',
    `--outfile=${outfile}`,
  ],
  { stdio: 'inherit' },
);
console.log(`build-iife: ${outfile} (${statSync(outfile).size} bytes)`);
