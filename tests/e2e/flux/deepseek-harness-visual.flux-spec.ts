import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * DeepSeek Harness replica visual acceptance (M1-WI4).
 *
 * 12-region per-region screenshot review + programmatic assertions against
 * #/complex-pages/deepseek-harness-console. Screenshots go through the kernel
 * `ft.screenshot` diagnostic channel (tag into the run trace — no fs writes;
 * tests/e2e/artifacts/ only receives failure captures). Screenshots are
 * review evidence only, never pass/fail proof.
 *
 * Async-chain discipline (docs/lessons/32): schema action chains resolve
 * across microtasks — first action sync, rest later. Every post-click
 * assertion polls with a deadline; no immediate asserts after a trigger.
 *
 * Region order matters: static regions ①–⑨ run on the pristine page (⑨ is
 * the M2-WI2 rich-content message: table / latex / mermaid / inline-svg /
 * html embeds), then interactive regions ⑩–⑬ drive the page state machine
 * (send/stop/continue, approval, question, toast) in restore-safe sequence.
 */

const PAGE = '/#/complex-pages/deepseek-harness-console';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, region: string): Promise<void> {
  await ft.screenshot({ tag: `deepseek-harness-visual:${region}` }).catch(() => undefined);
}

async function openPage(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  // 30s (was 10s): on a loaded machine (parallel e2e churn, loadavg 15+) the
  // home page module graph cannot settle in 10s — same long-budget precedent
  // as the cal/mes/wms interaction specs.
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 30_000 });
  await ft.goto(PAGE);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 30_000 }).catch(() => undefined);
  await sleep(800);
}

async function visible(ft: FtGlobal, selector: string): Promise<boolean> {
  try {
    return await ft.locator(selector, { timeoutMs: 1_000 }).isVisible();
  } catch {
    return false;
  }
}

/** Poll until the selector becomes visible (async action chains). */
async function pollVisible(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await visible(ft, selector)) return;
    await sleep(200);
  }
  throw new Error(`element never became visible: ${selector}`);
}

/** Poll until the selector disappears / is hidden. */
async function pollHidden(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await visible(ft, selector))) return;
    await sleep(200);
  }
  throw new Error(`element never became hidden: ${selector}`);
}

/** Poll until the element's textContent contains the needle. */
async function waitForText(ft: FtGlobal, selector: string, needle: string, timeoutMs = 15_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let text = '';
  while (Date.now() < deadline) {
    text = String(
      await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`),
    );
    if (text.includes(needle)) return text;
    await sleep(200);
  }
  throw new Error(`${selector}: text "${needle}" never appeared (last: "${text.slice(0, 120)}")`);
}

async function textOf(ft: FtGlobal, selector: string): Promise<string> {
  return String(await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`));
}

/** Scroll a selector into view, then driver-click it (no auto-scroll in driver). */
async function clickScrolled(ft: FtGlobal, selector: string): Promise<void> {
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'center' })`,
  );
  await sleep(150);
  await ft.locator(selector).click();
}

/**
 * P2-1 fix (2026-12-14 AI 目检): the kernel screenshot channel captures the
 * viewport, and regions ③–⑧ live below the fold inside the inner scroll
 * container — without an explicit scroll every early-region PNG depicts the
 * first-screen EmptyHero. Scroll the region anchor into view before shooting
 * so the viewport capture depicts the named region. Programmatic assertions
 * are unaffected (they query the DOM, not the viewport).
 */
async function scrollRegionIntoView(ft: FtGlobal, selector: string, block = 'center'): Promise<void> {
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: ${JSON.stringify(block)} })`,
  );
  await sleep(150);
}

/**
 * Wait until the collapse body is revealed after opening it. Uses a DOM-level
 * click (not a coordinate click): the M3-WI3 de-carded trigger rows sit in the
 * scroll flow where a CDP coordinate click can land on an adjacent row while
 * the container auto-scrolls, leaving the collapse closed and the poll racing
 * a re-render. DOM click is geometry-independent; one retry covers the
 * re-render reset window.
 */
