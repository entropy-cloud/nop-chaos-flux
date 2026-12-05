---
status: active
mission: flux-metamodel-refactor
work-item: M0-WI1
verify: [typecheck, build, lint, test, check]
---

# 2026-11-22-mmr-m0-react-hotfix-plan Flux 元模型重构 M0：预重构 React 热修

> Source: docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md §3 M0（META-R5 + REACT19-R2 双 PASS）
> Related: docs/research/2026-11-22-flux-tiered-improvement-design.md（r8 PASS，前置设计）

## Current Baseline

- 判别测试已存在：`packages/flux-react/src/use-sync-external-store-with-selector.test.tsx`（vitest config 的 babel filter 仅对该 fork 模块施加 `reactCompilerPreset`，CI 可判别编译面回归）。
- fork 本体 `packages/flux-react/src/use-sync-external-store-with-selector.ts:57` 带 `'use no memo'` bail：现有实现依赖 `useMemo` 工厂随 `selector`/`isEqual` 身份变化重跑获得全新可变 `memo` 对象；React Compiler 会把该对象提升为跨渲染复用的 memo-cache 槽位，静态快照（`() => null`）下 selector 永不重跑 → 重编译 props 冻结（P0-MA5.1-003 / IS-page-designer-015 根因层）。npm `use-sync-external-store` 1.6.0 是同一 bug 形态（roadmap 拒绝清单 #12：不换 npm）。
- npm shim 消费面（2026-11-22 实测 grep）：`use-sync-external-store/shim/with-selector` 共 **10 个非测试文件 + 2 个测试文件**，分布在 5 包——flow-designer-renderers（1）、nop-debugger（1）、report-designer-renderers（1 + 1 test）、spreadsheet-renderers（2 + 1 test）、word-editor-renderers（5）。5 包内**无其他** npm `use-sync-external-store` 入口使用。4 包已在 dependencies 依赖 `@nop-chaos/flux-react`；**nop-debugger 仅 devDependencies 持有该依赖**（`packages/nop-debugger/package.json` devDependencies 段），运行时 import 边缺失，迁移需移入 dependencies。
- 全仓 `'use no memo'` 指令实测 **11 处**（非测试、注释行除外）：fork:57（本 plan Phase 1 消除）+ 其余 10 处待审计/登记：`flux-react/src/node-renderer-resolved.tsx:66`、`flux-react/src/render-nodes.tsx:314`、`flux-renderers-basic/src/dynamic-renderer.tsx:69`、`flux-renderers-content/src/mapping.tsx:50`、`flux-renderers-content/src/diff-view/diff-view-renderer.tsx:70,191,455`、`flux-renderers-content/src/diff-view/components/diff-file-list.tsx:26`、`flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts:7`（已知难点：模块级可变缓存 + version 计数，bisect 证明不可删）、`flux-renderers-form/src/renderers/form.tsx:82`。
- 现有 `check:audit-react19-optimization-candidates` 为 `[info]` 级建议扫描，**不在 `pnpm check` 链内**，结构性无法充当 bail 台账（roadmap S8/M0：需独立 registry（file:line 键）+ CI 门禁）。
- `useDeferredValue` 全仓仅 1 处（`nop-debugger/src/panel.tsx:162`）。表格过滤/搜索重路径：`packages/flux-renderers-data/src/table-renderer.tsx:142`（`useTableFilter`）→ `:179-187` `filteredData = useMemo(processTableData(source, itemKey, sort, filterState))`；`commitFilters` 已用 `startTransition` 包裹本地/scope 写入（`use-table-filter.ts:106-120`），但**消费侧**（`filteredData` 及下游 tree/group/pagination 派生）对受控来源（`schemaProps.filters` 外部状态）无 deferral。
- HEAD 基线：`pnpm typecheck/build/lint/test/check` 全绿（wave10 收口 commit 71974ba38）。

## Goals

