import React from 'react';
import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render, act, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

/**
 * R.4 virtualized-pagination discrimination face (plan
 * 2026-12-29-r4-table-row-virtualization-plan, red line 6 / Phase 2, red-first).
 *
 * Scope-owned paginated table + schema opt-in `virtualThreshold` (the R.4
 * combination). jsdom viewport is parameterized deterministically: the
 * table-container scroll element is stubbed to a 220px viewport
 * (offsetWidth/offsetHeight, the same stub craft as
 * table-virtual-body-measure.test.tsx) and rows measure 44px via a tr-scoped
 * getBoundingClientRect stub — so the TanStack window (visible + overscan) is
 * strictly smaller than the 20-row page and the DOM row count discriminates
 * windowed vs full-page rendering.
 *
 * jsdom warm-up disclosure: TanStack observes the scroll element in a layout
 * effect that runs before the parent container ref attaches, and in this
 * static harness no later commit follows (the browser recovers via the
 * scope-establishment re-render; happy-dom's renderer subtree bails). Each
 * case therefore warms the observation with one next→prev flip — the first
 * commit after mount — before asserting. The red baseline is unaffected: the
 * non-virtual branch renders the full 20-row slice from mount onward.
 *
 * Red baseline (before the R.4 gate change): the `!paginationEnabled` prefix
 * silently ignores `virtualThreshold` under pagination, so the page renders
 * the full 20-row slice (case a red) and no scroll reset exists (case c red).
 *
 * Red line 3 (e): render-count stub — the union of row keys ever rendered
 * across mount + flip is a subset of the page-1 ∪ page-2 key set, and no
 * single commit ever samples a key outside the current page (after ⊆ before).
 *
 * jsdom disclosure (R.2 craft, 2026-12-29): flip settle waits on CONTENT, not
 * row count (content-attach race); browser-level p95/commits discrimination
 * is the m5-bench contract (§M5-prereq), not this unit face.
 */

const ROWS = Array.from({ length: 40 }, (_, i) => ({
  id: i + 1,
  name: `user_${i + 1}`,
}));

const PAGE_SIZE = 20;
const VIRTUAL_THRESHOLD = 30;
const VIEWPORT_HEIGHT = 220;
const ROW_HEIGHT = 44;
// visible ceil(220/44)=5 + overscan 5×2 = 15; +3 jsdom slack for the dynamic
// measureElement re-range (happy-dom measures rows after the first render,
// which can shift/extend the extracted range by a few indices, observed 16-18)
// — the explicit bound stays strictly tighter than the 20-row full page it
// discriminates against.
const WINDOW_BOUND = 18;

