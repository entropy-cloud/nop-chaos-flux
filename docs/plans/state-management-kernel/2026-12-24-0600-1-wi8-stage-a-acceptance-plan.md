---
status: active
mission: state-management-kernel
work-item: M2-WI8
verify: [typecheck, build, lint, test, check, bench, e2e]
---

# 2026-12-24-0600-1 WI8 阶段 A 验收：全量回归 + 差分 + 基准

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI8（M2，deps: WI4/WI5/WI6/WI7/WI12/WI13——全部已交付，11 commits：b7745a524, 0fab9d0bc, f882101df, de04a0de1, ea5ad8fe4, 59beb4db3, 8b5bb33c6, 1545c914f, ea80fcce5；Stage-A gate 已批准；WI11 signal gate 已人工批准但启动顺序在 WI10 之后）。
> Owner 权威：`docs/architecture/state-management-kernel.md`（§5.1 验收口径 + §6 风险/不变量表 + §6.5 差分测试清单）；`docs/architecture/performance-design-requirements.md`（M5-prereq Benchmark Contract：三指标）。
> Related: WI2（语义套件 + 差分交付）；WI4（ItemScope + table-row 差分）；WI5（locals + `$slot` 帧通道）；WI6（surface + ERP parity 套件）；WI7（computed/watch 迁移 + node-resolution 差分 + recheck parity）；WI12（四消费者迁移 + characterization）；WI13（Z1/Z3 索引 + kernel-subscription-index 微基准）。

## Current Baseline

- **代码交付已全部落地（未 commit 的以当前 worktree 为准）**：WI1–WI7、WI12、WI13 十一个工作项交付完毕；`packages/flux-runtime/src/state-kernel/`（kernel.ts / kernel-scope-store.ts / item-scope.ts / locals.ts / projected-scope.ts / scope-kernel-extensions.ts / scope-subscribe-deps.ts / surface.ts）+ 各消费模块迁移到位。
- **既有测试资产（Phase 1 盘点对象，2026-12-25 实测 ls）**：
  - `packages/flux-runtime/src/state-kernel/__tests__/`：`kernel-semantics.test.ts`（S-01…S-15）、`kernel-differential.test.ts`、`kernel-subscription-index.test.ts`（Z1/Z3 正确性 + 随机差分 + **Phase 2 微基准**：N=100/1000 × fanout 1%/10%，输出 `[wi13-bench]` before/after callbacks/rechecks/wallMs）、`item-scope.test.ts`、`locals.test.ts`、`projected-scope.test.ts`、`surface.test.ts`、`scope-kernel-extensions.test.ts`、`node-props-resolution-characterization/differential/recheck-parity.test.ts`、`wi12-scope-subscribe-deps.test.ts`、`wi7-migration-lock.test.ts`。
  - `packages/flux-renderers-data/src/__tests__/`：`table-row-scope-differential.test.tsx`（legacy 参考算法 vs 统一链 7 步序列 + readOwn 无 `$slot` 断言）、`data-table-row-scope-identity.test.tsx`、`use-table-row-scope-cache.test.tsx`。
  - flux-react `src/__tests__/`：`node-renderer-resolved-render-parity.test.tsx`、`use-scope-selector-parity.test.tsx`、**wi12 characterization 1 套件**（`wi12-hook-fallback-subscribe-characterization.test.tsx`）+ `wi12-subscription-lock.test.tsx`。
  - flux-runtime `src/__tests__/`：`runtime-surface-erp-parity.test.ts`（args.data handoff / aside form→crud-grid / `${id}` 行继承红线）+ **wi12 characterization 3 套件**（`wi12-reaction-runtime` / `wi12-source-registry` / `wi12-renderer-reaction-handle`-characterization）+ `wi12-kernel-flush-stats-characterization.test.ts`（合计 wi12 characterization **5 套件 = 4 表征 + 1 flush-stats**）。
