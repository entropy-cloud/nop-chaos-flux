import React from 'react';
import { Toaster } from '@nop-chaos/ui';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

afterEach(cleanup);

/**
 * arm8 R4 — P1-MA31b-019 回归门：sundial-workbench 任务圆形 checkbox 的
 * 「勾选完成待办」回路必须在真实事件链上走通（受信 pointerdown/click 与
 * keyboard Space，而非 el.click() 合成捷径），并驱动完整完成联动：
 * toast + 行移出活动分区 + 已完成计数/视图联动。
 */

function renderWorkbench() {
  const { env, db } = createShowcaseEnv();
  render(
    <>
      <SchemaPage pageId="sundial-workbench" env={env} />
      <Toaster />
    </>,
  );
  return { db };
}

const checkboxEl = () =>
  document.querySelector<HTMLSpanElement>('[data-testid="sundial-cb-t1"] span[role="checkbox"]');

/** 真实指针事件链（trusted click 的 DOM 通道：pointerdown → pointerup → click）。 */
function realPointerClick(el: Element) {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
  fireEvent.click(el, { button: 0 });
}

/** 真实键盘事件链（Space：keydown → keypress → keyup）。 */
function realKeyboardSpace(el: Element) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  el.dispatchEvent(new KeyboardEvent('keypress', { key: ' ', bubbles: true, cancelable: true }));
  el.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
}

describe('arm8 R4 — P1-MA31b-019 sundial checkbox 完成回路', () => {
  it('real pointer click completes task 1: aria flips, row leaves workbench, counts move', async () => {
    const { db } = renderWorkbench();
    const cb = () => checkboxEl()!;
    await waitFor(() => expect(cb()).toBeTruthy());

    expect(cb().getAttribute('aria-checked')).toBe('false');
    realPointerClick(cb());

    // aria 翻转 + 行划线/移出活动分区
    await waitFor(() => expect(cb().getAttribute('aria-checked')).toBe('true'));
    await waitFor(() => {
      expect(screen.queryByTestId('sundial-task-overdue-1')).toBeNull();
    }, { timeout: 3000 });
    // toast 反馈
    await screen.findByText('已完成：整理季度报税材料');
    // 后端落库
    await waitFor(() => {
      expect(db.sundialTasks.find((t) => t.id === 1)?.done).toBe(true);
    });
    // 已完成计数 2→3
    await waitFor(() => {
      expect(screen.getByTestId('sundial-view-completed').textContent).toMatch(/已完成3/);
    });
  });

  it('keyboard Space on the focused checkbox completes the task', async () => {
    renderWorkbench();
    const cb = () => checkboxEl()!;
    await waitFor(() => expect(cb()).toBeTruthy());
    cb().focus();
    expect(document.activeElement).toBe(cb());

    realKeyboardSpace(cb());
    await waitFor(() => expect(cb().getAttribute('aria-checked')).toBe('true'));
    await waitFor(() => {
      expect(screen.queryByTestId('sundial-task-overdue-1')).toBeNull();
    }, { timeout: 3000 });
  });
});
