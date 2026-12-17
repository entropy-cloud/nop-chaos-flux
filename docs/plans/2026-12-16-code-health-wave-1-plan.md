---
status: active
mission: standalone
work-item: local:code-health-wave1
verify: [typecheck, build, lint, test, check]
---

# 2026-12-16-code-health-wave-1-plan 代码健康第一波：机械收缩 + styling 契约对齐 + 定向性能 + 适度拆分

> Source: `docs/audits/2026-12-16-2137-deep-audit-code-health.md`（三域深审计，用户指令「设计坏味/性能热点/可读性深度审计→分级报告→重构候选清单→拟制计划→彻底执行」，范围口径=均衡，2026-12-16 ExitPlanMode 批准）
> Related: `docs/audits/deep-audit-2026-10-31.md`（D2 首批收缩衔接）；`docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md`（FW-1/FW-2 所有权协调，F1/F2/F3/S2 移交其后继）

## Current Baseline

- 2026-12-16 门禁口径（`scripts/baselines/`）：react19 624 / perf suspects 136 / as-any 31 / duplicates 581 / styling 250 / knip 313f-366e-588t / oversized warn 带 ~45 文件（豁免外无 >700）。10-31 深审计 820-825 已收口，门禁红为零。
- React Compiler 已全仓源码启用（playground 构建链），bail ledger 4 处；flux-bundle 分发产物构建**未**启用 compiler（`packages/flux-bundle/vite.config.ts:36`，仅 `react()`）。
- 工作区干净（仅 `.zcode/` 未跟踪）；calendar week-grid / performance-table / form.tsx 等在飞 WIP 已由归属会话提交，本计划仍按审计裁定不触碰其冷却期文件（calendar/gantt 克隆族）。
- 审计报告分级：P0×9（含实证热路径 O1/F6 + bundle compiler 缺失 R1 + 无界渲染 V1〔Deferred〕）、P1 结构坏味/契约违规/重复族（SC-1..7、DUP-1..5、XUI、死导出、god files×4）、P2 卫生/文档漂移。

## Goals

- 一个结果面：**零行为变化的代码健康改善波**——机械收缩（xui 常量/test-support 迁移/as-any 收尾/死 BEM/重复 util 归并/死导出/react19 有界批量）、styling 契约对齐（layout/basic/content 三包 chrome 归 CSS）、定向性能（O1 checkableWhen 按行缓存、F6 scope-debug 惰性投影）、4 文件机械拆分 + 2 处去重（DUP-1 分页条、DUP-2 校验失败发布器）、flux-bundle 启用 compiler + scheduling chunk 切分、3 处文档漂移修正、全部扫描器基线只降不升。
- 全部既有测试保持绿；`pnpm check` 全链零新增红。

## Non-Goals

- F1/F2/F3/S2（订阅/解析热路径与求值分配）→ 移交 `2026-12-09-fwp1` plan 与 FW-3 roadmap（后继所有权，见审计报告 §4.1）。
- V1 表格默认虚拟化阈值（行为变更，需产品裁决）；S2 投影 store 精确订阅（FW-1）；指针拖拽调宽 ×4 归并（DUP-6，语义不同中高风险）；clipboard/移动手势归并（DUP-7）；schema-renderer hook 化、action-adapter/request-runtime 拆分改名、flux-core 环类型下沉、tree 虚拟化、TableSchema 布尔分组（均 Deferred，见文末）。
- calendar/gantt 克隆族（D4，week-grid 冷却期）；`packages/ui/src/index.ts` 导出面（ask-first，本轮零改动）。
- 大规模 react19 清零（本轮有界批量 ~40-60 处，其余分批）；knip 已登记残留扩大收缩（822 队列继续）。

## Task Route

