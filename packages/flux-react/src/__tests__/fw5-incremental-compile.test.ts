import { describe, expect, it } from 'vitest';
import type { TemplateNode, TemplateRegion } from '@nop-chaos/flux-core';
import { createRendererRegistry, getCompiledCidState } from '@nop-chaos/flux-core';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';
import { normalizeNodeInput } from '../render-nodes.js';
import { env } from '../test-support-core.js';
import { installBindings, toRendererBindings } from '@nop-chaos/flux-react';
import type { RendererBindingInput } from '@nop-chaos/flux-react';

// FW-5 (plan docs/plans/2026-12-28-fw5-incremental-compile-diff-plan.md):
// incremental compile / structural diff — reuse TemplateNode subtrees on
// schema identity change. The active test below pins the CURRENT honest
// behavior (identity change → full re-walk, zero subtree reuse) as the
// documented FW-5 limitation contract. The criterion test (skipped, see
// `Deferred But Adjudicated` in the plan) pins the TARGET behavior: reuse of
// unchanged subtrees + recompile of the changed chain + full differential
// equivalence including identity fields.

const groupBinding: RendererBindingInput = {
  type: 'fw5-group',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  component: function Fw5Group() {
    return null;
  },
};

const leafBinding: RendererBindingInput = {
  type: 'fw5-leaf',
  component: function Fw5Leaf() {
    return null;
  },
};

function makeRuntime() {
  return createRendererRuntime({
    registry: installBindings(createRendererRegistry(), toRendererBindings([
      groupBinding,
      leafBinding,
    ])),
    env,
  });
}

interface TreeRefs {
  leaf1: TemplateNode;
  leaf2: TemplateNode;
  leaf3: TemplateNode;
  groupA: TemplateNode;
  root: TemplateNode;
}

function makeSchema(): Record<string, unknown> {
  return {
    type: 'fw5-group',
    body: [
      {
        type: 'fw5-group',
        id: 'group-a',
        body: [
          { type: 'fw5-leaf', id: 'leaf-1', text: 'before' },
          { type: 'fw5-leaf', id: 'leaf-2', text: 'stable' },
        ],
      },
      { type: 'fw5-leaf', id: 'leaf-3', text: 'stable-sibling' },
    ],
  };
}

function editLeaf1(schema: Record<string, unknown>): Record<string, unknown> {
  // Immutable spread update, mirroring the designer edit chain
  // (flow-designer-core node-operations.ts:41-58 / page-designer-core
  // commands.ts:84/165/194): the edited chain (root → groupA → leaf1) gets
  // fresh identity; unchanged subtrees (leaf2, leaf3) keep object identity.
  const groupA = (schema.body as Record<string, unknown>[])[0];
  const nextLeaf1 = { ...(groupA.body as Record<string, unknown>[])[0], text: 'after' };
  const nextGroupA = {
    ...groupA,
    body: [nextLeaf1, (groupA.body as Record<string, unknown>[])[1]],
  };
  return { ...schema, body: [nextGroupA, (schema.body as Record<string, unknown>[])[1]] };
}

function toNodes(
  result: ReturnType<typeof normalizeNodeInput>,
): TemplateNode[] {
  const node = Array.isArray(result) ? result[0] : (result as TemplateNode | null);
  return [node as TemplateNode];
}

function collectRegionNodes(node: TemplateNode): TemplateNode[] {
  const out: TemplateNode[] = [];
  const walk = (current: TemplateNode | readonly TemplateNode[] | null | undefined): void => {
    if (!current) return;
    const list: readonly TemplateNode[] = Array.isArray(current) ? current : [current];
    for (const item of list) {
      out.push(item);
      const regions: readonly TemplateRegion[] = Object.values(item.regions ?? {});
      for (const region of regions) {
        walk(region.node);
      }
    }
  };
  walk(node);
  return out;
}

function findById(nodes: TemplateNode[], id: string): TemplateNode {
  const hit = collectRegionNodes(nodes[0]).find((node) => node.id === id);
  if (!hit) throw new Error(`node ${id} not found`);
  return hit;
}

function compileRefs(runtime: ReturnType<typeof makeRuntime>, schema: unknown): TreeRefs {
  const nodes = toNodes(normalizeNodeInput(runtime, schema as never));
  const root = nodes[0];
  const groupA = findById(nodes, 'group-a');
  return {
    root,
    groupA,
    leaf1: findById(nodes, 'leaf-1'),
    leaf2: findById(nodes, 'leaf-2'),
    leaf3: findById(nodes, 'leaf-3'),
  };
}

