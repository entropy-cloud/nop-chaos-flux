import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Diagnoses the flow-designer node title-subtitle gap by inspecting actual
 * DOM and computed styles in the right inspector panel.
 *
 * Migrated from tests/e2e/node-title-subtitle-gap.spec.ts (E3 Wave 8, engine
 * swap). The whole diagnostics body is already a page.evaluate — inlined as an
 * ft.evaluate JS string; raw expect() assertions became if/throw guards with
 * the same thresholds (gap >= 0, gap < 48). The sign-in handshake follows the
 * word-editor-template-expr pattern (isVisible polling + real CDP input).
 *
 * E5 T4 Wave 2 semantic rewrite: audited — this spec has NO `[data-testid]`-rooted
 * arrival gates to convert. The node-arrival face is `.react-flow__node` (flow
 * canvas internal DOM, no kernel cid anchor — registered Wave 1 gap ③
 * adjudication) with a toHaveCount(6) assertion that must never convert; the
 * `[data-testid="rf__node-task-1"]` locator is a real click interaction, not an
 * arrival gate. The entire diagnostics body is an in-page evaluate probe (registered
 * irreplaceable debt: computed-style + geometry introspection) and the sign-in
 * handshake stays as real CDP input by adjudication.
 */

interface GapDiag {
  error?: string;
  gap?: number;
  title?: { tag: string; display: string; lineHeight: string; rectHeight: number };
  subtitle?: { tag: string; display: string; marginTop: string };
  infoContainer?: { display: string; gap: string } | null;
}

const DIAGNOSTICS_JS = `
  (function () {
    var inspector = document.querySelector('[data-testid="right-panel-expanded"]');
    if (!inspector) return { error: 'inspector not found' };

    var elements = Array.prototype.slice.call(inspector.querySelectorAll('*'));
    function findByText(text) {
      for (var i = 0; i < elements.length; i++) {
        var t = elements[i];
        if ((t.textContent || '').trim() === text) return t;
      }
      return null;
    }
    var titleEl = findByText('发送欢迎邮件');
    var subtitleEl = findByText('邮件通知');

    if (!titleEl || !subtitleEl) return { error: 'title or subtitle element not found' };

    var titleCs = window.getComputedStyle(titleEl);
    var subtitleCs = window.getComputedStyle(subtitleEl);
    var titleRect = titleEl.getBoundingClientRect();
    var subtitleRect = subtitleEl.getBoundingClientRect();
    var infoContainer = titleEl.parentElement;
    var infoCs = infoContainer ? window.getComputedStyle(infoContainer) : null;

    return {
      title: {
        tag: titleEl.tagName.toLowerCase(),
        display: titleCs.display,
        lineHeight: titleCs.lineHeight,
        rectHeight: titleRect.height,
      },
      subtitle: {
        tag: subtitleEl.tagName.toLowerCase(),
        display: subtitleCs.display,
        marginTop: subtitleCs.marginTop,
      },
      gap: subtitleRect.top - titleRect.bottom,
      infoContainer: infoCs
        ? { display: infoCs.display, gap: infoCs.gap }
        : null,
    };
  })()
`;

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  // '/#/' (never '/' — a non-hash goto navigates the document and destroys the
  // runner's CDP evaluation context)
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const signInButton = ft.getByRole('button', { name: 'Sign in' });
  const signInVisible = async () => {
    try {
      return await signInButton.isVisible({ timeoutMs: 300 });
    } catch {
      return false;
    }
  };
  if (await signInVisible()) {
    await signInButton.click();
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('admin');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123456');
      await signInButton.click();
    }
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('nop');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123');
      await signInButton.click();
    }
  }

  await ft.expectWeb(signInButton).toHaveCount(0, { timeoutMs: 10_000 });

  // locator('button', { hasText }) composition gap → role selector with
  // partial accessible name (same parent+child text target)
  await ft.getByRole('button', { name: /Visual Workflow/ }).click();
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'node-title-subtitle-gap:designer-open');
}

export default async function nodeTitleSubtitleGap(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await openFlowDesigner(ft);

  await ft.locator('[data-testid="rf__node-task-1"]').first().click();

  const diag = (await ft.evaluate(DIAGNOSTICS_JS)) as GapDiag;
  console.log('=== TITLE-SUBTITLE GAP DIAGNOSTICS ===');
  console.log(JSON.stringify(diag, null, 2));

  if (diag.error) {
    throw new Error(`node-title-subtitle-gap: diagnostics reported error: ${diag.error}`);
  }
  const d = diag as Required<Pick<GapDiag, 'gap'>> & GapDiag;

  console.log(`Title tag: ${d.title!.tag}, display: ${d.title!.display}`);
  console.log(`Subtitle tag: ${d.subtitle!.tag}, display: ${d.subtitle!.display}`);
  console.log(`Gap (subtitle.rectTop - title.rectBottom): ${d.gap}px`);
  console.log(`Title lineHeight: ${d.title!.lineHeight}, height: ${d.title!.rectHeight}px`);
  console.log(`Subtitle marginTop: ${d.subtitle!.marginTop}`);
  console.log(`Info container display: ${d.infoContainer?.display}, gap: ${d.infoContainer?.gap}`);

  if (typeof d.gap !== 'number' || Number.isNaN(d.gap)) {
    throw new Error(`node-title-subtitle-gap: gap must be a number, got ${String(d.gap)}`);
  }
  if (d.gap < 0) {
    throw new Error(`node-title-subtitle-gap: gap must be >= 0, got ${d.gap}`);
  }
  if (d.gap >= 48) {
    throw new Error(`node-title-subtitle-gap: title-subtitle gap must be < 48px, got ${d.gap}px`);
  }

  await expectNoPageErrors(ft, 'node-title-subtitle-gap:diagnostics');

  return { cases: 1 };
}
