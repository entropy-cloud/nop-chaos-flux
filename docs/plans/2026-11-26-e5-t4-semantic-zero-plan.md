---
status: active
mission: flux-debugger-roadmap
work-item: E5-WI1
verify: [flux-dir, full-check]
---

# E5 T4 语义清零——删 Locator 兼容层与 DOM 白名单，`ft.expect` 成为唯一断言写法

> Source: docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E5 行（"T4 语义清零：删兼容层与 DOM 白名单，`ft.expect` 成为唯一断言写法"；依赖 E4 + M4 全量落地——两者均已收敛，2026-11-26）；docs/research/2026-11-17-flux-test-backend-design.md §1 终态断言模型 / §5.1 映射表 `ft.byCid` 列
> Related: docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md（前序，DOM 断言门禁基线即本 plan 清零棘轮起点）

## Current Baseline

- E4 已收敛（2026-11-26）：Playwright 全量退出；`tests/e2e/flux/*.flux-spec.ts` 249 个为唯一 e2e 套件；`check:e2e-dom-assertion-gate` 基线 visual 19 / axe 5 / realInput 684 / crossTab 0 / evaluate 1736（只减不增棘轮已入 check 链）。
- 兼容层现状实测（2026-11-26 grep）：`ft.getByTestId` ×2099、`ft.locator` ×1994、`ft.evaluate` ×1736（TODO(migrate-debt) 361 处在册）、`ft.goto` ×475、`ft.keyboard` ×330、`ft.mouse` ×274；`ft.expect` 语义断言骨架已具备（meta/prop/rendered/scope/event/snapshotPath，flux-test-driver 43→86 单测）。
- M4 语义底座已收敛：`why(cid)` 归因、`inspectByCid`、快照 diff、`getSnapshotAt(epoch)`、依赖图 demand-time 读边；驱动 `window.__NOP_DEBUGGER_API__` V2。
- flux-test-driver 兼容层 = Locator 子集 + 键鼠/触摸/上传/时钟/时区/axe 桥（后者为真输入/视觉白名单通道，**不属于清零面**）。

## Goals

- flux spec 的 DOM 定位断言面清零：`ft.getByTestId` / `ft.locator` / `ft.evaluate` 定位与取值判断改写为内核语义通道（`ft.expect.meta/prop/scope/event/snapshot` + `ft.byCid` + `why(cid)` 归因断言），`TODO(migrate-debt)` 361 → 0。
- 白名单类目保留并收窄为"真不可替代"终态：visual 截图 / axe / 真实输入 / 跨 tab——`check:e2e-dom-assertion-gate` 基线只减至该终态并在 handbook 终稿改述为"永久白名单"；evaluate 类目清零后从门禁删除。
- 删 `flux-test-driver` Locator 兼容层与 `ft.getByTestId`/`ft.locator` API（内核 driver 单测同步收缩）；`ft.expect` 成为 flux spec 唯一定位/断言入口。
- handbook §2 映射表改述为历史档；终稿声明"终态无 DOM 判断"实测成立。

## Non-Goals

- B1 Cypress bake-off（独立收官 plan，本 plan 完成后才具备其 E5 前置）。
- runner 自持 dev server 生命周期 infra finding（独立 runner infra plan；本 plan 执行期沿用外部 4175 dev server + solo 归因纪律）。
- 真输入/视觉/axe 通道的实现面改动（Wave 12–14 已收敛，仅白名单登记面收窄）。

## Task Route

- Type: `implementation-only change`（测试套件语义改写 + driver API 删除 + 门禁基线收口）
- Owner Docs: docs/research/2026-11-17-flux-test-backend-design.md（§5.5 续表 E5）、docs/research/2026-11-17-flux-debugger-roadmap.md、docs/testing/e2e-baseline-ledger.md、docs/references/e2e-migration-handbook.md
- Skill Selection Basis: Skill none

## Infrastructure And Config Prereqs

- flux-dir 命令键：`pnpm --filter @nop-chaos/flux-test-server build && node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux`；外部 dev server 4175（strict 验证 env）；`_tmp/runner-lock` 锁纪律。
- hazard：共享工作树纪律——path-scoped commit；每 Wave"新全绿 + 语义改写同 commit"（迁移铁律延续，双引擎期已结束、oracle 义务终止）。

## Phase 1 — 语义断言通道补齐（driver 能力面）

Targets: `packages/flux-test-driver/src/`、`packages/flux-test-server/src/`
Skill: none

- [ ] Add: `ft.byCid(cid)` 语义定位（内核 `inspectByCid` 数据面 + 渲染存在性/可见性语义谓词，非 DOM selector）；`ft.expect.meta(cid)` / `ft.expect.prop(cid)` / `ft.expect.scope(path)` / `ft.expect.snapshot(epoch)` 判别断言补齐缺口清单（以 Phase 2 首 Wave 改写实测回灌）。（Add）
- [ ] Add: `why(cid)` 归因断言通道（M4 WhyReport 进 driver 断言面——disabled/visible/不渲染/reaction/数据五类 verdict 断言）。（Add）
- [ ] Proof: driver 单测先红后绿；试点 2 spec 语义改写（选 1 个纯交互 + 1 个 visual 双面）全绿。

Exit Criteria:

