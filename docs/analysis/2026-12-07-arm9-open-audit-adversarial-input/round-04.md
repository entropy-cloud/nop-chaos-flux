# arm9 round-04 — 收敛轮（无新高价值发现）

- 日期：2026-12-07
- 本轮按 round-03 计划做收敛扫，核查后未发现新的高价值问题。留档负向证明防重复立案。

## 核查项与结论

1. **contract-honesty.ts（`packages/flux-core/src/contract-honesty.ts:81,476`）**：EVENTS 引用诚实性仍走源码正则/手写扫描（`isRendererEventKeyReferenced`/`findUnreferencedContracts`），属 dev-time 门禁而非运行时 schema 边界；脆弱性（字符串扫描对重导出/别名引用漏判）方向是"漏报欠诚实"而非恶意输入面，且 capability 侧已由类型级 `CapabilityBinding` 替换。不立案（若未来做 dev-tooling 审计可作切入）。
2. **运行时真正的 namespace 门禁**：`flux-runtime/src/action-adapter.ts` 的 `invokeNamespacedAction` 先经 `ctx.actionScope.resolve()`——schema 无法调用未获得 scope 的 namespace，这是校验被绕过（AR9-01/AR9-09）时兜底的运行时闸门，实际存在且方向正确。不立案，作为 AR9-01/09 危害上限的佐证。
3. **`value-shape.ts` object 形状 `unknownKeys` 默认值**：确认无默认 reject（`packages/flux-core/src/value-shape.ts:51` optional）——AR9-07 的一部分，不另立案。
4. **`flux-value-shape-validation.ts`（编译侧同语义实现）**：与 runtime value-shape-runtime 双实现并存，行为对齐（均无深度上限、均 allow unknown keys）；双实现漂移风险已由共享测试覆盖（`schema-definition-shape.test.ts`）。观察项，不立案。

## 收敛声明

round-04 未发现新的高价值问题，按落盘规则第 8 条收敛。本次执行共产出 9 条发现（round-01 ×3、round-02 ×3、round-03 ×3），评级 P2×3 / P3×6，无 P0/P1 候选。
