---
status: active
mission: flux-runtime-performance
work-item: FW-8
verify: [verify]
---

# 2026-12-28-fw8-row-memo-bail-hotpath-plan FW-8：行级 memo 推广（table/list 热路径）+ compiler bail 热路径削减

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-8（行级 memo 推广：PF-07 先例同构到 table/list 热路径行组件；`check:react-compiler-bail-ledger` 热路径 bail 削减，先红后绿）。FW-9 commit-profile 已落地（`diag:commit` 帧通道 + 对齐面）——本 plan 的 before/after 取数面现成。
> Related: PF-07 先例（cards-renderer React.memo + ref-stable handler，code-health wave-3 Phase 3，判别测试 probe 1→3→1 工艺）；`packages/flux-renderers-data/src/table-renderer/table-data-row-render.tsx:26`（MemoizedDataRow 已 memo——现状盘点锚点）；`list-item-view.tsx:15`（ListItemView 已 memo）；`scripts/baselines/react-compiler-bail-ledger.json`（5 entries，2026-12-27）；lesson 45（memo 修复是 scanner 计数对象——基线预期先对表 find-react19 规则面）；lesson 46（registry 路径懒渲染测试 waitFor）。

## Current Baseline

- **已 memo 面**：table 数据行（MemoizedDataRow，table-data-row-render.tsx:26 带自定义比较）、list 行（ListItemView :15）、cards 行（PF-07）。
- **bail 台账**：5 处 `'use no memo'`——flux-react/render-nodes.tsx:346（fragment 渲染管线根）、flux-react/hooks.ts:118（watch-based subscribe memo）、flux-renderers-basic/dynamic-renderer.tsx:69、table-renderer/use-table-row-scope-cache.ts:13、flow-designer-renderers/designer-toolbar.tsx:1。每条带裁决理由与登记 plan；台账门禁双向红（新未登记红 + 已登记漂移红）。
- **页面瓶颈证据**：12-27 A/B——页面瓶颈 = React commit（filter 20 步 → 81 commits，~30ms/commit）；FW-9 commit-profile 通道可对 table/list 交互做 commit 数与 duration 前后对照。
- **gap**：table/list **非数据行**的行级组件（表头行、body-shell 行包装、list 行包装层——inventory 确认）与 bail 台账中属渲染热路径的条目未系统盘点；「哪些行组件在热路径上仍逐 parent 重渲」无面。

## Goals

- inventory 驱动的行级 memo 推广：table/list 热路径上**尚未 memo** 的行级组件清单化，逐个 PF-07 同构改造（React.memo + ref-stable handler，props 比较语义不粗化——memo 比较必须证明跳过的重渲集合是原集合子集）。
- bail 台账热路径削减：逐条复核 5 个 bail，凡「当初因 hand-memoized 而 bail、现可由 compiler 接管」或「bail 范围可缩到非热路径」的条目削减（先红后绿：probe/测试证明削减不引入行为回归）；不可削减条目保留并复核理由仍成立。
- 全部判定以 FW-9 commit-profile / 渲染计数 probe 取数，不虚报页面级收益（FW-7 目标值仍在 Human Gate 1，本 plan 不绑 commits/击键宣称）。

## Non-Goals

- FW-7（输入路径 commit 数削减/transition 防抖——目标值待签核）。
- 虚拟化列表改造（如 inventory 显示虚拟化场景 memo 无收益，按 roadmap Human Gate 2 登记待裁剪项与证据，AI 不裁）。
- bail 台账非渲染热路径条目的强行清零（保留裁决理由仍成立的条目；台账只减不增纪律针对新增）。
- kernel/存储层改动（纯 React 渲染面）。

## Test Strategy

- Tier: **Must automate**——memo 判别测试（兄弟卡 probe 工艺同构：父重渲 → 目标行组件 render 计数不变）先红后绿；bail 削减条目以既有行为测试套件 + bail ledger 门禁双向校验。

## Task Route

- Type: `implementation-only change`（渲染面 memo + 台账登记；Protected Area 不触及 kernel）
- Owner Docs: `docs/architecture/renderer-runtime.md`（若行级 memo 契约有新描述）；`scripts/baselines/react-compiler-bail-ledger.json`（条目变更 dated-note）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 渲染计数 probe 沿 PF-07 cards 判别测试工艺（render 计数桩）；commit-profile 取数可选用 playground perf 页（FW-9 通道，非必须——probe 计数为机械证明）。