- Type: `implementation-only change`（零行为变化的重构波；含少量 owner-doc 对齐）
- Owner Docs: `docs/architecture/styling-system.md`（styling 契约）、`docs/architecture/renderer-markers-and-selectors.md`、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/architecture/flux-core.md`（utils 新增=保护区证据链：owner doc + 本计划）
- Skill Selection Basis: `nop-git`（交付提交）；其余无匹配 skill

## Test Strategy

Tier: **Should have tests**（零行为变化重构波：既有 17k+ 单测与各包套件为回归网；每 Phase 带实测 Proof 命令）。例外：Phase 3 两热点修复为行为邻近点，判别钉子测试**先红后绿**（Must-automate 局部）。迁移类改动（Phase 4 verbatim 拆分）以「包测试全绿 + 导出面不变 + 行数复核」为证，不新增测试。

## Infrastructure And Config Prereqs

- 无新增端口/env/外部服务；数据迁移无。
- flux-bundle 构建链变更（Phase 5）需 `check:flux-bundle-pack` 与 bundle-size 基线注记配套。

## Phase 1 — 机械收缩

Targets: `packages/flux-compiler/src/`、`packages/flux-react/src/`、`packages/flux-runtime/src/`、`packages/flux-core/src/utils/`、`packages/flux-renderers-layout/src/wizard-step-*.tsx`、`scripts/baselines/`
Skill: none

- [x] Add: flux-compiler 新增 `XUI_ACTIONS_KEY`/`XUI_IMPORTS_KEY` 常量 + 共享 record 读取 helper，替换 11+6 处裸串与 2 段重复守卫（node-compiler.ts / shape-validation-analyze.ts / diagnostics.ts / symbol-helpers.ts） (Fix)
- [x] Fix: `schema-compiler-prop-coverage.test-support.ts`（636 行）迁入 `__tests__/` 测试位 + 消费方 import 改写，移出产品门禁计数 (Fix)——执行注记：门禁计数全部 tracked 文件（含 **tests**），纯迁移不移出 warn 带，故同批拆为两个 <500 行半体（helpers+structural 285 行 / definitions 354 行），原文件删除
- [x] Fix: `schema-compiler/fields.ts:90` as-any → 类型化入参 union；as-any 基线 31→30 手改收缩 (Fix)——实现为 buildMetaProgram 循环改字面量槽位分支 + 单一泛型 compileMetaSlot 收口（switch 并集写无法关联槽位类型）
- [x] Fix: wizard BEM 标记改名非 BEM marker：`nop-wizard__step-nav-item` → `nop-wizard-step-nav-item`、`nop-wizard__step-body` → `nop-wizard-step-body`（全仓零 CSS/test/e2e 引用；GV-3 登记：这两处是 `find-missing-renderer-markers` 的承载 literal〔scanner-baselines.json:66，2026-12-06 有意添加〕，删除将 +2 新红——故改名保 scanner 满足、消 BEM 红线） (Fix)
- [x] Add: flux-core `utils/object.ts` 新增 `isPlainRecord` 泛型（保护区：owner doc + 本计划），归并 flux-compiler/flux-runtime 3 处本地实现；`shallowEqualSummary` → 复用 core `shallowEqualRecords`（**非字面替换**：status-path.ts:48 首调用 ref 为 `undefined` 且 core 实现无守卫——加 `Object.is(prev, undefined)` 短路守卫或等价防抛语义，签名差异一并核对）；flux-runtime `composeAbortSignals` 改名 `composeManagedAbortSignal` 消同名异签名 (Fix)
- [x] Fix: 死导出清理（特批项①，用户已随计划批准）：删 `createAutoRendererComponent`；`defaults-and-auto-renderer.test.tsx` **裁剪保留**——删其专属用例（:36 起与 :114 起两段），保留 `createDefaultEnv` fetcher/notify 契约用例（:15-34）、wrap/stamped-wrapper memoization 用例（:83-99，无重复覆盖）与裸定义 registry 接受用例（:101），不删整文件；`assertRendererRootAnchors` 移 `/test-support` 子路径（5 个包的 dom-structure 测试改从子路径导入）；删 `flux-runtime/src/error-utils.ts` 单行转发（5 处内部消费者直用 core 导出）+ 移除 `flux-action-core/src/action-core.ts:413` 的 `isAbortError` 二次转发（barrel 零外部消费）；flux-runtime barrel blob-download 族按批准口径收窄保留 `downloadBlob` 移出其余 4 个（修正：`kanban-export.ts:60` 为本地自有实现非 barrel 消费者——族内 barrel 导出仓内零外部消费，`downloadBlob` 为 runtime-action-helpers 内部使用面保留）；本族无 knip 登记条目，无需 knip 基线动作 (Fix)
- [x] Fix: react19 有界批量收缩——净收缩 6 处（use-row-quick-edit-draft 字段回调族；基线 624→618）。**执行裁定（GV-3 承载类实证扩展）**：gantt 7 回调恢复（useImperativeHandle/useEffect deps 链，lint exhaustive-deps 实证）；picker 14 位点全部恢复（lint 可见链恢复后残余 8 回调+2 派生 memo 仍致 form-advanced 套件 OOM——对照实验：strip stash 后 1118 绿零 OOM，恢复后同谱）；quick-edit 的 draftScopeStore store-creator useMemo 恢复（剥离致 vitest 无 compiler 变换下每渲染重建 store，data 套件 OOM 实证，恢复后 1206 绿）。恢复类检查清单（deps 链 lint / Context·JSX 身份 / store-creator 身份）已登记 scanner-baselines 注记 (Fix)
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint`；flux-compiler/flux-react/flux-runtime/flux-core 四包 `pnpm --filter <pkg> test`；`node scripts/audit/find-as-any-casts.mjs`、`node scripts/audit/find-react19-optimization-candidates.mjs` 实测计数核对收缩值 (Proof)

