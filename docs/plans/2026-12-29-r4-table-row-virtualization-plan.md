---
status: active
mission: flux-runtime-performance
work-item: R.4
verify: [verify]
---

# 2026-12-29-r4-table-row-virtualization-plan R.4：表格行虚拟化（pagination-next p95 ≤9ms 达成路径）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` R.4 行 + §Human Gates——**Human Gate 2 已批准行虚拟化立项（2026-12-29 用户）**；R.2 诚实终裁证据链（`docs/plans/2026-12-29-r2-pagination-commit-reduction-plan.md` Phase 4）：pagination-next p95 ≤9ms 被「翻页数据替换后 50 行整页必要 React 渲染 ~150ms」独占不可达，行虚拟化是消除该必要渲染瓶颈的裁决路径（Gate 2 已签字授权改数据面渲染策略）。
> Related: R.2 plan（B 段 ~150ms 必要渲染归因 + commits C/D 冗余双遍归 R.3）；R.1 报告 `_tmp/r1-measure/R1-REPORT.md`（仅历史参照注记）；§M5-prereq Benchmark Contract（`docs/architecture/performance-design-requirements.md` metric 1/6）；FW-11 工具链（`scripts/bench/m5-bench-probe.mjs` / `m5-bench-batch.mjs`）。

## 范围裁决（规模纪律：诚实拆分）

本 plan **只做三件事**：① 设计裁决（风险评审面逐项落字，见 Phase 1）；② 最小可用虚拟化落地——解除 `virtualThreshold × pagination` 互斥（`packages/flux-renderers-data/src/table-renderer.tsx:467-468` 现行 `!paginationEnabled` 前置）+ 翻页滚动复位 + 基准页虚拟化分页配置；③ 判别测试（先红后绿）。**泛化到通用 table 组件归 Deferred 后继**（默认开启裁决、designer 配置面、grouping/affixHeader/summaryRow/拖拽排序等全组合矩阵、a11y rowcount 增强面）——已请 roadmap 登记拆分后继 WI（R.4.1 候选），本 plan 不宣称通用化交付。

## Current Baseline

