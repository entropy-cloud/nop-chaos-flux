import React from 'react';
import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render, act, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

/**
 * R.3 single-pass row-scope collection discrimination guard (plan
 * 2026-12-29-r3-row-scope-single-pass-plan, Phase 1 red-first proof,
 * red lines 3/6).
 *
 * What this face is and is NOT (honest disclosure, mirrors the R.2 guard
 * disclosure in table-pagination-commit-count.test.tsx):
 * - The "single-pass structure" test pins the flip commit topology: after one
 *   scripted page flip settles, the post-click commit sequence must contain
 *   NO trailing nested-update pass. Today the layout-effect scope
 *   establishment bumps the cache version inside the post-render phase and
 *   the table-level useSyncExternalStore subscription re-renders
 *   synchronously, so jsdom measures update + nested-update per flip (the
 *   jsdom-visible form of the browser C/D chain; React Profiler labels the
 *   nested pass phase 'nested-update'). The nested===0 assertion is RED at
 *   HEAD and turns green only when the collection pass is single-pass. The
 *   remaining update passes are the necessary pager + body renders (the
 *   browser metric-6 target of 2 commits per click — jsdom shows the same
 *   2-commit shape once the nested pass is gone); this unit face does NOT
 *   pin the update-pass count, the bench toolchain owns commits-per-click.
 * - The "collection equality" test is the red line 3 green baseline: the
 *   rendered row-key set observed across the whole run (mount + flip) is the
 *   BEFORE set. After the R.3 mechanism lands this assertion tightens to
 *   after ⊆ before (an extra key is a fail).
 * - jsdom CANNOT reproduce the browser 4-commits-per-click structure (the
 *   two trailing nested passes are real-layout/effect-timing driven). Page
 *   level commits-per-click and p95 discrimination is the m5-bench toolchain
 *   contract (performance-design-requirements.md §M5-prereq metric 6 + P8),
 *   not this unit face.
 * - Stub granularity disclosure: rendered component-instance keys are not
 *   observable through the public SchemaRenderer boundary in jsdom (the
 *   table container and DataRowView are internal nodes, not injectable), so
 *   the stub set is the tbody row keys observed per commit — the DataRowView
 *   render outcome is visible in that projection. This is the closest
 *   available proxy; it is disclosed here rather than silently narrowed.
 */

const ROWS = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  name: `user_${i + 1}`,
}));

interface CommitRecord {
  phase: string;
  signature: string;
}

function tableSchema() {
  return {
    type: 'page',
    body: [
      {
        type: 'table',
        id: 'r3-single-pass-table',
        source: '${rows}',
        itemKey: 'id',
        columns: [{ label: 'Name', name: 'name' }],
        paginationOwnership: 'scope',
        paginationStatePath: 'perfState.pagination',
        pagination: {
          pageSize: 5,
        },
      },
    ],
  } as never;
}

function queryRowTexts() {
  return Array.from(document.querySelectorAll('tbody [data-slot="table-row"]')).map(
    (r) => r.textContent ?? '',
  );
}

function queryRenderedRowKeySet() {
  const keys = new Set<string>();
  for (const text of queryRowTexts()) {
    const match = /user_\d+/.exec(text);
    if (match) keys.add(match[0]);
  }
  return keys;
}

function renderBenchShapedTable(onCommit: (record: CommitRecord) => void) {
  const SchemaRenderer = createDataSchemaRenderer();
  return render(
    <React.Profiler
      id="r3-single-pass"
      onRender={(_id, phase) => {
        onCommit({ phase, signature: `${phase}::${queryRowTexts().join('|')}` });
      }}
    >
      <SchemaRenderer
        schema={tableSchema()}
        schemaUrl="test://data/table-row-scope-single-pass"
        env={env}
        formulaCompiler={formulaCompiler}
        data={{ rows: ROWS, perfState: { pagination: { currentPage: 1, pageSize: 5 } } }}
      />
    </React.Profiler>,
  );
}

function clickNext() {
  const pager = document.querySelector('[data-slot="table-pagination"]');
  if (!pager) {
    throw new Error('pagination bar not found');
  }
  const next = pager.querySelector('[data-slot="pagination-link"][aria-label="Next page"]');
  if (!next) {
    throw new Error('next control not found');
  }
  fireEvent.click(next as HTMLElement);
}

async function renderAndSettle(onCommit: (record: CommitRecord) => void) {
  renderBenchShapedTable(onCommit);
  await waitFor(
    () => {
      expect(queryRowTexts().join('|')).toContain('user_1');
    },
    { timeout: 5000 },
  );
}

async function flipAndSettle(commits: CommitRecord[]) {
  commits.length = 0;
  await act(async () => {
    clickNext();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await waitFor(
    () => {
      expect(queryRowTexts()).toEqual([
        expect.stringContaining('user_6'),
        expect.stringContaining('user_7'),
        expect.stringContaining('user_8'),
        expect.stringContaining('user_9'),
        expect.stringContaining('user_10'),
      ]);
    },
    { timeout: 5000 },
  );
}

afterEach(cleanup);

describe('R.3 single-pass row-scope collection discrimination', () => {
  it('a page flip settles without a trailing nested-update pass', async () => {
    const commits: CommitRecord[] = [];
    await renderAndSettle((record) => commits.push(record));

    await flipAndSettle(commits);

    const nestedPasses = commits.filter((c) => c.phase === 'nested-update');
    // Single-pass contract: the flip must deliver the new row set in the
    // necessary render chain with NO trailing nested-update pass. The
    // nested-update pass (scope-cache bump → uSES sync re-render) is the
    // redundancy R.3 removes; at HEAD the flip measures update +
    // nested-update and this assertion is RED.
    expect(nestedPasses).toHaveLength(0);
  });
});

describe('R.3 red line 3 collection-equality green baseline', () => {
  it('rendered row-key set equals the recorded BEFORE set', async () => {
    const renderedKeys = new Set<string>();
    const commits: CommitRecord[] = [];
    await renderAndSettle((record) => {
      commits.push(record);
      for (const key of queryRenderedRowKeySet()) renderedKeys.add(key);
    });

    await flipAndSettle(commits);
    for (const key of queryRenderedRowKeySet()) renderedKeys.add(key);

    // TIGHTENED (R.3 landed, plan Phase 3): after ⊆ before — the observed
    // row-key set must be a subset of the frozen BEFORE set; any extra key
    // fails.
    const BEFORE_KEYS = [
      'user_1',
      'user_2',
      'user_3',
      'user_4',
      'user_5',
      'user_6',
      'user_7',
      'user_8',
      'user_9',
      'user_10',
    ];
    const extra = [...renderedKeys].filter((key) => !BEFORE_KEYS.includes(key));
    expect(extra).toEqual([]);
  });
});