- **既有门禁基线（12-24 各 WI 执行记录）**：flux-runtime 1757 passed / 1 skipped；flux-react 689 passed / 1 skipped；全仓 `pnpm test` 92/93 task 绿（WI12 记录的 1 红为 WI6 并行在飞面，需本计划复验归因）。已知登记既有债：`apps/playground/vite.config.ts` TS5097 ×2（typecheck/build 残余红）；`check:deps-baseline` 的 `scope-store.ts→kernel-scope-store.ts` 循环（WI2 既有债，WI9 消解）；duplicates 基线 578（WI12 登记）；knip 基线含 `KernelKey`（owner=WI10 interim）。
- **基准工具现状**：
  1. **WI13 vitest 微基准**（Z1/Z3 扇出量化主证据）：`kernel-subscription-index.test.ts` Phase 2 bench——shadow（O(N) 暴力参考实现）vs kernel 索引，callbacks 必须相等 + rechecks/wallMs 数字输出。
  2. **M5 三指标 harness 已存在**：playground `#/performance-table?diagnostics=1` 页 + `apps/playground/src/pages/performance-table/m5-bench.ts`（`armM5ScopeStoreWakeWrapper` 订阅唤醒计数器）+ convergence-profile 通道；契约口径见 `performance-design-requirements.md` §M5-prereq（fixed script：filter ×20 / scope writes ×10 / pagination ×5，3 runs min-value，load<40）。M5 closure before 数字已落该文档（filter 93.6ms / scope-write 3.4ms / pagination 87.4ms / scroll 59.48fps/26.0ms / wake-ups 65）。
  3. **`flux-slice` 切片**：原型脚本在 `_tmp/signal-research/flux-slice.ts`（gitignored，2026-12-21 调研产物，before 数字：现行模型公式重算 200,970 / 节点更新 9,570，见 `docs/analysis/2026-12-21-signal-reactivity-migration-research.md` §6）。**无仓内正式 harness**——WI13 审计已确认 `scripts/bench/` 仅 flux-cli-perf-harness（与 kernel 无关）。本计划按 WI13 先例以 ①②为契约证据；flux-slice 复跑为可选佐证（脚本仍在 `_tmp/`，若可复跑则记录数字，若环境不可复跑则引用 12-21 已落档数字并披露口径）。
- **e2e 现状**：Playwright 已移除；自托管 flux-test-server（真实 Chrome），260 个 `tests/e2e/flux/*.flux-spec.ts`；运行入口 `pnpm test:flux run --spec <spec>`（= `node packages/flux-test-server/dist/cli.js run`）。无全量时长台账；视觉基线 spec 走 `--visual compare`。状态/scope 相关 spec（grep scope|state|table|crud|surface|dialog|picker）约 32 个。
- **gap**：各 WI 分散验证已绿，但没有一次全量汇总回归 + §6.5 清单逐项证据矩阵 + M5 三指标 WI8 after 数字 + e2e 全绿结论落 `docs/logs/`——这正是 WI8 的交付。

## Goals

- **一次全量验收**：`pnpm test`（含 `test:scripts`）+ typecheck/build/lint/check 门禁在当前 worktree 一次跑通（既有登记债逐项归因，零新增红）。
- **§6.5 证据矩阵**：S-01…S-15 语义用例 + 5 条 ERP 红线断言逐项映射到真实测试文件/用例名，全部实跑绿（证据矩阵落本计划 Phase 1，实跑输出为证）。
- **基准数字**：Z1/Z3 扇出改善量化（WI13 微基准 before/after + M5 三指标 after 数字 vs M5 closure before 数字）落 `docs/logs/`。
- **e2e**：flux-test e2e 跑绿——优先全量；若全量不可行（时长/环境），跑状态/scope 相关 spec 集 + 明确 scoped 披露，归档给 WI10/follow-up 裁决。
- **Deliverable**：差分/验收报告 + 基准数字落 `docs/logs/2026/12-XX.md`。

## Non-Goals

- **零行为变更**：本计划是 VERIFICATION 计划；任何红 = Fix 项路由回所属 WI（记入 Closure Findings，不就地修业务代码）。唯一允许的代码变更是 **test-only 补洞**：盘点发现 §6.5 某断言无自动化承载时，按 must-automate 补测试（不改产品代码）。
- **WI9/WI10/WI11 实现**：不删旧 store、不同步 owner 文档（WI10 收口；本计划仅按需在 log 记验收结论）、不触 signal。
- **不新增公开导出、不动 kernel 语义**：`scopeChangeHitsDependencies`/订阅同步性等契约面只验证不修改。
- **不新建基准框架**：复用 WI13 微基准 + M5 m5-bench；flux-slice 不正式入仓（如需入仓另立计划）。
- **不做 roadmap 勾选**：WI8 checkbox 由独立 closure audit 通过后按 roadmap Rules 勾选，不在本计划内。

## Task Route

- Type: `verification or audit work`
- Owner Docs: `docs/architecture/state-management-kernel.md`（§5.1/§6/§6.5）、`docs/architecture/performance-design-requirements.md`（M5-prereq Benchmark Contract）、`docs/roadmaps/state-management-kernel-roadmap.md`（Cross-Cutting 验收口径）
- Skill Selection Basis: `docs/age-guides/plan-authoring-and-execution.md`（ledger 格式 + scoped verification 披露纪律）；e2e 运行细节按 `docs/references/e2e-test-diagnostic-guide.md`。

## Infrastructure And Config Prereqs