Exit Criteria:

- [x] 行为零变化（纯移动/常量化/改名/删除死重），四包测试全绿
- [x] 扫描器基线同步收缩（as-any 31→30/react19 624→618/styling 250→248/duplicates 581→572），plan-status --check 通过
- [x] flux-core.md 工具函数节补 `isPlainRecord` 一行（保护区证据链）

## Phase 2 — styling 契约对齐

Targets: `packages/flux-renderers-layout/src/{collapse-renderer,wizard-step-nav,wizard-step-body,steps-renderer}.tsx` + 各包 `styles.css`、`packages/flux-renderers-basic/src/page.tsx` + `styles.css`、`packages/flux-renderers-content/src/diff-view/`
Skill: none

- [x] Fix: collapse 触发器视觉迁移包 CSS（键 `[data-slot='collapse-trigger']`）；删除 collapse-content 内匿名 div（padding 上移槽 CSS） (Fix)——执行注记：`data-state` 改道未采纳，保留既有 `data-open` 属性通道并以其为 CSS 键（契约要求的 data-\* 通道已满足；8 处测试断言与 e2e 零扰动，避免与 ui primitive 自身 data-state 撞道）；disabled 断言改 CSS 源断言；ratchet collapse 5→0 闭零
- [x] Fix: page-remark / page-aside-resize-handle 视觉迁移 `flux-renderers-basic/src/styles.css`（既有 data-slot 键） (Fix)——handle 位置条件类改 `data-aside-position` 属性通道（asidePosition 已归一化 left/right 二值）
- [x] Fix: steps `nop-steps-indicator` 类删除，包 CSS 选择器改 `.nop-steps [data-slot='steps-indicator']` (Fix)
- [x] Fix: wizard 描述槽视觉类迁 CSS；diff-line 插值类删除改 `data-diff-type` + `data-clickable` 属性通道——CSS 侧改写 3 处 `.nop-diff-line-clickable` 选择器（`diff-view.css:240/:244/:794`）为 `[data-clickable='true']` 键（`[data-diff-type]` 键已存在）；测试断言面随通道同步改写：`ux-round2-a11y.test.tsx:83`（CSS 源串断言）、`diff-view-renderer.test.tsx:139,154`（DOM 类查询） (Fix)
- [x] Proof: 三包测试 + `grep` 复核无残留类引用（含测试/spec 断言面）+ `node scripts/audit/find-styling-suspects.mjs` 实测收缩核对 (Proof)

