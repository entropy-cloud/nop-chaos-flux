import { build } from 'esbuild';
import { statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FluxTestError } from './errors.js';

export interface BundledSpec {
  code: string;
}

interface BuildResultWithMetafile {
  outputFiles?: Array<{ text: string }>;
  metafile?: { inputs: Record<string, unknown> };
}

async function buildWithMetafile(
  options: Parameters<typeof build>[0],
): Promise<BuildResultWithMetafile> {
  return (await build({ ...options, metafile: true })) as BuildResultWithMetafile;
}

function statStamp(filePath: string): string {
  try {
    const st = statSync(filePath);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return 'missing';
  }
}

function fingerprintInputs(
  inputs: Record<string, unknown> | undefined,
  extraFiles: string[],
): Map<string, string> {
  const fingerprints = new Map<string, string>();
  for (const extra of extraFiles) {
    const abs = path.resolve(extra);
    fingerprints.set(abs, statStamp(abs));
  }
  if (!inputs) return fingerprints;
  for (const inputPath of Object.keys(inputs)) {
    const abs = path.isAbsolute(inputPath) ? inputPath : path.resolve(process.cwd(), inputPath);
    if (!fingerprints.has(abs)) {
      fingerprints.set(abs, statStamp(abs));
    }
  }
  return fingerprints;
}

function isCacheEntryValid(entry: CacheEntry): boolean {
  if (entry.fingerprints.size === 0) return false;
  for (const [filePath, stamp] of entry.fingerprints) {
    if (statStamp(filePath) !== stamp) return false;
  }
  return true;
}

/**
 * Bundle a flux spec file (default-exports `async (ft) => void`) into a
 * self-contained IIFE exposing the handler on `__flux_spec__`.
 */
export async function bundleStandalone(
  entryPath: string,
  globalName: string,
): Promise<BundledSpec> {
  const result = await buildWithMetafile({
    entryPoints: [entryPath],
    logLevel: 'silent',
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    globalName,
    target: 'chrome120',
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) {
    throw new FluxTestError('cdp-request-failed', `esbuild produced no output for ${entryPath}`);
  }
  return { code };
}

export async function bundleSpec(specPath: string): Promise<BundledSpec> {
  const entry = await readFile(specPath, 'utf8');
  const driverEntry = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../flux-test-driver/src/index.ts',
  );
  const result = await buildWithMetafile({
    logLevel: 'silent',
    stdin: {
      contents: entry,
      resolveDir: specPath.replace(/[/\\][^/\\]+$/, ''),
      sourcefile: specPath,
      loader: 'ts',
    },
    alias: {
      '@nop-chaos/flux-test-driver': driverEntry,
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    globalName: '__flux_spec__',
    target: 'chrome120',
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) {
    throw new FluxTestError('cdp-request-failed', `esbuild produced no output for ${specPath}`);
  }
  return { code };
}

/** Full evaluate expression: expose handler, hand it the in-page `ft` global. */
export function specEvaluateExpression(bundled: BundledSpec): string {
  return `(function () {\n${bundled.code}\n;const __flux_spec_handler__ = __flux_spec__.default ?? __flux_spec__;\nreturn __flux_spec_handler__(window.__FLUX_FT__);\n})();`;
}

export interface BundleCacheStats {
  hits: number;
  misses: number;
}

export interface BundleCache {
  bundleSpec(specPath: string): Promise<BundledSpec>;
  bundleStandalone(entryPath: string, globalName: string): Promise<BundledSpec>;
  stats(): BundleCacheStats;
}

interface CacheEntry {
  code: string;
  fingerprints: Map<string, string>;
}

/**
 * Dependency-aware in-memory bundle cache: esbuild `metafile: true` records
 * every transitive input file's `mtimeMs + size`; a cache entry survives only
 * when ALL transitive inputs are unchanged. Any change invalidates and rebuilds.
 */
export function createBundleCache(): BundleCache {
  const specCache = new Map<string, CacheEntry>();
  const standaloneCache = new Map<string, CacheEntry>();
  const statsCounter = { hits: 0, misses: 0 };

  return {
    async bundleSpec(specPath: string): Promise<BundledSpec> {
      const absSpec = path.resolve(specPath);
      const cached = specCache.get(absSpec);
      if (cached && isCacheEntryValid(cached)) {
        statsCounter.hits += 1;
        return { code: cached.code };
      }
      statsCounter.misses += 1;
      const driverEntry = path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        '../../flux-test-driver/src/index.ts',
      );
      const entry = await readFile(absSpec, 'utf8');
      const result = await buildWithMetafile({
        stdin: {
          contents: entry,
          resolveDir: path.dirname(absSpec),
          sourcefile: absSpec,
          loader: 'ts',
        },
        alias: {
          '@nop-chaos/flux-test-driver': driverEntry,
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        globalName: '__flux_spec__',
        target: 'chrome120',
      });
      const code = result.outputFiles?.[0]?.text;
      if (!code) {
        throw new FluxTestError('cdp-request-failed', `esbuild produced no output for ${specPath}`);
      }
      specCache.set(absSpec, {
        code,
        fingerprints: fingerprintInputs(result.metafile?.inputs, [absSpec]),
      });
      return { code };
    },

    async bundleStandalone(entryPath: string, globalName: string): Promise<BundledSpec> {
      const absEntry = path.resolve(entryPath);
      const key = `${absEntry}::${globalName}`;
      const cached = standaloneCache.get(key);
      if (cached && isCacheEntryValid(cached)) {
        statsCounter.hits += 1;
        return { code: cached.code };
      }
      statsCounter.misses += 1;
      const result = await buildWithMetafile({
        entryPoints: [absEntry],
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        globalName,
        target: 'chrome120',
      });
      const code = result.outputFiles?.[0]?.text;
      if (!code) {
        throw new FluxTestError(
          'cdp-request-failed',
          `esbuild produced no output for ${entryPath}`,
        );
      }
      standaloneCache.set(key, {
        code,
        fingerprints: fingerprintInputs(result.metafile?.inputs, [absEntry]),
      });
      return { code };
    },

    stats() {
      return { ...statsCounter };
    },
  };
}
