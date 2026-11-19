# E3 批量迁移 Wave 6（批次 6：20 spec）

> Plan Status: completed
> Last Reviewed: 2026-11-19
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap E 轨道 E3（Wave 6 后继）
> Related: docs/plans/2026-11-19-e3-batch-migration-wave5-plan.md（completed）

## Purpose

E3 Wave 6：批次 6 迁移 20 个 spec（145→125），复用 Wave 1–5 能力面、codemod 与映射守则（含 Wave 5 keyPress 单插语义）；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除，台账 §5.5 续表续记。

## Current Baseline

- Wave 1–5 已收口并提交；存量 Playwright spec 145；flux 目录 105 spec（含 demo）；evaluate 债务以 `grep -c "TODO(migrate-debt)"` 注释出现次数为口径，批次 5 收口时全量 90 处。
- 迁移守则（Wave 1–5 实测，全部继续有效）：reload 禁用（hash 路由反弹隔离）；桌面 spec setViewportSize(1280,800)，mobile spec 镜像旧视口；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言或唯一属性选择器；toHaveText 不收 RegExp；keyboard.type 合成通道被 React value tracker 吞（fill 兜底或逐字符 press 走真实 CDP 桥）；**keyPress 单插语义**（批次 5 起：可打印键单 keyDown 携带 text，preventDefault 生效，无双插补偿需要）；CDP mouse 按压态 buttons=1；locator.evaluate→整页 ft.evaluate 债务登记；触摸类组件→ft.evaluate 内真实 TouchEvent 序列（16ms 步进）并登记债务；Base UI Checkbox 为 span[role=checkbox]（DOM 顺序与语义顺序核对）。
- 已知引擎级限制（登记在案，按守则绕行）：整文档导航中断 evaluate 通道（fresh-page 隔离不可得，用反弹 + 用例顺序裁决）；driver 无 locator.focus/right-button/hasText-filter/expect.poll 等价物（触发即修或守则绕行 + 债务登记）；**无 page.clock / timezoneId 能力**（review Minor-1 处置：replication-crm-customer-360 的 clock.install + timezoneId 用例不可判别移植——宿主时区即时区回归断言失效——该用例按 Failure Path 处置为不迁移并显式披露 + 债务登记，其余用例照常移植）；同路由重复 goto 作为状态复位可能被路由器 no-op 化（review Minor-2 处置：kanban-demo 迁移时先实证同路由 goto 行为，若 no-op 则改用 `/#/` 反弹复位）。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 6 新增 20 个 `.flux-spec.ts`；删除对应 20 个旧 spec（同 commit）。
- driver：仅补批次 6 实际触发缺口（触发即修，不改契约面）。
- docs：design doc §5.5 续表（批次 6）、roadmap 勘误数字（145→125）、daily log、受影响的基线/台账（scanner/knip/e2e-baseline-ledger）同步。

### Out Of Scope

- 其余 125 个 spec（Wave 7+）；visual/screenshot 类与 Playwright-infra 类（E4 前专项）；addInitScript/setInputFiles/download/touch 真桥（按批需要）；ai-widgets console 守卫恢复（挂 P1-MA9.2-001 AD-1 successor）。

## Goals

- 批次 6（20 spec）迁移全绿；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除（145→125）；台账续表 20 行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）。

## Failure Paths

| 编号               | 触发              | 行为                       | 可重试 | 表现         |
| ------------------ | ----------------- | -------------------------- | ------ | ------------ |
| w6-spec-unportable | spec 依赖未建能力 | 换入同复杂度替补并记录理由 | 是     | 名单勘误附注 |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果，oracle 复跑门控删除）。

## Execution Plan

### Phase 1 - 批次 6 迁移（20 spec）

Status: done
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 20）、删除对应 20 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] 批次 6 名单（0–1 命中且命中类型可迁移）：replication-ai-approval-trail、replication-ai-knowledge-chat、replication-ai-ticket-console、replication-crm-customer-360、replication-crm-opportunity-kanban、replication-doc-hitl-inbox、replication-doc-ocr-workbench、replication-iot-geofence-videowall、replication-iot-ota-rollout、replication-iot-telemetry-device、replication-mes-shopfloor-board、replication-mes-work-reporting、replication-wms-wave-picking、calendar-interaction-state、data-viz-interaction-state、mobile-bottom-panels、mobile-list-navigation、mobile-wheel-pickers、playground-entry-pages、kanban-demo。
- [x] 每 spec：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `pnpm test:flux --spec` 单独绿。
- [x] 20 个旧 spec oracle 复跑（真实结果 229 passed + 9 FAILED，8 红stash→HEAD 对照实证 pre-existing、1 红为 boardLive 修复解除 test.fail 棘轮的预期反转，逐条归因落 §5.5 续表）——确认后同 commit 删除（存量 125）。
- [x] 台账续表 20 行（债务计数按统一口径）+ 缺口回灌（如有 driver 契约修复）+ roadmap 勘误数字 + daily log + 基线同步（scanner/knip/e2e-baseline-ledger）。