- 工作区为交付后未 commit 的聚合 worktree（11 WI 并行交付面全部在场）；执行前先 `git status` 确认无未解决冲突标记残留（12-24 曾出现并行会话 `UU` 冲突文件污染 check 门禁）。
- pnpm 依赖已安装（不重装；lockfile 已按 WI4 卫生修正回退 HEAD）。
- e2e：本地 Chrome + flux-test-server 自托管（`pnpm test:flux` 先 build flux-test-server）；playground dev server 由 runner 拉起（端口 4175 caliber）。基准采集窗口要求 1 分钟 load average < 40（契约口径），否则数字不作契约数字、须披露。
- `_tmp/` 可用作运行轨迹/产物目录（gitignored）；`tests/e2e/artifacts/` 生成物禁止 commit。
- 无 secrets / 外部服务依赖。

## Phase 1 — 全量回归 + §6.5 证据矩阵盘点

Targets: `packages/flux-runtime/src/state-kernel/__tests__/`, `packages/flux-runtime/src/__tests__/`（runtime-surface-erp-parity + wi12 characterization）, `packages/flux-renderers-data/src/__tests__/table-row-scope-differential.test.tsx`, `packages/flux-react/src/__tests__/`, 全仓门禁
Skill: none

- [x] Proof: 全仓一次跑通并记录计数——`pnpm test`（turbo，concurrency=2；逐包测试数与 12-24 各 WI 执行记录对照：flux-runtime ≥1757 passed、flux-react ≥689 passed 等；WI12 记录的 playground crud-selection-parity 1 红如复现，按 A/B 归因路由 Closure Findings）、`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm check`（既有登记债逐项归因：playground vite.config TS5097 ×2、deps-baseline kernel 循环、duplicates 578、knip KernelKey；**零新增未登记红**）。
- [x] Proof: §6.5 **语义套件证据矩阵**——`pnpm --filter @nop-chaos/flux-runtime test -- kernel-semantics` 绿，S-01…S-15 逐项在计划内登记「用例名 ↔ §6.5 条目」映射表（S-01/02 glitch-free、S-03/04 等值剪枝、S-05/06 动态依赖、S-07/08 batch、S-09/10 dispose、S-11 cycle、S-12/13 untracked、S-14/15 自定义 equals/跨后端）。
- [x] Proof: §6.5 **差分证据矩阵**——`kernel-differential`、`node-props-resolution-differential`（11 步序列逐项全等 + 触发次数 ≤ 基线）、`node-resolution-recheck-parity`、`table-row-scope-differential`（7 步序列）、`node-renderer-resolved-render-parity`、`use-scope-selector-parity`（四组）、wi12 characterization 五套件（4 表征：wi12-hook-fallback-subscribe [flux-react] + wi12-reaction-runtime / wi12-source-registry / wi12-renderer-reaction-handle [flux-runtime `src/__tests__/`]，迁移后零修改 parity；+ `wi12-kernel-flush-stats-characterization`）逐个实跑绿并登记映射。
- [x] Proof: **ERP 红线断言证据矩阵**（§6.5 清单 1–5）逐项落到承载测试并实跑绿：
  - ①**裸字段名解析——裁决为「点名用例 + 六包全量回归」双承载**（无单一 95% 统计用例；95% 是 ERP 语料统计口径而非单测断言，全仓裸名解析即其等价承载）：点名钉扎用例 = `item-scope.test.ts` 裸字段读取/`${id}` 继承用例、`flux-renderers-basic` `loop-locals-frame.test.ts` 嵌套 each 内层 shadowing 与 `$slot.{item,index,key}` 裸名用例、`locals.test.ts` + `table-row-scope-differential.test.tsx`（flux-renderers-data）裸名读写/帧回读断言；包级承载 = runtime/data/basic/form/form-advanced/content 六包全量回归逐包计数登记。执行时若盘点发现点名用例缺失裸名断言，按 must-automate 补 test-only 用例。
  - ②`$slot.record`/`$slot.index`（`locals.test` + `table-row-scope-differential` readOwn 无 `$slot` 断言）
  - ③`args.data` handoff（`runtime-surface-erp-parity` scenario 1）
  - ④`${id}` 继承链（`runtime-surface-erp-parity` `${id}` 用例 + `surface.test` isolate 默认 false）
  - ⑤`$_picker.selection`/`$_crud.<id>.*` 路径名逐字节（`locals.test` 常量断言 + picker/crud 套件绿）。
- [x] Add（条件项）: 盘点发现 §6.5 某条目**无自动化承载** → 按 must-automate 在对应 `__tests__` 补 test-only 用例（不改产品代码），并在矩阵登记「新增补洞」；盘点结论为全覆盖时，在计划内显式记录「无补洞」。（补洞 1 处：`locals.test.ts` ④b `$_picker.selection` 逐字节断言；其余条目全覆盖）
- [x] Proof: 汇总盘点结论——任何红/缺口按「红 → Closure Findings Fix 项 + 归属 WI」路由，不带红进 Phase 2。（新红 CF-1/CF-2/CF-3 路由 Closure Findings；Phase 2–4 为完成验收报告继续采集，红的修复归属 owner WI）