- selector fork 实现 React-Compiler 安全：删除 `:57` bail，判别测试在 babel filter 编译面下保持绿。
- 5 包全部 npm shim 消费者（10 非测试 + 2 测试文件）迁移到修好的本地 fork；迁移后 5 包移除 `use-sync-external-store` 依赖（nop-debugger 增补 `@nop-chaos/flux-react` 工作区依赖）。
- bail 台账落地：`scripts/baselines/react-compiler-bail-ledger.json`（file:line 键 + reason + 登记 plan）+ `check:react-compiler-bail-ledger` 门禁进 `pnpm check` 链；未登记新增 bail 即红、登记行漂移即红；附 scripts/**tests** 回归测试。
- 10 处存量 bail 逐点审计：可证可删的删（删后所属包测试仍绿），不可删的登记入册（含已知难点 use-table-row-scope-cache.ts:7）。
- `useDeferredValue` 接入表格过滤/搜索消费侧并有测试。

## Non-Goals

- M1 元模型收口（RendererDefinition/Slot/Capability）——后继 plan。
- npm `use-sync-external-store` 从整个 workspace 根删除（fork 现有 6 个消费点——5 个 flux-react 包内相对导入 + 1 个跨包 `flux-bundle/src/use-sync-external-store-shim.ts` re-export——保持现状；fork 头注释同步面更新）。
- `NodeRendererResolved` 8 context 收敛（M4b，退出判据 profiler 曲线）。
- CRUD 查询表单侧 deferral（见 Deferred But Adjudicated）。
- `use-table-row-scope-cache.ts:7` 的结构性重构（登记入册即本 plan 义务；修掉模块级可变缓存是独立工作）。

## Task Route

- Type: `architecture change`（编译器安全语义 + 包依赖面 + 新 CI 门禁）
- Owner Docs: `docs/architecture/renderer-runtime.md`（hooks 契约）、`docs/architecture/flux-runtime-module-boundaries.md`（包边界/依赖方向）、`docs/references/quick-reference.md`（hook API 面，若索引及 selector fork 需更新）
- Skill Selection Basis: 无匹配 skill；`nop-git` 仅交付提交阶段由协调会话使用。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- 执行前置：共享工作树上在飞的 E3 Wave 11（另一会话收口中）必须先提交，避免验证负载互相干扰与提交缠绕。本 plan 产品代码执行自 wave11 commit 后开始。
- 数据迁移：无；`scripts/baselines/react-compiler-bail-ledger.json` 为新增基线文件，回滚 = 删脚本 + 基线 + package.json 两行。

## Phase 1 — selector fork 编译器安全化（消 bail）

Targets: `packages/flux-react/src/use-sync-external-store-with-selector.ts`、`packages/flux-react/src/use-sync-external-store-with-selector.test.tsx`（仅按需补用例）
Skill: none

- [x] Fix: 重写 fork 内部 memoization——删除 `'use no memo'` 与对应 eslint-disable；`memo` 对象从 `useMemo` 工厂内新建改为 `useRef` 持有 + **按输入身份键显式失效**（`selector`/`isEqual`/`getSnapshot`/`getServerSnapshot` 任一身份变化即重置 `hasMemo:false`），异常路径回滚（丢弃渲染不污染已提交 memo，对齐 React 内部 `useSyncExternalStore` inst 模式）。**对外契约不变**：签名、`getServerSnapshot` 可选语义、`instRef`+`useEffect` 更新时序全部保留；`getSelectionSnapshot` 闭包读取当前 memo 态。
- [x] Proof: 判别测试 `pnpm --filter @nop-chaos/flux-react test -- use-sync-external-store-with-selector` 绿（babel filter 编译面下 selector 身份变化仍重跑）；并补 1 个用例：`isEqual` 身份变化同样触发重置（现测试只覆盖 selector 变化）。
- [x] Fix: 更新 fork 头注释——Phase 2 迁移后"12 个 npm 消费者不在同步面"的告警段改写为迁移后事实（0 个 npm 消费者）。
- [x] Proof: `grep -n "use no memo" packages/flux-react/src/use-sync-external-store-with-selector.ts` 零命中。

Exit Criteria:

- [x] bail 消除且判别器（含新增 isEqual 用例）在 flux-react 包测试内绿。
- [x] `docs/references/quick-reference.md` 若提及该 fork 的 bail/编译器限制则同步更新，否则记 "No owner-doc update required"。（2026-11-22 executor：quick-reference.md 无该 fork/bail 条目——"No owner-doc update required"；2026-11-22 协调会话补写：`docs/architecture/renderer-runtime.md` per-node refresh 契约段已改述为 M0 后语义——ref 持有 + 身份键控失效 + 异常回滚、无 bail 残留、对照实验注记。）
- [x] `docs/logs/` 按决策项记录（无决策则 "No log entry required"）。（2026-11-22 协调会话：M0 收口条目落 docs/logs/2026/11-22.md，含四 Phase 决策与验证汇总。）

## Phase 2 — npm shim → 本地 fork 迁移（5 包 12 文件）+ 依赖收口

Targets: 上文 Baseline 所列 10 非测试文件 + 2 测试文件（`report-designer-renderers/src/page-renderer-selector.test.tsx`、`spreadsheet-renderers/src/page-renderer-selector.test.tsx`）、5 个 `packages/*/package.json`
Skill: none

- [x] Fix: 12 个文件 import 从 `use-sync-external-store/shim/with-selector` 改 `@nop-chaos/flux-react`（对 nop-debugger：先在其 `package.json` dependencies 增 `"@nop-chaos/flux-react": "workspace:*"` 并 `pnpm install` 刷新 lockfile）。
- [x] Fix: 5 包 `package.json` 移除 `use-sync-external-store` 依赖（迁移后实测零残余使用；`pnpm install` 后 `grep -rn "use-sync-external-store" packages/{flow-designer-renderers,nop-debugger,report-designer-renderers,spreadsheet-renderers,word-editor-renderers}/src` 零命中——grep 必须限定 src，`node_modules/.cache` 构建产物会污染无范围 grep）。同批审计并移除各包 devDependencies 中的 `@types/use-sync-external-store`（运行时依赖删除后类型包随迁，仅保留仍消费 npm 包的包）。（2026-11-22 executor：`@types/use-sync-external-store` 全仓仅 word-editor-renderers devDependencies 持有，已随迁移移除；迁移后全仓 packages/_/src、apps/_/src 零 npm shim import。附带修复 3 个因 barrel 引入而破的测试 mock：dataset-panel/field-list 的 `@nop-chaos/ui` mock 补 `Spinner`（flux-react barrel 的 lazy-renderer-component 模块级 JSX 求值需要）、use-word-editor-state-mounted 的 flux-react mock 改 importOriginal 保留真 fork（selection selector 依赖字段级 isEqual，naive mock 会触发 forceStoreRerender 循环）。）
- [x] Proof: `pnpm check:workspace-manifest-deps` + `pnpm check:deps-baseline` 绿（若 deps-baseline 登记有这 5 包该依赖行，随迁移移除并在 reRegistrationNotes 记录）。（deps-baseline 仅登记 no-circular 签名，无这 5 包 use-sync-external-store 行，无需 reRegistrationNote。）
- [x] Proof: 5 包各自 `pnpm --filter <pkg> test` 绿（重点：两个 page-renderer-selector 测试——它们原本测 npm 行为，迁移后测本地 fork 同语义）。（report 23 文件/221 测试含 page-renderer-selector 3 用例、spreadsheet 28/187 含 1 用例、word-editor 26/166、nop-debugger 41/285、flow-designer 52/319，全部 exit 0。）
- [x] Proof: `pnpm check:knip-baseline` 绿（如 fork 新增跨包消费者导致 knip 计数变化，按基线规程登记）。（exit 0，无新增命中。）

Exit Criteria:

- [x] 5 包零 npm shim import、依赖收口完成、相关包测试绿。
- [x] `docs/architecture/flux-runtime-module-boundaries.md` 记录 nop-debugger→flux-react 新依赖方向及理由（调试器包消费渲染层 hook 属合法向下一层）。（2026-11-22 协调会话补写：Diagnostics And AI Extension Packages 节增依赖方向注记——runtime dependencies 边 + 合法向下层理由 + npm shim 零残余。）
- [x] `docs/logs/` 更新（依赖面变化属决策项）。（2026-11-22 协调会话：见 docs/logs/2026/11-22.md M0 收口条目 Phase 2 段。）

## Phase 3 — bail 台账 registry + CI 门禁 + 10 处存量审计

Targets: `scripts/check-react-compiler-bail-ledger.mjs`（新增）、`scripts/baselines/react-compiler-bail-ledger.json`（新增）、`scripts/__tests__/check-react-compiler-bail-ledger.test.ts`（新增）、根 `package.json` check 链、10 处存量 bail 文件（审计中可删者）
Skill: none

- [x] Add: 门禁脚本——复用 `scripts/audit/shared.mjs` 的注释感知行扫描（`getCodeTextForLine`，防止把注释里的指令文本计入），扫描 `apps/ packages/ tests/`（排除 dist/node_modules/test-results 与 `*.test.*`）中的 `'use no memo'` 指令，live 集合按 `<relpath>:<line>` 键与基线比对：未登记新增 → exit 1；基线行在 live 集合中缺失（已删或行号漂移）→ exit 1（行号漂移必须重新登记，保台账诚实）。基线条目字段：`file`、`line`、`reason`、`registeredBy`。
- [x] Add: 基线初始登记 = Phase 3 审计终态（预期 10 处或更少，取决于下条审计删减）。（终态 4 处——6 处按删证标准删除，见 Execution 审计表。）
- [x] Fix: 10 处存量逐点审计——每处尝试删除指令并跑所属包测试（聚焦该包 vitest）；绿则删（并从基线省去），红则登记入册（reason 摘自文件头既有注释或本轮实测证据；`use-table-row-scope-cache.ts:7` 已知不可删——plan 2026-09-28-7 bisect 证据）。**逐处记录判定与证据行**（删/留 + 测试结果）。**删证标准**：React Compiler 仅在 playground 构建面与 fork 的 babel filter 测试面生效，包级 vitest 绿不构成编译面安全证明——删除仅当 (a) 文件内无跨渲染可变态（render-phase mutation / 模块级可变缓存 / 手工 memo 依赖工厂重跑语义）且 (b) 所属包套件 + typecheck 无指令绿；任何文件注释声称 compiler-specific 失效机理（bisect/实测证据）的一律登记不删；删除项的编译面回归网 = 收口阶段全量 e2e（playground 构建面）。（审计表见 Execution 段。）
- [x] Add: `scripts/__tests__/check-react-compiler-bail-ledger.test.ts`——fixture 树（`FLUX_AUDIT_SCAN_ROOT` override，对齐 0150-1 治理模式）覆盖：未登记新增红、登记齐全绿、行号漂移红、注释内指令文本不计入。（4/4 绿；fixture 树 + `--baseline` 临时基线双隔离，对齐 check-console-baseline 先例。）
- [x] Add: 根 `package.json` 增 `check:react-compiler-bail-ledger` 并入 `check` 链（置于 `check:react19` 之后）。
- [x] Proof: `pnpm check:react-compiler-bail-ledger` 绿；`pnpm test:scripts` 绿（含新回归测试）；`pnpm check` 全链 exit 0。（2026-11-22 executor：前两项聚焦验证已绿——`node scripts/check-react-compiler-bail-ledger.mjs` exit 0（4 登记处零漂移）、scripts 全套 36 文件/221 用例 +2 skipped exit 0；2026-11-22 协调会话收口：`pnpm check` exit 0 于 mmrm0-final-1（wave12 开工前树）；wave12 在飞期间复验——check 链 30+ 子项逐项全绿（含 bail-ledger、test:scripts），唯二红 scanner perf-suspects 109>97 与 knip（bridges.ts#BridgeState + wave12 未登记迁移 spec）逐项归因 wave12 未提交桥代码，M0 文件零命中，非 M0 交付阻塞。）

Exit Criteria:

- [x] 门禁进链且四类判别（新增红/齐全绿/漂移红/注释不计）有 committed 回归测试。（回归测试已落 `scripts/__tests__/check-react-compiler-bail-ledger.test.ts`；commit 由协调会话统一执行。）
- [x] 10 处存量判定全部落档（删除处 grep 零命中；保留处基线登记含 reason）。
- [x] `docs/logs/` 更新（新门禁 + 审计结论）。（2026-11-22 协调会话：见 docs/logs/2026/11-22.md M0 收口条目 Phase 3 段。）

## Phase 4 — useDeferredValue 接入表格过滤/搜索

Targets: `packages/flux-renderers-data/src/table-renderer.tsx`（filteredData 消费侧）、新增/扩展 `packages/flux-renderers-data/src/table-renderer/` 下测试
Skill: none

- [x] Add: `filteredData` 的 `filterState` 入参改经 `useDeferredValue`（`const deferredFilterState = useDeferredValue(filterState)`，processTableData 及下游 tree/group/分页派生吃 deferred 值；表头筛选控件与 `handleFilter/handleSearch` 仍吃即时 `filterState`——输入即时回显、重计算降级并发）。（sortState/sortEntries 保持即时入参；onFilterStateChange clamp 回调保持即时 nextFilterState；表头 `filterState={filterState}` 即时。）
- [x] Add: 判别测试——受控来源（`filters` prop）更新 keyword 后：输入/表头即时响应，重计算结果在 deferral 落定后出现（`await act` 推进；断言最终行集正确 + deferred 中间态不抛）；本地 ownership 路径回归（startTransition 与 deferred 叠加无双跳/丢更新）。（`table-renderer/table-filter-deferral.test.tsx` 2/2 绿。执行注记：受控路径的 props 经 node store 订阅异步传播，"stale 中间 DOM 态"在该 harness 内不可稳定观测（act 内 waitFor 不推进）——按 plan 判据落为：弹层搜索框即时回显新 keyword + deferral 落定后行集正确 + 中间态无部分行集/无抛错；探测证明 rerender 在 act 内完成 input='li'/rows=1。）
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-data test` 绿（新增用例 + 既有 table 套件回归）。（191 文件/1183 用例全绿 exit 0，含 scope 路径既有套件。）