Exit Criteria:

- [x] `pnpm test:flux --dir tests/e2e/flux` 全绿 ×3 exit 0（125 = 存量 105 + 批次 6 新增 20）。
- [x] 存量 Playwright spec 125；oracle 真实结果记录在案（§5.5 续表批次 6）。
- [x] 台账 + roadmap + daily log + 基线同步完成。

## Closure Gates

- [x] 所有 in-scope confirmed live defects 已修复（kanban boardLive effects 重绑修复 async 看板键盘层缺口本体）
- [x] 所有 in-scope confirmed contract drifts 已收敛（driver 本批零契约缺口；oracle 9 红逐条归因落档）
- [x] 行为/契约结果已达成：批次 6 迁移完成（新绿旧删同 commit 78c11471a）
- [x] 必要 focused verification 已完成（test:flux dir 125/125 ×3 pre-commit + ×1 post-commit 全绿；oracle 229+9 真实结果 + stash→HEAD 对照归因）
- [x] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift（audit 两轮核验：唯一不迁移用例 customer-360 timezone clock 为 review Minor-1 预裁决 Failure Path + 债务登记）
- [x] 受影响的 owner docs 已同步（§5.5 续表、roadmap 勘误、daily log、scanner/knip 基线、e2e-baseline-ledger 4 处结案注记、roadmap-scheduling 锚点）
- [x] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据（agent_2f48b81c：初轮 fail B1 e2e-baseline-ledger 未同步 + M1/M2 → 处置后二轮 approved 0B/0M；M-a 注记重复同轮修复）
- [x] `pnpm typecheck`（exit 0）
- [x] `pnpm build`（exit 0）
- [x] `pnpm lint`（exit 0）
- [x] `pnpm test`（17,248 全绿）
- [x] `pnpm check`（exit 0，scanner/knip 有意再登记带 notes，零未登记新红）

## Draft Review Record

- Reviewer / Agent: agent_a4bd469e（fresh session）
- Verdict: pass-with-minors（0 Blocker / 0 Major / 2 Minor，全部处置入 Current Baseline 已知限制段）：Minor-1 clock/timezone 缺口显式披露（customer-360 clock 用例不迁移 + 债务登记）；Minor-2 kanban-demo 同路由 goto 复位行为迁移时实证。
- Rounds: 1

## Closure Audit Record

- Round 1（agent_2f48b81c，fresh session）：**fail**——B1 e2e-baseline-ledger 基线同步项点名未交付（4 处旧红条目对已删 spec 无注记）+ M1 §5.5 两行旧用例口径虚高（`test.fail` 为用例内修饰：kanban-demo 7 非 8、crm-opportunity-kanban 10 非 11）+ M2 归因措辞歧义。处置：ledger 4 处结案注记（plan-863 留档先例）+ §5.5 段落与两行勘误 + daily log 补记。
- Round 2（同 agent 复审）：**fail**——M1 表行勘误因 prettier 重排表格列宽致替换静默未命中（claim-vs-reality）+ M-a :87 注记重复。处置：按重排后实际字面替换表行 + 去重。
- Round 3（同 agent 复审）：**approved（0 Blocker / 0 Major）**——B1/M1/M2/M-a 全部核验落地，强度无降级、无静默降级、数字对账一致。

## Deferred But Adjudicated

### E3 剩余批次（约 125 spec，含 visual/screenshot/addInitScript/setInputFiles/download/touch/clipboard/axe 类）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: Wave 6 明确为批次 6；visual/infra 类需截图通道与 helper 退役专项（E4 前置），addInitScript/setInputFiles/download/touch 桥未建。
- Successor Required: `yes`
- Successor Path: E3 Wave 7..N plan；visual/infra 专项 plan（E4 前）

### ai-widgets console 零错误守卫恢复（继续挂起）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 挂起条件未解除——P1-MA9.2-001 第 5 成员（ai-chat invoke-model 契约）live 核验仍 open（plan 748 Deferred，successor = AD-1）。
- Successor Required: `yes`
- Successor Path: AD-1 invoke-model 契约专项落地后，在 `tests/e2e/flux/ai-widgets-button-actions.flux-spec.ts` 补回 console 零错误断言

## Non-Blocking Follow-ups

- Wave 2 回灌的缺口（Locator.focus/遮挡检测/keyboard.type 双插/getByRole 语义）：批次 6 实际触发时修复，否则守则绕行。
- CDP 拖拽按钮态修复无独立判别单测（批次 5 登记）：触发时补判别单测。