Exit Criteria:

- [x] 契约对齐：layout 族渲染器 tsx 零视觉 chrome，全部经 marker/data-\* + 包 CSS；行为/视觉等价——断言通道的包测试随通道改写并全绿；scoped e2e（w3a-w3b layout 族）31 断言全绿
- [x] No owner-doc update required（styling-system.md 契约条文不变，仅实现归位）

## Phase 3 — 定性性能热点（O1 + F6）

Targets: `packages/flux-renderers-data/src/table-renderer/use-table-selection.ts`、`packages/flux-renderers-basic/src/scope-debug.tsx`
Skill: none

- [x] Fix: O1 裁定——**尝试后回退，移入 Deferred**：per-record WeakMap 缓存实现经 3 个既有契约测试证伪（crud-selection-drift-renderer / fm3-contract-probes / table-select-all-mode：同一 record 在 legacy→cachedScope 阶段切换间判定值不稳定，跨阶段缓存在本征上不安全）→ 代码与判别测试整体回退，selection 契约测试复绿（data 全量 1206 绿）。安全实现需编译期依赖投影做失效判定，归 FW 族所有权域 (Fix)
- [x] Fix: F6——scope-debug selector 内仅按 `dataPaths` 投影（getIn 逐路径投影；展开态门控已有 enabled 承担），订阅语义不变 (Fix)——新增 dataPaths 投影判别钉子；basic 555 绿
- [x] Proof: basic 包测试全绿 + dataPaths 投影判别钉子先写后绿（555 绿）。O1 判别测试随实现回退一并移除（3 契约测试证伪裁定见上） (Proof)

Exit Criteria:

- [x] F6 判别钉子落地；O1 回退裁定 Deferred（契约测试证伪，语义零变化）
- [x] `docs/logs/2026/12-17.md` 决策条目落档

## Phase 4 — 拆分与去重

Targets: `packages/flux-renderers-form-advanced/src/{picker-renderer,upload-field}.tsx`、`packages/flux-renderers-data/src/table-renderer/table-header-row.tsx`、`packages/flux-renderers-data/src/{pagination-renderer.tsx,table-renderer/table-pagination-bar.tsx,crud-list-pagination.tsx}`、`packages/flux-runtime/src/form-runtime-owner.ts`
Skill: none

- [x] Add: picker 拆分裁定——**移入 Deferred**：本波对照实验实证 picker-renderer 对改动高度敏感（残余 8 回调剥离致套件 OOM，见 Phase 1 react19 裁定）；拆分虽属 verbatim 范畴，风险重估升高，不宜与本波大量其他改动同车 (Add)
- [x] Add: `upload-errors.ts` 机械抽取（upload-field 685→617+70：纯函数层 resolveValueMode/isAbortError/readResultItem/toUploadError\*/capability 契约常量下沉；上传执行管线与组件闭包态强耦合，不再深拆——617 仍在 warn 带但 <700 门禁余量扩大；form-advanced lint 0 / 1118 绿） (Add)
- [x] Add: table-header-row 拆分裁定——**移入 Deferred**：renderLeafHeaderCell（~240 行）被 Flat/Nested 双侧消费，拆分需先迁移该共享 helper 及其依赖面，属结构性重构而非承诺的 verbatim 机械迁移 (Add)
- [x] Fix: form-runtime-owner 抽 `pushDependentValidationFailure` helper 合并 :451/:497 重复发布器；`validateForm`/`validateSubtree` 遍历迁 `form-runtime-owner-traversal.ts`（拆后主体 <700 行，oversized 豁免条目撤除）。**接缝说明（非 verbatim）**：编排闭包共享可变状态（errors/fieldErrors/validatedPaths/captureSideEffectErrors，GV-4a 豁免理由已记录）——遍历迁移需显式 context seam（单一上下文对象承载共享态）；picker/upload/header-row 三项保持 verbatim 机械迁移 (Fix)
- [x] Add: PaginationBar 收敛裁定——**移入 Deferred**：三消费面 props 适配属行为面收敛（非纯迁移），与本波零行为承诺冲突；窗口算法已共享 `pagination-window.ts`，重复面为 JSX 模板层 (Add)
- [x] Proof: form-advanced（1118）/data（1206）/runtime（1610）三包测试全绿；`wc -l` 复核 owner 735→389+traversal 424（closure 实测）、upload 685→617+70（617 仍在 warn 带，接缝裁定见上）；oversized gate 复跑 exit 0（豁免条目撤除后） (Proof)

