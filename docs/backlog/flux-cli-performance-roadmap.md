# flux CLI 性能全面提升路线图（flux-test-server v2 · 对 Playwright/Cypress 双基线全面超越）

> 最后更新：2026-12-01 · 按此法产出：按 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 产出（共识审查轮次见文末 §共识审查记录） · 来源：B1 实测（`docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md`）+ 用户需求（性能全面超越 Playwright 与 Cypress；并发/复用最大化；参数可控串行，缺省并发；探索单窗口多实例——flux 引擎全自制的红利）
> 性质：**Horizon-goal 路线图**（lesson 19 三硬规适用且已落操作锚点，见横切关注点 9）
> 执行地：**独立 worktree**，路径为主仓**平级外部目录**（如 `../nop-chaos-flux-perf-wt`，不在仓内、不违反 nop-git SKILL）；由 P0.1 从主仓创建；主仓在飞 WIP 不入 worktree

## 目的

按 `docs/backlog/00-roadmap-authoring-guide.md` 编排。把 flux-test-server CLI 从当前形态提升为**缺省并发、断言快路径、浏览器复用/多实例**的 v2 执行器，并对 Playwright（迁移回退基线）与 Cypress（对标本体）建立**实证型全面超越门禁**。超越判定以固化 harness 的实测数字为准，不以文档声称为准。

## Phase Status

> 唯一动态状态区。`todo → planned`（draft review 过）`→ done`（closure audit 过）。

