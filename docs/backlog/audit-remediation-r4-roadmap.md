# 审计-修复路线图 R4（arm4）

> 最后更新：2026-12-02 · 来源：`docs/skills/audit-remediation-roadmap-authoring-prompt.md`（含保护区全量授权条款）
> 前序：r1 `docs/backlog/audit-remediation-roadmap.md`（收官）、r2 `docs/backlog/audit-remediation-r2-roadmap.md`（收官）、r3 `docs/backlog/audit-remediation-r3-roadmap.md`（2026-12-01 收官）。
> 工作项状态的唯一权威 = 本文 Phase Status 表。

## 目的

执行第四轮全面审计-修复闭环：多维深度审计（MA1，`deep-audit-prompts.md`）+ 开放式对抗审计（MA2，`open-ended-adversarial-review-prompt.md`）+ 复杂页面 UI/UX 详细审计（MA3，`ui-ux-audit-prompt.md` A–O 维度 + 四强制协议），P0 走即时通道，P1 经跨维度裁决后批量修复（MR），最终 MV 全量验证 + 独立子代理 closure audit + MG 沉淀。

范围纪律：**只修复 P0/P1**；P2/P3 记录为 deferred。不重复 arm3 已闭环的单一问题——本轮重点覆盖：

1. arm3 收官（2026-12-01）后的新增改动面（`flux-test-server` console 诊断/过滤、`flux-cli-perf` harness 等）；
2. arm3 MA3 未走查或深度不足的复杂页面（`word-editor`、`page-designer`、`print-designer`、`taskflow-designer`、`scada-editor`、`dashboard`、`pivot-table`、`debugger-lab`）；
3. 跨包深层状态机、生命周期、内存/事件泄漏、异步竞态与安全边界的开放式对抗深挖。

## Phase Status

| Work Item | 名称                                                                               | Status                                                                                                                                                                                                                  |
| --------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0        | 审计编排基线（roadmap + 维度矩阵 + 主索引 + 验证基线 + 在飞 WIP 避让表）           | `done`（2026-12-02）                                                                                                                                                                                                    |
| MA1.1     | 深度审计—核心管线与编译运行时（core/formula/compiler/action/runtime/react/i18n）   | `done`（P0×1, P1×2, P2×1）                                                                                                                                                                                              |
| MA1.2     | 深度审计—渲染器与领域/平台包（renderers-\*/ui/code-editor/print/test-server）      | `done`（P0×0, P1×1, P2×3, P3×3）                                                                                                                                                                                        |
| MA1.3     | 深度审计—设计器与办公套件（editor/flow/page/report/spreadsheet/word/debugger）     | `done`（P0×0, P1×5）                                                                                                                                                                                                    |
| MA2.1     | 开放式对抗审计—核心引擎、状态机与并发/生命周期边界                                 | `done`（P0×0, P1×3, P2/P3×4）                                                                                                                                                                                           |
| MA2.2     | 开放式对抗审计—复杂渲染器、设计器与平台安全/IO 边界                                | `done`（P0×1, P1×3, P2×2）                                                                                                                                                                                              |
| MA3.1     | UI/UX A–O 详细审计—办公与设计器复杂页（word/page/print/taskflow）                  | `done`（P0×0, P1×0, P2×3, P3×5）                                                                                                                                                                                        |
| MA3.2     | UI/UX A–O 详细审计—工业/数据/调试复杂页（scada-editor/dashboard/pivot/debugger）   | `done`（P0×0, P1×1, P2×6, P3×5）                                                                                                                                                                                        |
| MR1.0     | 跨维度 P1 裁决与修复展开器（去重并案，向 Phase Status 追加 `R<n>` 行）             | `done`（合计 P0×2 + P1×15：11 项 P1 与 2 项 P0 即时通道修复，4 剩余 P1 → R1–R4 全部修复）                                                                                                                               |
| R1        | 修复 P1-MA2.1-001 fragment/dialog 编译 snapshot-index 无界增长                     | `done`（强 Map + `ownerSnapshotIds` WeakMap 反向索引 + `releaseSnapshotsOfOwner` 接入 `schema-compiler.releaseSnapshots()` → `flux-runtime.dispose()`；确定性回收、零 GC 抖动、保持 `dialog-reopen-compile-once` 契约） |
| R2        | 修复 P1-MA2.1-002 plugin.afterAction 抛错未隔离（跳过兄弟/onError + 未处理拒绝）   | `done`（emitAfterAction try/catch → ctx.onActionError 路由；action-core 250 绿）                                                                                                                                        |
| R3        | 修复 P1-MA2.1-003 schema prepare effect 依赖 env identity → 每次宿主渲染全量重编译 | `done`（deps 收窄为 props.env.importLoader，对齐 compile memo 形状）                                                                                                                                                    |
| R4        | 修复 P1-MA3.2-001 dashboard Saved Layout 卡片 data/value 契约断裂（保存链路死）    | `done`（dashboard-demo json-view `data:`→`value:` 对齐 renderer 声明）                                                                                                                                                  |
| MV        | 全量验证（typecheck/build/lint/test/check + 独立子代理 closure audit）             | `done`（2026-12-03，经 arm5 MR0.1 独立 Round-3 冷复审 **`pass-with-minors`**，0 Blocking；详 `docs/audits/2026-12-02-arm4-closure-audit.md`）                                                                           |
| MG        | Guard 沉淀（lessons + daily dev log + roadmap 收官总结）                           | `done`（2026-12-03，32 条 P2/P3 全量登记入 `arm4-index.md`，归档与沉淀纳入 arm5 MG 统一收官）                                                                                                                           |

