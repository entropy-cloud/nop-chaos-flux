/**
 * P0-MA5.1-003 判别测试（IS-page-designer-015 根因层）。
 *
 * `useSyncExternalStoreWithSelector` fork 在 React Compiler 转换下不安全：编译器把
 * `useMemo` 工厂内新建的可变 `memo` 对象提升为跨渲染复用的 memo-cache 槽位。当
 * `selector`/`isEqual` 身份变化、新 `memoizedSelector` 闭包被创建时，原始实现依赖
 * 工厂重跑获得全新 `memo`（hasMemo: false）；编译产物却沿用旧 `memo`（hasMemo:
 * true + 旧 snapshot/selection）。对静态节点（snapshot 恒定）`objectIs(prevSnapshot,
 * nextSnapshot)` 恒真 → selector 永不重跑 → 同 id 节点重编译后的新 props 被冻结
 * （page-designer 画布 anchorText 恒旧的直接根因）。
 *
 * 本文件通过 vitest 配置中的 babel filter 仅对 fork 模块施加 reactCompilerPreset，
 * 镜像 playground 构建面，使该契约回归在 CI 可判别（无 transform 时新旧实现等价）。
 */

import { cleanup, render } from '@testing-library/react';
import { Component, createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSyncExternalStoreWithSelector } from './use-sync-external-store-with-selector.js';

afterEach(cleanup);

const noopSubscribe = () => () => undefined;
// 静态节点形态：store 快照恒定（node-renderer-resolved 对 static propsProgram 用
// `() => null`），刷新只能依赖 selector 重跑。
const CONSTANT_SNAPSHOT = { tick: 0 };
const getConstantSnapshot = () => CONSTANT_SNAPSHOT;

function SelectorProbe(props: { label: string }) {
  const selection = useSyncExternalStoreWithSelector(
    noopSubscribe,
    () => CONSTANT_SNAPSHOT,
    () => CONSTANT_SNAPSHOT,
    () => ({ label: props.label }),
  );
  return createElement('div', { 'data-testid': 'selector-probe' }, selection.label);
}

let selectorRunCount = 0;
const countingSelector = (snapshot: { tick: number }) => {
  selectorRunCount += 1;
  return snapshot.tick;
};
const strictEqual = (a: unknown, b: unknown) => a === b;
const looseEqual = () => true;

// isEqual 判别轴：subscribe/getSnapshot/getServerSnapshot/selector 全部模块级
// 稳定身份，仅 isEqual 身份随 token 切换——memo 未按身份失效时 selector 不会重跑。
function IsEqualProbe(props: { token: number }) {
  const selection = useSyncExternalStoreWithSelector(
    noopSubscribe,
    getConstantSnapshot,
    getConstantSnapshot,
    countingSelector,
    props.token === 1 ? strictEqual : looseEqual,
  );
  return createElement('div', { 'data-testid': 'isequal-probe' }, String(selection));
}

describe('useSyncExternalStoreWithSelector (react-compiler build)', () => {
  it('re-runs the selector when its identity changes while the store snapshot is unchanged', () => {
    const view = render(createElement(SelectorProbe, { label: 'Button' }));
    expect(view.getByTestId('selector-probe').textContent).toBe('Button');

    view.rerender(createElement(SelectorProbe, { label: '确认提交' }));
    expect(view.getByTestId('selector-probe').textContent).toBe('确认提交');
  });

  it('re-runs the selector when the isEqual identity changes while snapshot and selector stay put', () => {
    selectorRunCount = 0;
    const view = render(createElement(IsEqualProbe, { token: 1 }));
    expect(selectorRunCount).toBe(1);
    expect(view.getByTestId('isequal-probe').textContent).toBe('0');

    view.rerender(createElement(IsEqualProbe, { token: 2 }));
    expect(view.getByTestId('isequal-probe').textContent).toBe('0');
    expect(selectorRunCount).toBe(2);
  });

  it('does not poison memoRef when initial selector throws while snapshot stays unchanged (P1-MA1.1-007)', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let attempts = 0;
    const flakySelector = (snapshot: { tick: number }) => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('initial selector boom');
      }
      return `ok:${snapshot.tick}`;
    };

    function FlakyProbe() {
      const value = useSyncExternalStoreWithSelector(
        noopSubscribe,
        getConstantSnapshot,
        getConstantSnapshot,
        flakySelector,
      );
      return createElement('div', { 'data-testid': 'flaky-probe' }, String(value));
    }

    class RetryBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
      state = { hasError: false };
      static getDerivedStateFromError() {
        return { hasError: true };
      }
      render() {
        return this.state.hasError
          ? createElement('div', { 'data-testid': 'error-fallback' }, 'failed')
          : this.props.children;
      }
    }

    // Without the fix, React 19 retries rendering inside the boundary (or on re-render)
    // and reads memo.selection === undefined because memo.hasMemo was set before throwing.
    try {
      const view = render(createElement(RetryBoundary, null, createElement(FlakyProbe)));
      // Either React's built-in render retry recovered immediately to 'ok:0',
      // or the error boundary caught the first throw; in neither case may
      // FlakyProbe ever observe poisoned `undefined`.
      expect(view.getByTestId('flaky-probe').textContent).toBe('ok:0');
      expect(attempts).toBeGreaterThanOrEqual(2);
    } finally {
      consoleError.mockRestore();
    }
  });
});