| Work Item | 名称                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Status    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| P0.1      | 基线冻结 + harness 固化 + worktree 创建：① 三方基准样本冻结（新引擎取主仓 committed HEAD 版 flux-spec；旧 Playwright 取 worktree @ `72f5bb025` 冻结样本 = 203 spec，漂移红处置沿用 B1 在册口径）；② B1 对照固化为单命令脚本（参数化场景集、结果落 JSON、环境元数据记录）；③ 创建外部平级 worktree 并初始化分支（plan: `docs/plans/2026-12-01-fcp01-freeze-harness-worktree-plan.md`，done 2026-12-01）                                                                             | `done`    |
| H1        | 早期人验（lesson 19-②，前移到设计期）：Cypress 最小 harness 搭建 + 3 组镜像场景首跑，真实数字呈报人审（在 app 浏览器/终端演示），作为优化目标清单冻结的输入（plan: `docs/plans/2026-12-01-fch1-cypress-harness-early-verification-plan.md`，done 2026-12-02）                                                                                                                                                                                                                      | `done`    |
| D1        | 设计文档—v2 并发执行模型：解锁 `runner.ts:110` 模块级单例（activePage 等进程内并发阻塞点）、worker 池/调度/失败隔离/重试策略、**参数面定稿**（`--serial`、`--workers N`、`--retries N`、`--shard i/n`、`--reuse-browser`/`--no-reuse-browser`、`--no-multi-instance`、`--fail-fast`；缺省值在 D1 定稿，不预先写死）+ **优化手段穷尽清单 v1**（每项标注预期收益/验证方法/优先级）（plan: `docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`，done 2026-12-02） | `done`    |
| D2        | 设计文档—单窗口多实例：单浏览器进程 N Target 池的隔离契约（cookie/storage/route/时钟/错误事件按 tab 归界）；in-page 多实例（单页多 app 实例）可行性 spike 判据先行（plan: `docs/plans/2026-12-02-fcd2-multi-instance-isolation-design-plan.md`）                                                                                                                                                                                                                                   | `planned` |
| D3        | 设计文档—断言快路径：**负向等待快路径**（`toBeHidden/toBeVisible` 等 negative-await 对隐藏元素立即返回而非死等满超时——实测占 input-suggest 80.4% 耗时，`expect-web.ts:49-54` 透传 `timeoutMs` 给 `locator.isVisible()`，全仓 199 处同类）+ exact-text locator 语义 + 批量断言协议（N 断言 1 次 CDP 往返，单往返可行性先证）（plan: `docs/plans/2026-12-02-fcd3-assertion-fast-path-design-plan.md`）                                                                               | `planned` |
| D4        | 设计文档—boot 复用与常驻 daemon：`--dir` 模式既有单 browser+gateway 复用（`runner.ts:147-150,327-390`）扩展到 `--spec` 模式与跨 CLI 调用（daemon 进程形态/健康检查/退出语义）；profile 生命周期治理（905 泄漏前例不回归）（plan: `docs/plans/2026-12-02-fcd4-boot-reuse-daemon-design-plan.md`）                                                                                                                                                                                   | `planned` |
| P1        | 批量执行器 v1：解锁进程内并发 + worker 池，缺省并发（workers 缺省值按 D1 定稿），`--serial` 显式退出，失败隔离；验收：`--serial` 与并发全量 249 结果等价（同绿同红集）                                                                                                                                                                                                                                                                                                             | `todo`    |
| P2        | 断言快路径落地：负向等待快路径（优先——B1 最大单一热点）+ exact-text locator + 批量断言（依赖 D3）。验收：input-suggest 场景 ≥1.5× Playwright（B1 0.86× 反超）                                                                                                                                                                                                                                                                                                                      | `todo`    |
| P3        | 复用扩展：`--spec` 模式/跨 CLI 复用既有复用机制 + `--no-reuse-browser` 退出；泄漏回归测试在案（依赖 D4）                                                                                                                                                                                                                                                                                                                                                                           | `todo`    |
| P4        | 多实例隔离强化：tab 池隔离契约测试矩阵（cookie/storage/route/时钟/错误事件互不污染证据）；依赖 P1 与 D2                                                                                                                                                                                                                                                                                                                                                                            | `todo`    |
| P5        | in-page 多实例 spike：可行性论证 + 原型或**书面放弃（放弃需人工签字，横切 9-①）**；判定可行则经横切 7 预授权向本表追加落地行                                                                                                                                                                                                                                                                                                                                                       | `todo`    |
| B1.1      | Playwright 全量对照：203 冻结样本全量 wall + 镜像场景组逐组 median/p95（3 轮交替采样取中位）                                                                                                                                                                                                                                                                                                                                                                                       | `todo`    |
| B1.2      | Cypress 真实引擎同场景全量对照（版本锁定；仓外安装隔离；artifact/截图开关与两引擎公平对齐）                                                                                                                                                                                                                                                                                                                                                                                        | `todo`    |
| B1.3      | 性能 ratchet 双件套：离线校验门禁 `check:flux-cli-perf-baseline` 进 `pnpm check`（基线文件 shape + 与上次登记值比较，统计容差 ±5%，仿 `check:bundle-size` 模式）+ 独立在线实测命令 `pnpm bench:flux-cli`                                                                                                                                                                                                                                                                           | `todo`    |
| R.0       | 递归优化循环展开器：按 D1 手段清单逐轮 profile→top 热点→修→复测，追加 R.1…R.n 行；收敛/升级判据见横切 7                                                                                                                                                                                                                                                                                                                                                                            | `todo`    |
| MV        | 终局门禁：双基线全量实测报告（横切 3 G1-G4 公式逐项对账）+ 独立 closure audit + 「全面超越」目标词逐条核对（未达项如实保留）                                                                                                                                                                                                                                                                                                                                                       | `todo`    |
| MG        | 沉淀（lessons + 基线登记 + project-context 刷新申请 + worktree 合并回 master 按 branch-merge 流程）                                                                                                                                                                                                                                                                                                                                                                                | `todo`    |

## 框架/平台复用

- `flux-test-server`（bare-CDP launcher/gateway/runner/reporter/console；**`--dir` 模式已具备单 browser+gateway 跨 spec 复用**）、`flux-test-driver`（ft 白盒语义）、`nop-debugger`（launcher profile 治理前例）
- B1 harness 口径与原始证据 `_tmp/b1-evidence/`；e2e 台账先例 `check:e2e-flake-ledger`；ratchet 机制先例 `check:bundle-size`（离线基线校验 + 独立实测命令 + 统计容差）
- 隔离先例：`xlang-debug-mock-server`、时钟 shim 先例（Wave 14 fake-clock：页内 `Runtime.evaluate` in-page shim，按 Playwright setFixedTime 语义）

## 当前基线（B1 实测 2026-12-01 + R1 审查 live 核正）

