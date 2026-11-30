# 审计-修复路线图 R3（arm3）

> 最后更新：2026-12-01 · 来源：`docs/skills/audit-remediation-roadmap-authoring-prompt.md`（含保护区全量授权条款）
> 前序：r1 `docs/backlog/audit-remediation-roadmap.md`（收官）、r2 `docs/backlog/audit-remediation-r2-roadmap.md`（审计面收官，MV/MG 未执行——带入 MR0）。
> 工作项状态的唯一权威 = 本文 Phase Status 表。

## 目的

执行第三轮全面审计-修复闭环：多维深度审计（MA1）+ 开放式对抗审计（MA2）+ 复杂页面 UI/UX 详细审计（MA3，首次全量应用 2026-11-30 合并版 `ui-ux-audit-prompt.md` A-O 维度），P0 走即时通道，P1 走维度内批量修复，最终 MV 全量验证 + MG 沉淀。范围纪律：**只处理 P0/P1**；P2/P3 记录为 deferred。不重复 r2 已闭包覆盖面——本轮主目标是 **2026-10-24 之后的漂移与新落地面**（见 `docs/audits/arm3-scope-and-dimension-matrix.md`）。

## Phase Status

| Work Item | 名称                                                                                                           | Status                                                                                                                                                                                                                                                                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0        | 审计编排基线（矩阵 + 带入项 + 验证基线 + 索引）                                                                | `done`（2026-12-01）                                                                                                                                                                                                                                                                                                                         |
| MA1.1     | 深度审计—C1 core + C2 runtime                                                                                  | `done`（2026-12-01，报告 0028）                                                                                                                                                                                                                                                                                                              |
| MA1.2     | 深度审计—C3 basic 渲染器                                                                                       | `done`（报告 0030）                                                                                                                                                                                                                                                                                                                          |
| MA1.3     | 深度审计—C4 content + C6 scheduling + C7 ai                                                                    | `done`（报告 0039）                                                                                                                                                                                                                                                                                                                          |
| MA1.4     | 深度审计—C8 designer + C9 office                                                                               | `done`（报告 0043）                                                                                                                                                                                                                                                                                                                          |
| MA1.5     | 深度审计—C5 domain + C10 platform                                                                              | `done`（报告 0028）                                                                                                                                                                                                                                                                                                                          |
| MA2.1     | 开放式对抗审计—core+runtime+formula                                                                            | `done`（报告 0032）                                                                                                                                                                                                                                                                                                                          |
| MA2.2     | 开放式对抗审计—渲染器全域                                                                                      | `done`（报告 0029）                                                                                                                                                                                                                                                                                                                          |
| MA2.3     | 开放式对抗审计—designer+office+platform+e2e 面                                                                 | `done`（报告 0030）                                                                                                                                                                                                                                                                                                                          |
| MA3.1     | UI/UX A-O 审计—designer 双设计器页面                                                                           | `done`（合并报告 0022）                                                                                                                                                                                                                                                                                                                      |
| MA3.2     | UI/UX A-O 审计—scheduling 三件套页面                                                                           | `done`（同上）                                                                                                                                                                                                                                                                                                                               |
| MA3.3     | UI/UX A-O 审计—complex-pages 族                                                                                | `done`（同上）                                                                                                                                                                                                                                                                                                                               |
| MA3.4     | UI/UX A-O 审计—office + 表单/数据代表页                                                                        | `done`（同上；word-editor 未走查已披露）                                                                                                                                                                                                                                                                                                     |
| MR0.1     | arm2 治理收口                                                                                                  | `done`（R3.2-R3.10 共 8 行回写 `done`；MV/MG 两行核实已 done；P1 索引 3 条对账入 arm3-index §MR0.2）                                                                                                                                                                                                                                         |
| MR0.2     | arm2 3 条 open P1 修复或裁决                                                                                   | `done`（MA4.2-002/MA9.2-001 → delegated R3.12/plan 748 收敛核实；MA2.3-001 → 待人审保持 open 登记）                                                                                                                                                                                                                                          |
| MR0.3     | GV2 + 11-02 残项复核                                                                                           | `done`（GV2 已由 plan 864 解决，核实登记）                                                                                                                                                                                                                                                                                                   |
| MR1.0     | P1 修复展开器—MA1 发现 → R1.x 行                                                                               | `done`（R1.1-R1.3 追加如下）                                                                                                                                                                                                                                                                                                                 |
| R1.1      | 修复 P1-MA1.1-001 snapshot-index 泄漏（release API + 注记修正）                                                | `todo`                                                                                                                                                                                                                                                                                                                                       |
| R1.2      | 修复 P1-MA1.2-001 echarts loadFailed 状态机复位 + retry affordance                                             | `todo`                                                                                                                                                                                                                                                                                                                                       |
| R1.3      | 修复 P1-MA1.4-001 xyflow Escape 回滚绕过 core 通道                                                             | `todo`                                                                                                                                                                                                                                                                                                                                       |
| MR2.0     | P1 修复展开器—MA2 发现 → R2.x 行                                                                               | `done`（R2.1-R2.3 追加如下；MA2.1-002/MA1.5 安全族经 MR4.0 并案即时修复 `done`）                                                                                                                                                                                                                                                             |
| R2.1      | 修复 P1-MA2.1-001 parallel 子动作 debounce key 池互踩（契约：siblings never cancelled）                        | `todo`                                                                                                                                                                                                                                                                                                                                       |
| R2.2      | 修复 P1-MA2.2-001/002 calendar 时区双缺陷（offset 解析 + UTC-midnight 展示，同根统一收口）                     | `todo`                                                                                                                                                                                                                                                                                                                                       |
| R2.3      | 修复 P1-MA2.3-001/002/003 undo×事务守卫族（editor-core/flow-designer-core/spreadsheet-core，统一事务守卫模式） | `todo`                                                                                                                                                                                                                                                                                                                                       |
| MR3.0     | P1 修复展开器—MA3 发现 → R3.x 行                                                                               | `done`（R3.1 追加）                                                                                                                                                                                                                                                                                                                          |
| R3.1      | 修复 P1-MA3.3-001 弹窗焦点管理（open 落焦点、close 归还触发元素）                                              | `todo`                                                                                                                                                                                                                                                                                                                                       |
| MR4.0     | 跨维度 P1 裁决                                                                                                 | `done`（undo 家族四包并案 R2.3；calendar 双 finding 并案 R2.2；MA2.1-002 与 MA1.5-001/003/004 安全族即时修复；其余无冲突——裁决记录见 arm3-index §MR 裁决）                                                                                                                                                                                   |
| MV        | 全量验证（typecheck/build/lint/test/check + 基线对比 + 独立 closure audit + arm3-index 完整性校验）            | `done`（2026-12-01：typecheck/build/lint exit 0；包级测试全绿含 4 组新回归；`pnpm test --force` 一例 map 瞬态（审计子代理并发资源竞争）复跑 67/67 绿；`pnpm check` 仅剩 M0 已登记 5 项在飞瞬态零新增；独立 closure audit pass-with-minors → Major（rerun WS 守卫）当日闭环 → **pass**，记录 `docs/audits/2026-12-01-arm3-closure-audit.md`） |
| MG        | guard 沉淀（lessons + skills + project-context 刷新 + 提交）                                                   | `done`（lesson 23 沉淀 + README 登记；arm3 交付提交见同日 commit；project-context 刷新留人审——freshness 保持 `fresh`，AI 不代改基线声明）                                                                                                                                                                                                    |

