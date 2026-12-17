import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { Calendar } from '../components/ui/calendar.js';

afterEach(cleanup);

// IS-w2b-date-family-001 回归钉（arm11 R6 / P3-MA1.1-009）。
// 根因：ui Calendar 传给 react-day-picker 的 components 对象若每次渲染更换身份，
// RDP 按 components 身份 memo 组件 → 任何焦点冒泡触发的重渲染会整棵日树
// mid-click 重挂载 → 按压中的 day button 被替换 → 日选静默丢失（判别证据：
// 合成 .click() 可提交、真实 pointerdown→focusin→mouseup→click 序列不可）。
// 该身份稳定性由手动 useCallback/useMemo 保证（arm11 R7 恢复 3a042c7bf^ 形态；
// React Compiler 对 Calendar 整体 bail——String.raw 标签模板 cooked≠raw——故
// 手动 memo 是 bail 宿主的必要例外，见 vitest.config.ts 中 scoped 编译器变换
// 与 docs/audits/2026-12-10-arm11-R7-calendar-compiler-bail-fix.md）；
// 缺陷重放变体 = 手动 memo 被移除。
// 两个断言均钉根因本体：DOM 节点身份存续 + 真实点击序列提交。

function dayButtonFor(container: HTMLElement, dayLabel: RegExp): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll('button[data-day]')).find(
    (el) => dayLabel.test(el.getAttribute('aria-label') ?? ''),
  );
  expect(btn, `day button matching ${dayLabel} not found`).toBeTruthy();
  return btn as HTMLButtonElement;
}

function renderCalendarHost(onSelect?: (day: Date | undefined) => void) {
  function Host({ tick }: { tick: number }) {
    return (
      <div data-tick={tick}>
        <Calendar mode="single" defaultMonth={new Date(2024, 5, 1)} onSelect={onSelect} />
      </div>
    );
  }
  const { rerender, container } = render(<Host tick={0} />);
  const bump = () => rerender(<Host tick={1} />);
  return { container, bump };
}

describe('ui Calendar day-click remount pin (IS-w2b)', () => {
  // arm11 R7：活体回归已修复（恢复 3a042c7bf^ 的手动 useCallback/useMemo，
  // 见 docs/audits/2026-12-10-arm11-R7-calendar-compiler-bail-fix.md），钉转正。
  it('day button DOM node survives a parent-driven re-render', () => {
    const { container, bump } = renderCalendarHost();
    const btn = dayButtonFor(container, /June 15th, 2024/);

    bump();

    expect(btn.isConnected, 'day button was remounted by re-render (components identity churn)').toBe(
      true,
    );
    expect(container.contains(btn)).toBe(true);
  });

  it('real pointer sequence (pointerdown → focusin re-render → mouseup → click) commits selection', () => {
    const onSelect = vi.fn();
    const { container, bump } = renderCalendarHost(onSelect);
    const btn = dayButtonFor(container, /June 15th, 2024/);

    fireEvent.pointerDown(btn);
    // 真实浏览器中 pointerdown 聚焦 day button，focusin 冒泡到外层字段包装
    // （原始缺陷链中 onFocus 触发 DateFieldControl 重渲染）。这里用宿主
    // tick 重渲染复现同一条 mid-click 重渲染。
    btn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    bump();
    fireEvent.mouseUp(btn);
    fireEvent.click(btn);

    expect(onSelect).toHaveBeenCalledTimes(1);
    const day = onSelect.mock.calls[0]?.[0] as Date;
    expect(day.getFullYear()).toBe(2024);
    expect(day.getMonth()).toBe(5);
    expect(day.getDate()).toBe(15);
  });
});
