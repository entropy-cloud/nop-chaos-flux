# E3 批量迁移 Wave 7（批次 7：20 spec）

> Plan Status: completed
> Last Reviewed: 2026-11-20
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap E 轨道 E3（Wave 6 后继）
> Related: docs/plans/2026-11-19-e3-batch-migration-wave6-plan.md（completed）

## Purpose

E3 Wave 7：批次 7 迁移 20 个 spec（125→105），复用 Wave 1–6 能力面、codemod 与映射守则；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除，台账 §5.5 续表续记。

## Current Baseline

- Wave 1–6 已收口并提交（HEAD dd02d6f40）；存量 Playwright spec 125；flux 目录 125 spec；evaluate 债务以 `grep -c "TODO(migrate-debt)"` 注释出现次数为口径，批次 6 收口时全量 152 处（2026-11-20 实测）。
- 迁移守则（Wave 1–6 实测，全部继续有效）：reload 禁用（hash 路由反弹隔离）；桌面 spec setViewportSize(1280,800)，mobile spec 镜像旧视口；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言或唯一属性选择器；toHaveText 不收 RegExp；keyboard.type 合成通道被 React value tracker 吞（fill 兜底或逐字符 press 走真实 CDP 桥）；keyPress 单插语义（可打印键单 keyDown 携带 text，preventDefault 生效）；CDP mouse 按压态 buttons=1；locator.evaluate→整页 ft.evaluate 债务登记；触摸类组件→ft.evaluate 内真实 TouchEvent 序列（16ms 步进）并登记债务；Base UI Checkbox 为 span[role=checkbox]。
- 批次 7 名单选自能力面实测分类（2026-11-20）：全部 20 spec 均不依赖 toHaveScreenshot/snapshot 断言、addInitScript、setInputFiles、download 事件、clock.install/timezoneId、clipboard 桥、AxeBuilder、touchscreen（该 7 类共约 35 spec 留 Wave 8+/E4 前专项）。
- 已知引擎级限制（登记在案，按守则绕行）：整文档导航中断 evaluate 通道；driver 无 locator.focus/right-button/hasText-filter/expect.poll 等价物（触发即修或守则绕行 + 债务登记）；无 page.clock / timezoneId 能力；同路由重复 goto 作为状态复位可能被路由器 no-op 化（先实证，no-op 则 `/#/` 反弹复位）。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 7 新增 20 个 `.flux-spec.ts`；删除对应 20 个旧 spec（同 commit）。
- driver：仅补批次 7 实际触发缺口（触发即修，不改契约面）。
- docs：design doc §5.5 续表（批次 7）、roadmap 勘误数字（125→105）、daily log、受影响的基线/台账（scanner/knip/e2e-baseline-ledger）同步。

### Out Of Scope

- 其余 105 个 spec（Wave 8+）；visual/screenshot 断言类、axe 类、addInitScript/setInputFiles/download/touch/clipboard 桥依赖类（E4 前专项或后续批次按能力就位）；Playwright 删除（E4）；Console v2（E4）。

## Goals

- 批次 7（20 spec）迁移全绿；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除（125→105）；台账续表 20 行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）；M6 网关（跨仓库 BLOCKED）。

## Failure Paths

| 编号               | 触发                      | 行为                       | 可重试 | 表现          |
| ------------------ | ------------------------- | -------------------------- | ------ | ------------- |
| w7-spec-unportable | spec 依赖未建能力         | 换入同复杂度替补并记录理由 | 是     | 名单勘误附注  |
| w7-oracle-red      | 旧 spec oracle 复跑出现红 | stash→HEAD 对照逐条归因    | 是     | §5.5 续表注记 |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果，oracle 复跑门控删除）。

## Execution Plan

### Phase 1 - 批次 7 迁移（20 spec）

Status: completed
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 20）、删除对应 20 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] 批次 7 名单（能力分类零特殊依赖且与 flux 目录无命名冲突）：ai-bubble-content、ai-bubble-visual、ai-chat-states、ai-chat、ai-widgets-demo、ai-widgets-fixture、component-handles、crud-demo、dashboard-demo、diff-demo、graph-demo、input-suggest、kanban-perf、linear-replica-keyboard、m1-responsive、m4-data、performance-table、form-sync-validation-focus、table-interaction-maturity、word-editor。
- [x] 每 spec：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `pnpm test:flux --spec` 单独绿。
- [x] 20 个旧 spec oracle 复跑（真实结果 124 passed + 28 FAILED，28 红逐条对账 e2e-baseline-ledger 全部在册 pre-existing：26 F1 console 守卫族 + 2 F7 45s 超时族，与本批 diff 无关，落 §5.5 续表）——确认后同 commit 删除（存量 105）。
- [x] 台账续表 20 行（债务计数统一口径 195 处，本批新增 43）+ 三处先行转绿结案注记（component-handles/crud-demo/ai-bubble-content corner-avatar）+ roadmap 勘误数字 + daily log + 基线同步（scanner 868/385/63 带 notes + knip +20/exports -2 + e2e-baseline-ledger 7 处注记 + flake-ledger/diagnostic-guide/perf-design/roadmap-scheduling 锚点随迁）。

