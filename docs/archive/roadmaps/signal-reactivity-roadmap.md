## <!-- archived: 2026-12-23 — 废弃 roadmap（superseded）: 用户裁定 signal 改造切换成本过高，改为在 zustand 基础上做优化；本 roadmap 的 WI1–WI12 全部取消。原路径 docs/roadmaps/signal-reactivity-roadmap.md。 -->

## audit-rounds: 0

# Signal Reactivity 迁移 Roadmap

> 目标：把 Flux 的响应式内核从「zustand 快照 + root 归一化 path 过滤 + 全量重解析」替换为「alien-signals 信号图 + 自动依赖追踪 + 等值剪枝」，在不破坏七原语与 `ScopeRef` 契约的前提下，取得精确更新与计算削减。
> 设计权威：`docs/architecture/signal-reactivity-integration.md`（本 roadmap 的每个 WI 都以其为准）。
> 依据（非 owner）：`docs/analysis/2026-12-21-signal-reactivity-migration-research.md`；`docs/architecture/dependency-tracking.md`；`docs/architecture/renderer-runtime.md`；`docs/research/2026-11-22-flux-tiered-improvement-design.md`（拒绝项 11/15 的 reopen 条件）；`docs/plans/2026-11-28-mmr-m5-static-analysis-perf-plan.md`（T4-4 gate）。
> 计划命名空间：`docs/plans/signal-reactivity/`；一个 WI 对应一份 2–6 个 phase 的执行计划。
> **启动 gate**：T4-4 越线判据命中（bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%）或人工裁决。未命中时全部 WI（WI1–WI12）保持 `deferred`，仅本 roadmap 与设计文档入仓。**不得在 gate 前把 WI 标为 active 或执行。**
> **用户口径（2026-12-23）**：项目未实际使用，**旧 state 管理（zustand 系）最终退役、只保留信号实现，不做兼容**。文档更新为独立工作项（WI7–WI9），每阶段同步、不滞后。本 roadmap 的切换方式是「替换」不是「双写」：阶段 A 内一次完成 4 个 store 的信号实现替换并删除 zustand 版实现与依赖；不保留兼容层/开关/fallback。外部子系统（gantt/spreadsheet/word/report 等）自己的 zustand 不在本 roadmap 范围。

## Work Item Status

### M1 — 内核与适配层（阶段 A：替换，不动行为）

- [ ] WI1 信号内核接入与 4 个 store 的实现替换（Owner: `docs/architecture/signal-reactivity-integration.md`; scope: 新增 `flux-runtime/src/signal/` 模块（`ScopeSignalRegistry` / `createSignalScopeStore` / equals-aware computed 包装 / 路径前缀 chain）；**4 个 zustand store 换信号实现并删除 zustand 版**——`scope-store.ts` 的 `createScopeStore`、`form-store.ts` 的 `createFormStore`、`page-store.ts` 的 `createPageStore`、`surface-store.ts` 的 `createSurfaceStore`（`ScopeStore`/`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi` 接口保留）；`scope.update/merge/replace` 走信号；`flux-runtime` 的 `zustand` 依赖移除。**禁止改 `flux-core` 公开导出**；**不留兼容层/开关**; Deliverable: 信号适配模块 + 4 store 单测 + 15 用例语义套件 + 差分（新旧同序列结果一致）; deps: 无）
- [ ] WI2 依赖收集迁到自动追踪（`flux-formula`）（Owner: `docs/architecture/signal-reactivity-integration.md`; scope: `flux-formula/src/scope.ts` `EvalContext` 的 `resolve/has/materialize` 接 `track_dep`；`evaluate.ts` 的 `LeafValueState` 缓存迁为 `computed`（保留 `ScopeDependencySet` 作为诊断导出）; Deliverable: `flux-formula` 包内测试全绿 + 依赖集与旧 collector 等价的差分测试; deps: WI1）
- [ ] WI3 组合作用域与 `materializeVisible` 信号化（Owner: `docs/architecture/signal-reactivity-integration.md`; scope: `scope-composite.ts` 父子传播改信号；`materializeVisible()` 的全量读语义保留（wildcard/path 集合）; Deliverable: 组合 scope 测试 + parent→child / shadow / isolate 回归; deps: WI1, WI2）

### M2 — 订阅切换与 React 桥（阶段 B）

