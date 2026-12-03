// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TracePanel } from './trace-viewer.js';
import type { ViewerSpec } from './types.js';

afterEach(cleanup);

function makeBaseSpec(overrides: Partial<ViewerSpec> = {}): ViewerSpec {
  return {
    spec: 'mes-work-reporting.flux-spec.ts',
    status: 'failed',
    durationMs: 120,
    tests: [],
    tags: [],
    console: [{ type: 'log', text: 'action setValue qty=10 at epoch 2', at: 100 }],
    network: [],
    missingArtifacts: [],
    trace: {
      origin: 0,
      anchors: [
        { seq: 1, at: 10, kind: 'action:end', summary: 'submitReport', kernelEventId: 42 },
      ],
      checkpoints: [
        { step: 1, epoch: 1, revisions: { qty: 1 } },
        { step: 2, epoch: 2, revisions: { qty: 2 } },
      ],
      inputs: [],
      frames: [],
    },
    ...overrides,
  };
}

describe('viewer execution provenance rendering', () => {
  it('renders structured provenance facts including step/composed settlement, source locations, commits, and honest missing/evicted states', () => {
    const spec = makeBaseSpec({
      trace: {
        origin: 0,
        anchors: [
          { seq: 1, at: 10, kind: 'action:end', summary: 'submitReport', kernelEventId: 42 },
        ],
        checkpoints: [
          { step: 1, epoch: 1, revisions: { qty: 1 } },
          { step: 2, epoch: 2, revisions: { qty: 2 } },
        ],
        inputs: [],
        frames: [],
        provenance: {
          status: 'attributed',
          evictedExecutions: 1,
          evictedCommits: 0,
          executions: [
            {
              executionId: 'exec-3',
              parentExecutionId: 'exec-1',
              attempt: 2,
              actionType: 'mes:submitReport',
              scope: 'step',
              status: 'failed',
              reason: 'error',
              kernelEventId: 42,
              source: {
                assetId: 'asset://mes/reporting.json',
                schemaRevision: 'rev-12',
                authorPointer: '/body/0/onClick/0',
              },
              definitionSite: {
                assetId: 'asset://mes/lib.json',
                missingRevisionReason: 'import-unpinned',
              },
            },
            {
              executionId: 'exec-3',
              parentExecutionId: 'exec-1',
              attempt: 2,
              actionType: 'mes:submitReport',
              scope: 'composed',
              status: 'success',
              reason: 'recovered-by-onError',
              kernelEventId: 42,
            },
          ],
          commits: [
            {
              commitId: 'c-7',
              ownerKind: 'form',
              ownerId: 'mes-form',
              origin: 'action',
              attribution: 'attributed',
              executionId: 'exec-3',
              attempt: 2,
              paths: ['qty'],
            },
            {
              commitId: 'c-8',
              ownerKind: 'scope',
              ownerId: 'page-scope',
              origin: 'native-edit',
              attribution: 'unattributed',
              paths: ['note'],
            },
          ],
        },
      },
    });

    render(<TracePanel spec={spec} />);

    const panel = screen.getByTestId('execution-provenance-panel');
    expect(panel).toBeTruthy();
    expect(panel.textContent).toContain('exec-3');
    expect(panel.textContent).toContain('mes:submitReport');
    expect(panel.textContent).toContain('recovered-by-onError');
    expect(panel.textContent).toContain('rev-12');
    expect(panel.textContent).toContain('/body/0/onClick/0');
    expect(panel.textContent).toContain('import-unpinned');
    expect(panel.textContent).toContain('c-7');
    expect(panel.textContent).toContain('mes-form');
    expect(panel.textContent).toContain('unattributed');
    expect(panel.textContent).toContain('evicted');
  });

  it('never reconstructs causality from console logs or adjacent checkpoints when provenance facts are absent', () => {
    const spec = makeBaseSpec();
    render(<TracePanel spec={spec} />);

    expect(screen.queryByTestId('execution-provenance-panel')).toBeNull();
  });
});