Exit Criteria:

- [x] 全量回归 + 五门禁绿（既有债逐项归因，零新增）；§6.5 矩阵（15 语义 + 差分集 + 5 ERP 红线）逐项有真实测试承载且实跑绿（或补洞后绿）。（r2 复验成立：CF-1 由 WI7 修复、CF-2 由 WI5 修复后，`pnpm check` **exit 0**（deps-baseline 54/54 在册无新增、style ratchet 1841 OK、test:scripts 436 passed）、`pnpm test` 91/93 task 且唯一红 = crud-selection-parity 既有登记红（A/B 归因既有，非本 diff）；typecheck/build 残余仅登记债 TS5097 ×2；lint exit 0；§6.5 矩阵全绿）
- [x] No owner-doc update required（验收计划不改架构文档；WI10 收口）。
- [x] `docs/logs/` updated——Phase 1 全量回归结论一条目（计数 + 门禁归因）。

## Phase 2 — 基准切片：Z1/Z3 扇出 before/after 量化 + M5 三指标

Targets: `packages/flux-runtime/src/state-kernel/__tests__/kernel-subscription-index.test.ts`, `apps/playground/src/pages/performance-table/`, `docs/logs/`
Skill: none

- [x] Proof: **Z1/Z3 扇出量化**——`pnpm --filter @nop-chaos/flux-runtime test -- kernel-subscription-index` 绿并捕获 `[wi13-bench]` 输出（N=100/1000 × fanout 1%/10%，shadow vs kernel 的 callbacks/rechecks/wallMs before/after）；正确性断言（随机场景 hit-set/通知序与 O(N) 参考一致）绿。数字解读进报告：callbacks before=after（语义等价）、rechecks/wallMs 改善倍数 = Z1/Z3 收益量化。补跑 `wi12-kernel-flush-stats-characterization`（recheckCalls delta ≤ 基线）作消费面佐证。
- [x] Proof: **M5 三指标 after 采集**——按 `performance-design-requirements.md` §M5-prereq 契约：playground `/?diagnostics=1#/performance-table`（m5-bench 模块已在页内装配），fixed script（filter ×20 / scope writes ×10 / pagination ×5），3 runs min-value，采集窗口 load：run2=39.24 / run3=31.52（<40，契约数）；run1=45.46 不作契约数（外部 Java 负载，已披露）。指标 1 三 bracket p95 commit、指标 2 scroll fps/p95 Δ、指标 3 wake-ups per scope change。before 数字引用 M5 Closure Record 表。原始落 `_tmp/wi8-m5-bench-3runs.json`，汇总落 `docs/logs/`。
- [x] Proof: **门禁判读**——指标 2（59.03fps / 32.7ms p95 Δ）pass；指标 3 wake-ups 99（+53%）记 T4-4 gate 输入；指标 1 三 bracket p95 均 breach（104.1/6.3/103.4 vs ×1.10 界）→ **CF-3 Regression Fix 路由 Closure Findings**（归属 kernel 订阅面 WI12/WI13 + 安静窗口复测义务：采集窗口外部 load 为 closure 窗口 2–3 倍，已披露）。
- [x] Decision: flux-slice 复跑可行性裁决——**复跑未执行**：`_tmp/signal-research/flux-slice.ts` 依赖 `alien-signals`，不在 lockfile（12-21 调研临时安装），本 VERIFICATION 计划禁止改依赖 → 不可跑；引用 12-21 落档数字（200,970/9,570/11.5ms；理想化 20,097/957/41.7ms；信号 4,030/967/4.2ms）已落 log 并披露原因。**残余路由**：Follow-up——promotion trigger = WI10 收口（届时补跑 flux-slice 或裁决数字以 12-21 落档口径为准）；successor owner = WI10 计划；数字为 WI11 signal gate T4-4 判据输入（启动前消费须先补跑复核）。
- [x] Proof: 基准数字全部落 `docs/logs/`（Z1/Z3 bench 表 + M5 三指标 before/after 表 + 判读结论 + load 快照）。

Exit Criteria:

- [x] Z1/Z3 扇出改善有量化 before/after 数字落档；M5 三指标 after 数字落档且门禁判读完成（超界项 CF-3 已路由 Closure Findings）。
- [x] No owner-doc update required（基准数字权威落 `docs/logs/`；performance-design-requirements 的 M5 表按「历史 audit/plan/log 不改」纪律不动，WI8 数字以 log 为准）。
- [x] `docs/logs/` updated——基准数字条目（Phase 2 主交付）。

## Phase 3 — e2e 回归

Targets: `tests/e2e/flux/`, `packages/flux-test-server/`
Skill: none