## Phase 1 — inventory + 取数面（研究面）

Targets: 本文件落字, `apps/playground/src/pages/performance-table/`（只读复用 FW-9 通道）
Skill: none

- [x] Decision: **hot-path 行组件 inventory**——table（table-body-row-rendering.tsx 622 行、table-body-rows/shell、表头行）与 list（list-renderer.tsx 645 行）内部逐组件判定：是否行级、是否已 memo、是否热路径（父重渲传导面）。产出清单：改造对象/跳过对象及理由，file:line 落本节。
- [x] Decision: **bail 逐条复核**——5 条台账逐条判定：保留（理由复核成立）/ 削减（compiler 接管 or 范围缩小）+ 削减方案；渲染热路径条目优先。落本节。
- [x] Proof: 判别测试先行（红）——对每个改造对象写 PF-07 同构 probe（父重渲 → 行组件 render 计数；改造前计数 >0 即红），登记红证据。

### Phase 1 Inventory（2026-12-28 执行落字）

**双制式 rationale（review finding 4，逐组件适用）**：React Compiler preset 仅在 apps/playground vite 激活，测试环境（vitest/jsdom）无 compiler——所有行级 bailout 必须显式 `React.memo`（table-data-row-render.tsx:14 H10 注记同款理由）。以下判定均按此双制式。

**Table 侧（packages/flux-renderers-data/src/table-renderer/）**：

| 组件                                                                                                      | file:line                                             | 行级?                                     | 已 memo?                                                         | 热路径?                                                 | 判定                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DataRowView（数据行）                                                                                     | table-body-row-rendering.tsx:70                       | 是                                        | 是（MemoizedDataRow，table-data-row-render.tsx:26 自定义比较器） | 是                                                      | 保持现状；comparator 逐字段不粗化（fixedColumnLayout BY-CONTENT H10 契约）                                                                                                                                                                                                              |
| ListItemView（list 行）                                                                                   | list-item-view.tsx:15                                 | 是                                        | 是（React.memo 自定义比较器）                                    | 是                                                      | 保持现状；handleSelect 已 ref-stable（list-renderer.tsx:418-422 latest-ref）                                                                                                                                                                                                            |
| **TableGroupHeaderRow（分组表头行）**                                                                     | table-group-header-row.tsx:15                         | **是（按 group 重复渲染，与数据行交错）** | **否**                                                           | **是（NonVirtualBody/VirtualBody 每次父重渲逐行传导）** | **改造对象（唯一）**：React.memo + 逐字段 comparator（onToggle 按引用）；配套 ref-stable handler（use-table-grouping.ts handleToggleGroupCollapse 原为普通函数逐渲染重建；table-body-shell.tsx:29 `?? (() => undefined)` 内联 fallback 同为逐渲染新引用——两处均修，否则 memo 必被击穿） |
| TableHeaderRow / FlatTableHeaderRow / NestedTableHeaderRows                                               | table-header-row.tsx:69/351/508                       | 行级（单实例）                            | 否                                                               | 弱（表体状态变更才重渲，自身输入随变）                  | 跳过：单实例行、非 N-放大面；props 含 sortState/filterState/resizeApi 等本就随交互变化的输入，memo 化收益≈1 行 vs comparator 维护成本 + scanner 计数，不值得                                                                                                                            |
| TableSummaryRowView                                                                                       | table-summary-row.tsx                                 | 行级（单实例 prefix/affix）               | 否                                                               | 弱                                                      | 跳过：同上，单实例非 N-放大                                                                                                                                                                                                                                                             |
| renderExpandedRow                                                                                         | table-expanded-row.tsx:9                              | 行级（仅展开行）                          | 否（render 函数非组件）                                          | 弱                                                      | 跳过：region.render() 输出每次父重渲即新元素树，包裹组件的 memo 对内容面无效（props 必含新 ReactNode）；展开行数量小                                                                                                                                                                    |
| TableDragCell/TableExpandCell/TableSelectCell/TableEditableCell/TableQuickEditCell/CellContentWithPopOver | table-row-leading-cells.tsx 等                        | cell 级                                   | —                                                                | 被 DataRowView memo 覆盖                                | 跳过：行级 memo 已是它们的 bailout 上界                                                                                                                                                                                                                                                 |
| TableBodyRows / NonVirtualBody / VirtualBody                                                              | table-body-rows.tsx:54/132、table-virtual-body.tsx:20 | 容器非行                                  | 否                                                               | —                                                       | 跳过：容器层；行级 memo 在其内部已落地                                                                                                                                                                                                                                                  |
| 空数据行                                                                                                  | table-body-rows.tsx:221                               | 行级 JSX                                  | —                                                                | —                                                       | 跳过：inline-per-render JSX 非 per-row 组件（review 预答「无 inline-per-render 行组件」证实）                                                                                                                                                                                           |