- [ ] WI4 节点解析迁到 computed 与 `useSignal`（Owner: `docs/architecture/signal-reactivity-integration.md`; scope: `node-runtime.ts` 的 `resolveNodeProps/Meta` 在 computed 内；`node-renderer-resolved.tsx` 的 `subscribe/getSnapshot` 改为 `computed` + `useSyncExternalStore`（不要换库，仍用 React 的 `useSyncExternalStore`）；`scopeChangeHitsDependencies` 保留为诊断/差分断言; Deliverable: node 级更新计数测试（单字段写入 → 仅相关节点重渲染）+ 现有 flux-react 测试全绿; deps: WI1, WI2, WI3）
- [ ] WI5 hooks 与 `useScopeSelector` 实现替换（Owner: `docs/architecture/signal-reactivity-integration.md`; scope: `flux-react/src/hooks.ts` `useScopeSelector` 签名不变、内部 selector 订阅改信号；`options.paths` 保留为预订阅 hint；`hook-subscriptions.ts` 清理或保留兼容路径; Deliverable: hooks 测试 + `useScopeSelector` 在读/写/选择器稳定性上的回归; deps: WI4）
- [ ] WI6 阶段 B 差分验收与基准复现（Owner: `docs/architecture/signal-reactivity-integration.md`, `docs/architecture/performance-design-requirements.md`; scope: 旧 zustand 路径 vs 新信号路径差分（同一操作序列 → 相同 `resolveNodeProps` 结果、触发次数上限）；`flux-slice` 指标（公式重算 / 节点更新）在真实页面复现；e2e 全绿; Deliverable: 差分报告 + 基准数字落 `docs/logs/`; deps: WI4, WI5）

### M3 — 文档同步（每个实现阶段配套，不滞后）

- [ ] WI7 阶段 A 文档同步（Owner: `docs/architecture/signal-reactivity-integration.md`, `docs/architecture/flux-runtime-module-boundaries.md`, `docs/handbook/quick-reference.md`; scope: 设计文档 §2/§3 的实现落点按实际代码重锚（`createSignalScopeStore` 等符号落地后更新）；`flux-runtime-module-boundaries.md` 增 `src/signal/` 归属与 zustand 退役说明；`quick-reference.md` 的 `ScopeStore / createScopeRef` 节更新签名/实现位置（`:866-872`）与 `createScopeStore` 描述；`docs/context/codebase-map.md` 的 state/scope 相关入口行按需更新; Deliverable: 四处文档同步 + 过期描述审计（grep 证据：旧 `createScopeStore`/zustand 描述零残留）; deps: WI1, WI2, WI3）
- [ ] WI8 阶段 B 文档同步（Owner: `docs/architecture/dependency-tracking.md`, `docs/architecture/renderer-runtime.md`, `docs/architecture/frontend-programming-model.md`, `docs/handbook/quick-reference.md`; scope: `dependency-tracking.md` §1「Current Architecture」改为信号实现（保留 §3 stable baseline 语义条款，标注机制升级）；`renderer-runtime.md` 的订阅/节点解析描述（`NodeRendererResolved` 订阅路径、`useSyncExternalStoreWithSelector` 退役声明）更新；`frontend-programming-model.md` 的 `Value` 原语条目补「响应式机制 = signal computed（机制升级、原语身份不变）」注记；`quick-reference.md` 的 hooks 表（`useScopeSelector` 实现说明）与 `scopeChangeHitsDependencies` 条目更新；`docs/context/codebase-map.md` 的热点文件行更新; Deliverable: owner 文档 + quick-reference 同步 + `docs/architecture/` 过期描述零残留（grep 证据）; deps: WI4, WI5, WI6）
- [ ] WI9 全仓文档扫描与收口（Owner: `docs/architecture/*`, `docs/age-guides/*`, `docs/references/*`; scope: 全仓 grep zustand / createStore / useSyncExternalStoreWithSelector / scopeChangeHitsDependencies 的文档残留，逐项裁定改/留（历史 audit 类文档不动），更新 `docs/architecture/signal-reactivity-integration.md` §9 文档同步要求为已兑现；`flux-guide` 若有 scope/state 描述同步（若涉及）；`docs/logs/` 收口条目; Deliverable: 扫描清单 + 逐项裁定 + 收口日志; deps: WI7, WI8）
- [ ] WI10 owner 文档同步与旧层退役清理（Owner: `docs/architecture/dependency-tracking.md`, `docs/architecture/renderer-runtime.md`, `docs/architecture/flux-runtime-module-boundaries.md`; scope: `dependency-tracking.md` §1 现状改为信号实现；`renderer-runtime.md` 订阅描述更新；`flux-runtime-module-boundaries.md` 新增 `src/signal/` 归属；确认 zustand 版 `create*Store`（scope/form/page/surface）调用点归零、`flux-runtime`/`flux-bundle` 的 `zustand` 依赖已移除、`useSyncExternalStoreWithSelector` fork 无调用者（否则保留并登记）; Deliverable: 三处 owner 文档修订 + 退役核对清单（grep 证据）; deps: WI6）

### M4 — 可选扩展与收口（低优先）

