import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

afterEach(() => cleanup());

/**
 * DeepSeek Harness replica tool windows + full message-kind rows (M1-WI2,
 * plan deepseek-harness-replica-m1-wi2-tool-windows-plan).
 *
 * - Tool-row four states: preparing (P2-5 disabled gate — toggle disabled,
 *   cannot expand), running, success, failed (native ai-tool-call
 *   `data-tool-status`).
 * - Six expansion bodies: terminal (+ExitCodeBadge), diff (diff-view),
 *   read (line numbers), search (matches), web (excerpt), code
 *   (markdown code-highlight).
 * - Message-kind rows: inherited-history divider, model-retry, turn-error,
 *   max-tokens, steering pending bubble, context disclosure (instructions /
 *   notice), command card.
 * - Turn folding: completed turn-1 folded into a process disclosure,
 *   re-revealable; turn usage pills static.
 */
describe('deepseek-harness tool rows and message kinds (M1-WI2)', () => {
  const { env } = createShowcaseEnv();

  function renderPage() {
    return render(<SchemaPage pageId="deepseek-harness-console" env={env} />);
  }

  function expandCollapse(root: HTMLElement, itemTitle: RegExp) {
    const item = Array.from(root.querySelectorAll('[data-slot="collapse-item"]')).find((el) =>
      itemTitle.test(el.textContent ?? ''),
    );
    expect(item, `collapse item matching ${itemTitle} should exist`).toBeTruthy();
    fireEvent.click(item!.querySelector('[data-slot="collapse-trigger"]') as Element);
  }

  // ── Phase 1: four tool-row states ──

  it('maps the preparing state to the disabled gate: toggle disabled and non-expandable', () => {
    renderPage();

    const row = screen.getByTestId('dsh-tool-preparing');
    // the testid node IS the ai-tool-call root (data-slot + data-tool-status)
    expect(row.getAttribute('data-slot')).toBe('ai-tool-call');
    const toggle = row.querySelector('[data-slot="ai-tool-call-toggle"]') as HTMLButtonElement;
    expect(toggle).toBeTruthy();
    expect(toggle.disabled).toBe(true);
    // click must not reveal the args region (non-expandable)
    fireEvent.click(toggle);
    expect(row.querySelector('[data-slot="ai-tool-call-args"]')).toBeFalsy();
  });

  it('exposes native statuses running / success / failed via data-tool-status', () => {
    renderPage();

    expect(screen.getByTestId('dsh-tool-running').getAttribute('data-tool-status')).toBe('running');
    expect(
      screen.getByTestId('dsh-tool-terminal-ok-call').getAttribute('data-tool-status'),
    ).toBe('success');
    expect(
      screen.getByTestId('dsh-tool-terminal-error-call').getAttribute('data-tool-status'),
    ).toBe('failed');
  });

  it('renders the terminal ok body inline (C-10) with the page-schema exit-0 badge', () => {
    renderPage();

    // M3-WI1: the terminal IN/OUT body renders inline below the flow line —
    // no nested collapse, no expansion needed.
    const body = screen.getByTestId('dsh-terminal-ok-body');
    expect(body.textContent).toMatch(/pnpm build && pnpm typecheck/);
    // Page-schema badge (dsh-terminal-exit-ok) is deliberately kept per plan
    // line 19; the RENDERER exit badge is failure-only since M3-WI1 (C-11).
    expect(screen.getByTestId('dsh-terminal-exit-ok').textContent).toMatch(/exit 0/);
  });

  it('shows the failed terminal body inline with a non-zero exit code badge', () => {
    renderPage();

    expect(screen.getByTestId('dsh-terminal-error-body').textContent).toMatch(/cannot find module/);
    expect(screen.getByTestId('dsh-terminal-exit-error').textContent).toMatch(/exit 127/);
  });

  it('renders the diff expansion body via the diff-view renderer with per-file meta', () => {
    renderPage();

    expect(screen.queryByTestId('dsh-tool-diff-view')).toBeFalsy();
    expandCollapse(screen.getByTestId('dsh-tool-diff'), /deepseek-replica\.css \+2 −1/);
    const view = screen.getByTestId('dsh-tool-diff-view');
    expect(view.textContent).toMatch(/dsh-repl-hairline/);
    expect(view.textContent).toMatch(/page-data-deepseek\.ts/);
  });

  it('renders the file-read body with line numbers', () => {
    renderPage();

    expandCollapse(screen.getByTestId('dsh-tool-read'), /read_file · page-data-deepseek\.ts L1–L5/);
    const body = screen.getByTestId('dsh-tool-read-body');
    expect(body.textContent).toMatch(/^\s*1\s+import/m);
    expect(body.textContent).toMatch(/ExitCodeBadge/);
  });

  it('renders the search body with match count and located lines', () => {
    renderPage();

    expandCollapse(screen.getByTestId('dsh-tool-search'), /grep · --dsh-repl-brand-blue/);
    const body = screen.getByTestId('dsh-tool-search-body');
    expect(body.textContent).toMatch(/3 matches in 2 files/);
    expect(body.textContent).toMatch(/--dsh-repl-status-green/);
  });

  it('renders the web body with URL status and excerpt', () => {
    renderPage();

    expandCollapse(screen.getByTestId('dsh-tool-web'), /fetch · https:\/\/example\.com/);
    const body = screen.getByTestId('dsh-tool-web-body');
    expect(body.textContent).toMatch(/200 · 12ms/);
    expect(body.textContent).toMatch(/Flux renderers are declarative/);
  });

  it('renders the code body via the markdown code-highlight path', () => {
    renderPage();

    expect(screen.queryByTestId('dsh-tool-code-view')).toBeFalsy();
    expandCollapse(screen.getByTestId('dsh-tool-code'), /code · typescript · resolveSubmitMode/);
    const view = screen.getByTestId('dsh-tool-code-view');
    expect(view.textContent).toMatch(/resolveSubmitMode/);
    // markdown code block produced a highlighted <code> region
    expect(view.querySelector('pre code, code')).toBeTruthy();
  });

  // ── Phase 2: message-kind rows ──

  it('renders the inherited-history divider row', () => {
    renderPage();

    expect(screen.getByTestId('dsh-row-history').textContent).toMatch(/从父会话 dsh-parent-42 继承 12 条历史/);
  });

  it('expands the model-retry countdown row', () => {
    renderPage();

    expandCollapse(screen.getByTestId('dsh-row-retry'), /模型重试 · 3s 后自动重试/);
    expect(screen.getByTestId('dsh-row-retry-body').textContent).toMatch(/429 限流/);
  });

  it('renders turn-error and max-tokens state rows with dot + code chip', () => {
    renderPage();

    const turnError = screen.getByTestId('dsh-row-turn-error');
    expect(turnError.querySelector('.dsh-state-dot-error')).toBeTruthy();
    expect(turnError.textContent).toMatch(/TurnError/);
    expect(turnError.textContent).toMatch(/ECONNRESET/);

    const maxTokens = screen.getByTestId('dsh-row-max-tokens');
    expect(maxTokens.querySelector('.dsh-state-dot-warning')).toBeTruthy();
    expect(maxTokens.textContent).toMatch(/MaxTokens/);
  });

  it('renders the steering pending bubble', () => {
    renderPage();

    const bubble = screen.getByTestId('dsh-msg-steering');
    expect(bubble.className).toContain('dsh-bubble-steering');
    expect(bubble.textContent).toMatch(/顺手把终端行加上退出码徽标/);
  });

  it('expands the context disclosure in instructions and notice forms', () => {
    renderPage();

    expandCollapse(screen.getByTestId('dsh-row-context'), /上下文 · 指令/);
    expect(screen.getByTestId('dsh-context-instructions').textContent).toMatch(/指令上下文/);
    expandCollapse(screen.getByTestId('dsh-row-context'), /上下文 · 通知/);
    expect(screen.getByTestId('dsh-context-notice').textContent).toMatch(/dsh-parent-42 fork/);
  });

  it('renders the slash-command card with status', () => {
    renderPage();

    expect(screen.getByTestId('dsh-row-command').textContent).toMatch(/\/compact 压缩上下文/);
    expect(screen.getByTestId('dsh-command-status').textContent).toMatch(/已完成/);
  });

  // ── Phase 2: turn folding + usage pills ──

  it('folds the completed turn-1 into a duration row disclosure and re-reveals it', () => {
    renderPage();

    // C-12: the turn bar title is the left-aligned duration row.
    const turnTitle = screen.getByTestId('dsh-turn-1-process').textContent ?? '';
    expect(turnTitle).toMatch(/已完成 · 用时 12\.8s/);
    // starts folded
    expect(screen.queryByTestId('dsh-turn-1-body')).toBeFalsy();
    expandCollapse(screen.getByTestId('dsh-turn-1-process'), /已完成 · 用时/);
    const body = screen.getByTestId('dsh-turn-1-body');
    expect(screen.getByTestId('dsh-turn-1-reasoning').textContent).toMatch(/三栏骨架与静态消息类型/);
    expect(body.textContent).toMatch(/flux build/);

    // re-collapse then re-reveal
    expandCollapse(screen.getByTestId('dsh-turn-1-process'), /已完成 · 用时/);
    expect(screen.queryByTestId('dsh-turn-1-body')).toBeFalsy();
    expandCollapse(screen.getByTestId('dsh-turn-1-process'), /已完成 · 用时/);
    expect(screen.getByTestId('dsh-turn-1-body')).toBeTruthy();
  });

  it('renders the folded turn-1 diff tool via diff-view on demand', () => {
    renderPage();

    expandCollapse(screen.getByTestId('dsh-turn-1-process'), /已完成 · 用时/);
    expandCollapse(screen.getByTestId('dsh-turn-1-tools'), /edit_file · design\.md \+2 −0/);
    const view = screen.getByTestId('dsh-turn-1-diff-view');
    expect(view.textContent).toMatch(/Flux 复刻映射/);
  });

  it('renders the turn usage as a ghost pill; duration moved to the turn row (C-13)', () => {
    renderPage();

    const pills = screen.getByTestId('dsh-turn-1-usage');
    expect(pills.textContent).toMatch(/consumed 4\.3k tokens/);
    // duration lives in the turn bar title; model name is popup-only (absent)
    expect(pills.textContent).not.toMatch(/12\.8s/);
    expect(pills.textContent).not.toMatch(/deepseek-v4-pro/);
  });
});