Exit Criteria:

- [x] 拆分落位：upload verbatim 抽取；form-runtime-owner context seam 迁移；picker/header-row/PaginationBar 按证据裁定 Deferred（见各项）；导出面不变
- [x] docs/architecture/flux-runtime-module-boundaries.md 补 form-runtime-owner-traversal 条目

## Phase 5 — bundle 产物 + 文档调和 + 基线收口

Targets: `packages/flux-bundle/vite.config.ts`、`docs/architecture/{flux-core,flux-runtime-module-boundaries,styling-system}.md`、`scripts/baselines/`、`docs/logs/2026/12-16.md`
Skill: nop-git

- [x] Fix: flux-bundle 构建启用 reactCompilerPreset（对齐 playground）；复跑 `check:flux-bundle-pack` + bundle 冒烟测试；bundle-size 基线按实测带日期注记调整（升需注记，降自由） (Fix)——实测 jsBytes +8.2% / tarball +13.1%（compiler memo 代码），基线已带注记上调；scheduling manualChunk 823KB 独立落盘；pack+14 测试绿
- [x] Add: flux-bundle manualChunks 增 scheduling 族条目（main chunk 减负，零行为） (Add)
- [x] Fix: 文档漂移 3 处：flux-core.md:36 RendererBinding 归属；module-boundaries.md form-store 职责行；styling-system.md 组件清单补 color-picker/rating/direction/dirty-close-guard/scroll-mask/chart 子路径 (Fix)
- [x] Proof: 全量 `pnpm test` exit 0（93/93 turbo task，18,611 passed / 4 skipped）+ `pnpm check` 全链 exit 0（零新增红）；`node tools/plan-status.mjs --check` 通过 (Proof)

Exit Criteria:

- [x] 分发产物带 compiler memo 化且门禁绿；文档与 live 一致
- [x] `docs/logs/` updated — 全波收口条目

## Draft Review Record

- dispatch review #review-ch1-2026-12-16-code-health-wave-1-1-a7ea0a7d to agent_36b4b605-d58e-4570-8a46-47d0a1637dbe
- 2026-12-16：iteration 1，共识 issues #review-ch1-2026-12-16-code-health-wave-1-1-a7ea0a7d
  - findings：2 Major + 10 Minor；引用对账 11 项中 9 项精确命中、其余为保守性偏差
  - Major-1 修正：wizard BEM 项 删除→改名非 BEM marker（GV-3 承载 literal，删将 +2 scanner 红）
  - Major-2 修正：auto-renderer 测试 整删→裁剪专属用例保留 createDefaultEnv/registry 覆盖
  - Minors 修正：xui:imports 7→6；blob-download 归因勘误（kanban-export 本地自有实现，族零外部消费）；Proof 路径 scripts/audit/；flux-bundle vite.config :30→:36；diff-line CSS 3 处选择器与 2 测试文件点名；Phase 2 出口判据措辞（测试随通道改写）；补 ## Test Strategy 节；Phase 1 出口 owner-doc 措辞；form-runtime-owner 接缝说明（非 verbatim + context seam）；react19 排除清单补 GV-3 维持 roster