Exit Criteria:

- [x] deferral 生效且两 ownership 路径（local/controlled）测试绿；scope 路径既有测试不回归。
- [x] `docs/architecture/renderer-runtime.md` 或表格 owner 文档记录 deferral 语义（消费侧 deferred、控制侧即时），或记 "No owner-doc update required" 并说明理由。（2026-11-22 协调会话补写：`docs/components/table/design.md` §7 增「消费侧 filter deferral」条目——filteredData 派生吃 deferred、表头控件/handleFilter/handleSearch/clamp 回调即时、sortState 即时、锚测试。）
- [x] `docs/logs/` 更新。（2026-11-22 协调会话：见 docs/logs/2026/11-22.md M0 收口条目 Phase 4 段。）

## Execution

- Executor: agent_018f0e8e-d648-416f-be0a-34777ff013d6
  - 职责边界：Phase 1–4 实现 + 聚焦级验证（单文件/单包 vitest、check:react-compiler-bail-ledger 单项）；全链与共享面落点见下行执行注记。
- 执行注记（2026-11-22 协调会话落）：wave11（在飞共享工作树批次，另一会话收口中）验证轮运行期间，Executor 先行实施 Phase 1–4 代码与**聚焦级**验证（单文件/单包 vitest、check:react-compiler-bail-ledger 单项），**不运行**全链 `pnpm test/check`、**不写入**共享面文件（`docs/logs/`、架构 owner docs——这些在 Phase 出口判据对应的落点改为 wave11 提交后统一补写并届时勾选）。全链 Verification 与 daily log 由协调会话在 wave11 commit 后统一执行。
- 收口注记（2026-11-22 协调会话，Executor 完成后）：wave11 dir-run 实测单轮 >2h，×3 轮 + oracle + 全链预计数小时；完全串行代价过高，改为**分级放行**——协调会话即刻运行单元级全链（typecheck/check/lint/build/test；负载与 Executor 已跑的 5 包套件同量级，wave 协议自带瞬态归因），`test:e2e`（Chrome/端口直接冲突 + fps 阈值敏感）与提交、共享面文档（daily log 防并发覆写）仍严格等 wave11 进程退出/提交。