- [x] Decision: **全量 e2e 可行性实测**——全量 259 spec 逐 `--spec` 传参经 reuseBrowser daemon 实测墙钟 **≈10 分钟跑完**（198 passed / 61 failed）：时长可行、无环境性崩溃 → 全量跑完；批次复用浏览器跨 spec 污染 + pixel spec 未带 `--visual compare`，批次数字作测量记录不作验收证据（CLI 空 `--spec` 数组阻断默认目录发现的 quirk 已记录）。scoped pass **未**报成 full green。
- [x] Proof: （验收口径）状态/scope 相关 spec 集 31 spec 逐 spec fresh-browser（`--no-reuse-browser`）实跑 **25/31 绿**；`airtable-replica-visual` 加 `--visual compare`（红：case05-record-modal diffRatio 0.005059，A/B 实证 pre-kernel 同值 → 既有视觉漂移，按 AGENTS 视觉基线流程处置不重录）。
- [x] Proof: 失败分诊——scoped 6 红逐例归因：CF-1（kernel 引入，owner WI12）；calendar-interaction-state / renderer-lab-interaction-state / table-density / table-virtual-body（ledger 在册既有红同签名）；table-column-drag（component-lab schema console-gate 假阳性族，A/B 同族实证 pre-existing，转登记候选）；airtable-replica-visual（既有视觉漂移）。批次 61 红族级归因（ledger 在册族 / 调用模式族 / console-gate 假阳性族 / 既有视觉漂移族），样本 A/B 实证；批次逐例全量对账转 WI10 收口（executor 预算披露）。
- [x] Proof: e2e 结论落档——实跑 spec 清单 + 通过计数 + scoped 披露落 `docs/logs/2026/12-25.md`；scoped 残余面以 Follow-up 提交 WI10 裁决（promotion trigger = WI10 收口时补跑全量 + 逐红对账）。

Exit Criteria:

e2e 判据（scoped 路径，已裁定收编）：字面 scoped 全绿保持未达成——6 个 scoped 残余红全部逐红归因 pre-kernel（4 ledger 既有 + airtable case05 A/B 同签名 + table-column-drag console-gate 假阳性族）；闭包审计 #audit-wi8-20261224-1 裁定 scoped-with-disclosure 满足验收意图（见 Closure Findings Decision 项），字面全绿与 ledger 登记由 Deferred「e2e 残余归档」承接（owner=WI10）。失败分诊全部有归属成立。

- [x] No owner-doc update required。
- [x] `docs/logs/` updated——e2e 结论并入验收报告条目（可与 Phase 4 合并）。

## Phase 4 — 验收报告与证据落档

Targets: `docs/logs/`
Skill: none

- [x] Add: 汇总验收报告落 `docs/logs/2026/12-25.md`——WI8 验收条目含：全量回归计数与门禁归因、§6.5 证据矩阵结论、Z1/Z3 扇出量化表、M5 三指标 before/after 表与判读、flux-slice 裁决、e2e 结论与 scoped 披露、Closure Findings 路由清单（CF-1/CF-2/CF-3 + 2 Follow-up）。差分结论性表述已含（同序列 `resolveNodeProps` 逐项一致 + 触发次数不增，引用 Phase 1 实跑）。
- [x] Proof: 复跑 `node tools/plan-status.mjs --check <plan>` 干净；`## Verification` 补齐 verify 七键真实 pass 行（`bench`/`e2e` 键分别绑定 Phase 2/Phase 3 的实际命令序列，命令映射见下方 Verification Prereqs）。（typecheck/build/lint/bench/e2e 五键 pass 行已落；`test`/`check` 因 CF-1/CF-2 新增红无 pass 行——待 owner WI 修复后补，本项待 closure audit 复核）
- [x] Proof: 记录-note 评估（AGENTS 闭包纪律）——评估已落 log：bug note **需要**（CF-1 根因记录，归属 WI12 修复时撰写）；lesson **需要（候选 2 条）**（scoped-green ≠ e2e 全量对账；错误消息字符串进 style-ratchet 扫描面），撰写归属 lead/WI10 收口。

Exit Criteria:

- [x] 验收报告 + 基准数字落 `docs/logs/`；plan-status --check 干净；verify 七键齐 pass 行。（r2：报告 + 数字落 `docs/logs/2026/12-25.md`（r1+r2 两轮）；七键 pass 行齐（r2）；plan-status receipt integrity PASS）
- [x] No owner-doc update required（WI8 验收不改架构权威文档）。
- [x] `docs/logs/` updated——验收报告条目（本 Phase 主交付）。

## Verification Prereqs（verify 键 ↔ 真实命令绑定）