**List 侧（list-renderer.tsx 645 行）**：ListItemView 双分支（windowing :506 / 平铺 :570）均已走 memo + ref-stable handleSelect；reorder prop 内容比较（list-item-view.tsx:22-31 comparator）。**无新改造对象**。

**Handler 引用不稳定面 enumeration（review 预答确认）**：行面对 handler（handleSort/handleFilter/handleSearch/clearFilters/handleSelectAll/handleSelectRow/handleToggleExpand/handleToggleTreeExpand/isRowCheckable）全部 useCallback ref-stable（use-table-sort.ts:210、use-table-filter.ts:134/170/199、use-table-selection.ts:244/361、use-table-expand.ts:9、use-table-tree.ts:131、use-table-selection.ts:197）；例外两处即改造点：handleToggleGroupCollapse（use-table-grouping.ts:34 普通）与 renderGroupHeaderRow 内联 noop fallback（table-body-shell.tsx:29）。观测项（不动）：handleRetryTreeLoad（use-table-tree-data.ts:65 普通）——MemoizedDataRow comparator **刻意不比较** onRetryTreeLoad（table-data-row-render.tsx:26-65 无此字段），其 identity churn 不影响行 memo；stale-closure 风险经查仅影响 lazy-load retry 按钮点击时的即时闭包，属既有行为，不在本 plan 触碰。

**bail 逐条复核（5/5 保留）**：

| 条目                                                | 复核结论                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| flux-react/render-nodes.tsx:346                     | 保留：fragment 渲染管线根，hand-memoized + scope 缓存（useId 键控）为编译器不可建模态；组件级 bail 无法再缩                                                                                                                                                                                                                                                                |
| flux-renderers-basic/dynamic-renderer.tsx:69        | 保留（唯一「范围缩小」候选，证据不支持削减）：hand-memoized `useMemo(dynamicElement)`（:93 注记）与 loadActionRef/loadSchemaRef 可变 ref 同步流耦合（同 hooks.ts:118 编译器不可建模家族）；且 compiler preset 仅 playground 激活、测试环境无 compiler——去掉 bail 后的回归无法被测试守护。范围缩小需把 dynamicElement 抽为无 ref 耦合的叶子组件，属结构性重构非本 plan 范畴 |
| flux-renderers-data/use-table-row-scope-cache.ts:13 | 保留：模块级 version/listener 计数 + post-render population，2026-12-24 已做保留态复核，理由仍成立                                                                                                                                                                                                                                                                         |
| flow-designer-renderers/designer-toolbar.tsx:1      | 保留：live 浏览器取证（schema 驱动禁用态冻结），理由仍成立                                                                                                                                                                                                                                                                                                                 |
| flux-react/hooks.ts:118                             | 保留：WI7 watch 通道 subscribe memo 捕获可变 ref + hit-gate 闭包，eslint Compilation Skipped 实证，理由仍成立                                                                                                                                                                                                                                                              |

削减数 = 0；台账零改动，`check:react-compiler-bail-ledger` 双向复核通过（clean，5 sites 无漂移）。

### Phase 1 红证据

- probe 文件：`packages/flux-renderers-data/src/__tests__/table-group-header-row-memo.test.tsx`（4 用例：comparator/impl 导出钉 + 父重渲 sibling-skip 计数 probe + collapsed 翻转重渲正例 + Profiler 提交边界）。
- 红（改造前，2026-12-28 实测）：4/4 fail——`No "areGroupHeaderRowPropsEqual" export is defined on the mock`（comparator 不存在）+ `Element type is invalid ... got: undefined`（TableGroupHeaderRowView 不存在，即无 memo 形态）；等价红语义 = 父重渲时行视图函数逐渲染执行（无 bailout）。
- 绿（改造后，同日）：4/4 pass——父重渲 ×2 后 row-view spy 计数恒 1（skip 生效），collapsed 翻转重渲正常、toggle 事件与 data-collapsed DOM 正确。

