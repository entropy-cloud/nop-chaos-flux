import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * Control-column centering (SEL-C1 / SEQ-C1) on the standard CRUD demo:
 * - header select-all checkbox and body selection checkbox are horizontally
 *   centered inside their 40px control column;
 * - the index (序号) column header cell spans the same column as its centered
 *   body numbers.
 *
 * Geometry proof via locator bounding boxes (no DOM evaluate channel):
 * left/right gaps around the control must be equal within 1px.
 */
const CRUD = '[data-testid="user-crud"]';

function assertCentered(
  label: string,
  cell: { x: number; width: number },
  box: { x: number; width: number },
): void {
  const leftGap = box.x - cell.x;
  const rightGap = cell.x + cell.width - (box.x + box.width);
  if (Math.abs(leftGap - rightGap) > 1) {
    throw new Error(
      `${label}: not centered (left gap ${leftGap.toFixed(1)}px vs right gap ${rightGap.toFixed(1)}px)`,
    );
  }
}

export default async function controlColumnCentering(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/complex-pages/standard-crud');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('标准增删改查', {
    timeoutMs: 15_000,
  });
  await ft.expectWeb(ft.locator(CRUD)).toBeVisible({ timeoutMs: 15_000 });

  const headerCell = ft.locator(`${CRUD} thead [data-slot="table-select-column"]`);
  await ft.expectWeb(headerCell).toBeVisible({ timeoutMs: 10_000 });
  const headerCellBox = await headerCell.boundingBox();
  const headerCheckboxBox = await headerCell.locator('[role="checkbox"]').boundingBox();
  if (Math.round(headerCellBox.width) !== 40) {
    throw new Error(`header control column should stay 40px, got ${headerCellBox.width}px`);
  }
  assertCentered('header select-all', headerCellBox, headerCheckboxBox);

  const bodyCell = ft.locator(`${CRUD} tbody [data-slot="table-select-cell"]`).first();
  await ft.expectWeb(bodyCell).toBeVisible({ timeoutMs: 10_000 });
  const bodyCellBox = await bodyCell.boundingBox();
  const bodyCheckboxBox = await bodyCell.locator('[role="checkbox"]').boundingBox();
  assertCentered('body select cell', bodyCellBox, bodyCheckboxBox);

  // Column order on this page: selection, index (序号), id, ...
  const indexHeader = ft.locator(`${CRUD} thead th`).nth(1);
  await ft.expectWeb(indexHeader).toContainText('序号', { timeoutMs: 10_000 });
  const indexHeaderBox = await indexHeader.boundingBox();
  const indexBodyCell = ft.locator(`${CRUD} tbody [data-slot="table-index-cell"]`).first();
  const indexBodyBox = await indexBodyCell.boundingBox();
  if (Math.abs(indexHeaderBox.width - indexBodyBox.width) > 1) {
    throw new Error(
      `index header/body column widths differ (${indexHeaderBox.width}px vs ${indexBodyBox.width}px)`,
    );
  }

  return { cases: 3 };
}
