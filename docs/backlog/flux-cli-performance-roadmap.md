# flux CLI 性能全面提升路线图（flux-test-server v2 · 对 Playwright/Cypress 双基线全面超越）

> 最后更新：2026-12-01（共识审查轮次见文末 §共识审查记录）· 按此法产出：按 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 产出 · 来源：B1 实测结论（`docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md`）+ 用户需求（性能全面超越 Playwright 与 Cypress；并发/复用最大化；参数可控串行，缺省并发；探索单窗口多实例——flux 引擎全自制的红利）
> 性质：**Horizon-goal 路线图**（lesson 19 适用：目标词「全面超越」不得被 AI 侧降维为代理指标；裁剪需人签；详见横切关注点 8）
> 执行地：**独立 worktree**（从 master 新建，如 `_wt/flux-cli-perf`；在飞 WIP 与本路线图文件零交叉，worktree 内独立提交，收官后按 branch-merge 流程合入）

## 目的

按 `docs/backlog/00-roadmap-authoring-guide.md` 编排。把 flux-test-server CLI 从「逐 spec 独立 boot + 串行执行」的最小后端，提升为**缺省并发、boot 复用、断言快路径、可单窗口多实例**的 v2 执行器，并对 Playwright（迁移回退基线）与 Cypress（对标本体）建立**实证型全面超越门禁**。超越的判定以 B1 式同场景实测为准，不以文档声称为准。

## Phase Status

> 唯一动态状态区。`todo → planned`（draft review 过）`→ done`（closure audit 过）。

| Work Item | 名称                                                                                                                                            | Status |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| P0.1      | worktree 搭建 + B1 benchmark harness 固化（可重复脚本：三方对照一键跑 + 结果落 JSON）                                                           | `todo` |
| D1        | 设计文档—v2 并发执行模型（worker 池/调度/隔离语义/失败策略/参数面）                                                                             | `todo` |
| D2        | 设计文档—单窗口多实例（CDP Target 池/tab 级隔离保证 + in-page 多实例深探索可行性）                                                              | `todo` |
| D3        | 设计文档—断言快路径（exact-text locator 语义 + 批量断言协议）                                                                                   | `todo` |
| D4        | 设计文档—boot 复用与常驻 daemon（浏览器池/gateway 复用/profile 生命周期）                                                                       | `todo` |
| P1        | 批量执行器 v1：缺省并发（`--workers N`，缺省 = min(cpu-1, 8)），`--serial` 显式退出，共享 boot，失败隔离 + 策略化重试                           | `todo` |
| P2        | 断言快路径落地：exact-text locator（清 E3 `TODO(migrate-debt)` 整页扫描债）+ 批量断言单往返协议                                                 | `todo` |
| P3        | 常驻浏览器 daemon：`--reuse-browser`（缺省开）跨 spec 复用浏览器/gateway，`--no-reuse-browser` 退出；profile 生命周期治理（905 泄漏前例不回归） | `todo` |
| P4        | 单窗口多实例 v1：单浏览器进程 N Target（tab）池，每 tab 独立 storage/route/时钟 shim 隔离验证                                                   | `todo` |
| P5        | 深探索 spike：in-page 多实例可行性论证（单页多 app 实例/事件总线隔离——flux 引擎全自制的极限形态；**先证后做，不可行则书面收口**）               | `todo` |
| B1.1      | Playwright 全量对照：249 spec 全量 wall + 逐场景组 median/p95（当前基线引擎 A/B）                                                               | `todo` |
| B1.2      | Cypress 同场景 harness 对照（独立最小 harness，安装/运行 Cypress 真实引擎）                                                                     | `todo` |
| B1.3      | 性能 ratchet 门禁进 `pnpm check`（per-case median/p95 + 全量 wall 基线登记，只许变快）                                                          | `todo` |
| R.0       | 递归优化循环展开器：维护「优化手段清单」（D1 产物），每轮 profile→top 热点→修→复测，追加 R.1…R.n 行                                             | `todo` |
| MV        | 终局门禁：双基线全量实测报告 + 独立 closure audit + 「全面超越」目标词逐条对账（见横切 8）                                                      | `todo` |
| MG        | 沉淀（lessons + 基线登记 + project-context 刷新申请 + 合并回 master）                                                                           | `todo` |

