# arm8 R2: dispatch `type` 判别键劫持修复（AR8-01 / P1-MA2.1-001↑）

日期：2026-12-06 · 来源审计：`docs/audits/2026-12-06-arm8-MA2.1-pipeline-adversarial.md` AR8-01

## 修复面

**唯一漏洞站点**：`packages/flux-core/src/host-action-provider.ts` — `createHostActionProvider.invoke()`。

- 原代码：`dispatch({ type: `${namespace}:${method}`, ...(validation.args) })`，payload 携带 `type` 键时覆盖命令判别键；args 契约默认允许未知键（`unknownKeys !== 'reject'`），静态校验放行，下游按 `command.type` 路由可被劫持。
- **裁定（最小侵入方案）**：剥离 payload 中的 `type` 键后再展开，且将 `type` 判别键放在展开之后双重保险：

  ```ts
  const args = { ...(validation.args as Record<string, unknown>) };
  delete args.type;
  const result = await dispatch({ ...args, type: `${namespace}:${method}` } as TCommand);
  ```

  选择「剥离 + type 后置」而非「显式拒绝 payload 带 `type`」：拒绝会破坏现有合法调用（report/spreadsheet 契约均未声明 `type` 字段，若有宿主误传将静默失败语义不清）；剥离保持向后兼容且消除劫持面。`type` 后置是纵深防御——即使未来有人 reintroduce 展开顺序错误也不会回退漏洞。

## 红绿证据

- 红（修复前）：`packages/flux-core/src/host-action-provider.test.ts` 新增用例 `does not let a payload \`type\` key hijack the dispatched command discriminant`— payload`{ type: 'fake:evil', range: 'A1' }`，断言 dispatch 收到的 `type`必须是`fake:save`且不含`fake:evil`。修复前运行失败（`expected 'fake:evil' to be 'fake:save'`），1 failed | 871 passed。
- 绿（修复后）：`pnpm --filter @nop-chaos/flux-core test` → **61 files / 872 tests 全绿**。

## 同族清扫（展开在判别键后的 dispatch/provider/adapter 面）

全仓 grep（`type: \`${...}\`` + spread、`...validation.args`、`...args` after discriminant）结果：

| 站点                                                           | 结论                                                                                                      |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `flux-core/src/host-action-provider.ts`（factory）             | **本批修复**（report/spreadsheet 两个消费方自动受益）                                                     |
| `word-editor-renderers/src/word-editor-action-provider.ts`     | 排除：bespoke invoke 按方法逐一调 `bridge.*`，不构造带判别键的 command 对象                               |
| `flow-designer-renderers/src/designer-action-provider.ts`      | 排除：所有 `adapter.execute({ type: '<literal>', ... })` 使用字面量 method 名 + 显式字段，无 payload 展开 |
| `flux-runtime/src/action-adapter.ts` handle 型通道（:610-626） | 排除：handle 调用不经过 `{ type, ...payload }` 展开                                                       |
| `flux-action-core/src/action-runners.ts:124`                   | 排除：其展开对象不含判别键路由（`evaluationBindings` 回落问题属 AR8-03，独立条目，不在本批次范围）        |

> **勘误注记（arm9 MA1.2 N-2 / P3-MA1.2-002，2026-12-07 回写）**：上表第 5 行引用的 `flux-action-core/src/action-runners.ts:124` 路径在交付提交 `2410f7b22` 及其父提交的 git 树中均不存在（flux-action-core 实际结构为 `action-core.ts` / `action-dispatcher/` / `action-dispatcher.ts`），系报告撰写时的路径失真，排除证据不可按该路径溯源。arm9 MA1.2 已独立 grep 复核：全仓唯一"展开后置判别键"站点即本批修复站点，其余 4 个可溯源排除站点全部核实在案——**清扫结论成立、无漏修兄弟**，仅证据引用失真。详见 `docs/audits/2026-12-07-arm9-MA1.2-arm8-remediation-recheck.md` §N-2。

## 验证输出

- `pnpm --filter @nop-chaos/flux-core test`：872/872 passed
- `pnpm --filter @nop-chaos/report-designer-renderers test`：224/224 passed；`spreadsheet-renderers`：194/194 passed（受影响消费方）
- `pnpm typecheck`（全仓 48 packages）：exit 0
- `pnpm --filter @nop-chaos/flux-core build`：exit 0

## 遗留点

- AR8-02（namespace 型 result shape 无强制执行）与 AR8-03（evaluationBindings 回落）未修，审计总评已建议归入独立 capability-contract 收口计划（`type` 保留/拒绝语义、namespace 结果校验、payload 回落三件套一起定）。
- 未提交 git commit（按纪律等待显式 ask / 并行会话收口后统一交付）。
