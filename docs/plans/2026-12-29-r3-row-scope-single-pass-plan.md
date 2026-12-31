---
status: active
mission: flux-runtime-performance
work-item: R.3
verify: [verify]
---

# 2026-12-29-r3-row-scope-single-pass-plan R.3：行 scope 采集时序单遍化（pagination commits/点击 4 → ≤2）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` R.3 行（R.2 终裁登记的后继方向：use-table-row-scope-cache layout-effect 建 scope→bump→uSES 双遍冗余消除，候选 commits/点击 4→2；Protected Area plan-first——本 plan 即 plan-first 证据）。R.2 plan（`docs/plans/2026-12-29-r2-pagination-commit-reduction-plan.md`）`## Deferred But Adjudicated`「机制落地」「R.3 方向」两条 Successor Required: yes 的后继指针指向本 plan。
> Related: §M5-prereq Benchmark Contract metric 6（`docs/architecture/performance-design-requirements.md`，commits-per-click ≤2 合同已存在，阈值已签核）；FW-7 plan（Phase 结构先例）；FW-8 plan（bail ledger 纪律先例）；R.1 报告 `_tmp/r1-measure/R1-REPORT.md`（历史参照，非硬前置）；`docs/architecture/renderer-runtime.md`、`docs/handbook/quick-reference.md`。

## Current Baseline

- **R.2 实测（2026-12-29，min-of-3，合同窗 load 21.78–22.7，before 重录正式数字）**：pagination-next ×5 点击 → **commits/点击 = 4.0 ×3**（metric 6 阈值 ≤2：红）、p95 per-node commit 129.1/120.5/128.4（min-of-3 = **120.5ms**，主目标 ≤9ms 已由 R.2 裁决本页不可达——必要行渲染 ~150ms 独占，归 R.4 行虚拟化；**本 plan 不绑定 p95 达标宣称**）。
- **4 commits 三簇归因（R.2 Phase 2 fiber 级 inventory，`_tmp/r2-measure/`——gitignored 历史参照，非硬前置；三簇归因与 C/D 根因结论已落本节正文，Phase 3 复测以本 plan 自有探针工艺重新取证）**：commit A（~4ms，pager 最终态，必要）+ commit B（~135–171ms，50 行整页换数据必要渲染，必要）+ **commits C+D（8–14ms ×2，各 ~7.8k fibers，冗余）**。C/D 根因：`packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts` 的 layout-effect 建 scope 链——翻页换数据时 commit B 渲染旧 scope 集，其 layout effect（`use-table-row-scope-cache.ts:193-278`）内创建 50 新行 scope + 释放 50 旧行 scope → `bumpCacheVersion`（:109-112）→ `useSyncExternalStore`（:156-159）同步嵌套渲染 C；D 为同链二次通知。消除 C/D = R.3 本体。
- **合同面（红线 1 已满足）**：metric 6「pagination-next commits-per-click ≤2」已在 §M5-prereq（R.2 Phase 1 落字）+ 路线图 10x 表签核链在位——**本 plan 无需新增合同指标**；若执行中新增观测口径（如新增 scope 建立次数计数面进合同）须先增补 §M5-prereq。派生工具在位：`scripts/bench/lib/m5-bench-commits-per-click.mjs`（threshold ≤2）+ `scripts/__tests__/m5-bench-commits-per-click.test.ts` 6 passed。
- **锚点（逐条已核，2026-12-29 本 worktree；draft review 修正两处行号漂移：useScopeSelector 107→110、uSESWithSelector re-export hooks.ts→index.tsx）**：`use-table-row-scope-cache.ts:13` `'use no memo'`（FW-8 台账 5 处在册之一，红线 5）；`:156-159` table 级 uSES 订阅；`:161-164`/`:166-191`/`:193-278` 三个 layout effect（scope 建/释 + bump 都在 post-render 期）；`packages/flux-renderers-data/src/table-renderer.tsx:421` 消费点（`rowScopeCache` map → `resolveRowScopeRef`）；`table-data-row-render.tsx:26` DataRowView memo comparator（`rowScope` 引用相等即 bail——scope 集换新则整页放行 = R.2 已证必要）；`use-table-pagination.ts:81/149` `handlePageChange`/`clampPage` 已含 `startTransition`（B 已在并发通道，deferral 不消除 C/D 嵌套更新——R.2 判别结论，不重复）。flux-react 侧订阅机制：`useScopeSelector`（`packages/flux-react/src/hooks.ts:110`，WI7 watch 通道 + `:118` `'use no memo'` 在册）与 `useSyncExternalStoreWithSelector`（`packages/flux-react/src/index.tsx:158` re-export）——本 plan 若触及 flux-react 订阅公共面属 Protected Area 邻接，落字前在 Phase 2 裁决。
- **判别网现状（R.2 已立）**：① 单元级常驻守卫 `packages/flux-renderers-data/src/__tests__/table-pagination-commit-count.test.tsx`（翻页 settle parity + 逐 commit 基线锚；jsdom 实测每翻页 2 commits = update + nested-update，**该嵌套遍即 C/D 链在 jsdom 的可见形态**）；② 页面级 batch 工具链（commitsDelta 派生 + verdict 行，R.2 修复后在位）。
- **gap**：① scope 建立仍在 post-render layout-effect 期（双遍结构性根因未动）；② 单遍化形态学候选未判别（render-time 建立首个候选，合并 bump 与订阅首遍、消费端订阅粒度为并列候选）；③ metric 6 的 after 复测未跑；④ `use-table-row-scope-cache.ts:13` bail 若需移除，判别网 + 台账削减未走。