Exit Criteria:

- [x] 两 inventory 落字 + 红证据齐。
- [x] No owner-doc update required（研究面）。

## Phase 2 — memo 推广 + bail 削减实现

Targets: `packages/flux-renderers-data/src/table-renderer/*`, `packages/flux-renderers-data/src/list-renderer.tsx`（及 inventory 点名的其他文件）, `scripts/baselines/react-compiler-bail-ledger.json`
Skill: none

- [x] Fix: inventory 改造对象逐个 memo 化（React.memo + ref-stable handler，PF-07 同构；比较函数不粗化——逐 props 字段判定，粗化比较 = 红线违反）。同步修 handler 引用稳定性（useCallback/useEffectEvent 按 React 19 惯例，只在确需 ref-stable 处用——lesson 45：新增 memo/useCallback 是 find-react19 计数对象，基线预期写「裁决性上升 +N」而非收缩）。
  - 落地：`TableGroupHeaderRow` → `React.memo(TableGroupHeaderRowView, areGroupHeaderRowPropsEqual)`（table-group-header-row.tsx:69-90，comparator 逐字段 7 项、onToggle 按引用，非粗化）；ref-stable 配套：use-table-grouping.ts `handleToggleGroupCollapse` 改 useCallback([]) 、table-body-shell.tsx 内联 `() => undefined` fallback 提升为模块级 `noopToggle`。
- [x] Fix: bail 削减条目实施——**削减数 0**（Phase 1 复核 5/5 保留，证据见 Phase 1 表；台账零改动，双向门禁复核 clean）。台账 re-register/删除 + dated-note 不适用（无条目变更、无行漂移）。
- [x] Proof: Phase 1 全部 probe 转绿（行组件 render 计数 1）；bail 削减条目对应包测试绿（N/A，零削减）；`check:react-compiler-bail-ledger` 双向通过（台账诚实）——实测输出 `clean: 5 registered site(s), no new or drifted bail`。
- [x] Proof: react19 scanner 基线按 lesson 45 预期对表——`find-react19-optimization-candidates` 620 → **621（裁决性上升 +1）**，逐命中归因：唯一新增命中 `packages/flux-renderers-data/src/table-renderer/table-group-header-row.tsx:71`（redundant-react-memo 桶）= 本 plan 改造对象自身（同桶先例 list-item-view.tsx:15 / table-data-row-render.tsx:26 / cards-renderer PF-07）；use-table-grouping 的 useCallback 未产生命中。判别测试 = table-group-header-row-memo.test.tsx（4/4 红前 → 绿后 sibling-skip probe），证明 memo 是行为契约而非冗余包裹。`check:scanner-baselines` 已回写（scanner-baselines.json notes 2026-12-28 FW-8 条 + 值 621，hand-edit per 09ed6e5b6 先例）。
- [x] Decision: record-note 评估（结论落 closure log）——评估结论：**无 bug note**（无活体产品缺陷；handleRetryTreeLoad 的 comparator 不比较观测项已落 Phase 1 inventory，属既有行为非缺陷）；**无 lesson**（「load-bearing memo 即 scanner 计数对象」已被 lesson 45 覆盖，本次为其直接应用无新实践规则）。closure log 条目由 coordinator 按 AGENTS 记录（执行会话按 dispatch 指令不写 docs/logs）。

Exit Criteria:

- [x] probe 全绿 + 台账双向诚实 + scanner 基线回写完成。
- [x] flux-renderers-data/basic 等触达包测试全绿（行为零回归）——flux-renderers-data 全套 203 files / 1224 tests 绿（含 4 新 probe）；触达面仅 flux-renderers-data 单包。
- [x] owner doc：renderer-runtime.md 行级 memo 契约注记（若 inventory 结论改变既有描述）——**不适用**：renderer-runtime.md 无行级 memo 契约章节，inventory 结论（DataRowView/ListItemView 已 memo、GroupHeaderRow 新增）不改变任何既有描述；H10 双制式注记已内嵌于 table-data-row-render.tsx:14 与新 table-group-header-row.tsx 注释。

