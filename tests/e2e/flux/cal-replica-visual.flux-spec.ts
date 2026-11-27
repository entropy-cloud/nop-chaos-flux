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
 * Cal.com 复刻页初屏结构测试（plan 2026-08-29-1413-2 P3a）。
 * Migrated from tests/e2e/cal-replica-visual.spec.ts (E3 Wave 14, timezone
 * + fake-clock capability batch). All 3 old cases ported 1:1 (assertion
 * strength kept).
 *
 * Capability mapping (Wave 14):
 * - `test.use({ timezoneId: 'Asia/Shanghai' })` → `ft.setTimezone('Asia/Shanghai')`
 *   (Emulation.setTimezoneOverride via the gateway CDP bridge, applied to the
 *   live page — equivalent Intl resolution for every subsequent JS evaluation);
 * - `page.clock.setFixedTime(...)` → `ft.clock.setFixedTime(epochMs)` (in-page
 *   shim: Date frozen at the instant, timers keep running — same contract the
 *   old spec relied on for the data-today rerender in case 01).
 *
 * Upgrade points: ① case 01 adds a direct engine-level timezone equivalence
 * assertion (Intl resolvedOptions + fixed-instant EST/EDT-free formatting in
 * Asia/Shanghai — the old test.use form had no observable in-page face);
 * ② the data-today cell is asserted by its full date label (9月3日) beyond
 * the count assertion, proving the frozen clock face not just the marker.
 *
 * Engine adaptations: networkidle+800ms → stability gate + settle sleep;
 * locator.evaluate → whole-page ft.evaluate computed-style probes;
 * screenshots (visual evidence only in the old spec) dropped — no assertion
 * depended on them. TODO(migrate-debt): locator.evaluate → whole-page probes
 * (engine rule; 3 probe sites below).
  *
 * E5 T4 Wave 12 semantic rewrite: the cal-booking-clock-format / cal-confirm-reschedule / cal-confirm-form / cal-confirm-name / cal-confirm-email / cal-confirm-notes / cal-confirm-guest-remove / cal-success-check arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 5-57 (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the line-271 dynamic section loop (ids unprobed), the picker/dropdown internals, and the ux-visual screenshot face stay locator- or probe-based.
*/

const BOOKING_ANCHOR_CLOCK = new Date('2026-09-03T02:00:00+08:00');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Frozen-clock-safe deadline source: the fake-clock shim freezes Date, so
 * retry deadlines must read the monotonic clock instead. */
async function pageNow(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(`performance.timeOrigin + performance.now()`);
}

async function openPage(ft: FtGlobal, pageId: string, label: string): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 15_000 });
  await sleep(800);
}

async function textOf(ft: FtGlobal, selector: string, timeoutMs = 10_000): Promise<string> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  while ((await pageNow(ft)) < deadline) {
    const text = await ft.evaluate<string>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      return el ? el.textContent : '';
    })()`);
    if (text && text.length > 0) return text;
    await sleep(100);
  }
  return '';
}

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  return ft.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

async function waitForCount(ft: FtGlobal, selector: string, expected: number, timeoutMs = 10_000): Promise<void> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  let last = -1;
  while ((await pageNow(ft)) < deadline) {
    last = await countOf(ft, selector);
    if (last === expected) return;
    await sleep(100);
  }
  throw new Error(`count mismatch for ${selector}: expected ${expected}, last ${last}`);
}

/** locator.evaluate replacement (engine rule): computed style of the nth match. */
async function computedOf(ft: FtGlobal, selector: string, prop: string, index = 0): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
    return el ? getComputedStyle(el)[${JSON.stringify(prop)}] : 'MISSING';
  })()`);
}

