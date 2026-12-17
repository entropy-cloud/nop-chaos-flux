import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Table Performance Playground - scenario modes, host-mutation measurement,
 * cell-type record binding across pages, and row-local validation (Cases
 * 1-4). The diagnostics-mode locality sessions (table single-row + array
 * item + dialog edit + visible toggle + field edit) live in the sibling
 * performance-table-locality.flux-spec.ts (split 2026-12-07 for the
 * oversized-file hard gate).
 *
 * Migrated from tests/e2e/performance-table.spec.ts (E3 Wave 7, engine swap).
 * - expect.poll bodies became explicit inline ft.evaluate poll loops with the
 *   last actual value in the error message.
 * - getByText / toHaveCount(0) text assertions became whole-page innerText
 *   presence probes (TODO(migrate-debt): evaluate fallback - the driver has
 *   no text-matching locator primitive).
 * - page.evaluate session/debugger reads became ft.evaluate with the same
 *   JSON payloads.
 * - assertTrackedPageErrors became kernel-tracked expectNoPageErrors at each
 *   phase boundary (strength upgrade: kernel white-box capture is stricter
 *   than the Playwright pageerror listener).
 * - The serialized describe (one shared host/runtime) maps to the sequential
 *   in-spec case order.
 */
import {
  openPerformanceTable,
  pollFor,
  pollTextGone,
  pollTextVisible,
  waitForTableRows,
} from './performance-table-shared.js';