- dispatch review #review-ch1-2026-12-16-code-health-wave-1-2-0f904c27 to agent_e0d76120-5d7a-4f05-b027-332410e1ae58
- 2026-12-16：iteration 2，共识 pass #review-ch1-2026-12-16-code-health-wave-1-2-0f904c27
  - 迭代 1 全部 12 项修正逐项验证通过；零 Blocker/Major；5 个 Minor（A 测试保留清单补 :83-99 用例 / B GV-3 清单以基线注记为权威 / C shallowEqualSummary 防抛守卫 / D action-core isAbortError 二次转发并入 / E collapse data-open 属性断言随通道改写）已全部折入计划文本
  - findings：2 Major + 10 Minor；引用对账 11 项中 9 项精确命中、其余为保守性偏差
  - Major-1 修正：wizard BEM 项 删除→改名非 BEM marker（GV-3 承载 literal，删将 +2 scanner 红）
  - Major-2 修正：auto-renderer 测试 整删→裁剪专属用例保留 createDefaultEnv/registry 覆盖
  - Minors 修正：xui:imports 7→6；blob-download 归因勘误（kanban-export 本地自有实现，族零外部消费）；Proof 路径 scripts/audit/；flux-bundle vite.config :30→:36；diff-line CSS 3 处选择器与 2 测试文件点名；Phase 2 出口判据措辞（测试随通道改写）；补 ## Test Strategy 节；Phase 1 出口 owner-doc 措辞；form-runtime-owner 接缝说明（非 verbatim + context seam）；react19 排除清单补 GV-3 维持 roster

## Verification