## Goals

- **主目标（合同 metric 6 已在 §M5-prereq，阈值 ≤2 已签核，直接绑定）**：**pagination-next commits/点击 min-of-3 ≤ 2**（before 4.0；消除 commits C/D 冗余双遍）。合同窗 load<40，`m5-bench-batch.mjs --runs 3`。
- **p95 分列观测（不绑定达标）**：after 复测 p95 per-node commit 分列披露（before 120.5ms），与 commit 数分列不合并；**本 plan 不宣称 ≤9ms**——该主目标归 R.4 行虚拟化（Human Gate 2 已批立项）。
- **手段方向（Phase 2 内判别后裁决，不预设）**：scope 建立从 layout-effect 提前到 render-time（首个候选，使 commit B 首渲即见新 scope 集）或合并 bump 与订阅首遍（C/D 双遍消除的形态学方案：单遍建 scope + 首渲一次）或行级订阅粒度改造；React 19 基线纪律（不加 compiler-hostile 模式，红线 5）；wildcard/broadAccess 保守回退零触碰（红线 4）。
- **诚实性**：若实测证明 4→2 不可达（如单遍化后仍存在结构性第二遍，或 render-time 建立违反 React 语义纪律），按路线图 §递归循环规则如实修订并登记后继，不虚报。

## Non-Goals

- p95 ≤9ms 主目标的达成宣称（归 R.4 行虚拟化；本 plan 只分列观测）。
- commit B（50 行整页换数据必要渲染）的削减——不减数据面、不砍必要渲染（红线 3 反向约束）；pageSize/渲染策略/虚拟化不触碰。
- kernel / state-kernel 订阅语义与 wildcard/broadAccess 回退（红线 4）；FW-10 翻页叶重算分面（独立裁决面）。
- filter-input / scope-write / scroll bracket（R 轮其余热点面）。
- 生产 UX 参数裁决（若引入可配置面，取缺省零行为变化保守值）。

## Test Strategy

- Tier: **Must automate**——① 判别面（先红后绿）：单元级单遍结构判别测试（jsdom Profiler 逐 commit 记录：翻页 settle 后 commit 序列中嵌套更新遍数为 0——现状 1（nested-update），先红）；② 行为面：翻页 settle parity（页码/行集/选中态/公式插值逐项一致，R.2 `table-pagination-commit-count.test.tsx` 直接消费并收紧）；③ 红线 3 子集判别：R.2 落字的双面方案直接消费——单元级 render 计数桩改造前立「集合相等」绿基（R.2 基线锚即 before 集合）、改造后收紧为 after ⊆ before；页面级 commits/点击 after ≤ before 且分列披露；④ 红线 5：`check:react-compiler-bail-ledger` 台账只减不增；⑤ 全量门禁 `pnpm verify` 零新增红。

## Task Route

- Type: `implementation-only change`（flux-renderers-data 行 scope 采集时序改造 + 可能 flux-react 订阅面邻接改动；两者均 Protected Area——本 plan 即 plan-first 证据，触及 flux-react 公共面时在 Phase 2 裁决落字）
- Owner Docs: `docs/architecture/renderer-runtime.md`（行 scope 生命周期契约若时序语义变化）；`docs/architecture/performance-design-requirements.md`（仅当新增观测口径才增补，dated-note 指向本 plan）
- Skill Selection Basis: Skill: none（测量工艺复用 FW-11 工具链 + R.2 hotspot/fiber 归因探针工艺，无独立 skill 面）

## Infrastructure And Config Prereqs