- **虚拟化基础设施已在位（零新依赖）**：`@tanstack/react-virtual@^3.13.24` 已是 `packages/flux-renderers-data/package.json` 既有依赖；`VirtualBody`（`packages/flux-renderers-data/src/table-renderer/table-virtual-body.tsx`，236 行）已实现：flattenedItems（data/group/expanded 三类，`buildFlattenedItems` / `buildGroupedFlattenedItems`）、`useVirtualizer` + `measureElement` 实测行高（estimate 44px/expanded 120px 仅作种子，注释 table-virtual-body.tsx:127-130 明示「row heights are measured, not trusted」）、top/bottom 垫行、RadioGroup 受控包裹（[G3-R3-视角4-01] 修复，`withRadioGroupBody`）、combine plan 虚拟化感知（`computeCombinePlan(..., { virtualEnabled: true })`）。**本 plan 不引入任何新依赖，不重写 VirtualBody**。
- **现行互斥门槛**：`table-renderer.tsx:465-468` `virtualEnabled = !paginationEnabled && typeof virtualThreshold === 'number' && source.length > virtualThreshold`——分页开启时 `virtualThreshold` 被**静默忽略**。这正是 R.2 归因的 50 行整页渲染（`pageSize: 50` @ `apps/playground/src/pages/performance-table/runtime.tsx:399-401`）的直接原因。
- **R.2 before（min-of-3，合同窗 load 21.78–22.7，同 HEAD）**：pagination-next ×5 → p95 per-node commit **120.5ms**（≤9ms 红）、commits/点击 **4.0**（≤2 红）。逐 commit 三簇：A pager 必要 ~4ms；B 50 行整页必要渲染 ~135–171ms（~11k fibers）；C+D 冗余双遍 8–14ms×2（`use-table-row-scope-cache.ts` layout-effect 建 scope→bump→uSES 链，归 R.3，**本 plan 不触碰该文件**）。
- **既有组合缺陷已修复面（历史审计，不重复裁决）**：[G3-R4-视角5-01] autoFillHeight×virtual ref 互斥已修复（table-renderer.tsx:513-525 组合 ref 回调 + 判别测试 `table-virtual-autofill-scrollref.test.tsx`）；[G3-R3-视角4-01] 虚拟化 radio 失效已修复（`withRadioGroupBody`）。
- **repo 存量兼容证据**：`grep -rn virtualThreshold` 于 apps/packages src（排除 dist/**tests**）命中面 = table 渲染器 + tree/select 选项列表 + 基准页 schema——**无任何既有 schema 同时配置 `virtualThreshold` 与 `pagination.enabled: true`**，解除互斥对存量 schema 零影响（Phase 1 复核后落字）。
- **gap**：① 虚拟化×分页组合无判别测试（DOM 行数上界、翻页滚动复位、选择/展开 parity）；② 基准页无「虚拟化分页」测量配置；③ 风险评审面（行高/锚点/sticky/group/选择/展开/a11y/观测面/schema 兼容）无逐项裁决落字；④ 虚拟化后 p95 是否 ≤9ms 未实测。

## Goals

- **主目标（路线图 10x 表已签核，直接绑定）**：**pagination-next p95 per-node commit ≤9ms**（min-of-3，合同窗 load<40），在虚拟化分页配置上实测。机制：虚拟化把翻页后实际渲染行数从 50（pageSize）压到「视口可见 + overscan」行数，消除 R.2 归因的 B 段必要渲染独占瓶颈。
- **诚实性前提（先落字）**：R.2 实测 3ms/行（150ms/50 行），视口+overscan ≈ 20–25 行 → 线性外推 B 段残余 ≈ 60–75ms，**仍可能 >9ms**。本 plan 以实测为准：达标即登记；不达标按路线图 §递归循环如实三态终裁并分列残余（B 段残余 = 视口行必要渲染；C/D 面归 R.3 不并入宣称），不虚报。
- **缺省零变化（红线裁决面）**：虚拟化维持 **schema 显式 opt-in**（`virtualThreshold`），默认（未配置）行为逐字节不变；唯一行为变化 = opt-in 面上 `virtualThreshold × pagination` 从「静默忽略」变「组合生效」（Gate 2 授权方向，存量零影响已证）。
- 红线 3 守护：虚拟化是 re-render 集合的**严格收紧**（渲染行集 ⊆ 原全页行集），判别网以 render 计数桩证明 after ⊆ before；不粗化任何订阅面。

## Non-Goals

- R.3 面：`use-table-row-scope-cache.ts` 行 scope 采集时序（bump→嵌套渲染链）——该文件 `'use no memo'` 在册（红线 5），本 plan 零触碰；commits/点击 4→2 后继归 R.3。
- 通用 table 虚拟化泛化（默认开启、designer 面、affixHeader/affixRow/prefixRow×virtual 组合矩阵、拖拽排序×虚拟、a11y aria-rowcount/焦点越窗滚动增强）→ Deferred 后继 WI（见范围裁决）。
- kernel / 订阅语义 / wildcard 回退（红线 4）零触碰；FW-11 工具链结构不改（仅基准页 schema 配置与 bracket 注册面增量）。
- 行级 memo / transition / 合批等 R.2 已落选机制不复活。

## Test Strategy

- Tier: **Must automate**。① 判别面（先红后绿）：`packages/flux-renderers-data/src/__tests__/table-virtual-pagination.test.tsx`——(a) DOM 行数上界：pagination+`virtualThreshold` 下 tbody 数据行数 ≤ 显式窗口上界（jsdom 以确定性视口参数化，非虚拟分支 50 行为红基）；(b) 翻页 parity：settle 后页 2 行集/选中态/展开行/公式插值与基线逐项一致（R.2 `table-pagination-commit-count.test.tsx` 工艺同构）；(c) 翻页滚动复位：翻页后 scrollTop === 0；(d) radio/checkbox 选择 parity（G3-R3 先例面）；(e) 红线 3 render 计数桩：窗口外行零 render（after ⊆ before）。② 行为守卫：既有 table 虚拟化测试套件（`table-body-rows-virtual` / `table-virtual-body-measure` / `table-virtual-radio` / `table-virtual-autofill-scrollref`）零回归。③ 页面级：e2e `table-virtual-body.flux-spec.ts` / `large-dataset-windowing.flux-spec.ts` / `performance-table*.flux-spec.ts`（flux-test-server 真 Chrome）+ bench 复测（metric 1 p95 + metric 6 commits/点击分列）。判别断言用 DOM/render 计数，非合同指标——不新增观测口径（红线 1 触发面见 Phase 1 裁决）。

## Task Route

- Type: `implementation-only change`（flux-renderers-data 渲染门槛 + 基准页配置 + 判别测试；不触及 flux-runtime/flux-core/flux-react Protected Area）。
- Owner Docs: `docs/architecture/performance-design-requirements.md`（§M5-prereq dated-note：pagination 官方靶面配置增补，红线 1）；`docs/components/table/design.md`（如存在；否则 `docs/architecture/renderer-runtime.md` 附录注记：virtualThreshold×pagination 组合契约 + a11y 窗口化限制披露）。
- Skill Selection Basis: Skill: none（测量工艺复用 FW-11 工具链 + R.2 采集工艺）。

## Infrastructure And Config Prereqs

- playground dev server：`pnpm dev`（R.1/R.2 工艺用 4273 参数化端口），基准页 `http://127.0.0.1:<port>/?diagnostics=1#/performance-table`（`?diagnostics=1` 载入时一次性生效）。
- bench 合同数字：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix <_tmp 路径> --label <label>`（min-of-3 + load<40 合同窗守卫内置，超窗 exit 3 重跑）。临时产物落 `_tmp/r4-measure/`（`.gitignore` 面）。
- e2e：`pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/<spec>.flux-spec.ts`（真 Chrome，flux-test-server）。
- No data-migration / secrets / external services beyond existing baseline.

## Phase 1 — 风险评审面逐项裁决 + 合同增补（红线 1：先于一切机制落字）

Targets: 本文件（裁决落字），`docs/architecture/performance-design-requirements.md`（dated-note），`docs/components/table/design.md` 或 `docs/architecture/renderer-runtime.md`（契约注记）
Skill: none

- [x] Decision: **schema 兼容裁决——默认开启 vs schema 开关**。裁决：**维持 schema 显式 opt-in（`virtualThreshold`），默认关**。理由：① 红线「缺省零变化」要求 opt-in 或等价缺省行为——opt-in 是最强形态；② Gate 2 批准的是「虚拟化立项 + 改数据面渲染策略」，未授权把全量 table 默认渲染策略翻面（默认开启属泛化后继裁决面）；③ 存量兼容证据（Current Baseline：无 schema 同用二者，解除互斥零存量影响）；④ `virtualThreshold` 语义（「行数超过阈值才启用」）本身就是分级 opt-in，与虚拟化收益模型一致。登记：opt-in 面上 `virtualThreshold × pagination` 从静默忽略变组合生效 = 有意的 opt-in 面行为变化，owner doc dated-note 披露。
- [x] Decision: **风险评审面逐项裁决**（每项落字，含证据锚）：
  1. **行高可变（插值/文本换行）**：`measureElement` 实测制已在位（table-virtual-body.tsx:127-130，estimate 仅种子）——不新增机制，判别测试覆盖换行内容行高不漂移 scroll 垫层。裁决：已覆盖，零新增。
  2. **滚动锚点与滚动恢复**：分页语义 = 翻页后回到新页页首——裁决：翻页触发 `rowVirtualizer.scrollToOffset(0)`（或等价 scroll 复位），判别测试 (c) 守护；同页内滚动恢复（用户滚到中部后数据局部更新）依赖 TanStack `getItemKey` 稳定键（已在位），不新增。
  3. **sticky header/footer**：`affixHeader`/`affixRow`（TableHeader/TableFooter position:sticky）位于同一滚动容器 Table 内，虚拟化只替换 tbody 行集——结构性不冲突；但组合矩阵未实测 → 裁决：本 plan 不宣称该组合（基准页不开 affix），组合判别归泛化后继；登记为已知未测组合。
  4. **group header（TableGroupHeaderRow 先例）与分组行**：`VirtualBody` 已原生支持 `kind === 'group'`（`buildGroupedFlattenedItems` + `renderGroupHeaderRow`，group 优先于 combine）——机制在位；分组×分页×虚拟组合加判别测试（groupedPageItems 面以单测覆盖窗口内 group header 可达），designer/通用面归泛化后继。
  5. **选择列/全选语义**：全选作用于**数据集**（`use-table-selection` 按源数据聚合），与渲染窗口无关——语义天然不变；radio 受控包裹已在位（`withRadioGroupBody`，G3-R3 修复）；checkbox 行选择经 `onSelectRow` 直连数据层。判别测试 (d) 守护：翻页后跨页已选键集保持、全选计数与窗口无关。裁决：零新增机制。
  6. **展开行**：`kind === 'expanded'` 已入 flattenedItems（estimate 120 + measureElement 实测）；展开状态在 `expandedRowKeys`（数据层）不在 DOM——窗口滚出再滚回状态保持。判别测试 (b) 覆盖展开行跨翻页 parity。裁决：零新增机制。
  7. **a11y（role/焦点/屏幕阅读器行可达性）**：**固有代价如实登记**——窗口外行不在 DOM，屏幕阅读器/Tab 焦点不可达窗口外行；原生 `role="row"`/table 语义保持不变；行业通行形态（AG Grid/AntD 虚拟滚动同代价）。裁决：本 plan 接受该权衡并在 owner doc 披露；`aria-rowcount`/焦点越窗自动滚动增强归泛化后继（Deferred），不在本 plan 落字。
  8. **measure 观测面（diag:commit / bench 判别兼容）**：commit 采样在页级单 `<Profiler>` 通道（§M5-prereq 明文禁止第二 Profiler），与行数无关；diag:commit/bundle 面零改动。**裁决：不新增观测口径**（不加 viewport 行数指标）——判别用 DOM 行数断言与 render 计数桩（测试面非合同指标），红线 1 仅由下一项合同增补触发。
  9. **红线 3（不粗化 re-render 集合）**：虚拟化渲染行集 ⊆ 原全页行集（严格收紧），订阅面零改动（行订阅仍由 row-scope-cache 建立，窗口内行订阅集合是原集合子集）——render 计数桩判别网落 Phase 2。裁决：方向性满足，判别证明归 Phase 2。
- [x] Add: **合同增补（红线 1）**——§M5-prereq dated-note 登记：pagination 官方靶面配置增补为「固定基准页 paginated 表叠加 `virtualThreshold: 50` + `scrollHeight`（opt-in 组合）」，主目标 p95 ≤9ms（路线图已签核）绑定该靶面；非虚拟 pagination bracket 保留为保守对照面（承诺仅 metric 1 噪声带「不回归 ×1.10」）。理由：Gate 2（2026-12-29 用户）批准改数据面渲染策略 = 靶面配置变更授权；metric 1/6 口径（min-of-3、load<40、P8 commit 时标签）不变。dated-note 指向本 plan。
- [x] Proof: 存量兼容复核落字——`grep virtualThreshold` src 全量命中面复核（Current Baseline 结论复验）+ `pnpm --filter @nop-chaos/flux-renderers-data test`（既有虚拟化套件全绿基线）落本节。
  - 复验结果（2026-12-29 r4-executor）：`virtualThreshold` 命中面 = `flux-renderers-data`（table-renderer.tsx 门槛 + schemas.ts + definitions/table-slots-b.ts）+ `flux-renderers-form-advanced`（tree-option-list/tree-controls/tree-control-pipeline）+ `flux-renderers-form`（input-choice 内部常量 100 + schemas）+ 基准页 `performance-table/schema.ts`（virtualized 模式，pagination:false）——**无任何 schema 同时配置 `virtualThreshold` 与 pagination.enabled:true**，解除互斥零存量影响成立。
  - 绿基线：`pnpm --filter @nop-chaos/flux-renderers-data test` → **1228 passed / 0 failed**（含 table-body-rows-virtual / table-virtual-body-measure / table-virtual-radio / table-virtual-autofill-scrollref / table-pagination-commit-count 全套），合同 dated-note（§M5-prereq metric 7 + Table Virtualization Contract §1 amended）与 `docs/components/table/design.md` R.4 注记均先于 Phase 2 代码落字（git/diff 时间序可证）。

Exit Criteria:

- [x] 九项风险面裁决逐项落字（含证据锚与后继归属），无 chat-only 决策。
- [x] 合同 dated-note 先于 Phase 2 任何渲染门槛落字（git/diff 时间序可证）。
- [x] 既有虚拟化测试套件绿基线登记；owner doc 注记落字。

## Phase 2 — 机制最小落地（先红后绿）

Targets: `packages/flux-renderers-data/src/table-renderer.tsx`（virtualEnabled 门槛 + 翻页滚动复位接线），`packages/flux-renderers-data/src/table-renderer/table-virtual-body.tsx`（如滚动复位需虚拟器句柄透传），`packages/flux-renderers-data/src/__tests__/table-virtual-pagination.test.tsx`（新增判别）
Skill: none

- [x] Proof: 判别测试先行（红）——Phase 1 Test Strategy ① (a)–(e) 五项用例在机制落地前先失败：红证据 = 现行 `!paginationEnabled` 门槛下 (a) DOM 行数 = 50（全页）而非窗口上界、(c) 滚动复位不存在。命令 + 失败输出存 `_tmp/r4-measure/phase2-red.log`。
- [x] Add: 解除互斥——`table-renderer.tsx:467-468` 门槛改为 `typeof virtualThreshold === 'number' && source.length > virtualThreshold`（移除 `!paginationEnabled` 前置；分页时虚拟器 count = 当页行集，scrollRef 组合 ref 回调已路由——[G3-R4-视角5-01] 修复使然，零新接线）。
- [x] Add: 翻页滚动复位——页码变化（currentPage 翻转）时滚动容器复位 scrollTop 0（实现落点在 Phase 2 实装时裁决：container effect 监听页键 vs VirtualBody `scrollToOffset`，取 subset-可证安全的最小面，理由落字）；判别测试 (c) 转绿。
- [x] Proof: 判别测试 (a)(b)(d)(e) 转绿 + 红线 3 render 计数桩落字（窗口外行 render 计数 = 0；虚拟分支渲染集 ⊆ 非虚拟分支渲染集断言成立）。
- [x] Proof: 红线 5 bail 台账零新增——`pnpm check:react-compiler-bail-ledger` 对照 HEAD：`use-table-row-scope-cache.ts`（在册）零触碰；`table-virtual-body.tsx:108` 既有 eslint-disable（incompatible-library，TanStack 非可 memo 化返回）非 bail 台账面，如实复核登记。

Exit Criteria:

- [x] 红证据（5 用例红）→ 绿证据（5 用例绿）时间序可证；`_tmp/r4-measure/` 留痕。
  - 红证据：`_tmp/r4-measure/phase2-red.log`（初版判别，(a)(c) 红）+ `_tmp/r4-measure/phase2-red-final.log`（最终判别文件对 HEAD 门槛复跑：`git stash push -- table-renderer.tsx` → (a)(b)(e)(c) 红 / (d) 绿，exit=1 → `git stash pop`）。诚实修订：(d) 选择 parity 是行为守卫（翻页前后选择语义本就正确），先红不可达也不应红——红基按 (a)(b)(e)(c) 四判别用例计，(d) 双面绿。
  - 绿证据：`pnpm --filter @nop-chaos/flux-renderers-data exec vitest run src/__tests__/table-virtual-pagination.test.tsx` → 4 passed（机制落地后）。
  - jsdom 判别工艺修订（如实落字）：TanStack `useVirtualizer` 的 layout effect 在父容器 ref attach 之前运行，静态 harness 无后续 commit 时虚拟器永远观测不到滚动容器（浏览器经 mount 重渲染链恢复）——判别用例以「翻页触发的首次 commit」为观测 warm-up；窗口锚点在 jsdom 下有 measureElement 重排偏移（观测 16–18 行），窗口上界取 visible 5 + overscan 10 + jsdom slack 3 = 18，仍严格小于 20 行整页（红基）。(e) render 计数桩：Profiler onRender 采样 union(rendered keys) ⊆ page1∪page2 键集且单 commit 采样 ≤18（红基整页采样 = 20）。
- [x] 既有虚拟化/table 全套测试零回归；bail ledger 只减不增（预期零变化）。
  - `pnpm check:react-compiler-bail-ledger` → clean：5 registered site(s)，零新增零漂移（exit 0）。`use-table-row-scope-cache.ts` 零触碰（git diff 无该文件）；`table-virtual-body.tsx:108` 既有 eslint-disable（incompatible-library）原样保留，如实复核登记（非 bail 台账面）。
  - 机制落地补强（如实登记，超出 plan 预录最小面）：既有守卫 `table-virtual-autofill-scrollref.test.tsx` 在 HEAD 实际静默走非虚拟分支（`paginationEnabled` 缺省 true，现行 `!paginationEnabled` 前置使 autoFill×virtual 组合从未真正挂载 VirtualBody）——解除互斥后该用例首次真正走虚拟分支，暴露上述 jsdom 观测 gap（0 行）。修复落 `table-virtual-body.tsx`（plan Targets 预录该文件透传面）：ref attach 后一次保证性 follow-up commit（`scrollElementObserved` state），虚拟器下个 layout effect 即观测容器；渲染行集不变（严格收紧，红线 3 不粗化），browser 行为不变（本就经 mount 重渲染链恢复）。修复后该守卫 + 既有虚拟化四套件全绿。
- [x] 门槛变更 + 滚动复位的 rationale 落 plan 正文；无 chat-only 决策。
  - 门槛：`table-renderer.tsx` 移除 `!paginationEnabled &&` 前置（opt-in 组合生效；`scrollRef` 组合 ref 回调与 [G3-R4-视角5-01] 路由已使分页虚拟分支零新接线）。
  - 滚动复位：落点裁决为 **table-renderer 容器级 useEffect 监听 `resolvedCurrentPage`**（而非 VirtualBody `scrollToOffset`）——最小 subset-可证安全面：不改 VirtualBody 输入、不经虚拟器 API、mount 时 scrollTop 已 0 为 no-op；翻页语义 = 回到新页页首，判别 (c) 守护。

## Phase 3 — 基准页虚拟化分页配置 + after 复测（主目标实测）

Targets: `apps/playground/src/pages/performance-table/schema.ts` / `types.ts`（测量配置面）+ `apps/playground/src/pages/performance-table-page.tsx`（页面外壳：mode state / createPerformanceSchema(mode) 调用点 / 模式按钮，新增 `virtualized-paginated` 按钮为链路必需），`apps/playground/src/pages/performance-table/m5-bench.ts` + `scripts/bench/m5-bench-batch.mjs`（bracket 注册面，口径不变仅配置绑定），本文件

- 审计更正（2026-12-29 r4-auditor，closure audit #audit-2026-12-29-r4-table-row-virtualization-plan-1-ed5f52a0）：前轮 draft review 的「`performance-table-page.tsx` 不在仓库、页面组件实际落 `runtime.tsx`」更正本身为误判——该文件在 HEAD 在册（`git log 8014f3c0f` 等），是页面外壳组件（mode state :55、schema 工厂调用 :124、Profiler 接线），而 `runtime.tsx` 为通用挂载组件（mode+schema 经 props 传入，:226-270），本 plan 零改动即正确（链路 page→schema→runtime 完整，executor 落点无误）。原 Targets 行误列 `runtime.tsx`（未触碰）且漏列实际修改的 `performance-table-page.tsx`，本行已按实际 diff 更正。
  Skill: none

- [x] Add: 基准页测量配置——为 paginated 表叠加 opt-in 虚拟化配置（`virtualThreshold: 50` + `scrollHeight: 640`，与既有 `virtualized` 模式同参），形态裁决（复用 `table-only` 模式加配置 vs 新 mode）以最小 diff 落字；非虚拟对照面保持可切换。
  - 形态裁决：**新 mode `virtualized-paginated`**（复用 table-only 加配置会破坏「table-only = 非虚拟对照面」的语义与既有 bracket 绑定；新 mode 使对照面/靶面可独立切换，diff 仍最小：types union + description + schema 三元分支 + 页面按钮）。bracket 注册：m5-bench.ts 在 pagination-next 后切换 'Virtualized Paginated' 跑同构 5-click 脚本 → label `pagination-next-virtualized`（独立 bracket，p95 与 commits/click 分列，不与非虚拟 pager bracket 合并）；m5-bench-batch.mjs + lib/m5-bench-commits-per-click.mjs 登记 R.4 label（dated-note 注释在位），batch 新增两条分列 verdict 行（commits/click、p95 ms）。
- [x] Proof: bench 复测（红线 1 合同已先行）——`m5-bench-batch.mjs --runs 3` 合同窗跑虚拟化分页靶面：**pagination-next p95 per-node commit min-of-3 ≤9ms**（主目标）+ commits/点击（metric 6 ≤2 为 R.3 面预期，本 plan 实测分列不合并宣称）。三 run 数字落本节（`_tmp/r4-measure/r4-after-run{1,2,3}.json` + summary）。
  - 最终 clean 批次（`_tmp/r4-measure/r4-after2-run{1,2,3}.json` + `r4-after2-summary.json`，全部 isContractWindow=true，load 11.12/14.14/13.63）：
    - **pagination-next-virtualized**（R.4 靶面）：run1 commits=7 total=55.1ms p95=25.9ms；run2 commits=7 total=53.2ms p95=23.5ms；run3 commits=7 total=52.3ms p95=23.2ms。
    - **min-of-3：p95 per-node commit = 23.2ms（目标 ≤9ms：FAIL）**；**commits/点击 = 7/5 = 1.4（≤2：PASS）**。P8 分列：totalCommitMs min 52.3 / p95CommitMs min 23.2，两口径未合并。
    - 非虚拟对照面（同 run 同机）：pagination-next commits=15/5=3.0、p95 132.7–135.1ms——×1.10 噪声带内无回归（R.2 before 120.5 同量级），保守对照面成立。
  - 过程留痕（诚实记录）：首批 `r4-after-run{1,2,3}.json` 因 batch derive 层未登记 R.4 label 报 ERROR（probe 数据本身完整：p95 25.1–26.9 / commits 7）；lib 登记 label 后重跑 clean 批次为宣称数字。机器背景：批次前段机器有外部 Maven 测试负载，quiet-window guard（load<25）自动等待至 11–14 才采样，合同窗成立。
- [x] Decision: **诚实分支裁决（预录）**——若 p95 仍 >9ms：① 分列残余（B 段残余 = 视口+overscan 行必要渲染的 React commit 本身，属「进一步压窗口/压行渲染成本」后继面；C/D 面 = R.3 scope 单遍化，不并入本 plan 宣称）；② 按路线图 §递归循环如实三态终裁（部分达标/不达标 + 残余归属），登记后继方向，不虚报、不为凑数砍必要渲染；若 commits/点击仍 4.0（C/D 未消除）如实登记为 R.3 射程。判别证据：kernel 写时间线 + fanoutHits（R.2 工艺复用）证明残余非订阅面。
- [x] Proof: e2e 回归面——`table-virtual-body.flux-spec.ts` / `large-dataset-windowing.flux-spec.ts` / `performance-table.flux-spec.ts` / `performance-table-locality.flux-spec.ts` 全绿（真 Chrome）；**视觉回归面声明**：虚拟化分页配置改变 paginated 表 DOM 行集，若任一 visual spec 覆盖该页面形态，按 opt-in visual baseline 契约（`flux-test --visual write` 显式重录 + 与代码变更同 commit）处理并登记；无覆盖则登记「无视觉回归面」。
  - 终树结果：table-virtual-body PASS（exit 0）、large-dataset-windowing PASS（1 passed）、performance-table PASS（全量 suite 内 20242ms passed）、performance-table-locality PASS（exit 0）；附加 `playground-entry-pages` PASS（该 spec 覆盖本页入口，DOM 可见性断言）。
  - 环境偏差如实登记：首轮 specs 在 4273 参数化 dev server 未关时复现性失败（scrollTop 不前进 / locality 写不生效）；**对 HEAD（stash R.4 代码）复跑同样失败**，证明非 R.4 回归；关闭 dev server 后终树全绿。全量 suite 第二轮（高机器负载）另有 page-designer-s3-s4 / playground-entry-pages 两个非目标面 flake，单独复跑均 PASS。
  - **视觉回归面：无**——无任何 visual spec 覆盖 performance-table 页面形态（grep `*visual*` × `performance-table` 零命中；playground-entry-pages 仅 DOM 可见性断言，非 snapshot），无需 baseline 重录。

Exit Criteria:

- [x] after min-of-3 数字落 plan 正文（p95 / commits/点击 / totalCommitMs / load 分列，P8 标签）。
- [x] 主目标判定落字（达标 or 诚实分支三态终裁 + 残余分列），与 Phase 2 五机制落选语境一致（虚拟化是唯一被 Gate 2 授权的必要渲染削减手段）。
- [x] e2e 全绿；视觉回归面处置登记。

## Phase 4 — 收口：回归固化 + 诚实性终裁

Targets: 本文件，`docs/logs/2026/12-29.md`
Skill: none

- [x] Proof: 回归固化——判别测试 `table-virtual-pagination.test.tsx` 常驻 `pnpm test`；页面级数字 = bench 命令 + 合同阈值（FW-7/R.2 Phase 4 先例同构），命令落本节。
  - 单测回归命令：`pnpm --filter @nop-chaos/flux-renderers-data exec vitest run src/__tests__/table-virtual-pagination.test.tsx`（4 用例；包全套 206 files / 1232 tests 零回归）。
  - 页面级命令：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix _tmp/r4-measure/r4-after2 --label r4-virtualized-paginated`（合同窗内置 load<40；batch 输出两条 R.4 verdict 行：`R.4 pagination-next-virtualized commits/click: min-of-3 = 1.4 (threshold <=2: PASS)`、`R.4 pagination-next-virtualized p95 commit ms: min-of-3 = 23.2 (target <=9: FAIL)`）。
- [x] Decision: **诚实性终裁**——对照 Phase 3 after 与 R.2 before（120.5ms / 4.0）：逐项判定剩余 commit/毫秒是否必要渲染残余，如实三态终裁 + `docs/logs/` 记录；roadmap R.4 行勾选由 coordinator 负责（本 plan 不写 roadmap、不 git commit）。
  - **三态终裁：不达标（如实分列）——主目标 pagination-next p95 ≤9ms 未达成（min-of-3 = 23.2ms，红线如实记 FAIL）**；虚拟化的必要渲染削减方向有效（p95 144→23ms，约 6.2x；totalCommitMs 758→52ms），但视口+overscan 行集（scrollHeight 640 下 ≈19–24 行）的 React commit 本身仍 >9ms。预录线性外推（60–75ms）被实测推翻（更好），诚实修订：虚拟化分页下 p95 残余 = 23.2ms，其中必要渲染残余归属「进一步压窗口（overscan/lane 化）或压行渲染成本」后继面。
  - commits/点击分列如实：R.4 靶面 1.4（≤2 PASS）——其中 R.3 已交付的 C/D 削减（3.0）与虚拟化行集收紧共同作用，本 plan 不单独宣称 cpc 收益；非虚拟对照面 3.0 保持（×1.10 带内）。
  - 残余判别证据：wake caliber `{armed:true, woken:0}`（fanoutHits 0）+ commits 7/5 恒定——残余非订阅面/非冗余 commit，为窗口行必要渲染（B 段残余）；C/D 面归 R.3 不并入宣称。
  - 后继方向登记：① 窗口压缩（overscan 分级/lane 化渲染）；② 行级提交成本（row memo 已在 R.2 落选语境，须新证据链再议）；③ 通用化泛化（R.4.1 候选）不变。roadmap §递归循环判定：目标未达成但机制路径被证实，残余已分列，后继可立项。
- [x] Proof: `pnpm verify` exit=0（零新增红，`pnpm check` 对照既有 red list）+ `node tools/plan-status.mjs --check docs/plans/2026-12-29-r4-table-row-virtualization-plan.md` clean。
  - 执行期门禁修复（如实登记，两处）：① lint——`table-renderer.tsx` 组合 ref 回调的 `scrollRef.current = element` 赋值在 Gate 2 组合生效后需 `react-hooks/immutability` disable（与既有 C1a autoFill 同款契约注释，R.4 rationale 落字）；② `check:scanner-baselines`——find-react19-optimization-candidates 621→622，净增条目 = `table-virtual-body.tsx:141`（Phase 2 观测补强的 useEffect 外部同步，DOM 同步语义非 derivable-state-mirror 反模式），`scripts/baselines/scanner-baselines.json` 有意识重登记（reRegistrationNotes 落 R.4 rationale + HEAD worktree 对账「除该条外逐项相等」）。
  - verify runId：r4-exec-20261229（Verification 区追加 `pass verify r4-exec-20261229 exit=0`，payload 留 coordinator）。

Exit Criteria:

- [x] 回归形态固化且可复跑（命令/测试名落本节）。
- [x] 诚实性终裁落 plan 正文 + `docs/logs/`。
- [x] `--check` clean；Verification 区 `pass verify <runId> exit=0 payload=<hash>` 行（由执行 session 追加）。

## Execution

- Executor: r4-executor

## Draft Review Record

- dispatch review #review-2026-12-29-r4-table-row-virtualization-plan-1-c9d0fe0d to r4-reviewer
- 2026-12-29：iteration 1，共识 pass #review-2026-12-29-r4-table-row-virtualization-plan-1-c9d0fe0d
  - 独立 draft review（冷启动，与起草者无关）。逐项核验：① 冷启动完备——baseline（R.2 before 120.5ms/4.0 同 HEAD 合同窗）/口径（min-of-3、load<40、P8 commit 时标签）/命令（bench 批跑 + e2e flux-test-server）/端口参数化自足，`_tmp/r1-measure/` 仅历史参照注记，无 gitignored 数据作硬前置；② 规模拆分诚实——最小落地三件事（解除互斥 + 翻页滚动复位 + 判别测试）与泛化拆分清晰分列，Deferred But Adjudicated 两节 Successor 指针在位（R.4.1 候选已请 roadmap 登记、R.3 在册并行），单一结果面成立（主目标只绑 opt-in 虚拟化分页靶面 p95 ≤9ms，commits/点击显式分列不合并宣称）；③ 九项风险面逐项可执行——schema opt-in 默认关裁决四理由落字（缺省零变化 + Gate 2 授权边界 + 存量零影响 + 阈值语义本身即分级 opt-in），a11y 固有代价如实披露（窗口外行不可达，aria-rowcount 增强归后继），sticky 未测组合显式登记（基准页不开 affix、组合判别归泛化后继），group×分页×虚拟单测落字；④ 红线逐条——红线 1 合同增补（§M5-prereq dated-note 靶面绑定 + 非虚拟对照面保留）为 Phase 1 首批且 Exit Criterion 钉「先于 Phase 2 任何渲染门槛落字（git/diff 时间序可证）」；红线 3 after ⊆ before 判别（render 计数桩，窗口外行零 render）落 Phase 2；红线 5 bail 台账零新增 + `use-table-row-scope-cache.ts` 零触碰声明（Non-Goals + Phase 2 复核项双落在位），`table-virtual-body.tsx:108` 既有 eslint-disable 如实复核登记；红线 6 判别五用例先红后绿 + Phase 4 `pnpm verify` 收口；e2e 面（table-virtual-body / large-dataset-windowing / performance-table / performance-table-locality，真 Chrome flux-test-server）+ 视觉回归面按 opt-in baseline 契约显式处置可执行；⑤ 诚实性——线性外推残余 ≈60-75ms 可能仍 >9ms 预录披露 + Phase 3 三态终裁分支（分列残余 B/C-D 归属 + 判别证据 kernel 写时间线/fanoutHits）+ Phase 4 诚实性终裁，R.3（C/D）不并入宣称的分列纪律贯穿 Goals/Non-Goals/Deferred；⑥ 锚点抽查全真实：`table-renderer.tsx:467-468`（`!paginationEnabled && typeof virtualThreshold === 'number' && source.length > virtualThreshold`）、`table-virtual-body.tsx` 236 行（flattenedItems data/group/expanded 三类 + `useVirtualizer` + `measureElement` :130 + 注释 :127-130 + eslint-disable :108 + `withRadioGroupBody` :235 + `computeCombinePlan` virtualEnabled）、`@tanstack/react-virtual@^3.13.24` 依赖声明（package.json:21）、`runtime.tsx:399-401`（pageSize: 50）、repo 存量 `virtualThreshold` 命中面 = table 渲染器 + tree/select 选项列表 + 基准页 schema/types（无与 pagination.enabled 同用，virtualized 模式 :394-396 pagination:false 即证）、既有四套虚拟化测试 + 四条 e2e spec 全在位、bench 工具链 flag/合同窗内置（m5-bench-args/load-window）、roadmap R.4 行 + Gate 2 注记 + 硬红线 1-6 + §递归循环逐条对读一致。审查修正一处实质缺陷：Phase 3 Targets 原引 `performance-table-page.tsx` 为陈旧文件名（该文件不在仓库），已改为实际落点 `runtime.tsx` 并留痕。`node tools/plan-status.mjs --check` PASS（receipt integrity PASS）。无 blocking finding，激活。

## Verification

- pass verify r4-exec-20261229 exit=0 payload=e5ae7d0904c79a17f00202feb6027f6c65b8bbee8052006a5d01b9937872bec5
- payload e5ae7d0904c79a17f00202feb6027f6c65b8bbee8052006a5d01b9937872bec5 base=6bdd866cd0606b23310a58d0458992b5c7248433 paths=["apps/playground/src/pages/performance-table-page.tsx","apps/playground/src/pages/performance-table/m5-bench.ts","apps/playground/src/pages/performance-table/schema.ts","apps/playground/src/pages/performance-table/types.ts","docs/architecture/performance-design-requirements.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/components/table/design.md","docs/logs/2026/12-29.md","docs/plans/2026-12-29-r4-table-row-virtualization-plan.md","packages/flux-renderers-data/src/__tests__/table-virtual-pagination.test.tsx","packages/flux-renderers-data/src/table-renderer.tsx","packages/flux-renderers-data/src/table-renderer/table-virtual-body.tsx","scripts/baselines/scanner-baselines.json","scripts/bench/lib/m5-bench-commits-per-click.mjs","scripts/bench/m5-bench-batch.mjs"]
  - 执行期三次 verify 记录（如实留痕）：run1 lint 失败（scrollRef 组合 ref 回调缺 immutability disable——补 disable 后 clean）；run2 check:scanner-baselines 失败（find-react19-optimization-candidates 621→622，见 Phase 4）；run3 全绿 exit=0。payload 留 coordinator snapshot。

## Deferred But Adjudicated

### 通用 table 虚拟化泛化（默认开启裁决 / 全组合矩阵 / designer 面）

- Classification: `optimization candidate` + UX 契约面
- Why Not Blocking Closure: 本 plan 主目标绑定基准页 opt-in 靶面；泛化涉及默认渲染策略翻面（需人工签核）、affixHeader/summaryRow/拖拽×虚拟组合矩阵、a11y rowcount/焦点增强——独立风险评审面，超出本 plan 规模纪律（已请 roadmap 登记拆分后继 WI）。
- Successor Required: `yes`（R.4.1 候选：泛化后继）

### R.3 面（commits/点击 4→2，C/D 冗余双遍消除）

- Classification: `optimization candidate`
- Why Not Blocking Closure: 根因在 `use-table-row-scope-cache.ts` scope 采集时序（Protected Area 邻接，'use no memo' 在册），R.2 Phase 2/4 已登记 plan-first 证据；与虚拟化正交（虚拟化削 B 段 ms，R.3 削 C/D 冗余 commit），两 plan 并行不冲突。
- Successor Required: `yes`（R.3，roadmap 在册并行推进）

## Closure

- dispatch audit #audit-2026-12-29-r4-table-row-virtualization-plan-1-ed5f52a0 to r4-auditor
- accepted #audit-2026-12-29-r4-table-row-virtualization-plan-1-ed5f52a0: 冷启动复核通过——判别测试 4 用例绿（红证据 phase2-red-final.log 对 HEAD 复红 3 红/(d) 绿与门槛机制一致）、flux-renderers-data 全套 206 files/1232 tests 绿、`node tools/plan-status.mjs --check` exit=0、bail ledger clean 5 sites、scanner-baselines 622 within baseline（+1=table-virtual-body.tsx 观测补强 useEffect，归因可信）；bench 抽验 r4-after2-run{1,2,3}.json 与 plan 数字逐项一致（virt p95 25.9/23.5/23.2 min=23.2 FAIL 如实、cpc 1.4、非虚拟对照 132.7–135.1/3.0、合同窗 load 11.12/14.14/13.63、wake woken:0）；14 文件 whole-file ownership 全在 R.4 语义内，use-table-row-scope-cache.ts 零触碰，合同 dated-note（metric 7 + Virtualization Contract §1 amended）与 design.md/logs 记录一致；`performance-table-page.tsx` 判定为必要修改非误解（页面外壳持 mode/schema 工厂与按钮，runtime.tsx 通用挂载零改动正确），仅 plan Phase 3 Targets 行含前轮 review 误判锚点已由 auditor 当场更正（见该行审计更正注记）；P8 不达标 23.2ms 如实终裁、外推修订与 cpc 分列纪律落字成立。payload=e5ae7d0904c79a17f00202feb6027f6c65b8bbee8052006a5d01b9937872bec5 ownership=whole-files.