- pass typecheck ch-wave1-run1 exit=0 payload=31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b
- pass build ch-wave1-run1 exit=0 payload=31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b
- pass lint ch-wave1-run1 exit=0 payload=31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b
- pass test ch-wave1-run2 exit=0 payload=31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b
- pass check ch-wave1-run3 exit=0 payload=31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b
- 运行证据：`_tmp/code-health-wave1/{full-test2,check-full3,e2e-layout*}.log`；全量 18,611 passed / 4 skipped（93/93 turbo task）；scoped e2e `w3a-w3b-layout-action-family` 31 断言全绿（run history exitCode 0）；本轮非全量 e2e，不标注 full-green verification。
- payload 31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b base=f2bf3aacdb44d5ba6565758b5a66d27159c53fd3 paths=["docs/architecture/flux-core.md", "docs/architecture/flux-runtime-module-boundaries.md", "docs/architecture/styling-system.md", "docs/audits/2026-12-16-2137-deep-audit-code-health.md", "docs/logs/2026/12-17.md", "docs/plans/2026-12-16-code-health-wave-1-plan.md", "packages/flux-action-core/src/__tests__/action-core.test.ts", "packages/flux-action-core/src/action-core.ts", "packages/flux-action-core/src/action-dispatcher/action-execution-pipeline.ts", "packages/flux-action-core/src/index.ts", "packages/flux-bundle/vite.config.ts", "packages/flux-compiler/src/__tests__/schema-compiler-prop-coverage-definitions.test-support.ts", "packages/flux-compiler/src/__tests__/schema-compiler-prop-coverage.test-support.ts", "packages/flux-compiler/src/schema-compiler-prop-coverage-data-structures.test.ts", "packages/flux-compiler/src/schema-compiler-prop-coverage-dialog-form.test.ts", "packages/flux-compiler/src/schema-compiler-prop-coverage.test-support.ts", "packages/flux-compiler/src/schema-compiler/diagnostics.ts", "packages/flux-compiler/src/schema-compiler/fields.ts", "packages/flux-compiler/src/schema-compiler/node-compiler-helpers.ts", "packages/flux-compiler/src/schema-compiler/node-compiler.ts", "packages/flux-compiler/src/schema-compiler/shape-validation-analyze.ts", "packages/flux-compiler/src/schema-compiler/symbol-helpers.ts", "packages/flux-compiler/src/schema-compiler/xui-schema-keys.ts", "packages/flux-react/src/__tests__/defaults-and-auto-renderer.test.tsx", "packages/flux-react/src/__tests__/portal-root-anchors.test.tsx", "packages/flux-react/src/auto-renderer.tsx", "packages/flux-react/src/dom-structure-testing.ts", "packages/flux-react/src/index.tsx", "packages/flux-react/src/status-path.ts", "packages/flux-react/src/test-support.ts", "packages/flux-react/src/test-support/dom-structure-anchors.ts", "packages/flux-renderers-basic/src/__tests__/dom-structure-contract.test.tsx", "packages/flux-renderers-basic/src/__tests__/scope-debug.test.tsx", "packages/flux-renderers-basic/src/page.tsx", "packages/flux-renderers-basic/src/scope-debug.tsx", "packages/flux-renderers-basic/src/styles.css", "packages/flux-renderers-content/src/diff-view/__tests__/diff-view-renderer.test.tsx", "packages/flux-renderers-content/src/diff-view/components/diff-line.tsx", "packages/flux-renderers-content/src/diff-view/diff-view.css", "packages/flux-renderers-content/src/ux-round2-a11y.test.tsx", "packages/flux-renderers-data/src/__tests__/dom-structure-contract.test.tsx", "packages/flux-renderers-data/src/table-renderer/use-row-quick-edit-draft.tsx", "packages/flux-renderers-form-advanced/src/__tests__/dom-structure-contract.test.tsx", "packages/flux-renderers-form-advanced/src/upload-errors.ts", "packages/flux-renderers-form-advanced/src/upload-field.tsx", "packages/flux-renderers-layout/src/__tests__/no-tailwind-utility-ratchet.test.ts", "packages/flux-renderers-layout/src/collapse-renderer.test.tsx", "packages/flux-renderers-layout/src/collapse-renderer.tsx", "packages/flux-renderers-layout/src/dom-structure-contract.test.tsx", "packages/flux-renderers-layout/src/steps-renderer.tsx", "packages/flux-renderers-layout/src/styles.css", "packages/flux-renderers-layout/src/wizard-step-body.tsx", "packages/flux-renderers-layout/src/wizard-step-nav.tsx", "packages/flux-renderers-scheduling/src/calendar/components/calendar-week-grid-view.test.tsx", "packages/flux-renderers-scheduling/src/dom-structure-contract.test.tsx", "packages/flux-runtime/src/__tests__/abort-signal-helpers.test.ts", "packages/flux-runtime/src/abort-signal-helpers.ts", "packages/flux-runtime/src/async-data/api-data-source-controller-runtime.ts", "packages/flux-runtime/src/async-data/reaction-runtime.ts", "packages/flux-runtime/src/error-utils.ts", "packages/flux-runtime/src/form-component-handle.ts", "packages/flux-runtime/src/form-runtime-field-ops.ts", "packages/flux-runtime/src/form-runtime-owner.ts", "packages/flux-runtime/src/form-runtime-owner-traversal.ts", "packages/flux-runtime/src/form-runtime-submit-flow.ts", "packages/flux-runtime/src/index.ts", "packages/flux-runtime/src/plugins/xui-roles-plugin.ts", "packages/flux-runtime/src/renderer-reaction-handle.ts", "scripts/audit/find-ui-consistency-gaps.mjs", "scripts/baselines/bundle-size-baseline.json", "scripts/baselines/duplicates-baseline.json", "scripts/baselines/knip-baseline.json", "scripts/baselines/scanner-baselines.json", "scripts/check-oversized-code-files.mjs"]

## Execution

- Executor: sess_cf491495
- 本会话执行（ZCode 会话 sess_cf491495-0f03-46d0-a0c4-16aca1b07f6f，coordinator 记录口径取短 id）；draft reviewer 与 closure auditor 均为独立 fresh 子代理，identity 与 executor 不同。

## Closure

- dispatch audit #audit-ch1-2026-12-16-code-health-wave-1-1-4b5689b3 to agent_b22b7e4e-0cae-4d55-ae87-7c71e07d5dab
- accepted #audit-ch1-2026-12-16-code-health-wave-1-1-4b5689b3: closure accepted 零 Blocker/Major——9 项 live 实测点全数成立（xui 清零/死导出终态/styling 通道/F6/seam+豁免撤除/bundle+基线/验证诚实性/时间炸弹钉固/范围诚实）；交互覆盖缺口题回答为 Minor（属性发射侧同代码覆盖、CSS 关联侧源串断言为替代路径，真浏览器 e2e 承载主路径，净覆盖未降），computed-style 断言建议登记 Deferred；3 Minor（基线注记 stale 已修/行数漂移已修/交付提交走 commit-plan 通道） payload=31ac9005bdcfba2874448de94cd8b30eadbdb3c4f4658087864afec579de7a2b ownership=whole-files