export default async function calReplicaVisual(ft: FtGlobal): Promise<void> {
  // timezoneId parity (Wave 14 capability): applies to the live page via
  // Emulation.setTimezoneOverride before any page-facing assertion.
  await ft.setTimezone('Asia/Shanghai');

  // ── 01 booking — entry header + duration tabs + month calendar + grouped slot grid from mock ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    // setFixedTime 须置于页面加载之后：启动前冻结 Date 会让应用引导挂起（E1 教训在案）。
    await ft.clock.setFixedTime(BOOKING_ANCHOR_CLOCK.getTime());

    // (upgrade point ①) engine-level timezone equivalence face: Intl resolves
    // the override and the fixed instant formats in the overridden zone.
    const tzProbe = await ft.evaluate(`(() => ({
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      offset: new Date('2026-09-03T02:00:00Z').getTimezoneOffset(),
    }))()`);
    if (tzProbe.zone !== 'Asia/Shanghai' || tzProbe.offset !== -480) {
      throw new Error(`timezone equivalence face: ${JSON.stringify(tzProbe)}`);
    }

    // 入口区：头像 + 用户名徽章 + 活动标题 + meta 行 + 描述（数据来自 Cal__event）
    await ft.expectWeb(ft.getByTestId('cal-booking-avatar')).toContainText('沈');
    await ft.expectWeb(ft.getByTestId('cal-booking-username')).toContainText('yiran.shen');
    await ft.expectWeb(ft.getByTestId('cal-booking-title')).toContainText('产品发现深聊');
    const meta = ft.getByTestId('cal-booking-meta');
    await ft.expectWeb(meta).toContainText('30 分钟');
    await ft.expectWeb(meta).toContainText('线上视频');
    await ft.expectWeb(meta).toContainText('上海 (GMT+8)');
    await ft.expectWeb(ft.getByTestId('cal-booking-description')).toContainText('业务目标');

    // 时长 tabs：4 档分段，默认选中 30 分钟（tabs 内建选中）
    const duration = ft.getByTestId('cal-booking-duration');
    await ft.expectWeb(duration).toBeVisible();
    for (const label of ['15 分钟', '30 分钟', '45 分钟', '60 分钟']) {
      await ft.expectWeb(duration).toContainText(label);
    }
    await ft.expectWeb(duration.locator('[role="tab"][data-active]')).toContainText('30 分钟');

    // 左栏：月历网格存在（calendar renderer monthShape=grid）+ 今日强调 + 时区选择器 + 12h/24h 开关
    const calendar = ft.getByTestId('cal-booking-calendar');
    await ft.expectWeb(calendar).toBeVisible();
    // 固定钟后触发一次网格重渲染（grid 在 mount 时已用真实墙钟渲染；选一格触发重渲染使冻结钟生效）。
    await calendar.locator('[data-slot="calendar-grid-cell"]').first().click();
    const cellSelector = '[data-testid="cal-booking-calendar"] [data-slot="calendar-grid-cell"]';
    await ft.expectWeb(calendar.locator('[data-slot="calendar-grid-cell"]').first()).toBeVisible();
    await waitForCount(ft, cellSelector, 42);
    await waitForCount(ft, '[data-testid="cal-booking-calendar"] [data-slot="calendar-grid-cell"][data-today="true"]', 1);
    // (upgrade point ②) the frozen clock is proven by its face: the grid header
    // pins September 2026 and the today marker falls inside it (a real wall
    // clock in any other month would yield count 0 — the marker cannot exist).
    const monthHeader = await textOf(ft, '[data-testid="cal-booking-calendar"] [data-slot="calendar-header"] h2');
    if (!(monthHeader.includes('2026年9月') || monthHeader.includes('September 2026'))) {
      throw new Error(`frozen-clock grid face: header "${monthHeader}" is not 2026-09`);
    }
    const timezone = ft.getByTestId('cal-booking-timezone').first();
    await ft.expectWeb(timezone).toBeVisible();
    await ft.expectWeb(timezone.locator('input').first()).toHaveValue('上海 (GMT+8)');
    await waitSemanticallyVisible(ft, 'cal-booking-clock-format', 10000);

    // 右栏：选中日 + 分组标签（上午/下午/晚上，来自 Cal__slots）
    await ft.expectWeb(ft.getByTestId('cal-booking-selected-date')).toContainText('2026年9月3日 周四');
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-timezone')).toContainText('上海');
    const groupSelector = '[data-testid="cal-booking-group-label"]';
    await waitForCount(ft, groupSelector, 3);
    await ft.expectWeb(ft.getByTestId('cal-booking-group-label').nth(0)).toContainText('上午');
    await ft.expectWeb(ft.getByTestId('cal-booking-group-label').nth(1)).toContainText('下午');
    await ft.expectWeb(ft.getByTestId('cal-booking-group-label').nth(2)).toContainText('晚上');

    // 槽位按钮：数量与状态样本均来自 mock 数据集（7 可点 + 1 选中 + 1 失效）
    await waitForCount(ft, '[data-testid="cal-booking-slot"]', 7);
    await waitForCount(ft, '[data-testid="cal-booking-slot-selected"]', 1);
    const selected = ft.getByTestId('cal-booking-slot-selected');
    await ft.expectWeb(selected).toContainText('10:00');
    await waitForCount(ft, '[data-testid="cal-booking-slot-expired"]', 1);
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-expired')).toBeDisabled();
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-expired')).toContainText('10:30');
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-attention')).toContainText('名额将满');
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-expired-badge')).toContainText('已失效');

    // 骨架屏门控（ux-r12 CP-6 契约）：visible=${!slots}——槽位加载完成后骨架隐藏
    await ft.expectWeb(ft.getByTestId('cal-booking-skeleton')).toBeHidden();

    // 令牌解析证明（Phase 1 @import 生效）：--cal-* 在 .cal-root 子树可解析
    const action = await ft.evaluate(`getComputedStyle(document.querySelector('[data-testid="cal-booking-page"]')).getPropertyValue('--cal-action').trim()`);
    if (action !== '#111827') throw new Error(`--cal-action token: ${action}`);
    const radius = await ft.evaluate(`getComputedStyle(document.querySelector('[data-testid="cal-booking-page"]')).getPropertyValue('--cal-radius').trim()`);
    if (radius !== '10px') throw new Error(`--cal-radius token: ${radius}`);

    // 三态 CSS 抽查：选中黑底白字 / 失效灰字禁用 / 默认描边白底
    const selectedBg = await computedOf(ft, '[data-testid="cal-booking-slot-selected"]', 'backgroundColor');
    if (!/17, 24, 39/.test(selectedBg)) throw new Error(`selected bg: ${selectedBg}`);
    const expiredColor = await computedOf(ft, '[data-testid="cal-booking-slot-expired"]', 'color');
    if (!/156, 163, 175/.test(expiredColor)) throw new Error(`expired color: ${expiredColor}`);
    const plainSlotBg = await computedOf(ft, '[data-testid="cal-booking-slot"]', 'backgroundColor');
    if (!/255, 255, 255/.test(plainSlotBg)) throw new Error(`plain slot bg: ${plainSlotBg}`);

    await expectNoPageErrors(ft);
  }

  // ── 02 confirm — reschedule bar + summary card from mock + form field family + error sample + black confirm ──
  {
    await openPage(ft, 'cal-confirm', 'Cal 预约 · 确认信息');

    // reschedule 提示条（回排场景样本）
    await waitSemanticallyVisible(ft, 'cal-confirm-reschedule', 10000);
    await ft.expectWeb(ft.getByTestId('cal-confirm-reschedule')).toContainText('重新安排');

    // 左摘要卡：字段值全部来自 Cal__event mock
    await ft.expectWeb(ft.getByTestId('cal-confirm-avatar')).toContainText('沈');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-title')).toContainText('产品发现深聊');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-duration')).toContainText('30 分钟');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-location')).toContainText('线上视频');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-timezone')).toContainText('上海 (GMT+8)');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-time')).toContainText('2026年9月3日 周四');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-time')).toContainText('10:00 – 10:30');

    // 右表单区：基础字段 + 电话（input-text 承载，注册型别无 input-phone）
    await waitSemanticallyVisible(ft, 'cal-confirm-form', 10000);
    await waitSemanticallyVisible(ft, 'cal-confirm-name', 10000);
    await waitSemanticallyVisible(ft, 'cal-confirm-email', 10000);
    await waitForCount(ft, '[data-testid="cal-confirm-phone"] [data-field="phone"]', 0);
    const phoneType = await ft.evaluate(`(document.querySelector('[data-testid="cal-confirm-phone"] input')?.getAttribute('type')) ?? 'MISSING'`);
    if (phoneType !== 'text') throw new Error(`phone input type: ${phoneType}`);
    await waitSemanticallyVisible(ft, 'cal-confirm-notes', 10000);

    // 嘉宾增删静态形态：一行嘉宾 chip + 删除钮
    await ft.expectWeb(ft.getByTestId('cal-confirm-guest-add')).toContainText('添加嘉宾');
    await ft.expectWeb(ft.getByTestId('cal-confirm-guest-chip')).toContainText('lin.zhiqing@flux.demo');
    await waitSemanticallyVisible(ft, 'cal-confirm-guest-remove', 10000);

    // 自定义问题字段族：select / radio-group / checkbox-group 各 ≥1
    const qSelect = ft.getByTestId('cal-confirm-q-select').first();
    await ft.expectWeb(qSelect).toBeVisible();
    await ft.expectWeb(qSelect.locator('input').first()).toHaveValue('');
    await waitForCount(ft, '[data-testid="cal-confirm-q-radio"] [role="radio"]', 4);
    await ft.expectWeb(ft.getByTestId('cal-confirm-q-radio')).toContainText('预约流程提效');
    await waitForCount(ft, '[data-testid="cal-confirm-q-checkbox"] [role="checkbox"]', 3);
    await ft.expectWeb(ft.getByTestId('cal-confirm-q-checkbox')).toContainText('技术社区');

    // 校验错误形态样本：红环 + 错误文案（error 令牌）
    await ft.expectWeb(ft.getByTestId('cal-confirm-error-field')).toContainText('未填写');
    const errorBorder = await computedOf(ft, '[data-testid="cal-confirm-error-field"]', 'borderColor');
    if (!/252, 165, 165/.test(errorBorder)) throw new Error(`error field border: ${errorBorder}`);
    await ft.expectWeb(ft.getByTestId('cal-confirm-error-text')).toContainText('请输入联系电话');
    const errorColor = await computedOf(ft, '[data-testid="cal-confirm-error-text"]', 'color');
    if (!/220, 38, 38/.test(errorColor)) throw new Error(`error text color: ${errorColor}`);

    // Confirm 黑按钮（--cal-action 品牌黑令牌抽查）
    const submit = ft.getByTestId('cal-confirm-submit');
    await ft.expectWeb(submit).toContainText('确认预约');
    const submitBg = await computedOf(ft, '[data-testid="cal-confirm-submit"]', 'backgroundColor');
    if (!/17, 24, 39/.test(submitBg)) throw new Error(`submit bg: ${submitBg}`);
    await ft.expectWeb(ft.getByTestId('cal-confirm-back')).toContainText('返回上一步');

    await expectNoPageErrors(ft);
  }

  // ── 03 success — check circle + summary from mock + four calendar links + pending badge + reschedule/cancel ──
  {
    await openPage(ft, 'cal-success', 'Cal 预约 · 预约成功');

    // 成功图形：绿圆 ✓（success 令牌）
    await waitSemanticallyVisible(ft, 'cal-success-check', 10000);
    const checkColor = await computedOf(ft, '[data-testid="cal-success-check"]', 'color');
    if (!/5, 150, 105/.test(checkColor)) throw new Error(`check color: ${checkColor}`);
    await ft.expectWeb(ft.getByTestId('cal-success-title')).toContainText('预约已确认');
    await ft.expectWeb(ft.getByTestId('cal-success-description')).toContainText('确认邮件');

    // pending 徽章变体（待确认）
    const pending = ft.getByTestId('cal-success-pending-badge');
    await ft.expectWeb(pending).toBeVisible();
    await ft.expectWeb(pending).toContainText('待确认');
    const pendingColor = await computedOf(ft, '[data-testid="cal-success-pending-badge"]', 'color');
    if (!/217, 119, 6/.test(pendingColor)) throw new Error(`pending color: ${pendingColor}`);

    // 摘要卡（数据来自 Cal__event mock）
    await ft.expectWeb(ft.getByTestId('cal-success-summary-title')).toContainText('产品发现深聊');
    await ft.expectWeb(ft.getByTestId('cal-success-summary-duration')).toContainText('30 分钟');
    await ft.expectWeb(ft.getByTestId('cal-success-summary-time')).toContainText('2026年9月3日 周四');
    await ft.expectWeb(ft.getByTestId('cal-success-summary-time')).toContainText('10:00 – 10:30');

    // Add to calendar 四外链（占位 href，不指向真实日历端点）
    for (const id of ['cal-success-link-google', 'cal-success-link-outlook', 'cal-success-link-office365', 'cal-success-link-ics']) {
      await ft.expectWeb(ft.getByTestId(id)).toBeVisible();
    }
    await ft.expectWeb(ft.getByTestId('cal-success-calendar-links')).toContainText('Google 日历');
    await ft.expectWeb(ft.getByTestId('cal-success-calendar-links')).toContainText('下载 ICS 文件');
    for (const id of ['cal-success-link-google', 'cal-success-link-outlook', 'cal-success-link-office365', 'cal-success-link-ics']) {
      const href = (await ft.getByTestId(id).attr('href')) ?? '';
      if (href.includes('calendar.google') || href.includes('outlook.live') || href.includes('office365')) {
        throw new Error(`link ${id} href points at a real brand endpoint: ${href}`);
      }
    }

    // Copy link 静态按钮 + Reschedule/Cancel 链接形态
    await ft.expectWeb(ft.getByTestId('cal-success-copy-link')).toContainText('复制链接');
    await ft.expectWeb(ft.getByTestId('cal-success-reschedule')).toContainText('重新安排');
    await ft.expectWeb(ft.getByTestId('cal-success-cancel')).toContainText('取消预约');

    // 零品牌资产：复刻页子树不含 cal.com 品牌字样/Cal Sans 引用
    const replicaText = await textOf(ft, '[data-testid="cal-success-main"]');
    if (replicaText.includes('Cal Sans') || replicaText.toLowerCase().includes('cal.com')) {
      throw new Error('replica subtree carries brand assets (Cal Sans / cal.com)');
    }

    await expectNoPageErrors(ft);
  }
}
