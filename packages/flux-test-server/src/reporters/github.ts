import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { RunSummary, SpecResult } from '../runner.js';
import type { FluxTestReporter } from './types.js';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist']);

function findRepoRoot(from: string): string | null {
  let dir = path.resolve(from);
  while (true) {
    if (existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function findByName(root: string, name: string): string | null {
  const stack: string[] = [root];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    if (!existsSync(dir)) continue;
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) stack.push(full);
      } else if (entry.name === name) {
        return full;
      }
    }
  }
  return null;
}

/** Spec paths in RunSummary are basenames; annotations need repo-root-relative paths. */
export function repoRelativeSpecPath(spec: string, cwd = process.cwd()): string {
  const root = findRepoRoot(cwd);
  if (!root) return spec;
  const found = findByName(root, spec);
  return found ? path.relative(root, found) : spec;
}

function directive(result: SpecResult, cwd: string): string {
  const file = repoRelativeSpecPath(result.spec, cwd);
  const message = (result.error?.message ?? result.status).split('\n')[0]!;
  // Playwright github reporter directive surface (::error file,title::message);
  // explicit reporter opt-in only — never auto-enabled via GITHUB_ACTIONS env
  // (declared difference vs Playwright).
  return `::error file=${file},title=${result.status}::${message}`;
}

export function renderGithubAnnotations(summary: RunSummary, cwd = process.cwd()): string {
  return summary.results
    .filter((r) => r.status !== 'expected-failure' && r.status !== 'passed')
    .map((r) => directive(r, cwd))
    .join('\n');
}

export function createGithubReporter(): FluxTestReporter {
  return {
    name: 'github',
    report: (summary) => {
      const stdout = renderGithubAnnotations(summary);
      return stdout ? { stdout } : {};
    },
  };
}