async function openCollapse(ft: FtGlobal, testid: string): Promise<void> {
  const trigger = `[data-testid="${testid}"] [data-slot="collapse-trigger"]`;
  const content = `[data-testid="${testid}"] [data-slot="collapse-content"]`;
  await ft.evaluate(`document.querySelector(${JSON.stringify(trigger)})?.click()`);
  try {
    await pollVisible(ft, content);
  } catch {
    await ft.evaluate(`document.querySelector(${JSON.stringify(trigger)})?.click()`);
    await pollVisible(ft, content);
  }
}

export default async function deepseekHarnessVisualSpec(ft: FtGlobal): Promise<{ cases: number }> {
  // ── ① three-column frame ──
  await openPage(ft);
  {
    await pollVisible(ft, '[data-testid="deepseek-harness-console-root"]');
    await pollVisible(ft, '[data-testid="dsh-conversations"]');
    await pollVisible(ft, '.dsh-main');
    await pollVisible(ft, '[data-testid="dsh-rightpanel"]');
    await waitForText(ft, '[data-testid="dsh-header"]', 'DeepSeek Harness');
    await waitForText(ft, '[data-testid="dsh-rightpanel"]', 'flux build');
    await shoot(ft, '01-frame-three-column');
    await expectNoPageErrors(ft, 'dsh-visual:01-frame');
  }

  // ── ② session list ──
  {
    const listText = await textOf(ft, '[data-testid="dsh-conversations"]');
    for (const title of ['重构消息流骨架', '排查工具行三态回归', '新会话']) {
      if (!listText.includes(title)) throw new Error(`session list missing "${title}": ${listText.slice(0, 120)}`);
    }
    const itemCount = Number(
      await ft.evaluate(`document.querySelectorAll('[data-testid="dsh-conversations"] [data-slot="conversation-item"], [data-testid="dsh-conversations"] li, [data-testid="dsh-conversations"] button').length`),
    );
    if (itemCount < 3) throw new Error(`session list: expected >=3 items, got ${itemCount}`);
    // session switch wiring: click second item → becomes active
    await ft
      .locator('[data-testid="dsh-conversations"] *', {
        predicate: (el) => (el.textContent ?? '').includes('排查工具行三态回归'),
      })
      .first()
      .click();
    await sleep(500);
    await shoot(ft, '02-session-list');
    await expectNoPageErrors(ft, 'dsh-visual:02-session-list');
  }

  // ── ③ message flow kinds (user / assistant / reasoning collapsed) ──
  {
    await pollVisible(ft, '[data-testid="dsh-msg-user-1"]');
    await pollVisible(ft, '[data-testid="dsh-msg-assistant-1"]');
    await pollVisible(ft, '[data-testid="dsh-msg-user-2"]');
    await pollVisible(ft, '[data-testid="dsh-msg-assistant-2"]');
    await waitForText(ft, '[data-testid="dsh-msg-user-1"]', '帮我梳理三栏 harness 骨架的实现顺序');
    await waitForText(ft, '[data-testid="dsh-msg-assistant-1"]', '左栏会话列表');
    // reasoning collapse starts closed
    if (await visible(ft, '[data-testid="dsh-reasoning"] [data-slot="collapse-content"]')) {
      throw new Error('reasoning collapse should start collapsed');
    }
    await scrollRegionIntoView(ft, '[data-testid="dsh-msg-user-1"]');
    await shoot(ft, '03-message-flow-kinds');
    await expectNoPageErrors(ft, 'dsh-visual:03-message-flow');
  }

  // ── ④ reasoning expanded + tool-row collapsed summaries ──
  {
    await openCollapse(ft, 'dsh-reasoning');
    await waitForText(ft, '[data-testid="dsh-reasoning-body"]', '工具行四态');
    // tool rows present with status attributes; preparing row gated disabled
    await pollVisible(ft, '[data-testid="dsh-tool-preparing"]');
    await pollVisible(ft, '[data-testid="dsh-tool-running"]');
    const preparingDisabled = await ft.evaluate(
      `document.querySelector('[data-testid="dsh-tool-preparing"][data-tool-status]')?.getAttribute('data-tool-status') ?? ''`,
    );
    if (preparingDisabled !== 'running') {
      throw new Error(`preparing tool row data-tool-status expected "running", got "${preparingDisabled}"`);
    }
    const preparingToggleDisabled = await ft.evaluate(
      `document.querySelector('[data-testid="dsh-tool-preparing"] [data-slot="ai-tool-call-toggle"]')?.disabled ?? true`,
    );
    if (preparingToggleDisabled !== true) throw new Error('preparing tool row toggle should be disabled');
    await scrollRegionIntoView(ft, '[data-testid="dsh-reasoning"]');
    await shoot(ft, '04-reasoning-expanded-tool-summaries');
    await expectNoPageErrors(ft, 'dsh-visual:04-reasoning');
  }

  // ── ⑤ six tool expansion bodies ──
  {
    // M3-WI1 (C-10): terminal IN/OUT bodies render INLINE below the flow line
    // (nested collapse removed) — no expansion click needed.
    await waitForText(ft, '[data-testid="dsh-terminal-ok-body"]', '42 modules transformed');
    // Pins the PAGE-SCHEMA badge (dsh-terminal-exit-ok), kept per plan line 19.
    // The RENDERER exit badge is failure-only since M3-WI1 (C-11) — this page
    // badge is the replica's own terminal meta row, not the renderer summary.
    const exitOk = await textOf(ft, '[data-testid="dsh-terminal-exit-ok"]');
    if (!exitOk.includes('exit 0')) throw new Error(`terminal-ok exit badge: "${exitOk}"`);

    await waitForText(ft, '[data-testid="dsh-terminal-error-body"]', 'deploy.mjs');
    const exitErr = await textOf(ft, '[data-testid="dsh-terminal-exit-error"]');
    if (!exitErr.includes('exit 127')) throw new Error(`terminal-error exit badge: "${exitErr}"`);

    await openCollapse(ft, 'dsh-tool-diff');
    await pollVisible(ft, '[data-testid="dsh-tool-diff-view"]');
    await waitForText(ft, '[data-testid="dsh-tool-diff-view"]', 'deepseek-replica.css');

    await openCollapse(ft, 'dsh-tool-read');
    await waitForText(ft, '[data-testid="dsh-tool-read-body"]', 'ExitCodeBadge');

    await openCollapse(ft, 'dsh-tool-search');
    await waitForText(ft, '[data-testid="dsh-tool-search-body"]', '3 matches');

    await openCollapse(ft, 'dsh-tool-web');
    await waitForText(ft, '[data-testid="dsh-tool-web-body"]', 'Flux renderers');

    await openCollapse(ft, 'dsh-tool-code');
    await waitForText(ft, '[data-testid="dsh-tool-code-view"]', 'resolveSubmitMode');

    await scrollRegionIntoView(ft, '[data-testid="dsh-tool-terminal-ok-panel"]');
    await shoot(ft, '05-tool-expansion-bodies');
    await expectNoPageErrors(ft, 'dsh-visual:05-tool-bodies');
  }

  // ── ⑥ message-kind row family ──
  {
    await pollVisible(ft, '[data-testid="dsh-msg-steering"]');
    await waitForText(ft, '[data-testid="dsh-msg-steering"]', '顺手把终端行加上退出码徽标');
    await pollVisible(ft, '[data-testid="dsh-row-retry"]');
    await pollVisible(ft, '[data-testid="dsh-row-turn-error"]');
    await waitForText(ft, '[data-testid="dsh-row-turn-error"]', 'TurnError');
    await pollVisible(ft, '[data-testid="dsh-row-max-tokens"]');
    await waitForText(ft, '[data-testid="dsh-row-max-tokens"]', 'MaxTokens');
    await pollVisible(ft, '[data-testid="dsh-row-context"]');
    await pollVisible(ft, '[data-testid="dsh-row-command"]');
    await waitForText(ft, '[data-testid="dsh-row-command"]', '/compact');
    const commandStatus = await textOf(ft, '[data-testid="dsh-command-status"]');
    if (!commandStatus.includes('已完成')) throw new Error(`command status: "${commandStatus}"`);
    // echo rows only exist after send/stop interactions — absent on pristine page
    const echoCount = Number(
      await ft.evaluate(`document.querySelectorAll('[data-testid="dsh-echo-user"], [data-testid="dsh-echo-stopped"]').length`),
    );
    if (echoCount !== 0) throw new Error(`echo rows should be absent initially, got ${echoCount}`);
    await scrollRegionIntoView(ft, '[data-testid="dsh-msg-steering"]');
    await shoot(ft, '06-message-kind-rows');
    await expectNoPageErrors(ft, 'dsh-visual:06-row-family');
  }

  // ── ⑦ turn folding + usage pills ──
  {
    await pollVisible(ft, '[data-testid="dsh-turn-1-process"]');
    await openCollapse(ft, 'dsh-turn-1-process');
    await waitForText(ft, '[data-testid="dsh-turn-1-body"]', '三栏骨架与静态消息类型');
    // nested multiple collapse: open each closed item trigger (terminal + diff)
    const toolsScope = '[data-testid="dsh-turn-1-tools"]';
    const toolTriggerCount = Number(
      await ft.evaluate(`document.querySelectorAll('${toolsScope} [data-slot="collapse-trigger"]').length`),
    );
    if (toolTriggerCount !== 2) throw new Error(`turn-1 tools: expected 2 triggers, got ${toolTriggerCount}`);
    // click each closed trigger one at a time — same-tick batched clicks race
    // the collapse's stale expanded-set closure (item 1 reverts)
    const toolTriggers = await ft.evaluate(
      `Array.from(document.querySelectorAll('${toolsScope} [data-slot="collapse-trigger"]')).map((b, i) => b.getAttribute('aria-expanded') === 'false' ? i : -1).filter((i) => i >= 0).join(',')`,
    );
    for (const index of toolTriggers.split(',').filter((s) => s !== '')) {
      await ft.evaluate(
        `(() => { const b = document.querySelectorAll('${toolsScope} [data-slot="collapse-trigger"]')[${index}]; if (b && b.getAttribute('aria-expanded') === 'false') b.click(); return true; })()`,
      );
      await sleep(400);
    }
    await pollVisible(ft, `${toolsScope} [data-testid="dsh-turn-1-terminal-body"]`);
    await pollVisible(ft, `${toolsScope} [data-testid="dsh-turn-1-diff-view"]`);
    await waitForText(ft, '[data-testid="dsh-turn-1-terminal-body"]', 'flux build');
    await pollVisible(ft, '[data-testid="dsh-turn-1-diff-view"]');
    // M3-WI1 (C-13): usage is a single ghost pill "consumed N"; duration
    // moved into the turn bar title; model name is popup-only (absent).
    const usage = await textOf(ft, '[data-testid="dsh-turn-1-usage"]');
    if (!usage.includes('consumed 4.3k tokens')) throw new Error(`usage pill missing "consumed 4.3k tokens": "${usage}"`);
    if (usage.includes('12.8s') || usage.includes('deepseek-v4-pro')) {
      throw new Error(`usage pill must not carry duration/model: "${usage}"`);
    }
    const turnTitle = await textOf(ft, '[data-testid="dsh-turn-1-process"]');
    if (!turnTitle.includes('12.8s')) throw new Error(`turn bar missing duration: "${turnTitle}"`);
    // block:'start' — the turn fold is tall and the container clamps at
    // max-scroll; centering it landed the exact same framing as region 08's
    // composer shot (byte-identical PNGs). Top-align gives 07 its own framing.
    await scrollRegionIntoView(ft, '[data-testid="dsh-turn-1-process"]', 'start');
    await shoot(ft, '07-turn-folding-usage');
    await expectNoPageErrors(ft, 'dsh-visual:07-turn-folding');
  }

  // ── ⑧ composer idle controls ──
  {
    await pollVisible(ft, '[data-testid="dsh-composer-area"]');
    await pollVisible(ft, '[data-testid="dsh-model-select"]');
    await pollVisible(ft, '[data-testid="dsh-plan-toggle"]');
    await pollVisible(ft, '[data-testid="dsh-plan-toggle-tip"]');
    await pollVisible(ft, '[data-testid="dsh-context-meter"]');
    // M3-WI2 (A-2): slash-command chips are NON-resident — idle shows no
    // menu; the "+" trigger opens the 3-item menu (and closes it again).
    if (await visible(ft, '[data-testid="dsh-command-menu"]')) {
      throw new Error('command menu must be non-resident (visible while idle)');
    }
    await clickScrolled(ft, '[data-testid="dsh-btn-plus"]');
    await pollVisible(ft, '[data-testid="dsh-command-menu"]');
    const menuText = await textOf(ft, '[data-testid="dsh-command-menu"]');
    for (const label of ['/compact 压缩上下文', '/plan 进入计划模式', '/fork 创建子会话']) {
      if (!menuText.includes(label)) throw new Error(`command menu missing "${label}": "${menuText.slice(0, 80)}"`);
    }
    await clickScrolled(ft, '[data-testid="dsh-btn-plus"]');
    await pollHidden(ft, '[data-testid="dsh-command-menu"]');
    await pollVisible(ft, '[data-testid="dsh-attachments"]');
    await pollVisible(ft, '[data-testid="dsh-attachments"] [data-slot="ai-attachments-pick"]');
    await pollVisible(ft, '[data-testid="dsh-composer"] [data-slot="ai-sender-input"] textarea');
    // idle: no steer / continue buttons
    if (await visible(ft, '[data-testid="dsh-btn-steer"]')) throw new Error('steer button must be hidden when idle');
    if (await visible(ft, '[data-testid="dsh-btn-continue"]')) throw new Error('continue button must be hidden when idle');
    // The composer sits below the flow container and is already in view after
    // 07's max-scroll framing — centering it moves 0px and produced a
    // byte-identical PNG. Frame the conversation tail instead (flow scrolled
    // to its bottom): composer idle controls stay in frame with a framing
    // distinct from 01's first-screen overview (M3 flex-shrink fix made the
    // welcome hero and composer co-visible on the first screen).
    await ft.evaluate(
      `(() => { const f = document.querySelector('.dsh-flow'); if (f) f.scrollTop = f.scrollHeight; return true; })()`,
    );
    await scrollRegionIntoView(ft, '[data-testid="dsh-composer-area"]');
    await shoot(ft, '08-composer-idle');
    await expectNoPageErrors(ft, 'dsh-visual:08-composer-idle');
  }

  // ── ⑨ rich-content message (M2-WI2: table / latex / mermaid / svg / html) ──
  {
    await pollVisible(ft, '[data-testid="dsh-msg-user-3"]');
    const rich = '[data-testid="dsh-msg-assistant-3"]';
    await pollVisible(ft, rich);
    await waitForText(ft, rich, '富内容渲染对照');
    // GFM table: header + 5 body rows
    const tableRows = Number(await ft.evaluate(`document.querySelectorAll('${rich} table tr').length`));
    if (tableRows !== 6) throw new Error(`rich table rows: expected 6, got ${tableRows}`);
    // LaTeX: inline + block formulas
    const katexCount = Number(await ft.evaluate(`document.querySelectorAll('${rich} .katex').length`));
    const katexDisplay = Number(await ft.evaluate(`document.querySelectorAll('${rich} .katex-display').length`));
    if (katexCount < 2 || katexDisplay < 1) {
      throw new Error(`katex render: inline=${katexCount} display=${katexDisplay}`);
    }
    // mermaid renders through the lazy chunk — poll until the svg lands
    const mermaidDeadline = Date.now() + 30_000;
    let mermaidSvg = 0;
    while (Date.now() < mermaidDeadline) {
      mermaidSvg = Number(
        await ft.evaluate(`document.querySelectorAll('${rich} [data-slot="ai-bubble-mermaid"] svg').length`),
      );
      if (mermaidSvg >= 1) break;
      await sleep(300);
    }
    if (mermaidSvg < 1) throw new Error('mermaid diagram svg never rendered');
    const inlineSvg = await ft.evaluate(`!!document.querySelector('${rich} svg.dsh-inline-svg')`);
    if (inlineSvg !== true) throw new Error('inline svg missing');
    const callout = await ft.evaluate(`!!document.querySelector('${rich} .dsh-html-callout')`);
    if (callout !== true) throw new Error('html callout missing');
    const calloutBorder = String(
      await ft.evaluate(`getComputedStyle(document.querySelector('${rich} .dsh-html-callout')).borderTopWidth`),
    );
    if (calloutBorder !== '1px') throw new Error(`callout border expected 1px, got "${calloutBorder}"`);
    // two diagnostic framings: table+latex head, mermaid+svg+html tail
    await scrollRegionIntoView(ft, rich, 'start');
    await shoot(ft, '09-rich-content-table-latex');
    await scrollRegionIntoView(ft, `${rich} [data-slot="ai-bubble-mermaid"]`, 'center');
    await shoot(ft, '10-rich-content-mermaid-svg-html');
    await expectNoPageErrors(ft, 'dsh-visual:09-rich-content');
  }

  // ── ⑩ composer running (Stop) + recoverable (Continue) ──
  {
    await ft.locator('[data-testid="dsh-composer"] [data-slot="ai-sender-input"] textarea').fill('跑一次构建');
    await clickScrolled(ft, '[data-testid="dsh-composer"] [data-slot="ai-sender-submit"]');
    // async action chain: runState flips across microtasks → poll
    await pollVisible(ft, '[data-testid="dsh-btn-steer"]');
    await pollVisible(ft, '[data-testid="dsh-composer"] [data-slot="ai-sender-cancel"]');
    await shoot(ft, '10a-composer-running-stop');

    await clickScrolled(ft, '[data-testid="dsh-composer"] [data-slot="ai-sender-cancel"]');
    await pollVisible(ft, '[data-testid="dsh-btn-continue"]');
    await pollHidden(ft, '[data-testid="dsh-btn-steer"]');
    // echo rows: stopped marker + interrupted chip from onCancel chain
    const stoppedCount = Number(
      await ft.evaluate(`document.querySelectorAll('[data-testid="dsh-echo-stopped"]').length`),
    );
    if (stoppedCount < 1) throw new Error(`stopped echo row missing after Stop (${stoppedCount})`);
    const interruptedCount = Number(
      await ft.evaluate(`document.querySelectorAll('[data-testid="dsh-echo-interrupted"]').length`),
    );
    if (interruptedCount < 1) throw new Error(`interrupted echo row missing after Stop (${interruptedCount})`);
    await shoot(ft, '10b-composer-recoverable-continue');

    await clickScrolled(ft, '[data-testid="dsh-btn-continue"]');
    await waitForText(ft, '[data-testid="dsh-toast-container"]', '已恢复可发送');
    await pollHidden(ft, '[data-testid="dsh-btn-continue"]');
    await expectNoPageErrors(ft, 'dsh-visual:10-running-recoverable');
  }

  // ── ⑪ approval takeover ──
  {
    await clickScrolled(ft, '[data-testid="dsh-trigger-approval"]');
    await pollVisible(ft, '[data-testid="dsh-takeover-approval"]');
    await pollHidden(ft, '[data-testid="dsh-composer-area"]');
    // M3-WI2 (A-P3): keyboard hint is gone from the takeover header; the
    // hint row now reads 审批接管 · 请求 #N. A-5: warning strip is present.
    await waitForText(ft, '[data-testid="dsh-takeover-approval-hint"]', '审批接管');
    await pollVisible(ft, '[data-testid="dsh-approval-strip"]');
    await pollVisible(ft, '[data-testid="dsh-hitl-approval-card"]');
    await pollVisible(ft, '[data-testid="dsh-remember-choice"]');
    const approveCount = Number(
      await ft.evaluate(`document.querySelectorAll('[data-testid="dsh-hitl-approval-card"] [data-slot="ai-tool-call-approve"]').length`),
    );
    const rejectCount = Number(
      await ft.evaluate(`document.querySelectorAll('[data-testid="dsh-hitl-approval-card"] [data-slot="ai-tool-call-reject"]').length`),
    );
    if (approveCount !== 1 || rejectCount !== 1) {
      throw new Error(`approval footer buttons: approve=${approveCount} reject=${rejectCount}`);
    }
    await shoot(ft, '11-approval-takeover');

    await clickScrolled(ft, '[data-testid="dsh-hitl-approval-card"] [data-slot="ai-tool-call-approve"]');
    // async chain → answered phase with aria-busy, then 2s countdown restores composer
    await pollVisible(ft, '[data-testid="dsh-takeover-answered"]');
    const busy = await ft.evaluate(
      `document.querySelector('[data-testid="dsh-answered-busy"] [aria-busy]')?.getAttribute('aria-busy') ?? ''`,
    );
    if (busy !== 'true') throw new Error(`answered busy flag: "${busy}"`);
    await pollVisible(ft, '[data-testid="dsh-composer-area"]', 10_000);
    await pollHidden(ft, '[data-testid="dsh-takeover-approval"]');
    await expectNoPageErrors(ft, 'dsh-visual:11-approval');
  }

  // ── ⑫ question takeover ──
  {
    await clickScrolled(ft, '[data-testid="dsh-trigger-question"]');
    await pollVisible(ft, '[data-testid="dsh-takeover-question"]');
    await pollHidden(ft, '[data-testid="dsh-composer-area"]');
    await waitForText(ft, '[data-testid="dsh-question-text"]', '数据库迁移');
    await pollVisible(ft, '[data-testid="dsh-question-options"]');
    // reply disabled until an option is picked
    const disabledBefore = await ft.evaluate(
      `document.querySelector('[data-testid="dsh-btn-question-reply"]')?.disabled ?? true`,
    );
    if (disabledBefore !== true) throw new Error('question reply should start disabled');
    await shoot(ft, '12-question-takeover');

    await ft.evaluate(
      `document.querySelector('[data-testid="dsh-question-options"]')?.scrollIntoView({ block: 'center' })`,
    );
    await sleep(150);
    await ft
      .locator('[data-testid="dsh-question-options"] label[data-slot="radio-group-item"]', {
        predicate: (el) => (el.textContent ?? '').includes('今晚 22:00'),
      })
      .click();
    const disabledDeadline = Date.now() + 10_000;
    let enabled = false;
    while (Date.now() < disabledDeadline) {
      enabled = await ft.evaluate(
        `document.querySelector('[data-testid="dsh-btn-question-reply"]')?.disabled === false`,
      );
      if (enabled) break;
      await sleep(200);
    }
    if (!enabled) throw new Error('question reply never enabled after picking an option');
    await clickScrolled(ft, '[data-testid="dsh-btn-question-reply"]');
    await pollVisible(ft, '[data-testid="dsh-takeover-answered"]');
    await pollVisible(ft, '[data-testid="dsh-composer-area"]', 10_000);
    await pollHidden(ft, '[data-testid="dsh-takeover-question"]');
    await expectNoPageErrors(ft, 'dsh-visual:12-question');
  }

  // ── ⑬ toast error surface ──
  {
    await clickScrolled(ft, '[data-testid="dsh-trigger-toast"]');
    await waitForText(ft, '[data-testid="dsh-toast-container"]', 'promptError');
    await waitForText(ft, '[data-testid="dsh-toast-container"]', 'mock ECONNRESET');
    await shoot(ft, '13-toast-error');
    await expectNoPageErrors(ft, 'dsh-visual:13-toast');
  }

  return { cases: 13 };
}
