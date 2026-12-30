import { describe, expect, it } from 'vitest';
import { m2ToolExecutor, M2_TOOLS } from './coverage-connectors.js';
import type { ToolExecutionResult } from '@nop-chaos/flux-renderers-ai';

// e2e23-p4 fixture 回归：m2ToolExecutor 的三种 resultSummary kind 必须齐备，
// 且 run_build 的 exit-code 为非零（C-11 契约：code 0 不渲染徽标，e2e 的
// cov-chat-m2-tools 用例靠非零码覆盖 [data-summary-kind="exit-code"] 形态）。
describe('m2ToolExecutor resultSummary kinds (C-11 fixture contract)', () => {
  it('exposes all three M2 tools', () => {
    expect(M2_TOOLS.map((tool) => tool.function.name)).toEqual(['run_build', 'git_diff', 'read_file']);
  });

  it('run_build carries a non-zero exit-code summary (C-11: code 0 renders no badge)', async () => {
    const result = await m2ToolExecutor({
      toolCall: { type: 'function', function: { name: 'run_build', arguments: '{}' } },
      signal: new AbortController().signal,
    } as never) as ToolExecutionResult;
    expect(result.ok).toBe(true);
    expect(result.summary).toEqual({ kind: 'exit-code', code: 3 });
  });

  it('git_diff and read_file carry diff-totals / text summaries', async () => {
    const diff = await m2ToolExecutor({
      toolCall: { type: 'function', function: { name: 'git_diff', arguments: '{}' } },
      signal: new AbortController().signal,
    } as never) as ToolExecutionResult;
    expect(diff.summary).toEqual({ kind: 'diff-totals', added: 12, removed: 3 });

    const text = await m2ToolExecutor({
      toolCall: { type: 'function', function: { name: 'read_file', arguments: '{}' } },
      signal: new AbortController().signal,
    } as never) as ToolExecutionResult;
    expect(text.summary).toEqual({ kind: 'text', line: 'built in 2.1s' });
  });
});