- playground dev server：`pnpm dev`（vite 直起参数化端口，R.1/R.2 工艺用 4273）；基准页 `http://127.0.0.1:<port>/?diagnostics=1#/performance-table`（diagnostics 为 search 参数，载入时一次性生效）。
- 合同数字：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix <_tmp>/r3-after --label r3-after`（min-of-3 + load<40 合同窗守卫内置，超窗 exit 3 重跑；verdict 行读 `commitsPerClick ≤ 2`）。热点/fiber 归因复用 R.2 探针工艺（`packages/flux-test-server/dist/launcher.js` CDP 启动器 + `__NOP_DEBUGGER_API__.collectDiagnosticBundle` + React DevTools global hook 预注入 fiber 归因，R.2 `_tmp/r2-measure/r2-fiber-attribution-probe.mjs` 工艺同构重写）。
- 所有临时产物落 `_tmp/r3-measure/`（`.gitignore` 面，不入 tracked 目录；收口时清理无留存价值产物）。
- No data-migration / secrets / external services beyond existing baseline。

## Phase 1 — 判别网先行：单遍结构判别测试（先红）+ 双面子集判别绿基（红线 3/6）

Targets: `packages/flux-renderers-data/src/__tests__/`（新增单遍判别测试；收紧既有 `table-pagination-commit-count.test.tsx` 断言面仅在本 Phase 落「集合相等」绿基、不提前收紧），本文件
Skill: none

- [x] Proof: 判别测试先行（红）——新增「翻页单遍结构」判别测试（jsdom + React `<Profiler>` 逐 commit 记录，镜像 R.2 `table-pagination-commit-count.test.tsx` 工艺）：断言一次脚本化翻页 settle 后 commit 序列**不含 post-final 嵌套更新遍**（commit phase 非 `nested-update` 的尾随遍数为 0）。现状 jsdom 每翻页 2 commits（update + nested-update，R.2 已录）→ 该断言先红；红证据（命令 + 失败输出）存档 `_tmp/r3-measure/phase1-red-single-pass.log`。jsdom 局限如实披露（沿用 R.2 披露口径）：浏览器 C/D 双遍的完整形态不可在 jsdom 复现，单元级判别只锚结构方向，页面级 4→2 以 bench 工具链为准。
  - **执行记录（2026-12-29）**：测试落 `packages/flux-renderers-data/src/__tests__/table-row-scope-single-pass.test.tsx`。判别口径执行期修正：React Profiler 对嵌套更新遍有独立 phase 标签 `nested-update`（非 `update`），故断言定为「update 遍数 =1 **且** nested-update 遍数 =0」；HEAD 实测翻页 commits = `update`（tbody 零行内容）+ `nested-update`（user_6..10 才落地）→ 先红（`nestedPasses` expected 0, got 1）。红证据：`pnpm exec vitest run src/__tests__/table-row-scope-single-pass.test.tsx`（flux-renderers-data 包内）→ 1 failed / 1 passed，存档 `_tmp/r3-measure/phase1-red-single-pass.log`。jsdom 该嵌套遍即浏览器 C/D 链可见形态，页面级 4→2 以 bench 工具链为准（披露落测试头注释）。
- [x] Proof: **红线 3 双面子集判别绿基落字**——① 单元级 render 计数桩：判别测试桩点列翻页热路径组件（table 容器 + DataRowView 包装层），改造前断言「rendered 实例键集 == R.2 既有基线集合」（集合相等绿基；R.2 `table-pagination-commit-count.test.tsx` 的 per-flip DOM/commit 记录即 before 集合锚）；② 页面级：R.2 before（4.0 commits/点击 + 120.5ms p95）为 after 对照正式数字，无需重录（同 HEAD、同合同窗、工具链未变；若本 plan 执行 HEAD 已漂移超过 bench 工具链合同面变化，Phase 3 before 重跑一次对照）。改造后收紧为 after ⊆ before 断言（多余键即 fail）。
  - **执行记录（2026-12-29）**：① 集合相等绿基已绿。粒度披露（测试头注释落字）：组件实例键不可经公共 SchemaRenderer 边界观测（table 容器/DataRowView 为内部节点不可注入），取可用最近投影；不静默收窄。**投影修正（Phase 2 判别暴露，如实修订）**：首版投影为 per-flip commit 签名（phase × committed tbody 行内容，冻结 `['update::', 'nested-update::user_6|…|user_10']`）；该投影与嵌套遍消除结构性冲突（机制落地后签名必不等——嵌套遍消失是目标本身），投影缺陷非行为回归，故修正为**行键集投影**（mount+flip 全程观测的 tbody 行键集合，before = user_1..user_10，同 HEAD 实测冻结），集合相等绿基在新投影下复验绿。② 页面级 before 沿用 R.2 正式数字（4.0 commits/点击 + p95 120.5ms，min-of-3 合同窗），本 worktree HEAD 与 R.2 测量 HEAD 同为 b5a160067、工具链未变，不重录。
- [x] Decision: **红线 5 前置登记**——`use-table-row-scope-cache.ts:13` `'use no memo'` 在册（FW-8 台账 5 处之一）。本 Phase 只登记约束：Phase 2/3 任何方案若需移除该指令（如单遍化使文件不再持有 module 级可变缓存），必须先过本 Phase 判别网（红转绿 + 子集断言收紧）再登记台账削减（`scripts/check-react-compiler-bail-ledger.mjs` 台账行删除，只减不增）；不移除则台账零触碰。该裁决在 Phase 2 机制裁决中定案。
  - **执行记录（2026-12-29）**：约束已登记（本项）；台账文件 `scripts/baselines/react-compiler-bail-ledger.json` 本次执行未触碰。注意台账键含行号（`<relpath>:<line>`）：若 Phase 3 改动 `use-table-row-scope-cache.ts` 文件头注释导致指令行漂移，将构成 ledger drift 失败——Phase 3 落字保持指令在 :13（文件头注释行数不变）或先行完成台账削减流程。

Exit Criteria:

- [x] 单遍判别测试在位且为红（红证据可独立复核）；集合相等绿基断言在位且为绿。
- [x] 红线 3 双面判别方案在本文件落字（消费 R.2 方案 + 本 plan 收紧点），无 chat-only 决策。
- [x] 红线 5 约束登记落 plan 正文；`docs/logs/` 一条判别网登记日志（若本 Phase 无决策性变化则「No log entry required」需明示理由：判别测试属 R.2 已落字方案的直接消费品）。

## Phase 2 — 单遍化形态学判别与机制裁决（测量 + 裁决，不改行为）

Targets: 本文件落字（裁决落本节）；只读复用 R.2 fiber 归因探针工艺 / FW-9 diag:commit / FW-13 取数面
Skill: none

- [x] Decision: **形态学候选逐项判别**（每项给入选/落选 rationale + 残余风险，候选不预设结论）：① **render-time scope 建立**——scope create/evict 从 layout-effect 提前到 render 期（如以 `processedData` 为键的 render 期建立，使 commit B 首渲即见新 scope 集，bump 不再触发嵌套遍）；判别点：render 期副作用与 React 19 语义纪律（StrictMode 双调幂等性、可重入渲染安全性、错误边界重试路径）、与 `__createItemScope__`（flux-runtime item-scope 核心）的耦合面是否外溢 flux-react/flux-runtime；② **合并 bump 与订阅首遍**——保持 layout-effect 建立但将结构变更通知与数据首渲合并（如 bump 通知合帧/合 commit，使 uSES 只触发一次最终态渲染）；判别点：合帧是否只是把 C/D 移出 Profiler 窗口而非消除（诚实性红线；该判别同时约束页面级 commitsDelta 口径——若第二遍只是被推迟到 bench 交互/settle 测量窗之外交付，页面级 commitsDelta 的下降同样属假改善，须以 commit 完整交付为消除判据）、`table-renderer.tsx:421` 消费端 snapshot 依赖面；③ **行级订阅粒度**——table 级版本订阅（当前形态）改为行级/消费端订阅，使结构变更不唤醒全表容器；判别点：是否粗化任何子树的重渲集合（红线 3 反向）、flux-react `useScopeSelector`/uSES 公共面是否被触及（Protected Area 走向判定）；④ 维持现状 + 仅 D 遍消除（若 C/D 中仅一遍可证冗余，另一遍有结构性必要）。每项落字后裁决选定机制（可为组合或「无安全实现」诚实分支）。
  - **裁决（2026-12-29）**：**入选 ① render-time scope 建立**（带延期释放缓解，见下）；②③④落选。
    - ① **入选**。rationale：commit B 自洽性——C/D 的结构性根因是 B 渲染旧 scope 集、新集只能在 post-render bump + uSES 嵌套遍交付；把 create/merge/evict 提前到 render 期后，B 首渲即持新 scope 集，嵌套遍结构性不存在（非移出测量窗）。缓解设计：eviction 的实际 release 延期到 commit 后 layout-effect flush（`pendingRelease` 表），render 被丢弃（concurrent discard / 错误边界重试）时 flush 不运行，且后续 render 命中同 key 时先复活（resurrect）再判新建——被提交树仍引用的 scope 不被 render 期误杀；StrictMode 双调幂等（第二遍全命中既有条目，merge 同 payload 幂等，`use-table-row-scope-cache.test.tsx` StrictMode 用例实测绿）；uSES/version/listener 全链随嵌套遍根因一并移除（订阅面不复存在）。残余风险（如实登记）：a. render 期 create 写内核（`__createItemScope__` 注册）在 render 被丢弃时留下未用 scope，直到 eviction/unmount 回收（有界：map 按 cacheKey 驱逐）；b. merge 发生在 render 期意味着被丢弃 render 会让已提交旧行 scope 携带新页 payload，若中断后旧树再渲染可能短暂显示未来数据（HEAD 的 layout-effect 时序无此窗口；jsdom 同步渲染路径不可复现，真浏览器 transition 打断窗口极窄——登记为已知残余，不以凑数掩盖）。
    - ② **落选**。rationale：嵌套遍的存在前提是「B 已用旧 scope 渲染、新集只能再渲一遍交付」；layout-effect 建立时序不变则 B 永远旧集，合帧只能把交付遍推迟/搬移（若搬出 Profiler/测量窗即假改善，命中本候选自设的诚实性判别红线；若留在窗内则 commits 数不降）。数学上不消除第二遍，落选。
    - ③ **落选**。rationale：新页行 scope 在 B 渲染时尚不存在（行级订阅者先于 scope 建立被渲染），消费端订阅无法交付未建立条目，结构问题不解决；且需触及 flux-react `useScopeSelector`/uSES 公共面（Protected Area 邻接，收益为零不冒此险）；存在把全表唤醒改为逐行唤醒的粗化风险（红线 3 反向）。
    - ④ **落选**。rationale：Phase 1/2 判别实证 C 与 D 同源（jsdom 可见形态为单一 `nested-update` 遍承载内容落地；浏览器 C/D 为同链两次通知），无「仅 D 冗余、C 结构必要」的形态；仅消 D 留 C 则 B 内容仍错一遍，不成立。
- [x] Proof: 判别取证——对入选候选以最小 jsdom 实验（临时探针测试，落 `_tmp/r3-measure/`，不入 `src`）验证结构方向：入选机制的判别测试断言可在实验桩上转绿（证明红→绿路径存在），再进 Phase 3；若全部候选判别失败，登记诚实分支走向（Phase 3 无优化落字，按 §递归循环修订后继），不为凑数盲改（红线 3 约束优先于完成度）。
  - **执行记录（2026-12-29）**：实验 = 入选机制最小实现直接落在改造面 + Phase 1 判别测试套运行（同构临时探针形态，产物/日志 `_tmp/r3-measure/phase2-experiment-redgreen-path.log` + `phase2-full-package.log`）。结果：① 单遍判别 `nested===0` 红→绿（HEAD 1 nested → 机制后 0，残余 update 遍即 pager+body 必要 2-commit 形态）；② 集合桩判别暴露首版签名投影缺陷（phase×行文本投影在嵌套遍消除后必不等）→ 桩投影修正为行键集（披露已落测试头注释 + plan Phase 1 记录修订）；③ 首版 flush effect 缺 epoch 依赖暴露延期释放不落地（eviction/差分测试红）→ 补依赖后 eviction 时序与 legacy 差分参考逐项吻合；④ flux-renderers-data 全量 205 文件 / 1228 tests 绿。红→绿路径存在性成立，进 Phase 3。
- [x] Decision: **红线 5 定案**——依入选机制裁决 `use-table-row-scope-cache.ts:13` 台账走向：保持（机制不改 module 级可变缓存持有形态）或移除（单遍化后文件不再持有 compiler 不可建模面，判别网已过 + 台账削减登记）。React 19 基线纪律核对：入选机制不加 compiler-hostile 模式（不新增 `'use no memo'`、不手写破坏编译器假设的 memo 链）。
  - **定案（2026-12-29）**：**保持**。单遍化移除的是 version/uSES 订阅链，文件仍持有 module 级可变缓存（`tableRowScopeCaches` map + render 期 population + 延期释放队列）——compiler 不可建模面未消失，指令保留；台账零触碰（`node scripts/check-react-compiler-bail-ledger.mjs` 实测 clean，5 处在册零增减；指令保持 ：13 防行号 drift）。React 19 纪律核对：未新增任何 `'use no memo'`、未手写 memo 链、未加 useCallback/useMemo 以外的新 compiler-hostile 模式（snapshot useMemo 为既有 perf P3 结构保留）。
- [x] Decision: **Protected Area 走向判定**——入选机制是否触及 `packages/flux-react/src/`（`useScopeSelector`/uSES 公共面）或 `packages/flux-runtime/src/`（`__createItemScope__` 语义）：不触及则本 plan 落字面限 flux-renderers-data；触及则本 plan 即该面的 plan-first 证据，在 Phase 3 落字并在 owner doc（renderer-runtime）登记契约变化。
  - **判定（2026-12-29）**：**不触及**。改动面限 `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`；flux-react `useScopeSelector`/uSES 公共面零触碰（uSES 消费点在本文件内被整体移除，非公共面修改）；flux-runtime `__createItemScope__` 语义零触碰（仅调用形态从 layout-effect 时序改为 render 时序，contract 不变）。本 plan 落字面限 flux-renderers-data，无 owner doc 契约变化（Phase 3 Exit 的 renderer-runtime 更新按「契约有新描述才更新」条款核为不需要——行 scope 生命周期对外契约未变，仅采集时序内部语义，已在 plan/日志落字）。

Exit Criteria:

- [x] 形态学候选逐项 rationale（含落选理由 + 残余风险）落 plan 正文，无 chat-only 决策。
- [x] 入选机制有判别红→绿路径实验证据（或全落选的诚实分支登记）。
- [x] 红线 5 / Protected Area 走向判定落字；`docs/logs/` 记一条机制裁决结论。

## Phase 3 — 单遍化落地 + after 复测（先红后绿）

Targets: `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`（主改造面）、`packages/flux-renderers-data/src/table-renderer.tsx`（消费面若需）、`packages/flux-react/src/`（仅当 Phase 2 裁决触及，Protected Area）、`packages/flux-renderers-data/src/__tests__/`（判别测试收紧 + parity 守卫）、`scripts/check-react-compiler-bail-ledger.mjs` 台账（仅当选定移除）
Skill: none

- [x] Fix: 按 Phase 2 选定机制落地单遍化改造——先红后绿：Phase 1 单遍判别测试从红转绿（翻页 settle 无嵌套更新遍）；翻页 settle parity 守卫逐项维持绿（页码/行集 `user_*` 逐项/选中态/公式插值）；红线 3 收紧断言落字：render 计数桩 after ⊆ before（改造前「集合相等」绿基为参照，多余 render 键即 fail）；wildcard/broadAccess 回退零触碰（红线 4）。若 Phase 2 裁决为「无安全实现」诚实分支，本项保持未勾选并如实登记（Phase 1 红证据维持为红，不虚跑 after）。
  - **执行记录（2026-12-29）**：机制落地于 `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`（唯一改造面）：scope create/merge/evict 移至 render 期（单遍）、eviction 实际释放延期至 commit 后 layout-effect flush（`pendingRelease` + 同 key 复活）、uSES/version/listener 链整体移除；Phase 1 判别测试红→绿（nested-update 遍 1→0，`table-row-scope-single-pass.test.tsx`）；集合桩收紧为 after ⊆ before 且绿；parity 守卫（`table-pagination-commit-count.test.tsx`）绿；包全量 205 文件 / 1228 tests 绿（`_tmp/r3-measure/phase2-full-package.log`）。wildcard/broadAccess 零触碰（diff 不含相关文件）。
  - **执行期门禁暴露两处修正如实登记**：① React Compiler lint（`react-hooks/refs` + `react-compiler/react-compiler`）禁止 render 期 ref 访问与 useState 返回值属性写入——per-instance 可变簿记（processedCacheKey/duplicateRowKeys/structureEpoch）迁入 module 级 `cacheState.meta` 闭包访问器（方法调用通道；`'use no memo'` 保持 :13，台账零增减）；② playground 压力守卫（`performance-table-page.test.tsx`「no console errors」）逮住 render 期 `mergeChangedRoots` 唤醒订阅者触发 setState-in-render——**merge 语义回退 HEAD 时序（commit 后 layout effect 交付），仅 create/evict 保持 render 期**：翻页行集不相交，新 scope 携带 payload 于 render 期建立，翻页单遍路径不受影响；修正后该守卫 10/10 绿。此修正同时是诚实性自证：R.3 不为达标把订阅唤醒伪装进 render 期。
- [x] Decision: 红线 5 执行面——按 Phase 2 定案执行：台账零触碰，或移除 `'use no memo'` + `check:react-compiler-bail-ledger` 台账削减登记（附判别网通过证据指针）；`pnpm check` 的 bail ledger 门零新增红。
  - **执行记录（2026-12-29）**：台账零触碰（Phase 2 定案保持）；指令保持 :13；`node scripts/check-react-compiler-bail-ledger.mjs` 实测 clean（5 在册零增减）。
- [x] Proof: after 复测——`m5-bench-batch.mjs --runs 3`（端口参数化，`_tmp/r3-after` 落盘）：**commits/点击 min-of-3 ≤ 2**（合同 metric 6）+ p95 per-node commit 分列披露（对照 before 120.5ms，不宣称 ≤9ms）；commit 数与毫秒数分列报告（P8），数量达标毫秒不达标（或反之）如实分列，不合并宣称。若 commit 数未达标（仍 >2），按诚实性分支走 Phase 4 终裁修订，不虚报。
  - **执行记录（2026-12-29，未达标——诚实分列）**：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port 4273 --out-prefix _tmp/r3-measure/r3-after --label r3-after`，三 run 均 contract window（load 22.06/24.75/19.26）。**commits/点击 = 3.0 ×3（15/5 commits，min-of-3 = 3.0；阈值 ≤2：未达标，before 4.0）**；**p95 per-node commit 分列 = 134.9 / 129.2 / 120.1ms（min-of-3 = 120.1ms；before 120.5ms——commit B 必要行渲染独占，与预期一致未变，不宣称 ≤9ms）**。数量与毫秒分列不合并：数量改善 4.0→3.0 未达 ≤2；毫秒分列持平。产物 `_tmp/r3-measure/r3-after-run{1,2,3}.json` + `r3-after-summary.json` + `r3-after-batch.log`。
  - **顺带缺陷修正（bench 工具链，verdict 行诚实性）**：`m5-bench-batch.mjs` bracket 映射丢 `steps` 字段 → `deriveCommitsPerClick`/`deriveCommitsPerKeystroke` 恒得 0 → min-of-3 verdict 行恒印 `min=0/PASS`（R.2 before 日志同病，R.2 修复未覆盖 steps）。已补 `steps: b.steps`；本次 after 数字以 run JSON 直读为准（run JSON 内 `commitsPerClick: 3` 正确，console verdict 行受此缺陷影响失真）。coordinator 回归复跑将得到诚实 verdict 行。