- 同场景对照（3 组 1:1 镜像，wall 见 B1 报告）：crud-demo 2.8×、kanban-demo 7×、input-suggest 0.86×（**根因已核正：80.4% 耗时在 3 次 `expectWeb.toBeHidden()` 满超时负向等待，`expect-web.ts:49-54` + `locator.ts:176-186`，全仓 199 处同类——非整页扫描债**；整页扫描债在 crud-demo，而 crud-demo 反而 2.8× 领先）。
- 复用现状三层（live `runner.ts` 核实）：① `--dir` 模式已实现单 browser+gateway 跨 spec 复用（B1 的 3 次 boot 系 `--spec` 单文件参数所致）；② 进程内并发缺失（`runner.ts:110` 模块级单例 `activePage` 等阻塞）；③ 跨 CLI 调用 daemon 缺失。
- 旧基线冻结口径：worktree @ `72f5bb025` 含 **203 个**旧 Playwright spec（Wave 1 前 303；B1 报告已声明漂移红并逐条在册）；B1.1 以 203 冻结样本为准。
- Cypress 对照（H1 正式三引擎首跑 2026-12-02 实测落盘，`_tmp/flux-cli-perf/2026-12-02-h1/{results,env}.json`，warmup 1 + 3 轮 ABBA，Chrome 158.0.8127.38，Cypress 16.4.0 pinned 仓外隔离，Playwright 1.63.0 `w=2`，flux `w=1`，`--dev-server-root .` 与 `--allow-loaded` 如实披露，`infraFailures=0`，三引擎通过/失败 100% 等价）：
  - `crud-demo`：flux wall 12.09s (dur 10.35s) vs PW 10.26s (dur 18.41s) vs Cypress 15.17s (dur 13.09s) → PW/flux wall **0.85×**（dur 1.78×）、CY/flux wall **1.25×**（dur 1.26×）；
  - `kanban-demo`：flux wall 6.01s (dur 3.57s) vs PW 13.15s (dur 21.35s) vs Cypress 25.04s (dur 20.75s) → PW/flux wall **2.19×**（dur 5.98×）、CY/flux wall **4.17×**（dur 5.81×）；
  - `input-suggest`：flux wall 20.98s (dur 16.36s) vs PW 7.82s (dur 10.47s) vs Cypress 13.03s (dur 10.48s) → PW/flux wall **0.37×**（dur 0.64×）、CY/flux wall **0.62×**（dur 0.64×）。
  - **H1 冻结优化目标清单输入（2026-12-02 人工签核）**：① P2 负向等待快路径（消除 input-suggest 15s 塌陷）；② P1 进程内并发 + worker 池（抹平 crud-demo wall 0.85× 塌陷并冲刺全量 G1 ≥2×）；③ P3 `--spec`/跨 CLI daemon 复用（消除 1.7–4.6s 单次 boot）；④ P4/P5 多实例隔离强化与 in-page spike；**另记人工架构裁决**：D1 纳入「缺省/显式页内执行 + 少量场景可选跨页模式」双模契约边界。11-28 评估的功能缺口清单仍然成立——**本路线图只关性能维度**，不混入功能项。
- 在飞 WIP 交叉披露：主仓 19 个 flux-spec 与 `flux-test-server/src/console/*` 存在并行会话在飞修改，B1 样本中的 crud-demo/kanban-demo flux-spec 亦在册——B1 数字属「在飞中间态树」口径，P0.1 冻结样本时以 committed HEAD 版本重跑校正。

## Phase Details（交付范围，无实现步骤）

- **P0.1**：三方基准样本冻结（新引擎=主仓 committed HEAD 版；旧引擎=`72f5bb025` 冻结 203 样本）；harness 单命令脚本化（场景集参数化、结果 JSON、机器负载门控、warmup 与 3 轮交替采样、环境元数据落盘）；外部平级 worktree 创建。
- **H1**：Cypress 最小 harness（版本锁定、仓外安装隔离、截图/artifact 开关与两引擎对齐）+ 3 组镜像首跑，数字呈报人工冻结优化目标清单（lesson 19-②）。
- **D1–D4**：设计文档汇入新建 owner doc `docs/architecture/flux-test-runner-v2.md`；D1 附手段穷尽清单 v1。
- **P1–P5**：实现批，验收判据如 Phase Status 表内注记；P5 放弃路径绑定人工签字。
- **B1.1–B1.3**：全量对照 + ratchet 双件套。
- **R.0**：递归循环（判据见横切 7）。
- **MV/MG**：终局对账与沉淀合并。