export default async function performanceTable(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1: switches scenario modes and updates host-mutation measurement output ----
  await openPerformanceTable(ft);

  await ft.getByRole('button', { name: 'Scope Read Stress' }).click();
  await pollTextVisible(ft, 'Scenario A: Broad aggregate watchers', 20_000);
  await pollTextVisible(ft, 'Scenario A2: Scope read / full snapshot stress', 20_000);

  await ft.getByRole('button', { name: 'Table Only' }).click();
  await pollTextGone(ft, 'Scenario A: Broad aggregate watchers', 20_000);
  await pollTextGone(ft, 'Scenario A2: Scope read / full snapshot stress', 20_000);

  await ft.getByRole('button', { name: 'Full Stress' }).click();
  await pollTextVisible(ft, 'Scenario B: Nested loop card list', 20_000);
  await pollTextVisible(ft, 'Primary: editor-offline', 20_000);
  await pollTextVisible(ft, 'Scenario C: Scope-owned selection and pagination', 20_000);
  await pollTextVisible(ft, 'Scenario D: Editable subset form', 20_000);
  await expectNoPageErrors(ft, 'performance-table:full-stress');

  await ft.getByRole('button', { name: 'Run 20 Host Mutations' }).click();
  await pollTextVisible(ft, 'Last Measurement', 90_000);
  await pollTextVisible(ft, 'Host row mutation benchmark: 20 updates', 90_000);
  {
    let commits = 0;
    await pollFor(async () => {
      commits = Number(
        await ft.evaluate(`(() => {
          const cards = Array.from(document.querySelectorAll('.text-lg.font-semibold'));
          const commitsCard = cards[3] ? cards[3].textContent.trim() : '0';
          return Number.parseInt(commitsCard, 10) || 0;
        })()`),
      );
      return commits > 0;
    }, 90_000, `commits card never went above 0 (last=${commits})`);
  }
  await pollTextVisible(ft, 'Scheduling + settle:', 90_000);
  await pollTextVisible(ft, 'Commit count:', 90_000);
  await pollTextVisible(ft, 'Total commit duration:', 90_000);
  await pollTextVisible(ft, 'Primary: editor-offline', 20_000);
  await expectNoPageErrors(ft, 'performance-table:host-mutations');

  // ---- Case 2: resets the measurement panel after a host benchmark run ----
  // The measurement panel persists on the shared page; reset it and verify the
  // panel output disappears (serial semantics preserved by running in order).
  await ft.getByRole('button', { name: 'Reset Metrics' }).click();
  await pollTextGone(ft, 'Last Measurement', 15_000);
  await expectNoPageErrors(ft, 'performance-table:reset-metrics');

  // ---- Case 3: renders all cell types with correct record-bound values on first and last pages ----
  await openPerformanceTable(ft);
  await waitForTableRows(ft);

  {
    const firstRowRaw = String(await ft.evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
      const dataRow = rows.find((row) => row.querySelectorAll('td').length >= 10);
      if (!dataRow) return 'null';
      const cells = dataRow.querySelectorAll('td');
      const selectBtn = cells[5] ? cells[5].querySelector('button[role="combobox"]') : null;
      const selectEl = cells[5] ? cells[5].querySelector('select') : null;
      const checkbox = cells[6] ? cells[6].querySelector('[data-slot="checkbox"]') : null;
      const sw = cells[7] ? cells[7].querySelector('[role="switch"]') : null;
      const textarea = cells[8] ? cells[8].querySelector('textarea') : null;
      return JSON.stringify({
        profile: cells[2] ? cells[2].textContent.trim() : null,
        badge: cells[3] ? cells[3].textContent.trim() : null,
        status: cells[4] ? cells[4].textContent.trim() : null,
        select: selectBtn ? selectBtn.textContent.trim() : (selectEl && selectEl.selectedOptions[0] ? selectEl.selectedOptions[0].textContent.trim() : null),
        checkboxChecked: checkbox ? checkbox.getAttribute('aria-checked') : null,
        switchChecked: sw ? sw.getAttribute('aria-checked') : null,
        notes: textarea ? textarea.value.trim() : null,
      });
    })()`));
    if (firstRowRaw === 'null') throw new Error('performance-table: no data row with >=10 cells found');
    const firstRow = JSON.parse(firstRowRaw) as {
      profile: string; badge: string; status: string; select: string;
      checkboxChecked: string; switchChecked: string; notes: string;
    };
    if (firstRow.profile !== '1. user_1 <user_1@perf.dev>') throw new Error(`firstRow.profile=${firstRow.profile}`);
    if (firstRow.badge !== 'editor') throw new Error(`firstRow.badge=${firstRow.badge}`);
    if (firstRow.status !== 'PAUSED / offline') throw new Error(`firstRow.status=${firstRow.status}`);
    if (!firstRow.select.toUpperCase().includes('EMEA')) throw new Error(`firstRow.select=${firstRow.select}`);
    if (firstRow.checkboxChecked !== 'true') throw new Error(`firstRow.checkboxChecked=${firstRow.checkboxChecked}`);
    if (firstRow.switchChecked !== 'false') throw new Error(`firstRow.switchChecked=${firstRow.switchChecked}`);
    if (!firstRow.notes.includes('Row 1 note')) throw new Error(`firstRow.notes=${firstRow.notes}`);
  }

  {
    // Pagination to the last page: jump if the "20" page button exists,
    // otherwise click the last pagination control repeatedly (old loop).
    const jumpVisible = await ft.evaluate(`(() => {
      const pager = document.querySelector('[data-slot="table-pagination"]');
      if (!pager) return false;
      return Array.from(pager.querySelectorAll('button, a')).some((el) => el.textContent.trim() === '20');
    })()`);
    if (jumpVisible) {
      await ft.evaluate(`(() => {
        const pager = document.querySelector('[data-slot="table-pagination"]');
        const btn = Array.from(pager.querySelectorAll('button, a')).find((el) => el.textContent.trim() === '20');
        btn.click();
      })()`);
    } else {
      for (let i = 0; i < 20; i++) {
        await ft.evaluate(`(() => {
          const pager = document.querySelector('[data-slot="table-pagination"]');
          const controls = pager.querySelectorAll('button, a');
          controls[controls.length - 1].click();
        })()`);
        await ft.expectWeb(ft.locator('table tbody tr')).toHaveCount(50);
        const has951 = await ft.evaluate(`(() => Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]')).some((row) => row.textContent.includes('951')))()`);
        if (has951) break;
      }
    }
  }
  {
    let has951 = false;
    await pollFor(async () => {
      has951 = Boolean(await ft.evaluate(`(() => Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]')).some((row) => row.textContent.includes('951')))()`));
      return has951;
    }, 30_000, 'last page (951 row) never appeared');
  }

  {
    const lastPageFirstRaw = String(await ft.evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
      for (const row of rows) {
        const cells = row.querySelectorAll('td');
        const profile = cells[2] ? cells[2].textContent.trim() : null;
        if (profile && profile.includes('951')) {
          const sw = cells[7] ? cells[7].querySelector('[role="switch"]') : null;
          return JSON.stringify({ profile, switchChecked: sw ? sw.getAttribute('aria-checked') : null });
        }
      }
      return 'null';
    })()`));
    if (lastPageFirstRaw === 'null') throw new Error('performance-table: no 951 row found on last page');
    const lastPageFirst = JSON.parse(lastPageFirstRaw) as { profile: string; switchChecked: string };
    if (!lastPageFirst.profile.includes('951')) throw new Error(`lastPageFirst.profile=${lastPageFirst.profile}`);
  }

  {
    const lastRowRaw = String(await ft.evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr[data-slot="table-row"]'));
      for (let i = rows.length - 1; i >= 0; i--) {
        const cells = rows[i].querySelectorAll('td');
        const profile = cells[2] ? cells[2].textContent.trim() : null;
        if (profile && profile.includes('1000')) {
          const sw = cells[7] ? cells[7].querySelector('[role="switch"]') : null;
          const cb = cells[6] ? cells[6].querySelector('[data-slot="checkbox"]') : null;
          return JSON.stringify({
            profile,
            switchChecked: sw ? sw.getAttribute('aria-checked') : null,
            checkboxChecked: cb ? cb.getAttribute('aria-checked') : null,
          });
        }
      }
      return 'null';
    })()`));
    if (lastRowRaw === 'null') throw new Error('performance-table: no 1000 row found on last page');
    const lastRow = JSON.parse(lastRowRaw) as { profile: string; switchChecked: string; checkboxChecked: string };
    if (!lastRow.profile.includes('1000')) throw new Error(`lastRow.profile=${lastRow.profile}`);
    if (lastRow.switchChecked !== 'true') throw new Error(`lastRow.switchChecked=${lastRow.switchChecked}`);
    if (lastRow.checkboxChecked !== 'false') throw new Error(`lastRow.checkboxChecked=${lastRow.checkboxChecked}`);
  }
  await expectNoPageErrors(ft, 'performance-table:cell-types');

  // ---- Case 4: keeps tag-list validation local to the edited row ----
  {
    const firstTagButton = ft.getByRole('button', { name: 'tag-1' }).first();
    await ft.expectWeb(firstTagButton).toBeVisible({ timeoutMs: 10_000 });
    await firstTagButton.click();
    await pollTextGone(ft, 'requires at least one tag', 5_000);
    await expectNoPageErrors(ft, 'performance-table:tag-validation');
  }
  await expectNoPageErrors(ft, 'performance-table');

  return { cases: 4 };
}