### Phase 3 存量 bail 逐点审计表（2026-11-22 executor，删证标准见 Phase 3 Fix 项）

| #   | 站点                                                                              | 判定                                        | 证据                                                                                                                                                                                                       |
| --- | --------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `packages/flux-react/src/use-sync-external-store-with-selector.ts:57`             | **删除**（Phase 1 重写，键控失效替代 bail） | 判别器 2/2 绿（babel filter 编译面）；对照实验：旧实现去指令 2/2 红                                                                                                                                        |
| 2   | `packages/flux-react/src/node-renderer-resolved.tsx:66`                           | **登记**                                    | codebase-map.md:33 "hand-memoized — Do not strip…；React Compiler is opted out"（2026-10-20 审计逐字核验）；P0-MA5.1-003 逐节点刷新管线 = fork 直接消费面，包级 vitest 不构成编译面证明                    |
| 3   | `packages/flux-react/src/render-nodes.tsx:314`                                    | **登记**                                    | codebase-map.md:34 "Same as above"；fragment 渲染管线根（scope 缓存/useId 键控）                                                                                                                           |
| 4   | `packages/flux-renderers-basic/src/dynamic-renderer.tsx:69`                       | **登记**                                    | 文件内实测证据注释（:93）：plan 2026-09-29-4 R2-P16——无指令时每次父重渲染重走编译模板重建动态元素树；loadActionRef ref-sync 同文件耦合                                                                     |
| 5   | `packages/flux-renderers-content/src/mapping.tsx:50`                              | **删除**                                    | 起源 = 2026-07-28-0900-2 批量 opt-out（lint 合规驱动，非编译器失效证据）；文件无跨渲染可变态（纯 useMemo mergeMaps）；删后 content 包 49 文件/386 用例绿 + typecheck 0 + eslint（含 react-compiler 规则）0 |
| 6-8 | `packages/flux-renderers-content/src/diff-view/diff-view-renderer.tsx:70,191,455` | **删除**                                    | 同上起源；SingleFileDiff（4×useDebouncedValue+useMemo computeDiffFile）/DiffViewRenderer 入口/CrossFileDiffView（useState+useCallback）均无跨渲染可变态；同套删除验证绿                                    |
| 9   | `packages/flux-renderers-content/src/diff-view/components/diff-file-list.tsx:26`  | **删除**                                    | 同上起源；useState/useMemo 纯派生；同套删除验证绿                                                                                                                                                          |
| 10  | `packages/flux-renderers-form/src/renderers/form.tsx:82`                          | **删除**                                    | 起源 = 同 plan P0-F（"add directive or remove 6 redundant useMemo"的合规分支）；refs 写入均在 effect 内；删后 form 包 134 文件/1131 用例绿 + typecheck 0 + eslint 0                                        |
| 11  | `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts:7`  | **登记**                                    | 文件头注释：plan 2026-09-28-7 live bisect（bump→useSyncExternalStore→snapshot 失效链静默失效）；模块级可变缓存 + version 计数 + post-render population                                                     |