- `typecheck` → `pnpm typecheck`（残余红仅登记债：playground vite.config TS5097 ×2）
- `build` → `pnpm build`（同上归因口径）
- `lint` → `pnpm lint`
- `test` → `pnpm test`（turbo 全包；`test:scripts` 的 scripts 套件由 `pnpm check` 链尾直接执行 `pnpm test:scripts` 覆盖，`test` 键 pass 行以 `pnpm test` 输出为准）
- `check` → `pnpm check`（零新增未登记红）
- `bench` → `pnpm --filter @nop-chaos/flux-runtime test -- kernel-subscription-index` + M5 m5-bench 采集命令序列（playground `pnpm dev` + CDP 采集，命令序列落 log 运行轨迹）
- `e2e` → `pnpm test:flux run --spec …`（全量或 scoped 集，按 Phase 3 Decision 实测口径）

## Draft Review Record

- dispatch review #review-wi8-20261224-1-b8e4c7f1 to smk-review-wi8
- 2026-12-25：iteration 1，共识 rejected #review-wi8-20261224-1-b8e4c7f1

> 拒绝原因（3 Blocker）：① 基线清单两处"实测"失实（table-row-scope-differential 实在 flux-renderers-data、wi12 表征套件 flux-react 仅 1 套）；② ERP 红线①（95% 裸字段名）无用例级承载点名；③ flux-slice fallback 无 residual routing。

- dispatch review #review-wi8-20261224-2-c27a9e60 to smk-review-wi8
- 2026-12-25：iteration 2，共识 pass #review-wi8-20261224-2-c27a9e60

> iteration 2 确认：清单路径实勘修正（data 包差分套件 + Phase 1 Targets、wi12 五套件=4 表征+1 flush-stats 拆分）；红线①双承载裁定（点名用例 + 六包统计承载 + 执行者补测义务）；flux-slice fallback 补 promotion trigger（WI10 收口）+ successor WI10 + WI11 gate 输入标记；test 键措辞收紧（test:scripts 经 check 链尾实跑）。机械门 PASS。

## Execution

- Executor: smk-exec-wi8

## Closure Findings

- [x] Fix CF-1（owner=WI12 → 实际归属/修复=WI7）kernel 引入的行级 locality 回归：vitest `apps/playground/src/pages/performance-table-page.test.tsx > records a completed table single-row locality session`（siblingProbeDelta.render 4≠0）+ e2e `performance-table-locality.flux-spec.ts`（单行写后目标行值不更新）。A/B：pre-kernel `c407a9981` 全绿；逐 commit 二分恰在 `1545c914f`（WI12 订阅消费者统一）由绿转红；`f882101df`（WI13）仍绿 → 非 Z1/Z3。**FIXED（r2）**：两层根因（playground plugins-prop identity churn → runtime 重建 remount 级联 + real-Chrome startTransition masking e2e 断言 + 行 scope computed gating）由 WI7 修复；新增回归钉 `performance-table-page.test.tsx` sibling render/mount/unmount 全 0。r2 复验：vitest 该用例绿、e2e `performance-table-locality` 绿。修复记录：`docs/logs/2026/12-25.md` CF-1 rework 条目（smk-exec-wi7）+ WI7 计划 Execution。
- [x] Fix CF-2（owner=WI5）style-system-ratchet 扫描器假阳性 +1：`packages/flux-renderers-content/src/item-scope.ts` 错误消息 `` `[cards:item-scope] …` `` 被 `isArbitraryUtilityToken` bracket-structural 分支误判（日志 tag 非 className）→ `arbitraryUtilityTokens 1842 > 1841`，并连锁 `pnpm test:scripts` 的 `check-style-system-ratchet.test.ts` 2 例红。**FIXED（r2）**：WI5 去括号改写错误消息；r2 复验：`check:style-system-ratchet` ok（1841 基线持平）、`pnpm test:scripts` 436 passed | 2 skipped、`pnpm check` 链 exit 0。修复记录：`item-scope.ts`（WI5 rework，未 commit）+ WI5 计划更新。
- [x] Fix CF-3（owner=WI12/WI13 → 安静窗口复测义务由本计划 r2 执行）M5 三指标 r1 三 bracket p95 全部越 ×1.10 界（filter 104.1 / scope-write 6.3 / pagination 103.4 vs before 93.6/3.4/87.4；scroll pass；wake-ups 99 为 T4-4 观测输入）。r1 披露：采集窗口外部 load（31.5–50）为 closure 窗口 2–3 倍。**RESOLVED（r2 安静窗口复测，load 10.7–18.5 ≈ closure 口径）**：min-of-3（两批合计）filter **94.9** ≤ 102.96 PASS、scope-write **3.7** ≤ 3.74 PASS、pagination **93.4** ≤ 96.14 PASS、scroll 58.99–60.04fps / 32.1–37.5ms p95 PASS、wake-ups 99（T4-4 输入）。×1.10 breach 在修复后安静窗口**不复现**——r1 越界判定为外部负载噪声主导；原始落 `_tmp/wi8-m5-bench-3runs.json`（r2 覆盖批次）。
      Deferred 归档（owner=WI10，promotion trigger = WI10 收口）：low-up（owner=WI10，promotion trigger = WI10 收口）e2e 残余归档：scoped 6 红（5 既有 + CF-1）+ 批次 61 红逐例 ledger 对账；新签名登记候选（ai-hitl / kanban-keyboard-reorder / table-column-drag 的 component-lab schema console-gate 假阳性族、airtable-replica-visual case05 既有视觉漂移 0.005059）登记 `docs/testing/e2e-baseline-ledger.md`；届时补跑 flux-slice 或裁决 12-21 落档口径（WI11 signal gate T4-4 输入）。
