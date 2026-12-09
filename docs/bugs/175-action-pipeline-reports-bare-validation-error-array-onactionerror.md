# 175 Action Pipeline Reports the Bare ValidationError[] to onActionError — plan-551 Console Suppression Guard Never Matched

- Date: 2026-12-09（arm10 R1 en-route；stash 归因实证 HEAD 既有红）
- 关联: `packages/flux-action-core/src/action-dispatcher/action-execution-pipeline.ts` · `apps/playground/src/complex-pages/shared/render-host.tsx` · `tests/e2e/flux/replication-doc-hitl-inbox.flux-spec.ts`（Case 6 回归面）

## Problem

- Demo 页（complex-pages showcase）里任何**被表单校验门禁拦截的提交**（如 doc-hitl-inbox 空意见驳回、mall 提现审核空理由）都会打一条 `console.error('[showcase] action error:', [...ValidationError[]])`，而表单本身已按设计 inline 呈现错误（toast + field-error）——这是重复且错误的"宿主级错误"信号。
- 依赖 `expectNoPageErrors`（浏览器错误总清点）的 e2e spec 因此在预期拦截路径上红：`replication-doc-hitl-inbox` Case 6（必填拦截用例）在 flux-test 引擎上确定性失败。

## Root Cause

- plan 551 在 `render-host.tsx` 的 `onActionError` 里加了静音护栏，识别形状为 `{ ok: false, error: ValidationError[] }`（form-runtime-submit-flow 的 `validationFailure` 结果形状）。
- 但 action pipeline 对失败 action 的上报通道（`action-execution-pipeline.ts:411` `reportActionError(ctx, lastResult.error ?? …)`）传给 `onActionError` 的是 **裸的 `result.error`**（即 ValidationError 数组本体），不是整个 result。护栏匹配的键形状从未出现过——护栏自 plan 551 落地起对本形态是死代码。
- 触发链：非 request-backed action 走 `withRetry`（action-core `operation-control.ts`）→ 失败结果 `failureCount += 1` → pipeline `finalFailed && failureCount > 0` → `reportActionError(裸 error 数组)` → render-host 无匹配 → console.error。

## Diagnostic Method

- e2e 失败信息只给 `[showcase] action error: [{path:"opinion",…}]`；沿 reportActionError 调用链（action-diagnostics → action-execution-pipeline:412 → operation-control failureCount）读出上报载荷是 `lastResult.error`。
- **stash 归因实验**：把 arm10 R1 触达的 schema/mock 文件 stash 回 HEAD、重启 dev server 清 vite 模块缓存后复跑——同签名红，实证为 master 既有缺陷而非本轮引入。

## Fix

- `render-host.tsx` 护栏补第二分支：`Array.isArray(error) && error.length > 0 && every(entry 有 string path/message)` → 静音（与 plan 551 同一 inline-surfacing 意图；scope 收紧到 ValidationError 形状，真实宿主错误仍上报）。
- 选择宿主侧护栏而非改 pipeline 上报形状：`onActionError` 的载荷契约是全仓消费面，改上报形状属跨包行为变更，超出该次修复范围。

## Regression

- `replication-doc-hitl-inbox.flux-spec.ts` Case 6（空意见拦截 → field-error 断言 → 同 case `expectNoPageErrors`）——修复前红、修复后绿，即本缺陷的持久回归钉。

## Lesson

- 静音/白名单护栏必须用**真实到达载荷**做形状断言（写护栏时先打印一次实际 payload），不能只对照内部结果结构的"应有形状"。
- 管道型错误上报（A 层产生 result、B 层取 `result.error` 上报）是形状漂移高发点——护栏与上报点之间的形状契约没有测试钉时，等于没有护栏。
