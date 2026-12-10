# Round 4 — 收敛轮（built-in-actions / renderer-helpers 负向核查）

- **Date**: 2026-12-04
- **Work Item**: `MA2.1`
- **Starting Perspectives**: 契约考古学家（built-in action 契约 vs adapter 兑现）+ 跨边界信使（ActionContext 在 flux-react ↔ flux-action-core 之间的形状保持）
- **Scope Explored**: `packages/flux-action-core/src/action-dispatcher/built-in-actions.ts`（全文）、`packages/flux-react/src/renderer-helpers.ts`（mergeActionContext / evaluatePreventionField 段）、`packages/flux-action-core/src/operation-control.ts` 复核
- **结论**: **本轮未发现新的高价值问题**。仅记录两处 R3-02 同族的微小 residual（不足以单独立项），并给出负向证明清单。

---

## 残余小项（不新立项，随 R3-02 一并修复即可）

1. `built-in-actions.ts:66`（`extractMessageTitleArgs` 的 `key in payload`）与 `:249-250`（`pick` 的 `'value' in payload` / `'rows' in payload`）：对**求值后的用户 payload** 使用 `in` 运算符，原型链属性可被判为存在并被读出。与 R3-02（`hasBindingValue` 的 `in`）同根——建议同一 plan 内把 action-core / dispatcher 的所有用户数据 `in` 判存统一改为 `hasOwnProperty` / null-proto。
2. `operation-control.ts:200-203`：signal 已 abort 时 `fn` 抛出的 AbortError 仍会先计入 `failureCount` 并调用 `onFailedAttempt`，随后下一轮 `throwIfAborted` 才以 `options.signal.reason` 覆盖——观测回调会收到一次"假失败"。诊断噪音级，无功能危害。

## 负向证明（本轮专门核查、确认不构成问题）

1. **built-in action 的 signal 传递**：全部 15 个内建 action 的 invocation 均携带 `signal`（`built-in-actions.ts:93-317`），与 R3-01 的缺口互补——非 debounce 直跑路径的取消语义是完整的；R3-01 的缺口精确限定在 debounce 窗口。
2. **`evaluateSurfaceArgs` 的 raw-preserved keys**：schema-carrying / action-class 字段保留原始 schema 不求值（`:37-59`），与 `collectRawPreservedArgKeys` 的定义驱动方式一致，未发现漏配的 action-class 字段。
3. **`mergeActionContext`（renderer-helpers.ts:63-91）**：partial 覆盖 base 的每个字段都是 `??` 单值合并，无深合并歧义；`prevResult`/`evaluationBindings` 仅取 partial（调度器内部管理），形状与 `ActionContext` 对齐。
4. **`normalizeActionResult`**：`'ok' in result` 判定（action-core.ts:215）作用于 adapter 返回值（内部边界），不是用户数据，`in` 在此无原型风险。
5. **`withRetry` 的 delay/exponential 边界**：`getDelay` 的 `2 ** (failureCount-1)` 在 failureCount 已 ≥1 时调用，无 0 指数/负数路径；`maxDelay` 下限钳制正确（operation-control.ts:138,144-154）。
6. **runner `expectedFailures` 按 basename 匹配的碰撞风险**：跨目录同名 spec 会互相误标 expected-failure，但 CLI 的 `--expect-fail` 是显式声明 + 结果侧再验证（passed-but-expected 会被反标 failed，runner.ts:296-298），碰撞的后果是"双向都报错"而非静默通过——降级为不立项。

## 停止声明

第 4 轮未发现新的高价值问题（仅 2 处可并入既有发现的微小 residual），满足收敛条件，审查到此结束。累计：round-01（8 项：2×P1 主发现簇、P2×3、P3×3）、round-02（5 项：P2×3、P3×2）、round-03（4 项：P1×1、P2×2、P3×1）。