function installViewportStubs() {
  const offsetWidth = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetWidth',
  ) as PropertyDescriptor | undefined;
  const offsetHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetHeight',
  ) as PropertyDescriptor | undefined;
  const nativeOffsetWidth = offsetWidth?.get as ((this: HTMLElement) => number) | undefined;
  const nativeOffsetHeight = offsetHeight?.get as ((this: HTMLElement) => number) | undefined;
  const gBCR = Element.prototype.getBoundingClientRect;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('data-slot') === 'table-container'
        ? 1200
        : (nativeOffsetWidth?.call(this) ?? 0);
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('data-slot') === 'table-container'
        ? VIEWPORT_HEIGHT
        : (nativeOffsetHeight?.call(this) ?? 0);
    },
  });
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const rect = gBCR.call(this);
    if (this.tagName === 'TR') {
      return { ...rect, height: ROW_HEIGHT, top: 0, bottom: ROW_HEIGHT } as DOMRect;
    }
    return rect;
  };
  return () => {
    if (offsetWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
    if (offsetHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', offsetHeight);
    Element.prototype.getBoundingClientRect = gBCR;
  };
}

function tableSchema() {
  return {
    type: 'page',
    body: [
      {
        type: 'table',
        id: 'r4-virtual-pagination-table',
        source: '${rows}',
        itemKey: 'id',
        columns: [{ label: 'Name', name: 'name' }],
        paginationOwnership: 'scope',
        paginationStatePath: 'perfState.pagination',
        virtualThreshold: VIRTUAL_THRESHOLD,
        scrollHeight: 640,
        rowSelection: {
          type: 'checkbox',
        },
        expandable: {
          expandedRowKeys: ['21'],
          expandedRow: {
            type: 'text',
            text: 'detail-for-${$slot.record.name}',
          },
        },
        pagination: {
          pageSize: PAGE_SIZE,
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

function queryRowKeys() {
  const keys = new Set<string>();
  for (const text of queryRowTexts()) {
    const match = /user_\d+/.exec(text);
    if (match) keys.add(match[0]);
  }
  return keys;
}

const PAGE1_KEYS = new Set(ROWS.slice(0, PAGE_SIZE).map((r) => r.name));
const PAGE2_KEYS = new Set(ROWS.slice(PAGE_SIZE).map((r) => r.name));

function scrollContainer(): HTMLElement {
  const el = document.querySelector('[data-slot="table-container"]');
  if (!el) throw new Error('table scroll container not found');
  return el as HTMLElement;
}

function renderVirtualPaginatedTable(onCommit?: () => void) {
  const SchemaRenderer = createDataSchemaRenderer();
  return render(
    <React.Profiler
      id="r4-virtual-pagination"
      onRender={() => {
        onCommit?.();
      }}
    >
      <SchemaRenderer
        schema={tableSchema()}
        schemaUrl="test://data/table-virtual-pagination"
        env={env}
        formulaCompiler={formulaCompiler}
        data={{
          rows: ROWS,
          perfState: { pagination: { currentPage: 1, pageSize: PAGE_SIZE } },
        }}
      />
    </React.Profiler>,
  );
}

function clickNext() {
  const pager = document.querySelector('[data-slot="table-pagination"]');
  if (!pager) throw new Error('pagination bar not found');
  const next = pager.querySelector('[data-slot="pagination-link"][aria-label="Next page"]');
  if (!next) throw new Error('next control not found');
  fireEvent.click(next as HTMLElement);
}

async function settleRows() {
  // Wait on CONTENT PRESENCE (not a specific key): the jsdom window starts at
  // a shifted range (measureElement re-ranges after first render), so the
  // exact window anchor is a harness artifact — subset/bound assertions below
  // carry the discrimination.
  await waitFor(
    () => {
      expect(queryRowTexts().length).toBeGreaterThan(0);
      expect(queryRowTexts().join('|')).toContain('user_');
    },
    { timeout: 5000 },
  );
}

async function flipAndSettle() {
  await act(async () => {
    clickNext();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await settleRows();
}

afterEach(cleanup);

describe('R.4 virtualized-pagination discrimination', () => {
  /** Mount, then warm the virtualizer observation with one flip cycle. */
  async function renderWarmed(onCommit?: () => void) {
    const view = renderVirtualPaginatedTable(onCommit);
    // jsdom: page 1 mounts header-only until the first commit lets the
    // virtualizer observe the container — the flip itself is the warm-up.
    await flipAndSettle();
    await act(async () => {
      const prev = document.querySelector(
        '[data-slot="pagination-link"][aria-label="Previous page"]',
      );
      expect(prev).toBeTruthy();
      fireEvent.click(prev as HTMLElement);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await settleRows();
    return view;
  }

  it('(a) renders page 1 inside the explicit window bound (red: full 20-row page)', async () => {
    const restore = installViewportStubs();
    try {
      await renderWarmed();
      const rowCount = queryRowTexts().length;
      expect(rowCount).toBeGreaterThan(0);
      // Red baseline: the full 20-row page slice renders (virtualThreshold
      // silently ignored under pagination). Green: the virtualizer window
      // (visible + overscan + jsdom measure slack) is strictly tighter.
      expect(rowCount).toBeLessThanOrEqual(WINDOW_BOUND);
      for (const key of queryRowKeys()) expect(PAGE1_KEYS.has(key)).toBe(true);
    } finally {
      restore();
    }
  }, 20000);

  it('(b)(e) windowed commits stay inside the current page key set (red line 3: after ⊆ before)', async () => {
    const restore = installViewportStubs();
    const everRendered = new Set<string>();
    const commitSampleSizes: number[] = [];
    try {
      renderVirtualPaginatedTable(() => {
        const keys = queryRowKeys();
        for (const key of keys) everRendered.add(key);
        if (keys.size > 0) commitSampleSizes.push(keys.size);
      });
      // jsdom warm-up disclosure: at mount the virtual branch renders
      // header-only (see header note) — pre-flip sampling records 0 keys
      // virtually / the full 20-key page slice on the red baseline.
      for (const key of queryRowKeys()) {
        expect(PAGE1_KEYS.has(key)).toBe(true);
        everRendered.add(key);
      }

      await flipAndSettle();
      const flippedKeys = queryRowKeys();
      expect(flippedKeys.size).toBeGreaterThan(0);
      for (const key of flippedKeys) expect(PAGE2_KEYS.has(key)).toBe(true);
      // window bound holds on the flipped page too (full 20-row slice is red)
      expect(flippedKeys.size).toBeLessThanOrEqual(WINDOW_BOUND);

      for (const key of queryRowKeys()) everRendered.add(key);
      // red line 3: after ⊆ before — union of ever-rendered keys stays inside
      // the page-1 ∪ page-2 key set (the non-virtual BEFORE set); no key from
      // rows 41..∞ and no cross-page key ever renders.
      for (const key of everRendered) {
        expect(PAGE1_KEYS.has(key) || PAGE2_KEYS.has(key)).toBe(true);
      }
      // render-count stub: windowed commits never render the full page slice
      // (non-virtual branch samples 20 keys per commit → red)
      expect(Math.max(...commitSampleSizes)).toBeLessThanOrEqual(WINDOW_BOUND);
    } finally {
      restore();
    }
  }, 20000);

  it('(c) a page flip resets the scroll container to the top of the new page', async () => {
    const restore = installViewportStubs();
    try {
      await renderWarmed();
      scrollContainer().scrollTop = 100;

      await flipAndSettle();

      expect(scrollContainer().scrollTop).toBe(0);
    } finally {
      restore();
    }
  }, 20000);

  it('(d) row selection survives a flip away and back (window-independent)', async () => {
    const restore = installViewportStubs();
    try {
      await renderWarmed();

      const checkbox = document.querySelector(
        'tbody [data-slot="table-row"] input[type="checkbox"]',
      ) as HTMLInputElement | null;
      expect(checkbox).toBeTruthy();
      fireEvent.click(checkbox as HTMLInputElement);

      await flipAndSettle();
      await act(async () => {
        const prev = document.querySelector(
          '[data-slot="pagination-link"][aria-label="Previous page"]',
        );
        expect(prev).toBeTruthy();
        fireEvent.click(prev as HTMLElement);
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      await settleRows();

      const after = document.querySelector(
        'tbody [data-slot="table-row"] input[type="checkbox"]',
      ) as HTMLInputElement | null;
      expect(after?.checked).toBe(true);
    } finally {
      restore();
    }
  }, 20000);
});
