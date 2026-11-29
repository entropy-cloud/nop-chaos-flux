import { describe, expect, it } from 'vitest';
import type { ComponentHandleDebugData } from '@nop-chaos/flux-core';
import { buildSchemaFrame, SCHEMA_FRAME_BINDING_CAP, SCHEMA_FRAME_JSON_CAP } from './schema-frame.js';
import { buildInspectResult } from './controller-component-inspector.js';

function debugData(overrides: Partial<ComponentHandleDebugData> = {}): ComponentHandleDebugData {
  return {
    nodeId: 'form-recon',
    path: 'page/form',
    rendererType: 'form',
    nodeInstance: {
      templateNode: {
        kind: 'render',
        templateNodeId: 101,
        id: 'form-recon',
        type: 'form',
        schema: { type: 'form', title: 'Recon', visible: '${enabled}', body: [{ type: 'input', name: 'a' }] },
        templatePath: 'page/form',
        rendererType: 'form',
      },
      scope: {},
      state: { mounted: true },
    } as never,
    ...overrides,
  };
}

describe('buildSchemaFrame (WT4 cid→schema code frame)', () => {
  it('builds the frame from the getHandleDebugData bridge payload with the hit marker and bindings', () => {
    const frame = buildSchemaFrame(7, debugData());
    expect(frame).toBeDefined();
    expect(frame?.cid).toBe(7);
    expect(frame?.nodeId).toBe('form-recon');
    expect(frame?.rendererType).toBe('form');
    expect(frame?.regionPath).toBe('page/form');
    expect(frame?.schemaFragment).toContain('"$schemaFrameHit": "form-recon"');
    expect(frame?.schemaFragment).toContain('"title": "Recon"');
    expect(frame?.bindings).toEqual(['visible: ${enabled}']);
    expect(frame?.truncated).toBeUndefined();
  });

  it('is honestly absent when debugData carries no templateNode schema', () => {
    expect(buildSchemaFrame(7, undefined)).toBeUndefined();
    expect(buildSchemaFrame(7, { nodeId: 'x' })).toBeUndefined();
    expect(
      buildSchemaFrame(7, {
        nodeInstance: {
          templateNode: {
            kind: 'render',
            templateNodeId: 1,
            id: 'n',
            type: 'form',
            schema: undefined as never,
            templatePath: 'p',
            rendererType: 'form',
          },
          scope: {},
          state: { mounted: true },
        } as never,
      }),
    ).toBeUndefined();
  });

  it('marks truncation when the fragment exceeds the JSON cap or bindings exceed the list cap', () => {
    const big = debugData();
    (big.nodeInstance!.templateNode.schema as unknown as Record<string, unknown>).blob = 'x'.repeat(SCHEMA_FRAME_JSON_CAP + 10);
    const bigFrame = buildSchemaFrame(1, big)!;
    expect(bigFrame.truncated).toBe(true);
    expect(bigFrame.schemaFragment!.length).toBe(SCHEMA_FRAME_JSON_CAP + 1);

    const many = debugData();
    const schema = many.nodeInstance!.templateNode.schema as unknown as Record<string, unknown>;
    for (let i = 0; i < SCHEMA_FRAME_BINDING_CAP + 3; i++) {
      schema[`cond${i}`] = '${expr}';
    }
    const manyFrame = buildSchemaFrame(2, many)!;
    expect(manyFrame.truncated).toBe(true);
    expect(manyFrame.bindings!.length).toBe(SCHEMA_FRAME_BINDING_CAP);
  });
});

describe('buildInspectResult schemaFrame outlet (WT4 Proof ②)', () => {
  it('attaches the schema frame to the inspect result via the registry debugData bridge', () => {
    const registry = {
      getHandleDebugData: (cid: number) => (cid === 7 ? debugData() : undefined),
    };
    const result = buildInspectResult(7, undefined, true, undefined, registry as never, undefined);
    expect(result.schemaFrame).toBeDefined();
    expect(result.schemaFrame?.nodeId).toBe('form-recon');
    expect(result.schemaFrame?.schemaFragment).toContain('"$schemaFrameHit"');
    expect(result.rendererType).toBe('form');
    expect(result.path).toBe('page/form');
  });

  it('keeps schemaFrame absent for an uncovered cid (degraded / unmounted — no fabrication)', () => {
    const registry = {
      getHandleDebugData: () => undefined,
    };
    const result = buildInspectResult(9, undefined, false, undefined, registry as never, undefined);
    expect(result.schemaFrame).toBeUndefined();
    expect(result.mounted).toBe(false);
  });
});