- [x] Proof: 全量门禁——`pnpm verify` exit=0（typecheck/build/lint/test/check 零新增红；`pnpm check` 对照既有 red list）；flux-renderers-data 与（若触及）flux-react 测试套件零回归。
  - **执行记录（2026-12-29）**：`pnpm verify` **exit=0**（log `_tmp/r3-measure/r3-verify.log`）。执行期一次 verify 失败如实登记：`scripts/__tests__/nop-debugger-zero-cost-bench.test.ts`「store write with no observers」计时微基准在宿主 load 42–63 下失败——该测试与本次 diff 零 import 关联（flux-runtime scope store 微基准），静窗复跑 4/4 绿（`_tmp/r3-measure/` gated job log），判负载抖动非回归；同轮 playground 压力守卫失败的真回归（setState-in-render）已修（见 Fix 项执行记录②）。flux-react 套件零回归（未触及）。

Exit Criteria:

- [x] commits/点击 min-of-3 ≤2（合同窗）三 run 数字落 Phase 3 正文；不达标走诚实修订分支（不宣称达标）。
  - **执行记录（2026-12-29）**：三 run 数字 3.0/3.0/3.0 已落正文；**未达 ≤2**，诚实修订分支已走（Phase 4 终裁：归因 kernel broadcast 链，登记后继方向，不虚报达标）。