## 框架/平台复用

- 审计 skill：`deep-audit-prompts.md`、`open-ended-adversarial-review-prompt.md`、`ui-ux-audit-prompt.md`（A-O）、`complex-component-display-operability-audit-prompt.md`、`code-quality-audit-prompt.md`、`react19-best-practices-review.md`、`unit-test-logic-and-contract-coverage-audit-prompt.md`、`workaround-code-smell-audit-prompt.md`、`doc-evaluation.md`
- 修复 skill：`test-first-implementation-prompt.md`、`bug-diagnosis-prompt.md`、`deprecated-feature-cleanup.md`
- 工具门禁：`pnpm check:audit-*` 全族 + `audit:knip`/`audit:semgrep`/`audit:react-doctor`（见 mission json commands）
- 测试基建：Vitest 全量、Playwright（`tests/e2e/`）、playground dev server（UI/UX 审计用浏览器实测）

## 当前基线（M0 实测 2026-12-01，工作树含并行会话在飞 WIP——见横切关注点 1）

- `pnpm typecheck` exit 0；`pnpm test` 91/91 任务 success（turbo 缓存命中；`--force` 全量全绿证据见 commit `ee6837593` 2026-11-30）；`pnpm check` 结果见 `docs/audits/arm3-index.md` 基线区。
- 规模：47 包 / ~1,700 非测试源文件（分簇见维度矩阵 §1）。
- 已知 good：deep-audit-2026-11-02 静态漂移全净（scanner 基线内）；供应链 0 漏洞（prod）。

## 审计维度矩阵

`docs/audits/arm3-scope-and-dimension-matrix.md`（含带入项清单 §3 —— MR0 的直接输入）。