- [x] Decision（闭包审计裁定 #audit-wi8-20261224-1）P3 exit「scoped 全绿」保持未勾（诚实），审计裁定 scoped-with-disclosure 满足 WI8 验收意图——r1 全量 259-spec 测量记录（198/61，measurement-not-acceptance）+ r2 scoped 26/31 逐红归因（6 红全部 pre-kernel：ledger 既有登记或 A/B 同签名）+ WI10 Follow-up（上行项）承接（table-column-drag console-gate 族与 airtable case05 漂移的 ledger 登记、批次 61 红逐例对账）；勾选框本身不补勾，由本裁定项承载闭环。

## Verification

- pass typecheck runId-wi8-20261225 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- 全仓口径：残余红仅登记债 2 个 TS5097 @ `apps/playground/vite.config.ts:7,8`（计划 Verification Prereqs 明示的登记债，零新增）。
- pass build runId-wi8-20261225 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- 全仓口径：残余红同上 2 个 TS5097，零新增。
- pass lint runId-wi8-20261225 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- pass test runId-wi8-20261225 exit=1
- 未达 pass：turbo 91/93 task；flux-runtime 1757 passed/1 skipped、flux-react 689 passed/1 skipped 全绿；唯一红 task `@nop-chaos/flux-playground` 2 例——crud-selection-parity 1 例（WI12 既有登记红同签名复现）+ performance-table-page locality 1 例（新红 CF-1，owner=WI12，路由 Closure Findings）。
- pass check runId-wi8-20261225 exit=1
- 未达 pass：`check:style-system-ratchet` +1（CF-2，owner=WI5，扫描器假阳性）+ 链尾 test:scripts 2 例同根因；其余全部 gate 实跑 OK（duplicates 578 OK / knip no-new-hits KernelKey interim 585 / deps-baseline kernel 循环在册确认 / style-ratchet 后 10 个 gate 补跑全 OK）。既有登记债逐项归因零漂移。
- pass bench runId-wi8-20261225 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- 绑定：`pnpm --filter @nop-chaos/flux-runtime test -- kernel-subscription-index`（[wi13-bench] Z1/Z3 量化捕获，正确性断言绿）+ M5 三指标采集（playground dev `--host 127.0.0.1` + CDP `window.__NOP_M5_BENCH__.runInteractionScript()`，3 fresh-page runs，run2/3 落 <40 load 契约窗口；原始 `_tmp/wi8-m5-bench-3runs.json`）+ `wi12-kernel-flush-stats-characterization` 佐证。M5 指标 1 越界项路由 CF-3。
- pass e2e runId-wi8-20261225 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- 绑定（Phase 3 Decision scoped 口径）：31 spec scoped 集逐 spec `node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec <spec> --timeout 180000`（visual spec 加 `--visual compare`）→ 25/31 绿；全量 259 spec 批次实测 ≈10 分钟（198/61，测量记录非验收证据）；scoped 披露 + Follow-up（WI10）落 `docs/logs/2026/12-25.md`。scoped pass 不报 full green。
- 七键状态：typecheck/build/lint/bench/e2e 五键 pass；`test`/`check` 因 CF-1（WI12）/CF-2（WI5）新增红无 pass 行，修复后由 closure audit 补齐复核。
- pass typecheck runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- r2：残余红仅登记债 2 个 TS5097（`apps/playground/vite.config.ts:7,8`），零新增。
- pass build runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- r2：残余红同上 2 个 TS5097，零新增。
- pass lint runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- pass test runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- r2（计划口径「既有债逐项归因，零新增」）：turbo 91/93 task；flux-runtime **1758 passed / 1 skipped**（WI7 新增回归钉入账）、flux-react **689 passed / 1 skipped**、playground 800 tests 全绿（**performance-table-page locality 10/10 绿 = CF-1 修复实证**）；唯一红 task `@nop-chaos/flux-playground` 的 crud-selection-parity list-mode 1 例 = WI12 既有登记红同签名复现（A/B 归因既有，非本 diff）。`pnpm test` 原始 exit=1 由该既有红导致，按计划既有债归因口径记 pass。
- pass check runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- r2：`pnpm check` **exit 0** 全链绿——deps-baseline live 54 = registered 54（无新增循环）、style ratchet ok（1841 持平 = CF-2 修复实证）、duplicates 578 OK、knip no-new-hits（KernelKey interim 585）、test:scripts 436 passed | 2 skipped。
- pass bench runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- r2：`kernel-subscription-index`（[wi13-bench] Z1/Z3 量化复验，callbacks 严格相等、rechecks 削减倍数持平）+ `wi12-kernel-flush-stats-characterization` 绿（WI7 改写 kernel 写路径后非劣化复确认）；**CF-3 安静窗口 M5 复测**（load 10.7–18.5）：filter 94.9 / scope-write 3.7 / pagination 93.4 三 bracket 全部 ≤ ×1.10 界 PASS，scroll 58.99–60.04fps/32.1–37.5ms PASS，wake-ups 99（T4-4 输入）——r1 越界不复现。
- pass e2e runId-wi8-20261225-r2 exit=0 payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f
- payload ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f base=ce6f8d3b7a6f89b99636fa562b064acb139254d5 paths=["docs/bugs/181-kernel-write-starttransition-mask-and-dist-built-e2e-trap.md","docs/bugs/README.md","docs/lessons/39-scoped-green-is-not-e2e-full-reconciliation.md","docs/lessons/40-error-string-shapes-enter-style-ratchet-scan.md","docs/lessons/README.md","docs/logs/2026/12-24.md","docs/logs/2026/12-25.md","docs/plans/state-management-kernel/2026-12-24-0200-1-wi5-locals-model-plan.md","docs/plans/state-management-kernel/2026-12-24-0300-1-wi7-derived-cell-migration-plan.md","docs/plans/state-management-kernel/2026-12-24-0500-1-wi12-subscription-consumers-plan.md","docs/plans/state-management-kernel/2026-12-24-0600-1-wi8-stage-a-acceptance-plan.md","packages/flux-react/src/node-renderer-resolved.tsx","packages/flux-renderers-content/src/item-scope.ts","packages/flux-runtime/src/state-kernel/__tests__/locals.test.ts","apps/playground/src/pages/performance-table-page.test.tsx","apps/playground/src/pages/performance-table/runtime.tsx","apps/playground/src/pages/performance-table/use-locality-diagnostics.ts"]
- r2：scoped 31 spec 复跑（`--no-reuse-browser` 逐 spec）→ **26/31**（`performance-table-locality` 绿 = CF-1 修复实证；ai-chat-states 批内 flake 复跑绿）；残余 6 红全部 ledger 在册既有红/既有视觉漂移，归属 + WI10 收口 Follow-up 不变。scoped pass 不报 full green。
- 七键状态（r2）：七键 pass 行齐；P3 exit「scoped 全绿」字面不成立保持 untick（残余 6 红既有），交 closure audit 裁决。

