import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * cron-editor L5 视觉复核（cron 轨道 C7, plan 542；roadmap 测试矩阵 L5 行落位）。
 *
 * Migrated from tests/e2e/cron-editor-visual.spec.ts (E3 Wave 12 misc/visual
 * family). All 4 old test() blocks ported 1:1 (assertion strength kept).
 * pass/fail 全部程序化：可见性、单行/对齐几何、水平不溢出（ai-bubble-visual
 * 先例）；截图仅人审佐证——flux 侧以 kernel ft.screenshot（诊断产物，S2
 * 管线）替代 Playwright page.screenshot 文件产物，不作为断言依据。
 *
 * Engine adaptations: evaluateAll → whole-page ft.evaluate probes
 * (TODO(migrate-debt): no locator.evaluateAll — tier/segment geometry reads
 * run as document-scoped evaluate strings); boundingBox comparisons kept on
 * the driver Locator; waitForTimeout none — stability waits.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; stage可见性
 * 前置断言升级为 stability-gated。
 *
 * E5 T4 Wave 5 semantic rewrite: adjudicated zero conversions — this spec's
 * visual faces are a permanent whitelist (visual geometry oracle, not
 * element-arrival gating), the stage arrival gates target kernel-gap wrapper
 * DOM (`scenario-stage-*`, `multi-scenario-lab` — no cid anchor), the preview
 * list gate feeds a subsequent boundingBox geometry read on the same locator,
 * and the alignment/overflow reads are whole-page in-page probes
 * (migrate-debt-registered).
 */

async function openLab(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/lab/cron-editor');
  await ft.expectWeb(ft.getByTestId('multi-scenario-lab')).toBeVisible({ timeoutMs: 30_000 });
}

async function assertNoHorizontalOverflow(ft: FtGlobal): Promise<void> {
  const overflow = await ft.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  if (overflow > 0) throw new Error(`horizontal overflow px should be <= 0, got ${overflow}`);
}

/** Diagnostic evidence only (never an assertion): kernel screenshot artifact. */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `cron-editor-visual:${label}` }).catch(() => undefined);
}

interface Box {
  top: number;
  width: number;
  height: number;
}

export default async function cronEditorVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: tier bar — five tiers visible, single row, no overflow ──
  await openLab(ft);
  {
    const stage = ft.getByTestId('scenario-stage-wizard-and-blocks');
    await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

    await ft.expectWeb(stage.locator('[data-testid="cron-editor-tiers"] [role="radio"]')).toHaveCount(5);
    const boxes = await ft.evaluate<Box[]>(`(() => {
      const els = Array.from(document.querySelectorAll('[data-testid="scenario-stage-wizard-and-blocks"] [data-testid="cron-editor-tiers"] [role="radio"]'));
      return els.map(function (el) {
        const r = el.getBoundingClientRect();
        return { top: r.top, width: r.width, height: r.height };
      });
    })()`);
    if (boxes.length !== 5) throw new Error(`expected 5 tier boxes, got ${boxes.length}`);
    for (const box of boxes) {
      if (!(box.width > 0)) throw new Error('tier button width should be > 0');
      if (!(box.height > 0)) throw new Error('tier button height should be > 0');
    }
    for (const box of boxes) {
      if (Math.abs(box.top - boxes[0].top) > 2) {
        throw new Error(`tier buttons must share one row (±2px): tops ${JSON.stringify(boxes.map((b) => b.top))}`);
      }
    }
    await assertNoHorizontalOverflow(ft);
    await shoot(ft, 'tier-bar');
    await expectNoPageErrors(ft, 'cron-editor-visual:tier-bar');
  }

  // ── Case 2: segment editor — seven inputs visible and aligned on custom tier ──
  await openLab(ft);
  {
    const stage = ft.getByTestId('scenario-stage-visual-segments');
    await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

    await stage.locator('[data-testid="cron-editor-tier-custom"]').click();
    await ft.expectWeb(stage.locator('[data-slot="segment-group"] input')).toHaveCount(7);
    const boxes = await ft.evaluate<Array<{ top: number; width: number }>>(`(() => {
      const els = Array.from(document.querySelectorAll('[data-testid="scenario-stage-visual-segments"] [data-slot="segment-group"] input'));
      return els.map(function (el) {
        const r = el.getBoundingClientRect();
        return { top: r.top, width: r.width };
      });
    })()`);
    if (boxes.length !== 7) throw new Error(`expected 7 segment inputs, got ${boxes.length}`);
    for (const box of boxes) {
      if (!(box.width > 0)) throw new Error('segment input width should be > 0');
    }
    for (const box of boxes) {
      if (Math.abs(box.top - boxes[0].top) > 2) {
        throw new Error(`segment inputs must be aligned (±2px): tops ${JSON.stringify(boxes.map((b) => b.top))}`);
      }
    }
    await assertNoHorizontalOverflow(ft);
    await shoot(ft, 'segment-editor');
    await expectNoPageErrors(ft, 'cron-editor-visual:segment-editor');
  }

  // ── Case 3: preview list — rendered rows inside stage bounds ──
  await openLab(ft);
  {
    const stage = ft.getByTestId('scenario-stage-visual-segments');
    await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

    const list = ft.getByTestId('cron-editor-preview');
    await ft.expectWeb(list).toBeVisible({ timeoutMs: 15_000 });
    const rowCount = await list.locator('li').count();
    if (!(rowCount > 0)) throw new Error('preview rows should be rendered (count > 0)');
    const listBox = await list.boundingBox();
    const stageBox = await stage.boundingBox();
    if (!listBox || !stageBox) throw new Error('bounding boxes must resolve for list and stage');
    if (listBox.x < stageBox.x - 1) throw new Error(`preview left ${listBox.x} inside stage left ${stageBox.x}`);
    if (listBox.x + listBox.width > stageBox.x + stageBox.width + 1) {
      throw new Error('preview right must stay inside stage bounds');
    }
    await assertNoHorizontalOverflow(ft);
    await shoot(ft, 'preview');
    await expectNoPageErrors(ft, 'cron-editor-visual:preview');
  }

  // ── Case 4: wizard + blocks layout — legends visible, blocks inside stage ──
  await openLab(ft);
  {
    const stage = ft.getByTestId('scenario-stage-wizard-and-blocks');
    await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

    for (const key of ['s', 'mi', 'h']) {
      await ft.expectWeb(ft.getByTestId(`cron-editor-wizard-${key}`)).toBeVisible();
    }
    const repeatLegend = stage.locator('[data-slot="repeat-block"] legend');
    const rangeLegend = stage.locator('[data-slot="range-block"] legend');
    await ft.expectWeb(repeatLegend).toBeVisible();
    await ft.expectWeb(rangeLegend).toBeVisible();
    const legendText = (await repeatLegend.text()).trim();
    if (!(legendText.length > 0)) throw new Error('repeat legend text must be non-empty');

    const repeatBox = await stage.locator('[data-slot="repeat-block"]').boundingBox();
    const stageBox = await stage.boundingBox();
    if (!repeatBox || !stageBox) throw new Error('bounding boxes must resolve for repeat block and stage');
    if (repeatBox.x < stageBox.x - 1) throw new Error('repeat block left must stay inside stage');
    if (repeatBox.x + repeatBox.width > stageBox.x + stageBox.width + 1) {
      throw new Error('repeat block right must stay inside stage');
    }

    await assertNoHorizontalOverflow(ft);
    await shoot(ft, 'wizard-blocks');
    await expectNoPageErrors(ft, 'cron-editor-visual:wizard-blocks');
  }

  return { cases: 4 };
}