- 删除合计 7 处（#1 + #5 + #6-8 + #9 + #10），登记合计 4 处（#2/#3/#4/#11，即基线 `scripts/baselines/react-compiler-bail-ledger.json` 终态）；删除处 grep 零命中（`node scripts/check-react-compiler-bail-ledger.mjs` exit 0）。
- 删除项编译面回归网：收口阶段全量 e2e（playground 构建面）——form/mapping/diff-view 演示页均在 playground 面。

## Draft Review Record

- dispatch review #review-mmr-m0-2026-11-22-mmr-m0-react-hotfix-plan-1-4f2a91c7 to agent_1804beb1-4988-4e2d-bd74-7e874aff1f32
- 2026-11-22：iteration 1，共识 pass #review-mmr-m0-2026-11-22-mmr-m0-react-hotfix-plan-1-4f2a91c7
  - Reviewer: agent_1804beb1（fresh session，独立复核全部 load-bearing 事实声明：bail 11 处行号、12 文件 5 包分布、check 链成员关系、useDeferredValue 唯一使用点、表格过滤路径、gate 基建——全部复现）。
  - 4 Minor 全部吸收：① nop-debugger 依赖基线改述为"仅 devDependencies"；② Phase 2 零命中 grep 限定 src + 增补 `@types/use-sync-external-store` 随迁审计项；③ Non-Goals 消费点措辞改"5 in-package + 1 跨包 flux-bundle"；④ useDeferredValue 表格侧收窄为已登记的 Deferred（roadmap M0 退出判据仍满足）。
  - 状态翻转：reviewer verdict pass → plan 升 active（执行仍受 Infrastructure And Config Prereqs 中 wave11 序列约束）。

