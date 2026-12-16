import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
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
});