## 依赖图

```mermaid
graph LR
    P01[P0.1 冻结+harness+worktree] --> H1[H1 早期人验/Cypress harness]
    P01 --> D[D1-D4 设计批]
    H1 --> D
    D --> D1[D1 并发模型]
    D --> D3[D3 断言快路径]
    D --> D4[D4 boot 复用]
    D --> D2[D2 多实例设计]
    D1 --> P1[P1 批量执行器]
    D3 --> P2[P2 断言快路径]
    D4 --> P3[P3 复用扩展]
    P1 --> P4[P4 多实例隔离强化]
    D2 --> P4
    D2 --> P5[P5 in-page spike]
    P1 --> B11[B1.1 Playwright 全量]
    P2 --> B11
    P3 --> B11
    P4 --> B11
    H1 --> B12[B1.2 Cypress 全量]
    P1 --> B12
    P4 --> B12
    B11 --> B13[B1.3 ratchet]
    B12 --> B13
    B13 --> R0[R.0 递归展开器]
    P5 --> MV[MV 终局门禁]
    R0 --> MV
    MV --> MG[MG 沉淀合并]
```

## 横切关注点

1. **独立 worktree**：主仓**平级外部目录**（`../nop-chaos-flux-perf-wt`），由 P0.1 执行主仓 `git worktree add`（roadmap 本体先于 worktree 存在于主仓，无循环）；主仓在飞 WIP 不入 worktree；B1 样本在飞交叉以 committed HEAD 重跑校正（见基线节披露）。
2. **缺省并发、参数可控**：并发/复用/多实例缺省开启，`--serial`/`--no-reuse-browser`/`--no-multi-instance`/`--workers 1` 显式退出；退出路径与并发路径「同绿同红集」为 P1/P3/P4 硬验收。
3. **「全面超越」实证定义**（唯一可判定口径；全部为**时间口径，越小越好**，倍速 = 基线/新引擎）：设新引擎指标 `S`、基线 `B`（Playwright=203 冻结样本、Cypress=真实引擎）：
   - G1 全量 wall：`B(wall) / S(wall) ≥ 2`（即 S wall ≤ 0.5×B）；
   - G2 镜像场景组逐组 median 倍速：`median(B) / median(S) ≥ 1.0` 全组成立（S 不慢于 B）；
   - G3 镜像场景组逐组 p95 倍速：`p95(B) / p95(S) ≥ 0.8` 全组成立；
   - G4 单场景无塌陷：任何场景组 `median(B) / median(S) < 1.0` 即「塌陷」不达「全面」，未达项如实保留、不得以均值掩盖。
     采样协议：warmup 1 轮 + 正式 3 轮交替（ABBA 序）取中位；机器负载门控（采集期间无并发重任务）；环境元数据（机型/OS/Chrome 版本/并发度）落盘。
