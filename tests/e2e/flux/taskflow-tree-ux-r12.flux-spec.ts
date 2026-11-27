import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * ux-r12 TaskFlow Tree 编辑交互程序化断言。
 * tft1 插入节点带类型相关默认名（画布可见）；tft2 选择条在视口内且不遮标题；
 * tft6 graph 视图初始缩放可读。
 *
 * Migrated from tests/e2e/taskflow-tree-ux-r12.spec.ts (E3 batch 5, group B,
 * engine swap). Strength upgrades: the old waitForTimeout(2000/1200/800/1500)
 * sleeps are replaced by stability-gated ft.waitFor gates, and every case ends
 * with a kernel page-error check (the old spec had none): a noise-scoped
 * check that fails on ANY tracked error other than the registered benign
 * `tree-host-epoch-required` host-reject noise (docs/plans/556
 * "watch-only 登记", in-案 designer toast noise — deterministic on designer
 * load and every tree + click under both engines, never asserted by the old
 * spec).
 * TODO(migrate-debt): evaluate fallback (allTextContents / bounding-box reads
 * go through whole-page ft.evaluate; driver Locator has no allTextContents).
 * Per-case isolation: openTaskFlowTree() bounces through '/#/' with a
 * stability gate so the route remounts (ft.reload() is unusable mid-spec).
 */

const REGISTERED_BENIGN_ERROR_SUMMARY = 'error: Tree host input rejected: tree-host-epoch-required';

async function expectNoPageErrorsBeyondRegisteredNoise(ft: FtGlobal, marker: string): Promise<void> {
  const latest = (await ft.evaluate(
    'window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.getLatestErrors ? window.__NOP_DEBUGGER_API__.getLatestErrors() : []',
  )) as Array<{ summary?: string }>;
  const unexpected = latest.filter((e) => e.summary !== REGISTERED_BENIGN_ERROR_SUMMARY);
  if (unexpected.length > 0) {
    throw new Error(
      `page errors detected (${marker}): ${unexpected.length} tracked beyond registered benign noise; first: ${JSON.stringify(unexpected[0]).slice(0, 300)}`,
    );
  }
}

async function openTaskFlowTree(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/taskflow-designer');
  const treeTab = ft.getByRole('tab', { name: 'TaskFlow (Tree)' });
  await ft.expectWeb(treeTab).toBeVisible({ timeoutMs: 20_000 });
  await treeTab.click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

// TODO(migrate-debt): evaluate fallback (no driver allTextContents)
async function readNodeLabels(ft: FtGlobal): Promise<string[]> {
  return (await ft.evaluate(
    `Array.from(document.querySelectorAll('.react-flow__node')).map((el) => el.textContent ?? '')`,
  )) as string[];
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are designer tab/menu data-slot handles and `.react-flow__node` internals (no cid anchor).
 */
export default async function taskflowTreeUxR12(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: tft1-insert-label — newly inserted tree nodes render a
  // type-derived label (not a generic CC fallback)
  await openTaskFlowTree(ft);

  const before = await ft.locator('.react-flow__node').count();
  // 第一个 +（Entry 与 initSequence 之间）
  const plus = ft.locator('button[aria-label*="添加节点"], button[aria-label*="Add"]').first();
  await plus.click();
  // 选择条中点 Delay（菜单项 aria-label = 类型 label）
  const delayItem = ft.locator('[aria-label="Add node"] [aria-label="Delay"]');
  await ft.expectWeb(delayItem).toBeVisible({ timeoutMs: 10_000 });
  await delayItem.click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const after = await ft.locator('.react-flow__node').count();
  if (after !== before + 1) {
    throw new Error(`a node was inserted: before=${before} after=${after}`);
  }

  // 新节点有可见标签且非硬编码 CC
  const labels = await readNodeLabels(ft);
  const newLabels = labels.filter((t) => t.trim().length > 0 && !t.includes('initSequence'));
  if (!newLabels.some((t) => /delay/i.test(t))) {
    throw new Error(
      `inserted node should carry a delay-derived label; labels=${JSON.stringify(labels)}`,
    );
  }
  const joined = newLabels.join('|');
  if (joined.includes('CC')) {
    throw new Error(`no generic CC fallback label: got ${JSON.stringify(newLabels)}`);
  }

  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-tree-ux-r12:tft1-insert-label');

  // Case 2: tft2-menu-anchor — add-node menu opens below the + and stays
  // inside the viewport without covering the header band
  await openTaskFlowTree(ft);

  const plus2 = ft.locator('button[aria-label*="添加节点"], button[aria-label*="Add"]').first();
  const plusBox = await plus2.boundingBox();
  if (!plusBox) throw new Error('plus button has no bounding box');
  await plus2.click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const menu = ft.locator('[aria-label="Add node"]');
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 10_000 });
  const menuBox = await menu.boundingBox();
  if (!menuBox) throw new Error('add-node menu has no bounding box');
  // 弹层完整在视口内（不截断 Choose 项）
  if (menuBox.x < 0) throw new Error(`menu left edge inside viewport: x=${menuBox.x}`);
  if (menuBox.x + menuBox.width > 1441) {
    throw new Error(`menu right edge inside viewport: right=${menuBox.x + menuBox.width}`);
  }
  // 不遮页面标题（标题带 y < 64；弹层应从 + 下方展开）
  if (menuBox.y < 64) throw new Error(`menu opens below the header band: y=${menuBox.y}`);
  // 在 + 下方（side=bottom）
  if (menuBox.y < plusBox.y) throw new Error(`menu below the clicked +: menuY=${menuBox.y} plusY=${plusBox.y}`);

  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-tree-ux-r12:tft2-menu-anchor');

  // Case 3: tft6-fitview-zoom — graph view (default) initial zoom keeps node
  // labels readable (>= 0.6: no pre-layout-race shrink to ~0.5x)
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/taskflow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const zoom = Number(
    await ft.evaluate(`(() => {
      const viewport = document.querySelector('.react-flow__viewport');
      const transform = viewport && viewport.style ? viewport.style.transform : '';
      const match = transform.match(/scale\\(([\\d.]+)\\)/);
      return match ? Number.parseFloat(match[1]) : 1;
    })()`),
  );
  if (!(zoom >= 0.6)) {
    throw new Error(`graph initial zoom ${zoom} should keep labels readable (>= 0.6)`);
  }

  await expectNoPageErrorsBeyondRegisteredNoise(ft, 'taskflow-tree-ux-r12:tft6-fitview-zoom');

  return { cases: 3 };
}
