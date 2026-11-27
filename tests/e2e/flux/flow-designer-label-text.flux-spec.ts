import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Flow designer node and edge text rendering (6 cases).
 *
 * Migrated from tests/e2e/flow-designer-label-text.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - openFlowDesigner bootstrap → '/#/' bounce + stability gate; the old
 *   "Sign in" prelude was dead code (the playground has no auth gate).
 * - locator.evaluate(fn) probes → whole-page ft.evaluate string probes
 *   scoped by the node selector (TODO(migrate-debt): no driver
 *   locator.evaluate equivalent).
 * - raw expect() → if/throw guards with the same thresholds.
 * - waitForTimeout/networkidle settles → kernel stability gate.
 *
 * Strength upgrades (above the old spec):
 * - case 6 raw-expression scan asserts the exact node count (6) so an
 *   empty canvas could not pass vacuously (the old loop skipped silently
 *   when count was 0).
 * - case 4/5 assert edge-label presence before the content checks.
 * - per-case kernel expectNoPageErrors markers.
 *
 * E5 T4 Wave 4 semantic rewrite adjudication: zero converted sites in this
 * spec. This is a flow-designer canvas page (react-flow internals, assumed
 * no cid anchor — registered gap ③ / never-convert class): the open gates are
 * .react-flow / .react-flow__node visible/count checks, and every content
 * check is a whole-page in-page evaluate probe over node-card internals
 * (.nop-text font-semibold/line-clamp-2 classes, .fd-edge-label texts,
 * testid-or-data-id fallback querySelector) with content equality and
 * raw-expression scans — no kernel semantic equivalent for class-scoped
 * text extraction. Phase 3 terminal adjudication.
 */

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'flow-designer-label-text:open');
}

interface NodeTextReading {
  text: string;
  className: string;
}

interface TitleSubtitleReading {
  title: string | null;
  subtitle: string | null;
  error?: string;
}

/** Whole-page probe of a node card's title (font-semibold) and subtitle (line-clamp-2). */
const titleSubtitleProbe = (testId: string, dataId: string): string => `(function () {
  const node = document.querySelector('[data-testid="${testId}"]') || document.querySelector('.react-flow__node[data-id="${dataId}"]');
  if (!node) return { error: 'node not found', title: null, subtitle: null };
  const card = node.querySelector('.nop-designer-node');
  if (!card) return { error: 'nop-designer-node not found', title: null, subtitle: null };
  const texts = Array.from(card.querySelectorAll('.nop-text'));
  const titleEl = texts.find((t) => t.classList.contains('font-semibold'));
  const subtitleEl = texts.find((t) => t.classList.contains('line-clamp-2') && !t.classList.contains('px-2'));
  return {
    title: titleEl ? (titleEl.textContent ?? '').trim() : null,
    subtitle: subtitleEl ? (subtitleEl.textContent ?? '').trim() : null,
  };
})()`;


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates and text reads target `.react-flow`/`.react-flow__node` internals (no cid anchor).
 */