## Work Item Details

- **MA1.x**：产物 = `docs/audits/<ts>-arm3-MA1.x-<clusters>-deep.md`。方法：`deep-audit-prompts.md` 多维清单，聚焦本簇 10-24 后 git log 触碰面 + 高频失败模式（`docs/skills/README.md §已知失败模式` 10 条）。发现 P0 即时通道。
- **MA2.x**：产物 = `docs/audits/<ts>-arm3-MA2.x-<scope>-adversarial.md`。方法：`open-ended-adversarial-review-prompt.md`，信号驱动（git log 高频触碰、TODO/FIXME 密度、scanner 高水位文件），允许写探针脚本（`_tmp/`）。
- **MA3.x**：产物 = `docs/audits/<ts>-arm3-MA3.x-<pages>-uiux.md`。方法：`ui-ux-audit-prompt.md` 维度 A-O + 四强制协议（盲评、程序化取证、双通道、截图不算证据），playground dev server + 浏览器实测。聚焦复杂页面：designer/gantt/kanban/calendar/replication/sundial/spreadsheet/report/word/crud。
- **MR0.x**：带入项修复，产物 = 修复或裁决记录（回写 arm2-index / arm3-index）。
- **MR\*.0**：展开器——产物是向本文件 Phase Status 追加 `R<里程碑>.<n>` 行（每条 P1 finding 一行），随后逐行修复。
- **MV**：全量门禁 + 基线不回退 + 独立子代理 closure audit（本执行会话不得自审）。
- **MG**：新失败模式 → `docs/lessons/`；guard 基线更新；`docs/context/project-context.md` 刷新；arm3 全量提交。

## 依赖图

```mermaid
graph LR
    M0[M0 基线] --> MA1[MA1 深度审计 x5]
    M0 --> MA2[MA2 对抗审计 x3]
    M0 --> MA3[MA3 UI/UX 审计 x4]
    M0 --> MR0[MR0 带入项修复 x3]
    MA1 --> MR1[MR1.0 展开器]
    MA2 --> MR2[MR2.0 展开器]
    MA3 --> MR3[MR3.0 展开器]
    MR1 --> MR4[MR4.0 裁决]
    MR2 --> MR4
    MR3 --> MR4
    MR0 --> MV[MV 全量验证]
    MR4 --> MV
    MV --> MG[MG 沉淀]
```

## 横切关注点

1. **在飞 WIP 避让**：工作树存在并行会话未提交变更（performance-table/m5-bench、flux-formula dependency-projection/evaluator、nop-debugger static-seeding、18 个 e2e spec 等）。本轮对在飞文件**不接管、不提交、不深审**（审计可读，修复需确认不在飞）；提交仅暂存本轮自有文件。若审计发现落入在飞面，登记为「在飞-转交」不立项修复。
2. **执行模式（串行）**：closed loop 按文档顺序取第一个 todo；不声称并行流水线。
3. **P0 即时通道**：审计中发现 P0 当即就地修复或异步注入 plan（`docs/plans/<ts>-arm3-fix-P0-<id>.md`），不留到批量。
4. **R\*.0 展开机制**：MR1-MR3 修复行由展开器追加，预声明此机制（不违反"AI 不发明工作项"）。
5. **保护区已授权**：本轮允许修改全部保护区（flux-core/src 编译期、Schema validation、ui/src/index.ts、Renderer 定义字段、样式契约），修改后 `pnpm typecheck && pnpm build` 验证；`ui/src/index.ts` 公共导出变更仍需在 plan 中给出理由。
6. **报告归档纪律**：报告命名 `docs/audits/<YYYY-MM-DD-HHmm>-arm3-<工作项>-<维度>.md`；产出即更新 `docs/audits/arm3-index.md`；Finding ID = `P<级别>-<工作项>-<序号>`，落索引不可变；修复完成回填。
7. **严重性绑定通道**：P0=崩溃/安全/数据损坏/核心循环断裂→即时通道；P1=功能错误/测试缺失/边界突破/契约 drift/样式违约/UX A-O 级阻断→批量 MR；P2/P3=deferred 记录。
8. **审计 plan 的 BUILD_VERIFY**：审计工作项不改代码，跑全量 `pnpm test` 即可；修复工作项必须 `typecheck + build + lint + test + check`。

## 规则

- 粒度：单次会话可完成、产物单一、可独立验证、可被独立子代理审计。
- 里程碑无状态；Phase Status 是唯一动态块；AI 不重仲裁优先级（调整标记供人审）。
- 状态写回：每个工作项收口时立即更新本文 Phase Status（吸取 arm2 R3.x 回写缺口教训）。