## Verification

Executor 聚焦级验证（2026-11-22，runId=agent_018f0e8e；全链 typecheck/build/lint/test/check 留给协调会话收口轮，不在此记 pass 行）：

- Phase 1：`npx vitest run src/use-sync-external-store-with-selector.test.tsx`（flux-react，babel reactCompilerPreset filter 面）exit 0，2/2 绿（selector 身份变化 + 新增 isEqual 身份变化用例）；对照实验：旧实现去掉指令跑同文件 2/2 红（编译面判别器有效性证明）
- Phase 1：`pnpm --filter @nop-chaos/flux-react test` exit 0（86 文件 621 用例 +1 skipped，含重写后终态）；`pnpm --filter @nop-chaos/flux-react typecheck` exit 0；fork 两文件 `npx eslint` exit 0；`grep -n "use no memo" packages/flux-react/src/use-sync-external-store-with-selector.ts` 零命中（exit 1）
- Phase 2：`pnpm install` exit 0（lockfile 净化：5 importer 移除 use-sync-external-store、nop-debugger 增 flux-react deps、@types 包整树移除）；`grep -rn "use-sync-external-store" packages/{flow-designer-renderers,nop-debugger,report-designer-renderers,spreadsheet-renderers,word-editor-renderers}/src` 零命中
- Phase 2：`node scripts/check-workspace-manifest-deps.mjs` exit 0；`node scripts/check-deps-baseline.mjs` exit 0（58/58 no-circular，无新增，无需 reRegistrationNote）；`node scripts/check-knip-baseline.mjs` exit 0
- Phase 2：5 包套件 exit 0——report-designer-renderers 23 文件/221 用例（含 page-renderer-selector 3 用例）、spreadsheet-renderers 28/187（含 page-renderer-selector 1 用例）、word-editor-renderers 26/166、nop-debugger 41/285、flow-designer-renderers 52/319；5 包 `typecheck` exit 0；12 迁移文件 + 3 个修复的测试 mock 文件 `npx eslint` exit 0
- Phase 3：`node scripts/check-react-compiler-bail-ledger.mjs` exit 0（4 登记处零新增零漂移）；`npx vitest run --config vitest.scripts.config.ts scripts/__tests__/check-react-compiler-bail-ledger.test.ts` exit 0（4/4：新增红/齐全绿/漂移红/注释不计）；全套 `vitest run --config vitest.scripts.config.ts` exit 0（36 文件/221 用例 +2 skipped）
- Phase 3 删除验证：`pnpm --filter @nop-chaos/flux-renderers-content test` exit 0（49/386）+ typecheck 0 + eslint 0；`pnpm --filter @nop-chaos/flux-renderers-form test` exit 0（134/1131+1 skipped）+ typecheck 0 + eslint 0
- Phase 4：`npx vitest run src/table-renderer/table-filter-deferral.test.tsx`（flux-renderers-data）exit 0（2/2：受控即时回显+落定行集、本地 set/clear 双向）；`pnpm --filter @nop-chaos/flux-renderers-data test` exit 0（191 文件/1183 用例，含 scope 路径既有套件）；typecheck 0；table-renderer.tsx + 新测试 `npx eslint` exit 0

