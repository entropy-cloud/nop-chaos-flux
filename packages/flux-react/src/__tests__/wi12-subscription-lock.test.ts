import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const repoPackages = resolveP(here, '../../..');

function resolveP(base: string, relative: string): string {
  const segments = relative.split('/');
  let current = base;
  for (const segment of segments) {
    if (segment === '..') {
      current = dirname(current);
    } else if (segment !== '.') {
      current = join(current, segment);
    }
  }
  return current;
}

function readSource(relative: string): string {
  return readFileSync(join(repoPackages, relative), 'utf8');
}

const CONSUMER_FILES = [
  'flux-runtime/src/async-data/reaction-runtime.ts',
  'flux-runtime/src/async-data/source-registry.ts',
  'flux-runtime/src/renderer-reaction-handle.ts',
  'flux-react/src/hook-subscriptions.ts',
  'flux-react/src/node-resolution-fallback-subscribe.ts',
  'flux-react/src/node-renderer-resolved.tsx',
];

const KERNEL_INTERNAL_FILES = [
  'flux-runtime/src/scope-change.ts',
  'flux-runtime/src/state-kernel/kernel.ts',
  'flux-runtime/src/state-kernel/scope-subscribe-deps.ts',
  'flux-runtime/src/state-kernel/scope-kernel-extensions.ts',
];

/**
 * WI12 source-text lock (plan 2026-12-24-0500-1 Phase 3): after the
 * subscription-consumer unification, the handwritten
 * `scopeChangeHitsDependencies` filtering must stay deleted from all six
 * consumer files (WI7's node-renderer-resolved lock extended to the fallback
 * module and the other subscription consumers), while the kernel-internal
 * implementation and its sanctioned internal access channels keep the
 * function (guarding against accidental removal of the kernel hit semantics).
 * The flux-runtime barrel export (index.ts) is retained by plan adjudication
 * (diagnostic/differential face, WI10 owns any removal).
 */
describe('wi12 subscription-consumer source-text lock', () => {
  it('wi12 consumer files contain zero scopeChangeHitsDependencies occurrences', () => {
    for (const file of CONSUMER_FILES) {
      expect(readSource(file), `${file} must not reference scopeChangeHitsDependencies`).not.toContain(
        'scopeChangeHitsDependencies',
      );
    }
  });

  it('wi12 kernel-internal files keep the hit implementation', () => {
    for (const file of KERNEL_INTERNAL_FILES) {
      expect(
        readSource(file),
        `${file} must keep the kernel-internal hit implementation`,
      ).toContain('scopeChangeHitsDependencies');
    }
  });

  it('wi12 flux-runtime barrel export retention (plan adjudication, WI10 owns removal)', () => {
    expect(readSource('flux-runtime/src/index.ts')).toContain('scopeChangeHitsDependencies');
  });
});
