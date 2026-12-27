import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export interface SpecDiscoveryArgs {
  /** Single spec path or multiple paths (repeatable --spec). */
  spec?: string | string[];
  dir?: string;
}

export function collectSpecFiles(args: SpecDiscoveryArgs): string[] {
  const specArg = args.spec;
  if (specArg && specArg.length) {
    const list = Array.isArray(specArg) ? specArg : [specArg];
    const resolved = list.map((p) => path.resolve(p));
    // Dedupe while keeping first-seen order; sort like --dir mode for stable
    // dispatch order.
    return [...new Set(resolved)].sort();
  }
  const dir = path.resolve(args.dir ?? 'tests/e2e/flux');
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const full = path.join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.flux-spec.ts')) out.push(full);
    }
  };
  walk(dir);
  return out.sort();
}
