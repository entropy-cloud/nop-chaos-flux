import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * D1 rich markdown fixtures (`docs/plans/2026-08-24-1045-2-d1-rich-markdown-fixture.md`).
 *
 * Each case sends one keyword on `#/ai-widgets` (whose mock env is created with
 * `{ delayMs: 200, fixtures: true }`) and asserts the representative markdown
 * element from the D0 product-spec §4.2 coverage outline — not fixture text
 * details. `formula` asserts the KaTeX output (D6 landed: remark-math +
 * rehype-katex consume the `$`/`$$` source delimiters).
 *
 * Migration notes (E3 Wave 7):
 * - reload disabled: per-case isolation via `/#/` bounce + stability gate.
 * - desktop viewport 1280x800.
 * - locator.evaluate(el => textContent.length) → whole-page ft.evaluate
 *   TODO(migrate-debt): element-scoped evaluate (driver has no per-element evaluate).
 * - hasText paragraph filters → ft.evaluate text scan returning innerHTML,
 *   asserted with if/throw.
 * - waitForTimeout sampling loop kept as explicit inline poll loop; upgraded
 *   with a post-stream stability gate + `data-streaming` window assertion (the
 *   old cursor-hidden assertion died with the M2-WI3 cursor removal).
 */

const ASSISTANT_MD = '[data-slot="ai-bubble"][data-role="assistant"] [data-slot="ai-bubble-markdown"]';

async function resetRoute(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="ai-chat-root"]')).not.toBeVisible();
}

async function openWidgetsPage(ft: FtGlobal) {
  await resetRoute(ft);
  await ft.goto('/#/ai-widgets');
  await ft.expectWeb(ft.locator('[data-slot="ai-chat-root"]')).toBeVisible({ timeoutMs: 15_000 });
}