- pass typecheck mmrm0-final-1 exit=0 payload=c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8
- pass build mmrm0-final-1 exit=0 payload=c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8
- pass lint mmrm0-final-1 exit=0 payload=c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8
- pass check mmrm0-final-1 exit=0 payload=c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8
  - 附记（协调会话收口轮，2026-11-22）：`pnpm check` 首跑红——`find-react19-optimization-candidates` 689 > 基线 667；归因 = M0 Phase 3 删除 6 处 bail 后其 memo/useCallback 落入建议扫描器（22 处命中全部位于 6 个去 bail 文件，已逐一核对）。按规程重登记 667→689（reRegistrationNote 落 scanner-baselines.json，处置归属 M4 memo 收敛；编译器豁免追踪由新门禁 check:react-compiler-bail-ledger 承接）。复跑 exit 0（222.9s）。
- pass test mmrm0-final-2 exit=0 payload=c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8
  - 附记（协调会话收口轮，2026-11-22，wave11 commit 4671ceb4d 后单会话独跑）：`pnpm test` 全仓 48 vitest 项目 exit 0（首轮并发 wave11 会话同套件致 playground app-devtools-host 5s 超时假红，wave11 判别修复 `{timeout:30_000}` 入库后独跑全绿）。
- 附记（check 复验，2026-11-22 协调会话）：wave12 在飞期间全链 exit 1——红项为 scanner-baselines 三扫描器（discover-audit-suspects 942>925 / find-async-without-failure-path 413>408 / find-performance-suspects 109>97）与 knip（bridges.ts#BridgeState + wave12 未登记迁移 spec）；closure audit 以 HEAD 树导出对照逐 hit 分解：三扫描器超基线增量（+17/+5/+12）与 knip 全部 19 命中 100% 落 wave12 未提交文件，M0 路径零超限命中；check 链其余 30+ 子项（含 check:react-compiler-bail-ledger、test:scripts）逐项复验全绿。披露（audit Minor 2）：Phase 1 测试重写在 discover 扫描器新增 1 命中（`test-module-top-let`，use-sync-external-store-with-selector.test.tsx:39），恰耗尽该基线最后余量（924→925=基线），mmrm0-final-1 仍合法绿（gate 仅罚"超限"），但交付后该扫描器零 slack。
- 附记（e2e 编译面回归网，2026-11-22 协调会话）：`E2E_EXCLUDE_WATCH_ONLY=1 pnpm test:e2e` 853 passed / 106 failed / 25 skipped（36.6m）。106 失败全数归因存量非 M0：~104 例 error-monitor 控制台噪声（strict 校验 `unknown-property`——scope-debug 对非 form/page 场景注入 body + demo 未声明 prop；`unvalidated-component-target`——component: 选择器无绑定元数据）；2 例行为失败（c7 swipe-cell CDP touch-drag、notion empty-copy click 超时）A/B 实证存量（fork/table/form 回退 HEAD 后仍同败）。去 bail 文件编译面（form/mapping/diff-view/table 演示页）主断言全过。playwright 全量自 2026-08-09 DV 后首跑，存量红漂移累计，处置归后续批次。
- payload c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8 base=4671ceb4d1c8519834df6bcc68dc858c9487adf1 paths=["docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/renderer-runtime.md","docs/components/table/design.md","docs/logs/2026/11-22.md","docs/plans/2026-11-22-mmr-m0-react-hotfix-plan.md","docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md","docs/research/2026-11-22-flux-tiered-improvement-design.md","package.json","packages/flow-designer-renderers/package.json","packages/flow-designer-renderers/src/designer-context.ts","packages/flux-react/src/use-sync-external-store-with-selector.test.tsx","packages/flux-react/src/use-sync-external-store-with-selector.ts","packages/flux-renderers-content/src/diff-view/components/diff-file-list.tsx","packages/flux-renderers-content/src/diff-view/diff-view-renderer.tsx","packages/flux-renderers-content/src/mapping.tsx","packages/flux-renderers-data/src/table-renderer.tsx","packages/flux-renderers-data/src/table-renderer/table-filter-deferral.test.tsx","packages/flux-renderers-form/src/renderers/form.tsx","packages/nop-debugger/package.json","packages/nop-debugger/src/panel/hooks.ts","packages/report-designer-renderers/package.json","packages/report-designer-renderers/src/page-renderer-selector.test.tsx","packages/report-designer-renderers/src/page-renderer.tsx","packages/spreadsheet-renderers/package.json","packages/spreadsheet-renderers/src/page-renderer-selector.test.tsx","packages/spreadsheet-renderers/src/page-renderer.tsx","packages/spreadsheet-renderers/src/spreadsheet-interactions/use-snapshot.ts","packages/word-editor-renderers/package.json","packages/word-editor-renderers/src/__tests__/dataset-panel.test.tsx","packages/word-editor-renderers/src/__tests__/field-list.test.tsx","packages/word-editor-renderers/src/hooks/use-word-editor-state-mounted.test.tsx","packages/word-editor-renderers/src/hooks/use-word-editor-state.ts","packages/word-editor-renderers/src/panels/dataset-panel.tsx","packages/word-editor-renderers/src/panels/field-list.tsx","packages/word-editor-renderers/src/toolbar/page-controls.tsx","packages/word-editor-renderers/src/toolbar/ribbon-toolbar.tsx","pnpm-lock.yaml","scripts/__tests__/check-react-compiler-bail-ledger.test.ts","scripts/baselines/react-compiler-bail-ledger.json","scripts/baselines/scanner-baselines.json","scripts/check-react-compiler-bail-ledger.mjs"]