// ─── FW-14 differential equivalence matrix ───────────────────────────────────
// Edit shapes (prop edit / sibling add / sibling remove / subtree move / root
// replace) × identity fields (templateNodeId uniqueness, snapshotId
// single-set, cidState byId consistency, subtree reference reuse). Path-stable
// unchanged subtrees reuse their TemplateNodes; path-shifted reuse falls back
// to full recompile (diff-uncertainty fallback contract).

type EditShape = {
  name: string;
  edit: (schema: Record<string, unknown>) => Record<string, unknown>;
  expectReusedIds: string[];
  expectFreshIds: string[];
};

const makeGroupA = (schema: Record<string, unknown>) =>
  (schema.body as Record<string, unknown>[])[0];
const groupABody = (schema: Record<string, unknown>) =>
  (makeGroupA(schema).body as Record<string, unknown>[]);

function editSiblingAdd(schema: Record<string, unknown>): Record<string, unknown> {
  return {
    ...schema,
    body: [
      makeGroupA(schema),
      (schema.body as Record<string, unknown>[])[1],
      { type: 'fw5-leaf', id: 'leaf-4', text: 'added' },
    ],
  };
}

function editSiblingRemove(schema: Record<string, unknown>): Record<string, unknown> {
  return { ...schema, body: [makeGroupA(schema)] };
}

function editSubtreeMove(schema: Record<string, unknown>): Record<string, unknown> {
  return {
    ...schema,
    body: [(schema.body as Record<string, unknown>[])[1], makeGroupA(schema)],
  };
}

function editRootReplace(schema: Record<string, unknown>): Record<string, unknown> {
  return {
    type: 'fw5-group',
    body: [(schema.body as Record<string, unknown>[])[1]],
  };
}

const matrixShapes: EditShape[] = [
  {
    name: 'prop edit',
    edit: (schema) => {
      const groupA = makeGroupA(schema);
      const nextLeaf1 = { ...groupABody(schema)[0], text: 'after' };
      return { ...schema, body: [{ ...groupA, body: [nextLeaf1, groupABody(schema)[1]] }, (schema.body as Record<string, unknown>[])[1]] };
    },
    expectReusedIds: ['leaf-2', 'leaf-3'],
    expectFreshIds: ['leaf-1', 'group-a'],
  },
  {
    name: 'sibling add',
    edit: editSiblingAdd,
    expectReusedIds: ['group-a', 'leaf-3'],
    expectFreshIds: ['leaf-4'],
  },
  {
    name: 'sibling remove',
    edit: editSiblingRemove,
    expectReusedIds: ['group-a'],
    expectFreshIds: [],
  },
  {
    name: 'subtree move (fallback-to-full)',
    edit: editSubtreeMove,
    expectReusedIds: [],
    expectFreshIds: ['group-a', 'leaf-3'],
  },
  {
    name: 'root replace (fallback-to-full)',
    edit: editRootReplace,
    expectReusedIds: [],
    expectFreshIds: ['leaf-3'],
  },
];

describe('FW-14 differential equivalence matrix (plan 2026-12-28-fw14)', () => {
  for (const shape of matrixShapes) {
    it(`${shape.name}: identity fields sound + differential equivalence vs full compile`, () => {
      const runtime = makeRuntime();
      const referenceRuntime = makeRuntime();
      const schemaBefore = makeSchema();
      const toRoot = (rt: ReturnType<typeof makeRuntime>, schema: unknown) => {
        const nodes = toNodes(normalizeNodeInput(rt, schema as never));
        return nodes[0];
      };
      const beforeRoot = toRoot(runtime, schemaBefore);
      const schemaAfter = shape.edit(schemaBefore);
      const afterRoot = toRoot(runtime, schemaAfter);
      const referenceRoot = toRoot(referenceRuntime, schemaAfter);

      const afterNodes = collectRegionNodes(afterRoot);
      const refNodes = collectRegionNodes(referenceRoot);

      // Differential equivalence vs an independent full compile: node-by-node
      // type, templatePath, id set.
      expect(afterNodes.map((n) => n.type)).toEqual(refNodes.map((n) => n.type));
      expect(afterNodes.map((n) => n.templatePath)).toEqual(refNodes.map((n) => n.templatePath));
      expect(afterNodes.map((n) => n.id).sort()).toEqual(refNodes.map((n) => n.id).sort());

      // Identity fields: templateNodeId uniqueness.
      const templateNodeIds = afterNodes.map((n) => n.templateNodeId);
      expect(new Set(templateNodeIds).size).toBe(templateNodeIds.length);

      // snapshotId single-set across the merged (reused + recompiled) tree.
      const snapshotIds = new Set(afterNodes.map((n) => n.snapshotId));
      expect(snapshotIds.size).toBe(1);

      // cidState consistency: one per-tree state, every id-carrier registered.
      const cidState = getCompiledCidState(afterNodes[0]);
      expect(cidState).toBeTruthy();
      for (const node of afterNodes) {
        expect(getCompiledCidState(node)).toBe(cidState);
        if (!node.id) continue;
        expect(cidState?.byId.get(node.id)).toBeDefined();
      }

      // Shape-specific reuse contract: path-stable unchanged subtrees keep
      // reference identity; the changed/path-shifted chain is fresh.
      for (const id of shape.expectReusedIds) {
        expect(findById(afterNodes, id)).toBe(findById(collectRegionNodes(beforeRoot), id));
      }
      for (const id of shape.expectFreshIds) {
        const beforeHit = collectRegionNodes(beforeRoot).find((node) => node.id === id);
        expect(findById(afterNodes, id)).not.toBe(beforeHit);
      }
    });
  }
});

