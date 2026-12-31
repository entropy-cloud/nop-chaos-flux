import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

afterEach(() => cleanup());

/**
 * DeepSeek Harness replica skeleton (M1-WI1, plan
 * deepseek-harness-replica-m1-wi1-skeleton-plan): three-column frame, static
 * message flow (user bubbles via ai-bubble, assistant prose, collapse
 * reasoning row) and the ai-welcome EmptyHero.
 */
describe('deepseek-harness-console replica', () => {
  const { env } = createShowcaseEnv();

  it('renders the three-column frame', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    expect(screen.getByTestId('deepseek-harness-console-root')).toBeTruthy();
    expect(screen.getByTestId('dsh-conversations')).toBeTruthy();
    expect(screen.getByTestId('dsh-flow')).toBeTruthy();
    expect(screen.getByTestId('dsh-rightpanel')).toBeTruthy();
    expect(screen.getByTestId('dsh-right-tabs')).toBeTruthy();
  });

  it('renders the session list entries from PAGE_DATA', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    const sidebar = screen.getByTestId('dsh-conversations');
    expect(sidebar.textContent).toMatch(/重构消息流骨架/);
    expect(sidebar.textContent).toMatch(/排查工具行三态回归/);
    expect(sidebar.textContent).toMatch(/新会话/);
  });

  it('M3-WI3: breadcrumb chain, view tabs row and workspace group headers render (B-4/8/9)', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    // B-8: breadcrumb chain in the header
    expect(screen.getByTestId('dsh-breadcrumb').textContent).toMatch(
      /工作区 \/ nop-chaos-flux-master \/ 重构消息流骨架/,
    );
    // B-9: view tabs row with 对话 selected by default
    expect(screen.getByTestId('dsh-view-tabs')).toBeTruthy();
    expect(screen.getByTestId('dsh-view-tabs').textContent).toMatch(/对话/);
    expect(screen.getByTestId('dsh-view-tabs').textContent).toMatch(/轨迹/);
    // B-4: workspace group headers from the enriched conversation data
    const sidebar = screen.getByTestId('dsh-conversations');
    const headers = sidebar.querySelectorAll('[data-slot="ai-conversations-group-header"]');
    expect(headers.length).toBe(1);
    expect(headers[0].textContent).toBe('nop-chaos-flux-master');
    // B-3: leading status dots + relative-time labels on enriched rows
    expect(sidebar.querySelector('[data-slot="ai-conversations-status-dot"]')).toBeTruthy();
    expect(sidebar.querySelector('[data-slot="ai-conversations-updated"]')?.textContent).toBe('刚刚');
  });

  it('renders all message kinds of the static flow', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    expect(screen.getByTestId('dsh-msg-user-1').textContent).toMatch(/三栏 harness 骨架/);
    expect(screen.getByTestId('dsh-msg-user-2').textContent).toMatch(/reasoning 折叠行/);
    expect(screen.getByTestId('dsh-msg-assistant-1').textContent).toMatch(/左栏会话列表/);
    expect(screen.getByTestId('dsh-msg-assistant-2').textContent).toMatch(/ReasoningRow/);
    expect(screen.getByTestId('dsh-msg-user-3').textContent).toMatch(/富内容简报/);
    expect(screen.getByTestId('dsh-composer')).toBeTruthy();
  });

  it('toggles the collapse reasoning row', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    const reasoning = screen.getByTestId('dsh-reasoning');
    const trigger = reasoning.querySelector('[data-slot="collapse-trigger"]');
    expect(trigger).toBeTruthy();
    // body starts collapsed
    expect(screen.queryByTestId('dsh-reasoning-body')).toBeFalsy();
    fireEvent.click(trigger as Element);
    expect(screen.getByTestId('dsh-reasoning-body').textContent).toMatch(/工具行四态/);
    // re-collapse
    fireEvent.click(reasoning.querySelector('[data-slot="collapse-trigger"]') as Element);
    expect(screen.queryByTestId('dsh-reasoning-body')).toBeFalsy();
  });

  it('renders the EmptyHero welcome state', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    expect(screen.getByTestId('dsh-welcome').textContent).toMatch(/今天想构建点什么/);
  });

  it('renders the right-panel tab content from PAGE_DATA', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    expect(screen.getByTestId('dsh-panel-terminal').textContent).toMatch(/flux build/);
    expect(screen.getByTestId('dsh-panel-diff').textContent).toMatch(/ai-bubble\/index.tsx/);
    expect(screen.getByTestId('dsh-panel-doc').textContent).toMatch(/M1-WI1/);
  });

  // ── M2-WI1: controlled view tabs (chat | trace) ──

  it('M2-WI1: renders the chat view by default with the message flow mounted exclusively', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    // default view = chat: message flow mounted, trajectory body not mounted
    expect(screen.getByTestId('dsh-flow')).toBeTruthy();
    expect(screen.getByTestId('dsh-msg-user-1')).toBeTruthy();
    expect(screen.queryByTestId('dsh-traj-view')).toBeNull();
  });

  it('M2-WI1: switches to the trajectory view and renders turn headers with kind chips', () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    fireEvent.click(
      screen.getByTestId('dsh-view-tabs').querySelector('[data-tab-value="trace"]') as Element,
    );
    // exclusive mount: chat flow unmounted, trajectory view rendered
    expect(screen.getByTestId('dsh-traj-view')).toBeTruthy();
    expect(screen.queryByTestId('dsh-flow')).toBeNull();
    expect(screen.getAllByTestId('dsh-traj-turn-header')[0].textContent).toMatch(/第 1 轮/);
    expect(screen.getAllByTestId('dsh-traj-turn-legend')[0].textContent).toMatch(
      /输入 \/ 输出 \/ 思考 \/ 时间/,
    );
    // kind chips carry per-kind tone classes
    expect(screen.queryAllByTestId('dsh-traj-record-chip').length).toBeGreaterThan(0);
    expect(document.querySelector('.dsh-traj-chip-user')).toBeTruthy();
    expect(document.querySelector('.dsh-traj-chip-context')).toBeTruthy();
    expect(document.querySelector('.dsh-traj-chip-tool')).toBeTruthy();
    expect(document.querySelector('.dsh-traj-chip-goal')).toBeTruthy();
    // tool rows inline `→ resultText`
    const results = screen.getAllByTestId('dsh-traj-record-result');
    expect(results.some((n) => /exit 0 · 42 modules transformed/.test(n.textContent ?? ''))).toBe(
      true,
    );
    // goal source row label 目标
    expect(
      screen
        .getAllByTestId('dsh-traj-record-chip')
        .some((n) => n.textContent === '目标'),
    ).toBe(true);
    // switching back restores the chat flow
    fireEvent.click(
      screen.getByTestId('dsh-view-tabs').querySelector('[data-tab-value="chat"]') as Element,
    );
    expect(screen.getByTestId('dsh-flow')).toBeTruthy();
    expect(screen.queryByTestId('dsh-traj-view')).toBeNull();
  });

  // FW-6: action-driven scope writes notify per batch window (macrotask
  // drain), so interactions await the settle instead of asserting synchronously.
  it('M2-WI1: trajectory search filters rows via CONTAINS and collapse buttons hide groups', async () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    fireEvent.click(
      screen.getByTestId('dsh-view-tabs').querySelector('[data-tab-value="trace"]') as Element,
    );
    const recordCount = screen.getAllByTestId('dsh-traj-record').length;

    // 轮次 collapse hides every record row (headers stay)
    fireEvent.click(screen.getByTestId('dsh-traj-collapse-turns'));
    await waitFor(() => expect(screen.queryAllByTestId('dsh-traj-record')).toHaveLength(0));
    fireEvent.click(screen.getByTestId('dsh-traj-collapse-turns'));
    await waitFor(() =>
      expect(screen.getAllByTestId('dsh-traj-record')).toHaveLength(recordCount),
    );

    // 调用 collapse hides tool + subtool rows only
    fireEvent.click(screen.getByTestId('dsh-traj-collapse-calls'));
    await waitFor(() => {
      const remaining = screen.getAllByTestId('dsh-traj-record');
      expect(remaining.length).toBeLessThan(recordCount);
      expect(
        remaining.some((n) => n.querySelector('.dsh-traj-chip-tool')),
      ).toBe(false);
    });
    fireEvent.click(screen.getByTestId('dsh-traj-collapse-calls'));
    await waitFor(() =>
      expect(screen.getAllByTestId('dsh-traj-record')).toHaveLength(recordCount),
    );

    // search filters via CONTAINS on text/label
    const search = screen
      .getByTestId('dsh-traj-search')
      .querySelector('input') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'grep' } });
    await waitFor(() => {
      const filtered = screen.getAllByTestId('dsh-traj-record');
      expect(filtered.length).toBeLessThan(recordCount);
      expect(screen.queryByText(/帮我梳理三栏 harness 骨架/)).toBeNull();
      expect(screen.queryByText(/--dsh-repl-brand-blue/)).toBeTruthy();
    });
  });
});