- [ ] WI11 `async-data` 订阅信号化（Owner: `docs/architecture/signal-reactivity-integration.md`; scope: `reaction-runtime.ts` / `source-registry.ts` 的 `scope.store.subscribe` 改信号；**保持微任务批处理与自写过滤语义**；`form-store` 已在 WI1 替换，`subscribeToPaths` 作为接口方法保留; Deliverable: async-data 测试 + 行为等价; deps: WI6）
- [ ] WI12 debugger 依赖边从信号图导出（Owner: `docs/architecture/signal-reactivity-integration.md`, `docs/architecture/dependency-tracking.md`; scope: `nop-debugger` 的 `recordReadEdge` 可由信号 `get` 钩子提供真实读边; Deliverable: 诊断等价性 + 依赖图测试; deps: WI6）

## Framework / Platform Reuse

- `alien-signals@~3.2`（MIT）：push-pull 内核，`signal / computed / effect / startBatch / endBatch`；不引入组件框架（不引 Solid/Preact/Vue）。
- React 19 `useSyncExternalStore`：继续作为 React 桥，不换库。
- 现有测试基建：vitest、e2e flux-test-server 台账、`check:docs-*` 文档检查；不新建框架。

## Current Baseline

- 现状（2026-12-21 调研实测）：`scope-store.ts` 是 zustand-vanilla；`evaluate.ts` 手动 collector + `LeafValueState` 缓存；`node-renderer-resolved.tsx` 用 `scopeChangeHitsDependencies` + `useSyncExternalStoreWithSelector`；`scope.ts` 写路径 `Object.is` diff + `setSnapshot`。
- 量化证据（`_tmp/signal-research/flux-slice.ts`）：同一切片下现行模型公式重算 200,970 / 节点更新 9,570；信号模型 4,030 / 967（真库 alien-signals）。
- 既有 gate：T4-4 信号投影为 `Deferred / watch-only`（M5 裁定未越线）；本 roadmap 是 reopen 后的执行蓝图，不是启动声明。

## Dependency Graph

```mermaid
flowchart LR
  WI1[WI1 内核与适配层] --> WI2[WI2 依赖收集自动追踪]
  WI1 --> WI3[WI3 组合作用域]
  WI2 --> WI3
  WI2 --> WI4[WI4 节点解析与 useSignal]
  WI3 --> WI4
  WI4 --> WI5[WI5 hooks useScopeSelector]
  WI5 --> WI6[WI6 差分验收与基准]
  WI1 --> WI7[WI7 阶段A文档同步]
  WI2 --> WI7
  WI3 --> WI7
  WI4 --> WI8[WI8 阶段B文档同步]
  WI5 --> WI8
  WI6 --> WI8
  WI7 --> WI9[WI9 全仓文档扫描与收口]
  WI8 --> WI9
  WI10[WI10 退役清理] --> WI9
  WI6 --> WI10
  WI6 --> WI11[WI11 async-data 信号化]
  WI6 --> WI12[WI12 debugger 读边]
```

## Cross-Cutting

- **协议不变量**：`ScopeRef` 接口（get/has/update/merge/replace/readOwn/readVisible/materializeVisible）不变；`ScopeStore` 接口不变；`ScopeChange` 诊断面保留；`ScopeDependencySet` 类型保留（诊断/静态投影/调试依赖）。
- **禁止事项**：不新增公开导出（`flux-core/src/index.ts`、`flux-runtime/src/index.ts`）除非有 plan + 人类裁决；不引入 Proxy（`reactive`）——显式 `get/set`；不改 `frontend-programming-model.md` 七原语；不在 gate 前启动实现；**不留 zustand 兼容层/双写/开关**（替换即删除旧实现）。
- **退役范围**：flux 状态核的 4 个 store（scope/form/page/surface）+ `flux-runtime`/`flux-bundle` 的 zustand 依赖；外部子系统（gantt/spreadsheet/word/report/debugger 面板等）自己的 zustand store 不在此列（§2.1(b)）。
- **测试口径**：语义套件（glitch-free / 等值剪枝 / 动态依赖 / batch / dispose / cycle）必须先于实现落为包内单测；差分测试作为阶段 B 的验收门槛。
- **性能口径**：沿用 `performance-design-requirements.md` 的三指标；不新增未登记的基准脚本（进 bench 的脚本按现有契约）。
- **文档更新口径**：文档更新是独立 WI（WI7–WI9），**不滞后于实现**——每个阶段交付时同步其 owner 文档；文档描述必须与 live 代码一致（false claim = 缺陷）；历史 audit/plan/log 类文档不改（append-only 原则），只改 owner 文档 / 参考表 / codebase-map / quick-reference。

## Deep Audit Record

（暂无）
