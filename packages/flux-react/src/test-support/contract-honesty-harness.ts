import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildPerRendererSourceResolver,
  findUnreferencedContracts,
  isRendererEventKeyReferenced,
  type ContractHonestySourceFile,
  type RendererDefinition,
} from '@nop-chaos/flux-core';

export interface ContractHonestyDiscoveryBaseline {
  renderers: number;
  eventKeys: number;
  capabilityHandles: number;
}

export interface ContractHonestyHarnessOptions {
  packageName: string;
  definitions: RendererDefinition[];
  /**
   * Walk root for the package's own renderer sources. Callers resolve it
   * exactly as their pre-consolidation test file did (`join(import.meta.dirname, '..')`
   * from `src/` walks the package root; from `src/__tests__/` it walks `src/`).
   */
  srcDir: string;
  /**
   * Declared-contract discovery counts pinned from the pre-consolidation
   * baseline (plan 594 Phase 1). Keeps the thin wrappers honest about the
   * surface they scan. `capabilityHandles` counts the declared
   * `componentCapabilityContracts` surface; its honesty enforcement moved off
   * the source-regex channel to the type-level `CapabilityBinding` assertions
   * (M1a plan) — the count is kept as a scan-surface pin only.
   */
  discoveryBaseline?: ContractHonestyDiscoveryBaseline;
}

const SKIPPED_SOURCE_DIRECTORIES = new Set(['node_modules', 'dist']);

export function readContractHonestySourceFiles(root: string): ContractHonestySourceFile[] {
  const out: ContractHonestySourceFile[] = [];
  function walk(current: string): void {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!SKIPPED_SOURCE_DIRECTORIES.has(entry.name)) walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(extname(full))) continue;
      if (/\.test\./.test(full)) continue;
      out.push({
        path: relative(root, full).split(/[\\/]/).join('/'),
        content: readFileSync(full, 'utf8'),
      });
    }
  }
  walk(root);
  return out;
}

export function computeContractHonestyDiscoveryCounts(
  definitions: RendererDefinition[],
): ContractHonestyDiscoveryBaseline {
  return {
    renderers: definitions.length,
    // RM-5 (plan 607) lineage; M1b: the single event declaration surface is
    // the slots record (the former `fields` array is deleted).
    eventKeys: definitions.reduce(
      (n, d) => n + Object.values(d.slots ?? {}).filter((s) => s.kind === 'event' && s.key).length,
      0,
    ),
    capabilityHandles: definitions.reduce(
      (n, d) => n + (d.componentCapabilityContracts?.length ?? 0),
      0,
    ),
  };
}

export function runContractHonestyGuardSuite(options: ContractHonestyHarnessOptions): void {
  const files = readContractHonestySourceFiles(options.srcDir);
  const resolver = buildPerRendererSourceResolver(
    files,
    options.definitions.map((d) => d.type),
  );

  describe(`${options.packageName} contract honesty guard`, () => {
    it('every declared event contract is referenced by the renderer implementation (per-renderer isolation)', () => {
      if (options.discoveryBaseline) {
        expect(computeContractHonestyDiscoveryCounts(options.definitions)).toEqual(
          options.discoveryBaseline,
        );
      }

      const violations = findUnreferencedContracts(options.definitions, resolver);

      expect(violations).toEqual([]);
    });

    it('per-renderer isolation: a probe is flagged even when a sibling wires its contract (H7)', () => {
      // RM-5 (plan 607) lineage; M1b: probes find slots kind:'event' entries —
      // the single event-declaration channel.
      const real = options.definitions.find((d) =>
        Object.values(d.slots ?? {}).some((s) => s.kind === 'event'),
      );
      const eventKey = Object.values(real?.slots ?? {}).find((s) => s.kind === 'event' && s.key)?.key;
      const probe: RendererDefinition = {
        type: '__contract_probe__',
        ...(eventKey
          ? { slots: { [eventKey]: { key: eventKey, kind: 'event' as const } } }
          : {}),
      };

      const violations = findUnreferencedContracts([...options.definitions, probe], resolver);
      const probeViolation = violations.find((v) => v.rendererType === '__contract_probe__');

      if (eventKey) {
        expect(probeViolation).toBeTruthy();
        expect(probeViolation!.unreferencedEventKeys).toContain(eventKey);
      } else {
        expect(probeViolation).toBeUndefined();
      }
    });

    it('guard mechanism is effective: an injected unreferenced event contract is flagged', () => {
      const probe: RendererDefinition = {
        type: '__contract_probe__',
        slots: {
          onInjectedFakeEvent: {
            key: 'onInjectedFakeEvent',
            kind: 'event',
          },
        },
      };

      const violations = findUnreferencedContracts([probe], resolver);

      expect(violations).toEqual([
        {
          rendererType: '__contract_probe__',
          unreferencedEventKeys: ['onInjectedFakeEvent'],
        },
      ]);
      expect(isRendererEventKeyReferenced('onInjectedFakeEvent', '')).toBe(false);
    });
  });
}