- [x] 行为守卫（翻页 parity、re-render 子集断言、既有 table/runtime 测试零回归）全绿；bail ledger 与 HEAD 一致或只减。
  - **执行记录（2026-12-29）**：parity 守卫 + 单遍判别 + 集合子集 + hook 单元 + 差分参考 + playground 压力全绿；全仓 test 门（verify 内）绿；bail ledger clean（5 在册零增减）。
- [x] `pnpm verify` exit=0；owner doc（renderer-runtime 若契约有新描述）更新；`docs/logs/` 更新（after 数字 + 结论）。
  - **执行记录（2026-12-29）**：verify exit=0；renderer-runtime 契约无新描述（Phase 2 判定：行 scope 对外契约不变，仅采集时序内部语义，落 plan/日志）；`docs/logs/2026/12-29.md` 已更新。

## Phase 4 — 收口：回归固化 + 诚实性终裁

Targets: `packages/flux-renderers-data/src/__tests__/`（回归固化面），本文件
Skill: none

- [x] Proof: 固化回归——单元级单遍判别测试 + parity 守卫常驻 `pnpm test`；页面级数字依赖真 Chrome + dev server + 合同负载窗，回归形态 = bench 工具链命令 + 合同阈值（FW-7/R.2 Phase 4 先例）：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix <_tmp>/r3-regression --label r3-regression`（commitsPerClick ≤2 verdict 行判读），命令落本节。
  - **执行记录（2026-12-29）**：常驻面 = `packages/flux-renderers-data/src/__tests__/table-row-scope-single-pass.test.tsx`（单遍判别 nested=0 + 行键集 after ⊆ before）+ R.2 `table-pagination-commit-count.test.tsx`（parity）。页面级回归命令：`node scripts/bench/m5-bench-batch.mjs --runs 3 --port <port> --out-prefix <_tmp>/r3-regression --label r3-regression`（verdict 行 `R.2 pagination-next commits/click: min-of-3 = N (threshold <=2: ...)` 判读；本次执行顺带修复 verdict 行恒 0/PASS 缺陷后，该行为诚实判读）。
- [x] Decision: **诚实性终裁**——对照 after 复测：若 commits/点击 ≤2 达标且剩余 2 commits（A pager + B 行渲染）均为必要最终态渲染，如实记录「R.3 消除面」与残余瓶颈归属（B → R.4 虚拟化）；若未达标，按路线图 §递归循环规则如实修订目标并登记后继方向，不得虚报。清理 `_tmp/r3-measure/` 中无留存价值产物（红证据/判别 json 留档至 closure audit 完成）。
  - **终裁（2026-12-29，未达 ≤2——目标如实修订）**：
    - **实测**（两批 min-of-3，均合同窗）：首批（load 22.06/24.75/19.26）commits/点击 **3.0 ×3**、p95 分列 134.9/129.2/120.1ms；终批（最终代码 + verdict 缺陷修复后，load 20.08/20.63/24.84）commits/点击 **3.0 ×3**、p95 分列 149.2/157.8/146.9ms（终批宿主负载略高）。**commits/点击 4.0（before）→ 3.0（after），阈值 ≤2 未达标**；p95 min-of-3 120.1ms（首批）对照 before 120.5ms 持平——B 必要行渲染独占（P8 分列：数量改善 25%、毫秒持平，不合并宣称；不宣称 ≤9ms，归 R.4）。
    - **R.3 消除面（已证）**：row-scope 采集双遍链结构性移除——单元级 jsdom nested-update 遍 1→0；浏览器 fiber 归因对照（`_tmp/r3-measure/r3-fiber-head-attribution.log` vs `r3-fiber-attribution.log`）：HEAD = pager A(725 fibers) + B(11.3k) + 3×7.8k 小 commit，R.3 后 = B(11.3k) + 3×7.8k 小 commit——pager 提交并入 B、scope 链遍消失，合同窗净 −1 commit/点击。
    - **残余 3×7.8k 小 commit 归因（与 HEAD 完全同形，非 R.3 引入）**：① flush 禁用实验（`r3-experiment-noflush.log`）——禁用延期释放 flush 后 commits 完全不变，排除 scope 释放链；② 三小 commit 的 performed fiber 集逐个相同（7.8k 全子树重复交付）。归因 **kernel write broadcast 订阅链**（pagination 的 `renderScope.update` kernel 写 → root broadcast 多遍重复交付，R.2 已登记的「root broadcast 订阅粒度」后继方向）——属红线 4 Protected Area（kernel 订阅语义/wildcard/broadAccess 零触碰），**R.3 范围内不可达 ≤2**。
    - **后继登记（按路线图 §递归循环）**：commits/点击 3.0→2.0 的剩余削减 = root broadcast 订阅粒度改造（kernel/flux-react 订阅公共面，Protected Area，需新 plan-first 立项）；B 必要行渲染 → R.4 行虚拟化（已立项）。R.3 主目标「4→≤2」未达成，达成「4→3 + 结构根因（双遍采集链）消除」，不虚报。
- [x] Add: roadmap R.3 行勾选由 coordinator 负责（本 plan 不写 roadmap、不 git commit——执行纪律）。——已由 coordinator 完成（roadmap R.3 行 `done` tick 在位）。

Exit Criteria:

- [x] 回归形态固化且可复跑（命令/测试名落本节）。
- [x] 诚实性终裁落 plan 正文 + `docs/logs/`；`node tools/plan-status.mjs --check` clean。
- [x] Verification 区有 `pass verify <runId> exit=0 payload=<hash>` 行（由执行 session 追加）。

## Verification

- pass verify r3-exec-20261229 exit=0 payload=725b5e371c6ce9f10884304b38097199f9e172b23b2e954ef1bf38d3b8c4f776
- payload 725b5e371c6ce9f10884304b38097199f9e172b23b2e954ef1bf38d3b8c4f776 base=b5a160067a134c39610784ca8667ff6ae34408cb paths=["docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-29.md","docs/plans/2026-12-29-r3-row-scope-single-pass-plan.md","packages/flux-renderers-data/src/__tests__/table-row-scope-single-pass.test.tsx","packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts","scripts/bench/m5-bench-batch.mjs"]
- payload 留 coordinator snapshot 补（同 R.2 先例）；verify log 存 `_tmp/r3-measure/r3-verify.log`。

## Execution

- Executor: r3-executor
- 执行摘要（2026-12-29）：Phase 1 判别网先红（`_tmp/r3-measure/phase1-red-single-pass.log`）→ Phase 2 形态学判别入选 ① render-time 建立（延期释放 + 复活缓解；②③④落选 rationale 落 Phase 2）→ Phase 3 落地（单遍采集 + merge 保留 HEAD 时序；判别红→绿；两处 lint/门禁暴露修正如实登记）→ after 3.0 commits/点击（≤2 未达，诚实终裁归因 kernel broadcast 链并登记后继）。Phase 3/4 明细见各节执行记录。

## Draft Review Record

- dispatch review #review-2026-12-29-r3-row-scope-single-pass-plan-1-715809d7 to r3-reviewer
- 2026-12-29：iteration 1，共识 pass #review-2026-12-29-r3-row-scope-single-pass-plan-1-715809d7
  - 独立 draft review（冷启动，与起草者无关）。逐项核验：① 冷启动完备——baseline 数字/合同窗/命令（bench batch + fiber 探针工艺同构重写）/端口/`_tmp/r3-measure` 落盘纪律自足；审查修正：C/D 归因引用的 `_tmp/r2-measure/`（gitignored）补「历史参照非硬前置」注记，与 R.2 审查对 `_tmp/r1` 的同款口径对齐，根因结论已落 plan 正文故不构成硬前置；② 红线 3——Phase 1 先行落字：单遍结构判别测试（jsdom 现状 update + nested-update 两遍，嵌套遍数为 0 断言先红，jsdom 局限沿用 R.2 披露口径）+ 「集合相等」绿基 → after ⊆ before 收紧，双面判别可判别且先于一切改造；③ 红线 5——Phase 1 登记约束 / Phase 2 定案 / Phase 3 执行 + `check:react-compiler-bail-ledger` 只减不增，三段闭环在位（`scripts/check-react-compiler-bail-ledger.mjs` 在位，`use-table-row-scope-cache.ts:13` 在册已核实）；④ Phase 2 四候选逐项判别含「合帧只是移出 Profiler 窗口」诚实性判别与 React 19 纪律（StrictMode 幂等/不加 compiler-hostile 模式/不新增 bail）；Protected Area 走向判定在位（触及 flux-react/flux-runtime 则本 plan 即 plan-first 证据 + owner doc 登记）；审查修正：候选②合帧诚实性判别显式延伸到页面级 commitsDelta 口径（测量窗外交付不算消除，防假改善双口径覆盖）；⑤ Phase 3 after 复测（commits ≤2 与 p95 分列不合并）+ parity 守卫可判别；4→2 不可达诚实分支在 Phase 3 Fix 项与 Phase 4 终裁双重落位；⑥ 锚点逐条真实性抽查全部通过（`use-table-row-scope-cache.ts:13/109-112/156-159/193-278`、`table-renderer.tsx:421`、`table-data-row-render.tsx:26`、`use-table-pagination.ts:81/149`、metric 6 已在 §M5-prereq、`table-pagination-commit-count.test.tsx` jsdom 披露注释在位）；审查修正两处行号漂移：`useScopeSelector` hooks.ts 107→110、`useSyncExternalStoreWithSelector` re-export 在 `index.tsx:158` 非 hooks.ts。4 Phase、单一结果面、item 类型齐备、无 Anti-Slacking 禁词、`verify: [verify]` 绑定根命令、R.2 双 Successor 指针与 roadmap R.3 行注记吻合。无 blocking finding，激活。

## Closure

- dispatch audit #audit-2026-12-29-r3-row-scope-single-pass-plan-1-3a1f9c04 to r3-auditor
- accepted #audit-2026-12-29-r3-row-scope-single-pass-plan-1-3a1f9c04: 独立 closure audit（冷启动）通过——三件套核验：① 红证据真实且可复红（回退 use-table-row-scope-cache.ts 至 HEAD 实测 nestedPasses got 1 红；恢复暂存形态后 diff hash 逐字节一致 f0cf49c2）；判别测试转绿 + parity 守卫 4/4 绿；包全量独立复跑 205 files / 1228 tests 绿；plan-status --check PASS、bail ledger clean（5 在册零增减，'use no memo' 保持 :13）、wildcard 零触碰（diff 5 文件不含相关面）。② 主改造与 Phase 2/3 裁决一致：create/evict render 期单遍 + 延期释放 flush + 同 key 复活，uSES/version/listener 链移除；merge 回退 HEAD post-commit 时序——订阅唤醒未伪装进 render 期（playground 压力守卫自证）；Compiler lint 修复走 cacheState.meta 闭包访问器真实、render 期不再触 ref；m5-bench-batch steps 修复与 R.2 commitsDelta 修复正交且正确（deriveCommitsPerClick 需 steps>0 才非 0）。③ 红线 3 投影修正（签名→行键集）诚实落 plan Phase 1/2 与测试头注释，after ⊆ before 收紧在位；红线 4/5 与 React 19 纪律核过；P8 分列（4.0→3.0 未达 ≤2 不虚报，p95 min 120.1 持平、终批 146.9/149.2/157.8 宿主负载披露）与 fiber 归因证据吻合（HEAD 5 commits/flip = A725+B11282+3×7824 → R.3 4 = B11285+3×7825，净 −1；flush 禁用对照 commits 不变），kernel broadcast 归因登记为后继方向而非达标宣称，诚实。④ 非阻塞 finding 两条登记 coordinator：(a) Deferred But Adjudicated 节为空——后继（root broadcast 订阅粒度改造需新 plan-first + R.4 已立项）已落 Phase 4 终裁/日志/roadmap，建议交付 commit 前由 executor 补入 Deferred 节对齐 R.2 先例；(b) 终批 verdict 行 console log 未存档（仅 final summary json，per-run commitsPerClick=3 可直读，plan 已披露以 run JSON 为准）+ Phase 3 两处重复 checkbox（红线 5 Decision、行为守卫 [ ]/[x] 双行）为文档卫生噪声。均不影响行为与验证面。payload=725b5e371c6ce9f10884304b38097199f9e172b23b2e954ef1bf38d3b8c4f776 ownership=whole-files.

## Deferred But Adjudicated

### pagination commits/点击 3→2（root broadcast 订阅粒度）

- Classification: `optimization candidate`
- Why Not Blocking Closure: R.3 fiber 归因 + flush 禁用对照证明残余 3 小 commit 与 scope 释放无关且与 HEAD 同形，归 kernel write broadcast 订阅粒度——红线 4 Protected Area（订阅语义面），需新 plan-first 立项，超出本 plan 单一结果面。
- Successor Required: `yes`（新 plan-first 后继：kernel/root broadcast 订阅粒度改造；另 R.4 行虚拟化已立项，B 段必要渲染归其射程）