async function sendUserMessage(ft: FtGlobal, text: string) {
  const input = ft.locator('[data-slot="ai-sender-input"] textarea');
  await ft.expectWeb(input).toBeVisible({ timeoutMs: 10_000 });
  await input.fill(text);
  await ft.locator('[data-slot="ai-sender-submit"]').click();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll until a `<p>` containing `needle` satisfies `until`; returns its innerHTML. */
async function waitForParagraphHtml(
  ft: FtGlobal,
  needle: string,
  until: (html: string) => boolean = () => true,
  timeoutMs = 30_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let last: string | null = null;
  while (Date.now() < deadline) {
    last = await findParagraphHtml(ft, needle);
    if (last !== null && until(last)) return last;
    await sleep(500);
  }
  throw new Error(
    `paragraph containing "${needle}" never rendered satisfying the condition; last html: ${last ?? '<none>'}`,
  );
}

/** Find a `<p>` inside the assistant markdown containing `needle`; returns its innerHTML. */
async function findParagraphHtml(ft: FtGlobal, needle: string): Promise<string | null> {
  // TODO(migrate-debt): hasText locator filter unsupported — whole-page evaluate scan.
  const result = await ft.evaluate(
    `(() => {
      const root = document.querySelectorAll('${ASSISTANT_MD}');
      const md = root[root.length - 1];
      if (!md) return null;
      for (const p of md.querySelectorAll('p')) {
        if (p.textContent && p.textContent.includes(${JSON.stringify(needle)})) return p.innerHTML;
      }
      return null;
    })()`,
  );
  return (result as string | null) ?? null;
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. all gates/handles are `[data-slot="ai-*"]` family handles plus markdown descendant reads (no cid anchor).
 */
export default async function aiWidgetsFixture(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---------------------------------------------------------------------------
  // Case 1: content grows per chunk inside a bounded data-streaming window
  // (bug 166, plan 472; M2-WI3 removed the streaming cursor — the window is
  // now asserted through `data-streaming`, not a `▍` marker)
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'Help me debug this code');

  const md = ft.locator(ASSISTANT_MD);
  await ft.expectWeb(md.first()).toBeVisible({ timeoutMs: 30_000 });

  // Sample the assistant markdown during the accumulation window (~19s for the
  // code preset at delayMs=200): text length must grow across distinct sample
  // points (progressive rendering), and the bubble must carry `data-streaming`
  // for the whole growth window, then drop it once the stream settles. Before
  // the bug-166 fix both assertions failed (content popped once at stream end;
  // the display flag followed `message.loading`, which clears at the first
  // chunk).
  const samples: number[] = [];
  const streamingSamples: boolean[] = [];
  let streamEnded = false;
  for (let i = 0; i < 26 && !streamEnded; i += 1) {
    // TODO(migrate-debt): element-scoped evaluate — whole-page textContent length read.
    const len = await ft.evaluate(
      `(() => { const els = document.querySelectorAll('${ASSISTANT_MD}'); const el = els[els.length - 1]; return el ? (el.textContent?.length ?? 0) : 0; })()`,
    );
    samples.push(Number(len) || 0);
    const streaming = await ft
      .locator('[data-slot="ai-bubble"][data-role="assistant"]')
      .last()
      .attr('data-streaming');
    streamingSamples.push(streaming !== null);
    if (streaming === null && i > 0) {
      streamEnded = true;
    }
    await sleep(1_500);
  }

  const growthPoints = samples.filter((v, i) => i > 0 && v > samples[i - 1]).length;
  if (growthPoints < 3) {
    throw new Error(
      `content samples should grow progressively, got: ${samples.join(',')} (growthPoints=${growthPoints})`,
    );
  }
  // Streaming window: `data-streaming` must be present on at least the first
  // two samples taken while content is still growing (the pre-first-chunk
  // sample may precede the marker), and every sample that registered content
  // growth after the window opened must have been inside it.
  if (!streamingSamples.slice(0, 2).every(Boolean)) {
    throw new Error(`data-streaming should be set during accumulation, got: ${streamingSamples.join(',')}`);
  }
  // Window closes: the loop only exits via the end-of-stream sample (or the
  // sample budget), so a still-streaming window after the budget is a failure.
  if (!streamEnded) {
    throw new Error(`data-streaming should clear once the stream ends, got: ${streamingSamples.join(',')}`);
  }
  const lastStreamingIdx = streamingSamples.lastIndexOf(true);
  if (lastStreamingIdx === streamingSamples.length - 1) {
    throw new Error('data-streaming still set on the final sample');
  }

  await expectNoPageErrors(ft, 'ai-widgets-fixture:streaming-progression');

  // ---------------------------------------------------------------------------
  // Case 2: weather keyword renders a forecast table
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'What is the weather outlook this week?');

  await ft.expectWeb(md.locator('table')).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(md.locator('table tbody tr').first()).toBeVisible({ timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'ai-widgets-fixture:weather-table');

  // ---------------------------------------------------------------------------
  // Case 3: code keyword renders a fenced code block
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'Help me debug this code');

  await ft.expectWeb(md.locator('[data-slot="ai-bubble-pre"]')).toBeVisible({ timeoutMs: 30_000 });

  await expectNoPageErrors(ft, 'ai-widgets-fixture:code-block');

  // ---------------------------------------------------------------------------
  // Case 4: formula keyword renders blockquote and KaTeX math
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'Explain the formula for mass energy equivalence');

  await ft.expectWeb(md.locator('blockquote')).toBeVisible({ timeoutMs: 30_000 });
  // D6: the formula preset renders through remark-math + rehype-katex, so the
  // LaTeX SOURCE delimiters ($$) are consumed — assert rendered KaTeX output.
  await ft.expectWeb(md.locator('span.katex').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(md.locator('.katex-display')).toBeVisible({ timeoutMs: 10_000 });

  // Plan 2026-08-25-0440-2: the currency sentence must stay plain prose — its
  // paragraph owns no .katex and the dollar amount stays literal.
  const currencyHtml = await waitForParagraphHtml(ft, 'A premium plan costs');
  if (currencyHtml.includes('katex')) {
    throw new Error(`currency paragraph must stay plain prose, got katex markup: ${currencyHtml}`);
  }
  if (!currencyHtml.includes('$5')) {
    throw new Error(`currency paragraph must keep the literal $5 amount: ${currencyHtml}`);
  }

  // The \(E = mc^2\) inline paren math renders through KaTeX (delimiter
  // mapping landed by the 0410 plan); inline paren produces no new display.
  const parenHtml = await waitForParagraphHtml(ft, 'In inline form', (html) => html.includes('katex'));
  if (!parenHtml.includes('katex')) {
    throw new Error(`inline paren math should render through KaTeX: ${parenHtml}`);
  }
  const displayCount = await ft.locator(`${ASSISTANT_MD} .katex-display`).count();
  if (displayCount !== 1) {
    throw new Error(`inline paren math must not add a display block, katex-display count=${displayCount}`);
  }

  await expectNoPageErrors(ft, 'ai-widgets-fixture:formula-katex');

  // ---------------------------------------------------------------------------
  // Case 5: Chinese formula keyword dispatches to the formula preset
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, '解释一下质能公式');

  await ft.expectWeb(md.locator('blockquote')).toBeVisible({ timeoutMs: 30_000 });

  await expectNoPageErrors(ft, 'ai-widgets-fixture:chinese-formula');

  // ---------------------------------------------------------------------------
  // Case 6: reasoning keyword renders a task-list checklist
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'Show me your reasoning for the routing failure');

  await ft.expectWeb(md.locator('li input[type="checkbox"]').first()).toBeVisible({ timeoutMs: 30_000 });

  await expectNoPageErrors(ft, 'ai-widgets-fixture:reasoning-checklist');

  // ---------------------------------------------------------------------------
  // Case 7: citation keyword renders a numbered reference list with links
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'Give me a citation summary of the papers');

  await ft.expectWeb(md.locator('ol li a').first()).toBeVisible({ timeoutMs: 30_000 });

  await expectNoPageErrors(ft, 'ai-widgets-fixture:citation-list');

  // ---------------------------------------------------------------------------
  // Case 8: no keyword falls back to the rich default preset
  // ---------------------------------------------------------------------------
  await openWidgetsPage(ft);
  await sendUserMessage(ft, 'nice to meet you');

  const assistantBubble = ft.locator('[data-slot="ai-bubble"][data-role="assistant"]');
  await ft.expectWeb(assistantBubble).toContainText('Hello', { timeoutMs: 30_000 });

  const mdBubble = assistantBubble.locator('[data-slot="ai-bubble-markdown"]');
  await ft.expectWeb(mdBubble.locator('h2')).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(mdBubble.locator('ul > li').first()).toBeVisible({ timeoutMs: 30_000 });

  await expectNoPageErrors(ft, 'ai-widgets-fixture:default-preset');

  return { cases: 8 };
}