describe('FW-5 incremental compile criterion (plan 2026-12-28-fw5)', () => {
  it('documents the current limitation: identity change triggers a full re-walk with zero subtree reuse', () => {
    const runtime = makeRuntime();
    const before = compileRefs(runtime, makeSchema());
    const after = compileRefs(runtime, editLeaf1(makeSchema()));

    // Current behavior: every node is freshly compiled — no TemplateNode
    // reference survives across an identity change anywhere in the tree.
    expect(after.leaf1).not.toBe(before.leaf1);
    expect(after.leaf2).not.toBe(before.leaf2);
    expect(after.leaf3).not.toBe(before.leaf3);
    expect(after.groupA).not.toBe(before.groupA);
    expect(after.root).not.toBe(before.groupA ? before.root : before.root);
    // Node-visit accounting (before baseline, plan Phase 1): the re-walk
    // visits every node — total tree node count — although only leaf-1's
    // content changed.
    const beforeNodes = collectRegionNodes(before.root);
    const afterNodes = collectRegionNodes(after.root);
    expect(beforeNodes.length).toBeGreaterThan(0);
    expect(afterNodes.length).toBe(beforeNodes.length);
    // Snapshot faces stay sound on the full re-walk: every node of the new
    // tree resolves through the new compile's snapshotId and a per-compile
    // cidState.
    const snapshotIds = new Set(afterNodes.map((node) => node.snapshotId));
    expect(snapshotIds.size).toBe(1);
    const cidState = getCompiledCidState(afterNodes[0]);
    expect(cidState).toBeTruthy();
    expect(getCompiledCidState(afterNodes[afterNodes.length - 1])).toBe(cidState);
  });

  // FW-5/FW-14 target behavior — landed by plan 2026-12-28-fw14 via the
  // flux-compiler subtree-supply entry (CompileSchemaOptions.subtreeSupply /
  // subtreeSupplyCollect), wired in normalizeNodeInput.
  it('reuses unchanged subtrees and differentially equals the full compile (incl. identity fields)', () => {
    const runtime = makeRuntime();
    const schemaBefore = makeSchema();
    const before = compileRefs(runtime, schemaBefore);
    const schemaAfter = editLeaf1(schemaBefore);
    const after = compileRefs(runtime, schemaAfter);
    const fullReference = compileRefs(runtime, schemaAfter);

    // Reuse: unchanged subtrees keep TemplateNode reference identity.
    expect(after.leaf2).toBe(before.leaf2);
    expect(after.leaf3).toBe(before.leaf3);
    // Changed chain is recompiled.
    expect(after.leaf1).not.toBe(before.leaf1);
    // Differential equivalence incl. identity fields: the incremental tree
    // matches a full re-compile node for node — type, templateNodeId
    // uniqueness, snapshot resolution, per-tree cidState consistency.
    const afterNodes = collectRegionNodes(after.root);
    const refNodes = collectRegionNodes(fullReference.root);
    expect(afterNodes.map((n) => n.type)).toEqual(refNodes.map((n) => n.type));
    const ids = afterNodes.map((n) => n.templateNodeId);
    expect(new Set(ids).size).toBe(ids.length);
    const snapshotIds = new Set(afterNodes.map((n) => n.snapshotId));
    expect(snapshotIds.size).toBe(1);
    const cidState = getCompiledCidState(afterNodes[0]);
    expect(getCompiledCidState(afterNodes[afterNodes.length - 1])).toBe(cidState);
    for (const node of afterNodes) {
      if (!node.id) continue;
      expect(cidState?.byId.get(node.id)).toBeDefined();
    }
  });
});