4. **性能以外维度不在本路线图**：功能缺口另行立项；**不得以性能优化为由劣化既有功能**（等价性验收兜底）。
5. **保护区与授权**（对齐 `ai-autonomy-policy.md`，不放宽）：`flux-core/src`、schema validation、renderer 定义字段、样式契约为 plan-first（本 roadmap + 对应 D 文档即 plan，owner doc `docs/architecture/flux-core.md`）；**`packages/ui/src/index.ts` 为 ask-first**（须人工确认，不得以 plan 内理由代答）；`flux-test-server`/`flux-test-driver` 的 `src/index.ts` 导出面变更在 plan 中显式列出。
6. **诚实红线**：B1 红线「实测前不得声称超越」全程有效；每个 P/B 工项完成声明必须附 harness 实测数字；基线节事实声明以本轮 live 核正为准（R1 审查 B-1/B-2 两处已勘正，详见 §共识审查记录）。
7. **R.0 收敛判据**：每轮记录手段/预期收益/实测数字；**收敛 = 连续 2 轮全量 wall 边际提升 <5%**；轮次上限 6 轮（超限未收敛 → 触发横切 9-①人工升级裁决：「收敛但未达 G1-G4」时同样升级，不得静默降维）；R.n 追加由本条预授权（附触发证据回写），主体修订仍触发共识审查。
8. **ratchet 机制**（仿 `check:bundle-size`）：实测命令 `pnpm bench:flux-cli`（在线，产出基线 JSON）；校验门禁 `check:flux-cli-perf-baseline` 进 `pnpm check`（离线，shape 校验 + 与上次登记值比较，容差 ±5% 吸收环境噪声，恶化 >5% 即红）；基线文件 `scripts/baselines/flux-cli-perf.json`，只许经实测更新。
9. **Horizon-goal 三硬规操作锚点**（lesson 19）：① 范围裁剪/放弃（P5 书面放弃、手段出清单、R 轮升级）→ 记录到 `docs/plans/<对应 plan>` 的 `## Human Sign-Off` 节，**无签字即视为未裁剪、scope 仍开放**；② 早期人验 = H1（真实数字呈报，人在 app 浏览器/终端核对）在目标清单冻结**之前**完成；③ 防降维自查门禁化：MV 逐条核对横切 3 的 G1-G4（而非任何代理指标），自查结论写入 MV 报告。

## 规则

1. 粒度：work item = 一个 plan 能完成；超出即拆。
2. 状态：本表为唯一动态区；`planned` 仅在 draft review 过后；`done` 仅在独立 closure audit 过后。
3. 提交纪律：worktree 内提交，`perf(flux-cli): <description>`；主体修订（非 R.n 追加）触发新一轮共识审查（横切与 mission description 第③项预授权除外）。
4. 基线事实必须 live 实测；悬空引用禁止（交叉引用双向核对）。
5. 本文件与 mission.json 为成对工件，任一修订两者同步。
6. Phase Status 对应行在 plan 过 draft review 后于名称单元格尾部注记 plan 路径（此前允许缺省）。

## 共识审查记录

| 轮次 | 审查者                                                                                        | verdict                                                                            | 修正摘要                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1   | fresh 子代理（review-only，记录 `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r1.md`） | `revised`（8B/7M/5m）                                                              | 全部 8 Blocker + 7 Major 采纳修订：勘正 input-suggest 根因（负向等待满超时，非整页扫描债）与 boot 复用三层现状（`--dir` 已有复用/进程内并发缺失/daemon 缺失）；基线口径改 203 冻结样本 + G1-G4 可判定公式 + 采样协议；P1/P4 边界重划（P4 依赖 P1+D2）；补 `## 规则` 节；commitFormat 落入规则 3；ui/index.ts 恢复 ask-first + 补导出面声明；ratchet 改离线校验+在线实测双件套（仿 bundle-size）；worktree 改主仓平级外部目录 + 在飞交叉披露；H1 早期人验前移 + Cypress harness 前置；mission description 补沿用指针/variant 修正/commands 补齐；R.0 收敛判据可判定化 + 轮次上限 + 升级分支；Mermaid 依赖修正 |
| R2   | fresh 子代理（review-only，记录 `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r2.md`） | `revised`（1 新 Blocker N-1 + 2 Major + 5 Minor；R1 8B 中 7 全 PASS、1 部分 PASS） | G2/G4 公式方向勘正（统一时间口径、倍速=基线/新引擎）；mission exitCriteria 同步 G1-G4；Mermaid 断链修复；worktree 循环表述/P5 落地归属/Plan 列规则补齐                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| R3   | fresh 子代理（review-only，记录 `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r3.md`） | `revised`（0B/1M/4m）                                                              | 4 处「横切 5」错位指针归位（→横切 3）+ 4 Minor 全修                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| R4   | fresh 子代理（review-only，记录 `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r4.md`） | `revised`（残留 1 Minor + r3 附录失真勘正）                                        | P5 可行分支落地归属补入正文；r3 记录失真附录去除                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| R5   | fresh 子代理（单点确认，记录 `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r5.md`）    | **`approved`**                                                                     | 两点 PASS——共识达成，roadmap 进入可执行状态（2026-12-01）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
