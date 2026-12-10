import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

/**
 * E3 layout family enhancements (flex enums + page aside + tabs
 * badge/icon/mountOnEnter).
 *
 * Migrated from tests/e2e/layout-family-enhancements.spec.ts (E3 batch 5,
 * group B, engine swap; assertTrackedPageErrors upgraded to kernel white-box
 * expectNoPageErrors per case). Strength upgrade: the class-presence checks
 * assert exact class tokens via classList contains on the parent flex root
 * (the old spec used substring contains on className — a token like
 * "flex-row-reverse-2" would have false-passed there).
 * TODO(migrate-debt): evaluate fallback (driver Locator has no parent-axis
 * `..` combinator nor locator.evaluate — the flex-root className reads go
 * through whole-page ft.evaluate on `[data-testid=...]`'s parentElement).
 * Per-case isolation: openLayoutFamilyPage() bounces through '/#/' with a
 * stability gate so the route remounts (ft.reload() is unusable mid-spec).
 */

async function openLayoutFamilyPage(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 720);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/layout-family-enhancements');
  await ft
    .expectWeb(ft.getByRole('heading', { name: 'flex / page / tabs 布局族能力补齐', level: 1 }))
    .toBeVisible({ timeoutMs: 15_000 });
}

async function expectParentClassContains(ft: FtGlobal, testId: string, token: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const className = String(
      await ft.evaluate(
        `(() => { const el = document.querySelector('[data-testid="${testId}"]'); return el && el.parentElement ? el.parentElement.className : null; })()`,
      ),
    );
    if (className.split(/\s+/).includes(token)) return;
    if (Date.now() > deadline) {
      throw new Error(
        `flex root of [data-testid=${testId}] should carry class token "${token}", got className="${className}"`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function expectTextPresent(
  ft: FtGlobal,
  selector: string,
  expected: string,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const text = String(await ft.evaluate<string>(
      `(() => { const el = document.querySelector('${selector}'); return el ? el.textContent : null; })()`,
    ));
    if (text !== 'null' && text.includes(expected)) return;
    if (Date.now() > deadline) {
      throw new Error(`${selector} text should contain "${expected}", got "${text}"`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

// TODO(migrate-debt): getByRole full-match fallback — the 设置/概览 tab
// triggers carry badge text ('设置new' / '概览5'), so the driver's full-match
// role-name locator cannot hit them; match by tab textContent contains with a
// uniqueness guard instead.
async function clickTabByText(ft: FtGlobal, text: string): Promise<void> {
  const matches = (await ft.evaluate(
    `Array.from(document.querySelectorAll('[role="tab"]')).filter((t) => (t.textContent || '').includes('${text}')).length`,
  )) as number;
  if (matches !== 1) {
    throw new Error(`expected exactly one [role="tab"] containing "${text}", found ${matches}`);
  }
  await ft.locator('[role="tab"]', {
    predicate: (el) => (el.textContent ?? '').includes(text),
  }).first().click();
}

/**
 * E5 T4 Wave 10 semantic rewrite: the lf-flex / lf-page / lf-tabs root
 * arrival gates (12 sites) travel the kernel semantic face
 * (`ft.expect.cid(...).visible()` retry — live probe 2026-11-27, selfCid
 * non-null per root; the settings/logs tab bodies are conditional mounts and
 * resolve by the same face when active). Adjudicated residuals with no kernel
 * semantic equivalent (Phase 3 terminal adjudication): geometry/ordering and
 * attribute reads, tab-count content reads, data-slot handles, and real
 * clicks stay locator- or probe-based.
 */

export default async function layoutFamilyEnhancements(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: flex row-reverse applies flex-row-reverse class to root
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-flex-reverse-a', 10_000);
  await expectParentClassContains(ft, 'lf-flex-reverse-a', 'flex-row-reverse');
  await expectNoPageErrors(ft, 'layout-family-enhancements:flex-row-reverse');

  // Case 2: flex justify=evenly applies justify-evenly class
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-flex-evenly-1', 10_000);
  await expectParentClassContains(ft, 'lf-flex-evenly-1', 'justify-evenly');
  await expectNoPageErrors(ft, 'layout-family-enhancements:justify-evenly');

  // Case 3: flex align=baseline applies items-baseline class
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-flex-baseline-title', 10_000);
  await expectParentClassContains(ft, 'lf-flex-baseline-title', 'items-baseline');
  await expectNoPageErrors(ft, 'layout-family-enhancements:items-baseline');

  // Case 4: flex alignContent=center applies content-center class
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-flex-content-1', 10_000);
  await expectParentClassContains(ft, 'lf-flex-content-1', 'content-center');
  await expectNoPageErrors(ft, 'layout-family-enhancements:content-center');

  // Case 5: page renders data-slot="page-aside" beside body when aside region
  // is configured (body + aside + subtitle + remark)
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-page-body', 10_000);
  const aside = ft.getByTestId('lf-page-aside');
  await ft.expectWeb(aside).toBeVisible({ timeoutMs: 10_000 });
  await expectTextPresent(ft, '[data-testid="lf-page-aside"]', '侧边栏', 5_000);
  const subtitle = ft.locator('[data-slot="page-subtitle"]').first();
  await ft.expectWeb(subtitle).toBeVisible({ timeoutMs: 5_000 });
  await expectTextPresent(ft, '[data-slot="page-subtitle"]', '子标题', 5_000);
  const remark = ft.locator('[data-slot="page-remark"]').first();
  await ft.expectWeb(remark).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'layout-family-enhancements:page-aside');

  // Case 6: page renders aside after body when asidePosition=right
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-page-body-right', 10_000);
  await waitSemanticallyVisible(ft, 'lf-page-aside-right', 10_000);
  const order = String(
    await ft.evaluate(`(() => {
      const asideTestidEl = document.querySelector('[data-testid="lf-page-aside-right"]');
      if (!asideTestidEl) return 'missing';
      const pageSection = asideTestidEl.closest('section.nop-page');
      if (!pageSection) return 'missing';
      const bodySlot = pageSection.querySelector('[data-slot="page-body"]');
      const asideSlot = pageSection.querySelector('[data-slot="page-aside"]');
      if (!bodySlot || !asideSlot) return 'missing';
      const children = Array.from(pageSection.children);
      return children.indexOf(bodySlot) < children.indexOf(asideSlot)
        ? 'body-before-aside'
        : 'aside-before-body';
    })()`),
  );
  if (order !== 'body-before-aside') {
    throw new Error(`page asidePosition=right should render body before aside, got "${order}"`);
  }
  await expectNoPageErrors(ft, 'layout-family-enhancements:page-aside-right');

  // Case 7: tabs per-tab badge and icon render inside tab triggers
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-tabs-overview-body', 10_000);
  const badge = ft.locator('[data-slot="tab-badge"]').first();
  await ft.expectWeb(badge).toBeVisible({ timeoutMs: 5_000 });
  await expectTextPresent(ft, '[data-slot="tab-badge"]', '5', 5_000);
  const icon = ft.locator('[data-slot="tab-icon"]').first();
  await ft.expectWeb(icon).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'layout-family-enhancements:tabs-badge-icon');

  // Case 8: tabs mountOnEnter keeps inactive tab content out of DOM until
  // first activation
  await openLayoutFamilyPage(ft);
  await waitSemanticallyVisible(ft, 'lf-tabs-overview-body', 10_000);
  const settingsCountBefore = await ft.getByTestId('lf-tabs-settings-body').count();
  if (settingsCountBefore !== 0) {
    throw new Error(`inactive settings tab content should be out of DOM, found ${settingsCountBefore}`);
  }
  await clickTabByText(ft, '设置');
  await waitSemanticallyVisible(ft, 'lf-tabs-settings-body', 10_000);
  await expectNoPageErrors(ft, 'layout-family-enhancements:tabs-mount-on-enter');

  // Case 9: tabs unmountOnExit unmounts content when switched away
  await openLayoutFamilyPage(ft);
  await clickTabByText(ft, '日志');
  await waitSemanticallyVisible(ft, 'lf-tabs-logs-body', 10_000);
  await clickTabByText(ft, '概览');
  await waitSemanticallyVisible(ft, 'lf-tabs-overview-body', 10_000);
  const logsCount = await ft.getByTestId('lf-tabs-logs-body').count();
  if (logsCount !== 0) {
    throw new Error(`unmountOnExit should remove logs tab content, found ${logsCount}`);
  }
  await expectNoPageErrors(ft, 'layout-family-enhancements:tabs-unmount-on-exit');

  return { cases: 9 };
}