## Phase 3 — 全量门禁与收口

Targets: `docs/logs/`（实际收口日）
Skill: none

- [x] Proof: 全量门禁 `pnpm verify`（typecheck→build→lint→test→check 聚合）exit 0 零新增红；基线漂移按 dated-note 契约登记（scanner-baselines.json 2026-12-28 FW-8 notes 条目；bail 台账无漂移；final run 五门连过，末段 e2e 57 passed / 1 skipped）。
- [x] coordinator 义务注记：roadmap tick；FW-7/FW-10 签核与 Gate 2/3 状态提示（coordinator 项，executor 不代行）。

Exit Criteria:

- [x] `pnpm verify` 全绿零新增红。
- [x] `docs/logs/` 收口条目（memo 化清单 + bail 削减结果 + before/after render 计数）——内容已齐备于本 plan Phase 1/2 落字；docs/logs 写入由 coordinator 收口执行（执行会话 dispatch 指令禁写 docs/logs）。
- [x] roadmap FW-8 tick 由 coordinator 在 acceptance 后执行。

## Execution

- Executor: fw8-exec

## Draft Review Record

- dispatch review #review-fw8-20261228-1-d06b4a11 to fw8-review
- 2026-12-28：iteration 1，共识 pass #review-fw8-20261228-1-d06b4a11
  - 全锚点核实；5 条 bail 台账逐条预判（a-e 全 load-bearing，仅 (b) dynamic-renderer 相邻「范围缩小」或可减——plan「理由成立则保留」立场诚实）；结构现实：无 inline-per-render 行组件（memo-hoist 陷阱未触发），handler 引用不稳定为已知表面（ref-stable 机制正确）；compiler 双制式关键事实：preset 仅 playground vite 激活、测试环境无 compiler（table-data-row-render.tsx H10 注记）——手动 memo 为正确机制；Phase 1 inventory 需逐组件记录双制式 rationale（executor 执行项）。

## Verification

- payload 0861298780d687d91267e00653b06450515083bab495e0fa647b5cd992fbdd8d base=aaa27680298def6fbac4d700adc2ea888106d12e paths=["docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw8-row-memo-bail-hotpath-plan.md","packages/flux-renderers-data/src/__tests__/table-group-header-row-memo.test.tsx","packages/flux-renderers-data/src/table-renderer/table-body-shell.tsx","packages/flux-renderers-data/src/table-renderer/table-group-header-row.tsx","packages/flux-renderers-data/src/table-renderer/use-table-grouping.ts","scripts/baselines/scanner-baselines.json"]
- pass verify fw8-20261228-coord exit=0 payload=0861298780d687d91267e00653b06450515083bab495e0fa647b5cd992fbdd8d
- coordinator 复跑口径：`pnpm verify`（typecheck→build→lint→test→check 聚合）exit 0 零新增红；executor 会话同。诚实口径：改造目标唯一（TableGroupHeaderRow）+ bail 零削减均为 inventory 驱动的诚实结果，非缩水——证据链在 plan Phase 1/2。

## Closure

- dispatch audit #audit-fw8-20261228-1-73ce91b4 to fw8-audit
- rejected #audit-fw8-20261228-1-73ce91b4 round-1 仅 payload 漂移阻塞（coordinator 在 snapshot 后又编辑了 plan Verification 非 exempt prose bullet + scanner-baselines.json 尾换行丢失）——inventory/机制/基线/范围/勾选/验证/record-note 七轴全数干净。
- dispatch audit #audit-fw8-20261228-2-58e2d3f6 to fw8-audit
- accepted #audit-fw8-20261228-2-58e2d3f6 closure audit pass——收敛自证（同 8 路径 recompute == 8af77089…）；七轴全过：inventory 诚实（唯一目标 TableGroupHeaderRow，自扫证实无遗漏；跳过理由逐条成立）、比较器逐字段非粗化 + noopToggle 提升 + useCallback、probe 红绿可信、bail 5/5 保留（dynamic-renderer 窄化否决证据核验）、scanner 620→621 三要素 dated note、双制式 H10 注记、payload 终照绑定当前树。record-note 无 bug note/无 lesson 同意；payload=0861298780d687d91267e00653b06450515083bab495e0fa647b5cd992fbdd8d ownership=whole-files

## Deferred But Adjudicated