## Closure

- dispatch audit #audit-mmr-m0-2026-11-22-mmr-m0-react-hotfix-plan-1-9c4e21ab to agent_a1e0a04a-64e0-48b4-ba4b-74458c0e3bb1
- accepted #audit-mmr-m0-2026-11-22-mmr-m0-react-hotfix-plan-1-9c4e21ab: verdict approved 0B/0M/3Minor（fresh session 56 工具调用全量复核：A 计划完整性 PASS；B 行为声明 8 项 live 复证全过——fork 零 bail/台账 4 站点 exit 0/5 包零 npm shim 残留/nop-debugger dependencies 边/deferral 接线/3 去 Bail 文件纯指令行删除/check 链位次；C 三组判别测试 auditor 亲跑全绿；D 四处 owner-doc 对齐；E 验证诚实性含 HEAD 树导出对照逐 hit 分解——scanner 三扫描器超限增量 +17/+5/+12 与 knip 19 命中 100% wave12 未提交文件、41 路径 payload 与 git status 精确一致；3 Minor 全披露注记已吸收——scanner 红集三扫描器全名/Phase 1 测试 discover 命中耗尽基线余量披露/控制实验与 e2e A/B 属记录性证据由 auditor 披露非争议）payload=c7020e806fc6bd95791dee5ee621051cb867f6a305f789c05f9bea065ff22ad8 ownership=whole-files

## Deferred But Adjudicated

### CRUD 查询表单侧 deferral

- Classification: `optimization candidate`
- Why Not Blocking Closure: M0 退出判据为"useDeferredValue 接入且有测试"，表格过滤/搜索已满足；CRUD 查询表单的输入→scope 更新→autoQuery 链路 deferral 需先界定 autoQuery 触发语义，属独立行为面。
- Successor Required: `yes`
- Promotion Trigger: M4b profiler 轮或 CRUD 查询输入卡顿的 profiler 证据（roadmap §6 M4 验证矩阵产出）。
- **裁决（2026-12-05，`docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` Phase 2）**：触发窗口已过而未评估——M4b 已交付（`fa3f7f970`，2026-11-28）且其 profiler 对照轮已发生（scope-write 49.0→43.9ms、filter -2.5%、pagination +1.2% 噪声带内，见 `docs/logs/2026/11-28.md` M4b 条），未记录任何 CRUD 查询输入卡顿证据；其后的 arm3~arm7 审计-修复轮亦无该面命中登记。裁决=**维持 watch-only 挂起**（不立项 successor、不驳回），Promotion Trigger 改写为"下一次任何涉及 CRUD 查询表单链路的 profiler 轮或该面 profiler 卡顿证据"；本次裁决即触发器过窗的显式评估记录，消除"依赖有人记得触发器"的悬置态。