Exit Criteria:

- [x] `pnpm test:flux --dir tests/e2e/flux` 全绿 ×3 exit 0（145 = 存量 125 + 批次 7 新增 20）；批次 7 的 20 spec 逐 spec 单独复验全绿 ×2。
- [x] 存量 Playwright spec 105；oracle 真实结果记录在案（§5.5 续表批次 7）。
- [x] 台账 + roadmap + daily log + 基线同步完成。

## Closure Gates

- [x] 所有 in-scope confirmed live defects 已修复（零 confirmed live defect——m4-data remount narrow 疑似项经证据裁决为 harness 伪影（use-breakpoint.ts:15-20 每挂载同步重读 matchMedia，§5.5 附带记账 2），watch-only 残余登记）
- [x] 所有 in-scope confirmed contract drifts 已收敛（driver 本批零契约缺口（批次 1–6 能力面 + 守则全部直接复用；缺口均按守则绕行 + TODO(migrate-debt) 登记，未改 packages/ 契约面））
- [x] 行为/契约结果已达成（批次 7 迁移完成：新绿旧删同 commit）（已达成：commit 73ef08657（新 20 spec 全绿 + 旧 20 spec 同 commit 删除，125→105））
- [x] 必要 focused verification 已完成（test:flux dir 全绿 ×3 + oracle 真实结果归因）（test:flux dir 145/145 ×3 exit 0 + 批次 20 spec 单独复验 ×2 全绿；oracle 124 passed + 28 FAILED 逐条对账在册（26 F1 + 2 F7）；收口后 table-interaction-maturity 死代码移除复验绿）
- [x] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift（无——疑似产品缺陷 1 项已裁决登记（非缺陷）；overlay 存活/焦点滞留登记 out-of-scope improvement（§5.5 附带记账 3））
- [x] 受影响的 owner docs 已同步（§5.5 续表、roadmap 勘误、daily log、scanner/knip 基线、e2e-baseline-ledger）（全部落地并经 audit claim-vs-reality 核验（design doc §5.5、roadmap、daily log、scanner 868/385/63 带 notes、knip +20/-2 + header counts 重同步、e2e-baseline-ledger 7 处、flake-ledger/diagnostic-guide/perf-design/组件锚点））
- [x] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据（agent_736db385（fresh session）：approved（0 Blocker / 0 Major / 2 Minor），2 Minor 已在 closure writeback 处置（knip header counts 重同步 + diagnostic-guide 表格注记入格））
- [x] `pnpm typecheck`（exit 0）（exit 0）
- [x] `pnpm build`（exit 0）（exit 0）
- [x] `pnpm lint`（exit 0）（exit 0）
- [x] `pnpm test`（全绿）（全绿）
- [x] `pnpm check`（exit 0，零未登记新红）（exit 0，零未登记新红）

## Draft Review Record

- Reviewer / Agent: agent_39adb6af（fresh session）
- Verdict: pass（0 Blocker / 0 Major / 0 Minor）
- Rounds: 1
- Findings addressed: 无——基线计数（125/125/152）、批次 20 名单零特殊桥依赖且零命名冲突、排除类 union 恰 35 spec、§5.5 续表引用与 145=125+20 算术全部实核一致。

## Closure Audit Record

- Round 1（agent_736db385，fresh session）：**approved（0 Blocker / 0 Major / 2 Minor）**——claim-vs-reality 全部实核（105/145 计数、cli 超时注册、基线/文档落地、门禁 exit 0）；用例对账精确（152 = 124 + 28，§5.5 逐行一致，债务 195 实测）；oracle 归因与台账 F1/F7 精确吻合；m4-data 裁决证据（use-breakpoint.ts:15-20）核验属实；3 个抽查 spec 无强度降级。Minor-1 knip \_header.counts 失同步、Minor-2 diagnostic-guide 表格注记出格——均已在 closure writeback commit 处置并复跑 pnpm check exit 0。

## Deferred But Adjudicated

### E3 剩余批次（约 105 spec，含 visual 断言/axe/clipboard/download/fileUpload/initScript/touch 类）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: Wave 7 明确为批次 7；特殊桥能力类按能力就位分批（Wave 8+）或归 E4 前专项。
- Successor Required: `yes`
- Successor Path: E3 Wave 8..N plan；visual/infra 专项 plan（E4 前）

## Non-Blocking Follow-ups

- Wave 2 回灌的缺口（Locator.focus/遮挡检测/keyboard.type 双插/getByRole 语义）：批次 7 实际触发时修复，否则守则绕行。
- CDP 拖拽按钮态修复无独立判别单测（批次 5 登记）：触发时补判别单测。