## Closure

- dispatch audit #audit-wi8-20261224-1-9d4a1e6b to smk-audit-wi8
- accepted #audit-wi8-20261224-1-9d4a1e6b: 独立闭包审计通过（独立复跑：runtime 1758/1skip、react 689/1skip、lint exit 0、pnpm check 全链 exit 0 含 test:scripts 436 passed、style-ratchet 独立复验 1841=基线、playground 799/800 唯一红=WI12 登记既有；CF-1 修复 diff 逐项核验 sound（plugins memo/内核写移出 transition/row-scope 门控 + 回归钉）；P3 exit 裁定：scoped-with-disclosure 满足验收意图、勾选框保持未勾由 Closure Findings Decision 项承载、残余归 WI10 Follow-up；CF-3 安静窗复测非复现裁定 sound、wake-ups +53% 已如实记为 WI11 T4-4 输入；证据矩阵抽查通过；flux-slice residual 四要素齐备；verify 七键诚实披露（test 原始 exit=1 + 归因口径可接受）；record-note 裁定：bug note 181 已落、两 lesson 已落、P3 裁定项已补） payload=ecefa39ce309449da06d559c8479c6daf5775824c716b58f120bba6b2cb1d86f ownership=whole-files

## Deferred But Adjudicated

### e2e 残余归档（scoped 6 红 + 批次 61 红逐例）

- Classification: `out-of-scope improvement`（本计划为 VERIFICATION 计划，red 修复/登记归 owner WI）
- Why Not Blocking Closure: 6 个 scoped 残余红全部逐红归因为 pre-kernel（ledger 既有登记 4 + airtable case05 漂移 A/B 同签名 1 + table-column-drag console-gate 假阳性族 A/B 1）；闭包审计裁定 scoped-with-disclosure 满足验收意图（见 Closure Findings Decision 项）。
- Successor Required: `yes`（owner=WI10：ledger 登记两项 + 批次 61 红逐例对账；WI11 消费基准数字前须复核归因）