## 框架/平台复用

- 审计 skill：`deep-audit-prompts.md`、`open-ended-adversarial-review-prompt.md`、`ui-ux-audit-prompt.md`（A–O）、`complex-component-display-operability-audit-prompt.md`、`code-quality-audit-prompt.md`、`react19-best-practices-review.md`
- 修复 skill：`test-first-implementation-prompt.md`、`bug-diagnosis-prompt.md`
- 工具门禁：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test`、`pnpm check`
- 浏览器实测：playground dev server + Headless Chrome / Playwright 程序化取证

## 当前基线（M0 实测 2026-12-02）

- HEAD `74a21ef95`；`pnpm typecheck` 48/48 exit 0；`pnpm check` 含并行会话在飞 WIP 既有项（详 `docs/audits/arm4-index.md` 基线区）。

## 审计维度矩阵

`docs/audits/arm4-scope-and-dimension-matrix.md`

## Work Item Details

- **M0**：冻结基线（`typecheck` / `check`）、登记在飞 WIP 避让表、建立 `arm4-scope-and-dimension-matrix.md` 与 `arm4-index.md`。
- **MA1.1–MA1.3**：产物 = `docs/audits/2026-12-02-arm4-MA1.<x>-deep.md`。方法：`deep-audit-prompts.md` 多维清单，结合高频失败模式（`docs/skills/README.md §已知失败模式` 10 条）与静态扫描信号。发现 P0 走即时通道。
- **MA2.1–MA2.2**：产物 = `docs/audits/2026-12-02-arm4-MA2.<x>-adversarial.md`。方法：`open-ended-adversarial-review-prompt.md`，信号驱动 + 最小复现探针验证，拒绝猜测性 finding。
- **MA3.1–MA3.2**：产物 = `docs/audits/2026-12-02-arm4-MA3.<x>-uiux.md`。方法：`ui-ux-audit-prompt.md` A–O 维度 + 四强制协议（盲评、程序化取证、双通道、截图不算证据），启动 playground dev server 真实渲染走查。
- **MR1.0**：汇总 MA1–MA3 全部 P1 finding，去重、剔除误报与在飞-转交项，向本文 Phase Status 追加 `R1..Rn` 修复行，随后逐行执行先红后绿修复。
- **MV**：全量门禁复测 + 基线不回退 + 独立子代理 closure audit（执行会话不得自审）。
- **MG**：沉淀新发现到 `docs/lessons/`（如有新模式），更新 `docs/logs/2026/12-02.md`，完成路线图收官。

## 依赖图

```mermaid
graph LR
    M0[M0 基线] --> MA1[MA1 深度审计 x3]
    M0 --> MA2[MA2 对抗审计 x2]
    M0 --> MA3[MA3 UI/UX 审计 x2]
    MA1 --> MR1[MR1.0 裁决与展开]
    MA2 --> MR1
    MA3 --> MR1
    MR1 --> R[R1..Rn 批量修复]
    R --> MV[MV 全量验证 + 独立审计]
    MV --> MG[MG 沉淀收官]
```

## 横切关注点

1. **在飞 WIP 避让**：工作树存在并行会话未提交变更（`apps/playground/src/pages/performance-table*`、`packages/flux-formula/src/*`、`packages/flux-compiler/src/schema-compiler/static-analysis.ts`、`packages/flux-core/src/types/compiled-value-types.ts`、`scripts/bench/*`、`tests/e2e/flux/*` 等）。本轮对在飞文件**不接管、不覆盖、不提交**；若审计发现落入在飞面，登记为「在飞-转交」不立项修复。
2. **P0 即时通道**：审计中发现 P0（崩溃/安全/数据损坏/核心交互回路断裂）当即修复并补回归测试，不等 MR1.0。
3. **保护区已授权**：遵循 `audit-remediation-roadmap-authoring-prompt.md` 授权条款，允许修改保护区，修改后必须通过 `pnpm typecheck && pnpm build`。
4. **报告归档纪律**：报告命名 `docs/audits/2026-12-02-arm4-<工作项>-<维度>.md`；Finding ID = `P<级别>-<工作项>-<序号>`，统一落入 `docs/audits/arm4-index.md`。
5. **严重性绑定通道**：P0 = 崩溃/安全/数据损坏/核心回路断裂 → 即时修复；P1 = 功能错误/边界突破/契约漂移/样式违约/UX A–O 级阻断 → MR 修复；P2/P3 = deferred 记录。

## 规则

- 粒度：每个工作项可独立交付与验证。
- Phase Status 是唯一动态状态表；每完成一项立即写回 `done`。
- 独立 closure audit 必须由独立子代理完成，执行会话不得自审。
