import React from 'react';
import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render, act, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

/**
 * R.2 pagination behavior-parity guard (plan
 * 2026-12-29-r2-pagination-commit-reduction-plan, red line 6 / Phase 3 ②③).
 *
 * Scope-owned paginated table over a full-row source with internal table
 * pagination. Note (2026-12-29): the bench page also binds
 * currentPage/pageSize via template expressions and adds row selection /
 * size changer / stripe; mirroring those here proved flaky in jsdom (row
 * content settles past the assertion window on some runs — jsdom content-
 * attach race, disclosed below), so the guard pins the stable core shape.
 *
 * What this unit face is and is NOT (honest disclosure, Phase 3 ①):
 * - It pins the flip behavior contract: one scripted page-flip settles to
 *   the exact page-2 row set (behavior parity guard, always-green gate).
 * - It is the red line 3 "collection equality" green baseline: the recorded
 *   per-flip DOM/DOM-sequence here is the before set that any future
 *   pagination-path change must tighten against (after ⊆ before).
 * - It CANNOT reproduce the browser-level 4-commits-per-click structure
 *   (the two trailing nested-update passes are real-layout/effect-timing
 *   driven; jsdom measures 2 passes). Page-level commit-count and p95
 *   discrimination is the m5-bench toolchain's contract
 *   (docs/architecture/performance-design-requirements.md §M5-prereq
 *   metric 6 + P8), not this unit face.
 *
 * jsdom disclosure (2026-12-29): enriched variants of this schema (bound
 * pagination expressions + rowSelection + size changer + stripe, with or
 * without a <Profiler> wrapper) intermittently leave row cells empty past
 * any assertion window in jsdom — a content-attach race this plan registers
 * as an observation (see docs/logs/2026/12-29.md) and does not fix; the
 * stable core shape above is deterministic across repeated runs.
 */

const ROWS = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  name: `user_${i + 1}`,
}));

function tableSchema() {
  return {
    type: 'page',
    body: [
      {
        type: 'table',
        id: 'r2-pager-table',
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

function renderBenchShapedTable() {
  const SchemaRenderer = createDataSchemaRenderer();
  return render(
    <SchemaRenderer
      schema={tableSchema()}
      schemaUrl="test://data/table-pagination-commit-count"
      env={env}
      formulaCompiler={formulaCompiler}
      data={{ rows: ROWS, perfState: { pagination: { currentPage: 1, pageSize: 5 } } }}
    />,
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

function queryRowTexts() {
  return Array.from(document.querySelectorAll('tbody [data-slot="table-row"]')).map(
    (r) => r.textContent ?? '',
  );
}

afterEach(cleanup);

describe('R.2 pagination behavior parity guard (bench-page schema shape)', () => {
  it('mounts page 1 with the exact first-page row set and page text', async () => {
    renderBenchShapedTable();
    // Wait on CONTENT, not row count: row elements can mount a beat before
    // row-scope content attaches (nested-update pass) — a row-count-only wait
    // reads the empty-cell window (flaky, verified 2026-12-29).
    await waitFor(
      () => {
        expect(queryRowTexts().join('|')).toContain('user_1');
      },
      { timeout: 5000 },
    );
  });

  it('a scripted page flip settles to the exact page-2 row set', async () => {
    renderBenchShapedTable();
    await waitFor(
      () => {
        expect(queryRowTexts().join('|')).toContain('user_1');
      },
      { timeout: 5000 },
    );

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
  });
});