## Deferred But Adjudicated

### V1 表格默认虚拟化阈值

- Classification: `out-of-scope improvement`（行为变更候选）
- Why Not Blocking Closure: 改默认值属产品行为裁决（amis 兼容面 + 既有契约条文）；perf 文档将"无显式阈值=无界"记载为契约
- Successor Required: `yes`——复开事件：产品侧对大表格默认阈值做出裁决（建议候选：分页关闭且无阈值时默认 100 行虚拟化）

### F1/F2/F3/S2 订阅与解析热路径族

- Classification: `out-of-scope improvement`（后继所有权已存在）
- Why Not Blocking Closure: `docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md`（FW-1/FW-2，draft）拥有订阅唤醒 O(1) 化与快照免重算；FW-3（求值分配）/FW-4（bundle 懒化）为 roadmap 后续项；按 Backlog Selection Rule「在先计划优先」移交
- Successor Required: `yes`——FW plan 执行即吸收；本计划零重叠落位

### O1 checkableWhen 按行缓存

- Classification: `out-of-scope improvement`（实现被契约测试证伪后回退）
- Why Not Blocking Closure: 同一 record 的 checkableWhen 判定值在求值 scope 阶段（legacy createScope → cachedScope）间可变（3 个契约测试实证）；跨阶段缓存语义不安全。安全实现依赖表达式编译产物的依赖投影做精确失效——归 FW-2/FW-3（订阅/解析热路径 roadmap）所有权域
- Successor Required: `yes`——复开事件：FW 族落地依赖投影后重评（届时表达式 deps 可判 row-local 性，缓存仅对 row-local 表达式启用）

### picker/table-header-row/PaginationBar 拆分收敛

- Classification: `optimization candidate`
- Why Not Blocking Closure: picker——本波实证该文件对改动高度敏感（8 回调剥离→套件 OOM 对照实验），风险重估升高；table-header-row——共享 helper 双侧消费，拆分属结构性重构；PaginationBar——三消费面 props 适配为行为面收敛。三项均非 verbatim 机械迁移，与本波零行为承诺冲突
- Successor Required: `yes`——复开事件：各自下次行为性改动切片时顺带执行（接缝设计已记录于本计划与审计报告 §2.4）

### CSS-linkage computed-style 覆盖（closure audit 建议）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本波 styling 通道迁移的属性发射侧由同代码测试覆盖；CSS 关联侧现为源串断言（替代路径，非同代码）——失败模式仅外观且 primary 交互路径有真浏览器 e2e（真实样式表加载），净覆盖未降（closure audit 判 Minor）
- Successor Required: `yes`——复开事件：任一 layout 包切片顺带补一处 computed-style 断言（如 collapse-trigger padding / diff-line focus outline 的 getComputedStyle）

### DUP-6/7 指针拖拽调宽 ×4 与 clipboard/手势骨架归并

- Classification: `optimization candidate`
- Why Not Blocking Closure: 三处拖拽语义不同（pointer-capture vs document-listener、键盘路径）、价值/风险比低于本轮项
- Successor Required: `yes`——复开事件：任一消费面下次行为性改动时顺带评估归并

### schema-renderer hook 化 / action-adapter 拆分 / request-runtime 命名分期 / flux-core 环类型下沉 / tree 虚拟化 / TableSchema 布尔分组 / react19 其余存量

- Classification: `optimization candidate`
- Why Not Blocking Closure: 各为中风险结构改造或 breaking/future-major 面；本轮均衡口径不扩界
- Successor Required: `yes`——react19 其余 ~560 处按 D2 既定分批节奏；其余接缝改动时逐项复评