## 框架/平台复用

- `flux-test-server`（bare-CDP launcher/gateway/runner/reporter/console）、`flux-test-driver`（ft 白盒语义）、`nop-debugger`（launcher profile 治理前例）
- B1 harness：`docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md` 的方法与 `_tmp/b1-evidence/` 口径
- e2e 台账设施：`check:e2e-flake-ledger`、`e2e-baseline-ledger`（ratchet 门禁接同一模式）
- 既有隔离先例：`xlang-debug-mock-server`、`flux-test-server` 静态 seeding（在飞面注意避让）、`Emulation.*` 时区/时钟 shim（Wave 14）

## 当前基线（B1 实测 2026-12-01）

- 同场景对照：crud-demo 2.8×、kanban-demo 7×、input-suggest **0.86×（慢）**；组合计 ≈2.4×。
- wall 层两者相当：flux 逐 spec 独立 boot（~2.5-3s）+ 串行 vs playwright 单 boot + workers=2。
- 已知瓶颈/债：整页扫描断言（E3 migrate-debt）、无批量断言协议、无并行、无 boot 复用、CLI 串行。
- Cypress 对照：零数据（B1 未做）；11-28 评估的功能缺口清单（网络拦截/用例级报告/录制/重试等）仍然成立——**本路线图只关性能维度**，功能超越另行立项，不混入。

## Phases 总表

| Phase        | Owner Doc                                                                           | Dependencies | Reuse                               |
| ------------ | ----------------------------------------------------------------------------------- | ------------ | ----------------------------------- |
| P0 基线固化  | flux-test-server README + B1 报告                                                   | —            | B1 harness                          |
| D 设计文档批 | `flux-guide/` 无——新建 `docs/architecture/flux-test-runner-v2.md`（D1-D4 产物汇入） | P0.1         | 11-17 测试后端设计 + 11-28 评估报告 |
| P 实现批     | flux-test-server/driver 源内设计注记（D 批承接）                                    | D 批对应项   | 既有 launcher/gateway               |
| B 对比门禁批 | B1 报告（滚动更新）+ `docs/testing/e2e-baseline-ledger.md`                          | P1-P4        | P0.1 harness                        |
| R 递归循环   | D1 手段清单                                                                         | B1.1/B1.2    | 全部                                |
| MV/MG        | 本文件 + logs                                                                       | R 收敛       | —                                   |

## Phase Details（交付范围，无实现步骤）

- **P0.1**：独立 worktree 建立；B1 三方对照固化为单命令脚本（可参数化场景集），结果 JSON 落 `_tmp/b1/`（口径与 B1 报告一致）。
- **D1**：并发模型定稿——worker 池大小、spec→worker 分配、tab/browser 隔离语义、失败隔离（一 spec 崩不传染）、重试策略（默认 0，`--retries N`）、**参数面定稿**：`--serial`、`--workers N`、`--retries N`、`--shard i/n`、`--no-reuse-browser`、`--fail-fast`。附「优化手段清单」初版（穷尽性清单：boot/调度/断言/协议/编译缓存/数据通道……每项标注预期收益与验证方法）。
- **D2**：单浏览器进程 N Target 池的隔离契约（cookie/storage/route/时钟/错误事件按 tab 归界）；in-page 多实例（单页多 app 实例）可行性 spike 的判据先行——不可行需书面收口理由（此为唯一允许「探索后放弃」的工作项，放弃亦需证据）。
- **D3**：exact-text locator 语义（对齐 Playwright `getByText` 语义）；批量断言协议（N 断言 1 次 CDP 往返）。
- **D4**：daemon 形态（同进程复用 vs 独立 daemon 进程）、健康检查、`--no-reuse-browser` 退出语义、profile 复用与泄漏治理边界。
- **P1**：批量执行器 v1（依赖 D1）。验收：`--serial` 与缺省并发跑全量 249 结果等价（同绿同红集）。
- **P2**：断言快路径（依赖 D3）。验收：input-suggest 场景反超 Playwright（B1 0.86× → >1×）。
- **P3**：常驻 daemon（依赖 D4）。验收：连续 N spec 仅 1 次 boot；泄漏前例回归测试在案。
- **P4**：单窗口多实例 v1（依赖 D2）。验收：N=4 并发 tab 隔离性测试全绿（互不污染证据）。
- **P5**：in-page 多实例 spike（依赖 D2）。交付：可行性论证 + 原型或书面放弃。
- **B1.1/B1.2**：全量三方实测（旧 Playwright 基线可取 B1 harness 冻结样本或临时依赖装回）；产出双基线超越矩阵（per-case median/p95 + 全量 wall）。
- **B1.3**：ratchet 门禁（基线登记 + check 接线），防「优化后回退」。
- **R.0 展开器**：每轮追加 R.n 行（热点/手段/预期收益/实测结果），收敛判据：连续一轮边际收益 <5% 且手段清单空 → R 里程碑收口。
- **MV**：终局实测报告 + 独立 closure audit + 目标词逐条对账（见横切 8）。
- **MG**：lessons、基线登记、worktree 合并回 master（branch-merge 流程）。