export default async function flowDesignerLabelText(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: start node exposes .nop-text elements (diagnostic kept as a
  // presence assertion over the start node) ──
  await openFlowDesigner(ft);
  const startNodeTexts = (await ft.evaluate<NodeTextReading[]>(`(function () {
    const startNode = document.querySelector('[data-testid="rf__node-start-1"]') || document.querySelector('.react-flow__node[data-id="start-1"]');
    if (!startNode) return [];
    return Array.from(startNode.querySelectorAll('.nop-text')).map(function (t) {
      return { text: (t.textContent ?? '').trim(), className: t.className };
    });
  })()`)) as NodeTextReading[];
  if (!(startNodeTexts.length > 0)) {
    throw new Error(`case1: start node must expose .nop-text elements, got ${JSON.stringify(startNodeTexts)}`);
  }

  await expectNoPageErrors(ft, 'flow-designer-label-text:start-nop-text');

  // ── Case 2: task node title/description expressions resolve ──
  await openFlowDesigner(ft);
  const taskNodeTexts = (await ft.evaluate<TitleSubtitleReading>(titleSubtitleProbe('rf__node-task-1', 'task-1'))) as TitleSubtitleReading;
  if (taskNodeTexts.error) throw new Error(`case2: ${taskNodeTexts.error}`);
  if (taskNodeTexts.title !== '发送欢迎邮件') {
    throw new Error(`case2: task title must resolve to 发送欢迎邮件, got ${JSON.stringify(taskNodeTexts)}`);
  }
  if (taskNodeTexts.subtitle !== '邮件通知') {
    throw new Error(`case2: task subtitle must resolve to 邮件通知, got ${JSON.stringify(taskNodeTexts)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-label-text:task-text');

  // ── Case 3: condition node expression resolves ──
  await openFlowDesigner(ft);
  const conditionTexts = (await ft.evaluate<TitleSubtitleReading>(titleSubtitleProbe('rf__node-condition-1', 'condition-1'))) as TitleSubtitleReading;
  if (conditionTexts.error) throw new Error(`case3: ${conditionTexts.error}`);
  if (conditionTexts.title !== '是否企业客户') {
    throw new Error(`case3: condition title must resolve to 是否企业客户, got ${JSON.stringify(conditionTexts)}`);
  }
  if (conditionTexts.subtitle !== "customerType === 'enterprise'") {
    throw new Error(`case3: condition subtitle must resolve to the expression, got ${JSON.stringify(conditionTexts)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-label-text:condition-text');

  // ── Case 4: edge label expression ${condition} resolves (触发/成功 present) ──
  await openFlowDesigner(ft);
  const edgeLabels = (await ft.evaluate<Array<{ text: string }>>(`(function () {
    return Array.from(document.querySelectorAll('.fd-edge-label')).map(function (label) {
      return { text: (label.textContent ?? '').trim() };
    });
  })()`)) as Array<{ text: string }>;
  if (!(edgeLabels.length > 0)) throw new Error('case4: edge labels must be present');
  const triggerLabel = edgeLabels.find((l) => l.text.includes('触发'));
  if (!triggerLabel) throw new Error(`case4: 触发 edge label missing, got ${JSON.stringify(edgeLabels)}`);
  const successLabel = edgeLabels.find((l) => l.text.includes('成功'));
  if (!successLabel) throw new Error(`case4: 成功 edge label missing, got ${JSON.stringify(edgeLabels)}`);
  await expectNoPageErrors(ft, 'flow-designer-label-text:edge-label-resolved');

  // ── Case 5: edge labels are not raw expressions ──
  await openFlowDesigner(ft);
  const rawEdgeLabels = (await ft.evaluate<string[]>(`(function () {
    return Array.from(document.querySelectorAll('.fd-edge-label')).map(function (label) {
      return (label.textContent ?? '').trim();
    });
  })()`)) as string[];
  if (!(rawEdgeLabels.length > 0)) throw new Error('case5: edge labels must be present');
  for (const text of rawEdgeLabels) {
    if (text.includes('${')) {
      throw new Error(`case5: edge label still contains a raw expression: "${text}"`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-label-text:edge-labels-not-raw');

  // ── Case 6: node texts are not raw expressions — whole-page scan, and the
  // scan must actually cover the 6 nodes (no vacuous pass) ──
  await openFlowDesigner(ft);
  const nodeScan = (await ft.evaluate<{ count: number; raws: string[] }>(`(function () {
    var nodes = Array.from(document.querySelectorAll('.react-flow__node'));
    return {
      count: nodes.length,
      raws: nodes.map(function (n) { return n.textContent ?? ''; }),
    };
  })()`)) as { count: number; raws: string[] };
  if (nodeScan.count !== 6) throw new Error(`case6: expected 6 nodes, got ${nodeScan.count}`);
  for (const raw of nodeScan.raws) {
    for (const token of ['${label}', '${trigger}', '${description}', '${expression}']) {
      if (raw.includes(token)) {
        throw new Error(`case6: node text still contains raw expression ${token}: "${raw.slice(0, 200)}"`);
      }
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-label-text:node-texts-not-raw');

  return { cases: 6 };
}