- [ ] 试点 spec 零 `ft.getByTestId`/`ft.locator`/`ft.evaluate`；两 pilot spec 单飞绿。
- [ ] 兼容层缺口清单回灌设计文档 §5.1（改述或补 API）。

## Phase 2 — 批量语义改写（12–15 Wave，每 Wave ≤20 spec——249 spec 中含三模式改写面 247 个，4–6 Wave 容量不可达，2026-11-26 draft review B1 修订）

Targets: `tests/e2e/flux/*.flux-spec.ts`（分批名单执行时实测）
Skill: none

- [ ] Wave 1..N（N = ceil(247/20) ≈ 13，12–15 区间按每 Wave 实际改写量浮动）：每批"语义改写 + 新全绿"同 commit；断言强度不降级（内核语义门 ≥ 旧 DOM 判断面；确需降级处 `TODO(migrate-debt)` 登记——目标是清零而非新增）；`check:e2e-dom-assertion-gate` evaluate/getByTestId/locator 计数随批下降并同步基线。（Fix）
- [ ] Proof: 每 Wave flux-dir 单飞批内 spec 全绿 + 全量 dir 一轮（红项 solo 归因纪律延续）；每 Wave commit message 附改写前后断言计数对照（2026-11-26 draft review M2：断言强度不降级的机器可判代理证据）。（Proof）

Exit Criteria:

- [ ] 全量 spec 改写完成：`grep -rn "ft.getByTestId\|ft.locator\|ft.evaluate" tests/e2e/flux` 零命中（白名单类目内 DOM 操作除外——visual 截图/axe/真输入/跨 tab 通道面）。
- [ ] `TODO(migrate-debt)` 361 → 0——计数口径原文 `grep -rn "TODO(migrate-debt)" tests/e2e/flux | wc -l`（仅 tests/e2e/flux 域，与 handbook §4 同源；2026-11-26 draft review M1）（清零后该计数口径从 handbook §4 删除）。

## Phase 3 — 兼容层删除 + 门禁终态收口

Targets: `packages/flux-test-driver/src/`（Locator 子集 + getByTestId/locator API）、`scripts/baselines/e2e-dom-assertion-baseline.json`、`scripts/check-e2e-dom-assertion-gate.mjs`（evaluate 类目删除）
Skill: none

- [ ] Fix: 删 flux-test-driver 兼容层（driver 单测同步收缩——删除面负断言）；`ft.expect` 成为唯一断言入口（spec 侧残留 import 全量清零）。（Fix）
- [ ] Fix: 门禁终态——基线只剩 visual/axe/realInput/crossTab 四类目并在脚本注释与 handbook 改述"永久白名单"；evaluate 类目删除。（Fix）
- [ ] Proof: pnpm typecheck/build/lint/check 全链零新红；flux-dir 一轮全绿（或诚实 solo 归因记录）。

Exit Criteria:

- [ ] driver 包零 Locator 兼容层导出；flux spec 零兼容层 import。
- [ ] handbook 终稿：§2 历史档 + §4 白名单终态 + "终态无 DOM 判断"声明（措辞仍受 B1 红线约束——不声称超越 Cypress）。

## Phase 4 — 台账/roadmap/log 收口

Targets: 设计文档 §5.5 E5 行、roadmap E5 勘误、ledger、daily log、handbook
Skill: none

- [ ] §5.5 续表 E5（Wave 台账）+ roadmap E5 行落地状态附注 + ledger 增补 + daily log。（Add）
- [ ] Proof: 四处一致 + plan `## Verification` 如实（flux-dir 如实记录纪律延续）。

Exit Criteria:

- [ ] roadmap E 轨道 E1–E5 全链收敛声明（B1 红线措辞约束在册）。

## Test Strategy

档位选择：必须自动化

理由：driver 语义断言 API 属公共契约面（先红后绿）；每批改写即回归测试本体；门禁基线即机器证明。

## Draft Review Record

- dispatch review #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-1-c3a18f04 to agent_d777dece
- 2026-11-26：iteration 1，共识 rejected #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-1-c3a18f04
  - blocking B1：Phase 2 "4–6 Wave × ≤20 spec" 与 247 个含改写面 spec 的清零目标算术矛盾（容量上界 120）；major 0；minor 2（M1 TODO 计数未附 grep 原文、M2 断言强度判别缺机器代理指标）。基线数字（getByTestId 2099/locator 1994/evaluate 1736/TODO 361/门禁五类目）实测逐项一致；E4/M4 前置收敛实测成立；verify 键绑定与反 slack 措辞通过。
- dispatch review #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-2-9f2c41d7 to agent_a3e7c5d2
- 2026-11-26：iteration 2，共识 pass #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-2-9f2c41d7
  - B1 修复实测成立：grep 实测含改写面文件 247 / spec 总数 249，ceil(247/20)≈13 落在 12–15 Wave 区间，三模式零命中 Exit Criteria 可达；M1（TODO grep 原文入 line 69）、M2（每 Wave commit 断言计数对照入 Proof）均已落地；TODO 361 实测一致；基线数字、verify 键、Non-Goals、白名单终态未破坏；minor：line 82 "flus" typo（iteration 1 即存在，不阻塞）。

## Verification

## Closure

## Deferred But Adjudicated
