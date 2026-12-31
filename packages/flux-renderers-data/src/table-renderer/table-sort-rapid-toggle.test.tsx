import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

afterEach(cleanup);

// stripe-replica-interactions aria-sort 回归：两次可信点击背靠背到达时，第二次
// handleSort 在 startTransition 提交前执行，曾读到旧闭包 sortState（asc→asc，
// 丢一次翻转，aria-sort 恒 ascending）。ref 镜像修复后连点必须确定性推进
// none→asc→desc（第三击回 none）。
describe('table header sort rapid toggling (e2e23-p4 regression)', () => {
  const SOURCE = [
    { id: 1, amountMinor: 30 },
    { id: 2, amountMinor: 10 },
    { id: 3, amountMinor: 20 },
  ];

  function tableSchema() {
    return {
      type: 'page',
      body: [
        {
          type: 'table',
          source: SOURCE,
          columns: [{ label: 'Amount', name: 'amountMinor', sortable: true }],
        },
      ],
    } as never;
  }

  function ariaSortOf(headerText: string): string {
    const headers = Array.from(document.querySelectorAll('th'));
    const th = headers.find((el) => el.textContent?.includes(headerText));
    return th?.getAttribute('aria-sort') ?? '';
  }

  it('two back-to-back clicks (without awaiting commit) still produce asc → desc', async () => {
    const SchemaRenderer = createDataSchemaRenderer();
    render(<SchemaRenderer schema={tableSchema()} schemaUrl="test://data/table-sort-rapid-toggle" env={env} formulaCompiler={formulaCompiler} />);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(0));

    const sortButton = screen.getAllByRole('button').find((el) => el.closest('th'));
    expect(sortButton).toBeTruthy();

    // 模拟驱动层的背靠背可信点击：不等待 React 提交（无 act 间隔、无 waitFor）。
    fireEvent.click(sortButton!);
    fireEvent.click(sortButton!);

    await waitFor(() => expect(ariaSortOf('Amount')).toBe('descending'));
  });

  it('third click clears the sort back to none', async () => {
    const SchemaRenderer = createDataSchemaRenderer();
    render(<SchemaRenderer schema={tableSchema()} schemaUrl="test://data/table-sort-rapid-toggle" env={env} formulaCompiler={formulaCompiler} />);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(0));

    const sortButton = screen.getAllByRole('button').find((el) => el.closest('th'))!;
    fireEvent.click(sortButton);
    await waitFor(() => expect(ariaSortOf('Amount')).toBe('ascending'));
    fireEvent.click(sortButton);
    await waitFor(() => expect(ariaSortOf('Amount')).toBe('descending'));
    fireEvent.click(sortButton);
    await waitFor(() => expect(ariaSortOf('Amount')).toBe('none'));
  });
});