## 依赖图

```mermaid
graph LR
    P0[P0.1 harness] --> D[D1-D4 设计批]
    D1[D1 并发模型] --> P1[P1 批量执行器]
    D3[D3 断言快路径] --> P2[P2 断言落地]
    D4[D4 boot 复用] --> P3[P3 daemon]
    D2[D2 多实例设计] --> P4[P4 单窗口多实例]
    D2 --> P5[P5 in-page spike]
    P1 --> B1[B1.1/B1.2 全量对照]
    P2 --> B1
    P3 --> B1
    P4 --> B1
    B1 --> B13[B1.3 ratchet]
    B13 --> R0[R.0 递归展开器]
    R0 --> MV[MV 终局门禁]
    P5 --> MV
    MV --> MG[MG 沉淀合并]
```

## 横切关注点

1. **独立 worktree**：本路线图全部工作在从 master 新建的独立 worktree 执行（路径与合并策略在 P0.1 定稿）；主仓工作树的在飞 WIP 零接触。
2. **缺省并发、参数可控**：所有提速机制（并发/boot 复用/多实例）缺省开启，行为变化通过显式参数退出（`--serial`/`--no-reuse-browser`/`--workers 1`）；退出路径的等价性（同绿同红集）是 P1/P3/P4 的硬验收。
3. **「全面超越」的实证定义**（防降维）：双基线（Playwright 1.63 样本 + Cypress 真实引擎）在**全量 249 wall + 逐场景组 median/p95** 两个口径下均 ≥1×（含 p95），且样本场景组无一项 <0.9×。MV 前不满足即不得声称超越（roadmap 标题与 Phase Status 如实保留未达项）。
4. **性能以外的维度不在本路线图**：11-28 评估的功能缺口（网络拦截/录制/报告管理等）另行立项——避免「性能专项」被功能债稀释；但**不得以性能优化为由劣化既有功能**（P1-P4 验收含等价性检查）。
5. **保护区**：批量断言协议若触及 `flux-core`/`flux-runtime` 快照求值面为 plan-first（本路线图 + 对应 D 文档即 plan）；`ui/src/index.ts` 公共导出面变更需 plan 内给出理由。
6. **诚实红线延续**：B1 报告红线「实测前不得声称超越」全程有效；每个 P/B 工项的完成声明必须附实测数字。
7. **B1 harness 为唯一裁判**：所有对比用 P0.1 固化的同一 harness 跑，禁止临时口径。
8. **Horizon-goal 三硬规（lesson 19）**：① 范围裁剪（如 P5 不可行放弃、某优化手段出清单）需**人工签字**记录在案；② 起草期做一次早期人验（真实渲染/运行对照，非仅代码推断）；③ 每轮交付自查「是否把全面超越降维成了代理指标」，任何降维需人工确认。
9. **test strategy tier**：runner 行为变更（P1/P3/P4）为 must-automate（隔离性/等价性判别测试先红后绿）；性能项以 harness 数字为证。

## 共识审查记录

| 轮次                | 审查者 | verdict | 修正摘要 |
| ------------------- | ------ | ------- | -------- |
| （待 Round 1 登记） |        |         |          |
