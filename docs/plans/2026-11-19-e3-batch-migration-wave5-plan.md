# E3 批量迁移 Wave 5（批次 5：20 spec）

> Plan Status: completed
> Last Reviewed: 2026-11-19
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap E 轨道 E3（Wave 5 后继）
> Related: docs/plans/2026-11-19-e3-batch-migration-wave4-plan.md（completed；Wave 4 Deferred successor 承接）

## Purpose

E3 Wave 5：批次 5 迁移 20 个 spec（165→145），复用 Wave 1–4 能力面、codemod 与映射守则；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除，台账 §5.5 续表续记；并承接 Wave 4 两项移交（map-dark-redraw / theme-switcher 随迁；Wave 4 所称"ai-widgets console 守卫硬性承接项"经裁决为**条件承接项且条件未满足**——P1-MA9.2-001 ai-chat invoke-model 契约未落地，守卫继续挂起，见 Deferred）。

## Current Baseline

- Wave 1–4 已收口并提交；存量 Playwright spec 165；flux 目录 85 spec（含 demo）；evaluate 债务标记累计 45 处登记在案（§5.5 各批次续表）。
- 迁移守则（Wave 1–4 实测，全部继续有效）：reload 禁用（hash 路由反弹隔离，openDemoPage 走 `/#/` + stability 门）；桌面 spec 显式 setViewportSize(1280,800)；nth(i).locator(sub) 需属性选择器组合；toHaveText 不收 RegExp；getByRole string 全匹配；getByLabel→label 关联的属性选择器（label 文本定位 + 表单控件选择器）；expect.poll→显式重试环；locator(sel,{hasText})/filter({hasText})→父定位+子文本断言或唯一属性选择器；waitForTimeout→stability 门控/条件轮询；networkidle fire-and-forget→丢弃；locator.evaluate→整页 ft.evaluate 债务登记；keyboard.type 对受控输入不可用（fill 兜底）；toHaveValue/toHaveCSS 等 → expectWeb 对应或 computed-style 精确串比较；selectOption 已有驱动支持。
- Wave 4 遗留（本批承接裁决）：map-dark-redraw / theme-switcher（getByLabel）点名 Wave 5 处理；ai-widgets console 零错误守卫挂起条件——P1-MA9.2-001 第 5 成员（ai-chat invoke-model 契约）**仍未落地**（plan 748 Deferred→AD-1 successor，live 核验 2026-11-19 仍 open），故守卫继续挂起，本批不改。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 5 新增 20 个 `.flux-spec.ts`；删除对应 20 个旧 spec（同 commit）。
- driver：仅补批次 5 实际触发缺口（触发即修，不改契约面）。
- docs：design doc §5.5 续表（批次 5）、roadmap 勘误数字（165→145）、daily log。

### Out Of Scope

- 其余 145 个 spec（Wave 6+）；visual/screenshot 类与 Playwright-infra 类（E4 前专项）；addInitScript/setInputFiles/download/touch 桥（按批需要）；ai-widgets console 守卫恢复（挂 P1-MA9.2-001 AD-1 successor，不属本批能力面）。

## Goals

- 批次 5（20 spec）迁移全绿；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除（165→145）；台账续表 20 行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）。

## Failure Paths

| 编号               | 触发              | 行为                       | 可重试 | 表现         |
| ------------------ | ----------------- | -------------------------- | ------ | ------------ |
| w5-spec-unportable | spec 依赖未建能力 | 换入同复杂度替补并记录理由 | 是     | 名单勘误附注 |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果）。

## Execution Plan

### Phase 1 - 批次 5 迁移（20 spec）

Status: completed
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 20）、删除对应 20 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] 批次 5 名单（0–1 命中且命中类型可迁移）：w2b-date-family、w3a-w3b-layout-action-family、w4b-process-display-family、event-prevention、resizable-layout、m5-mobile-showcase、taskflow-tree-ux-r12、layout-family-enhancements、landing-bisheng-replica、form-ai-mobile-interaction-state、form-enter-ime-keyboard、interaction-state-flow-designer-v5、interaction-state-probe-template、renderer-lab-c-interaction-state、mobile-gesture-lab、mobile-image-signature、scheduling-ux-r8、input-signature、theme-switcher（Wave 4 移交承接）、map-dark-redraw（Wave 4 移交承接）。
- [x] 每 spec：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `pnpm test:flux --spec` 单独绿。
- [x] 20 个旧 spec oracle 复跑（真实结果，含 pre-existing 红如再现，逐条勘误记录）——**oracle 复跑结果确认后删除才被允许**（复跑门控删除，非删除后补记），同 commit 删除（存量 145）。
- [x] 台账续表 20 行 + 缺口回灌（如有 driver 契约修复）+ roadmap 勘误数字 + daily log。

Exit Criteria:

- [x] `pnpm test:flux --dir tests/e2e/flux` 全绿（105 = 存量 85 + 批次 5 新增 20）。
- [x] 存量 Playwright spec 145；oracle 真实结果记录在案（§5.5 续表批次 5）。
- [x] 台账 + roadmap + daily log 完成。

## Closure Gates

- [x] 所有 in-scope confirmed live defects 已修复
- [x] 所有 in-scope confirmed contract drifts 已收敛
- [x] 行为/契约结果已达成：批次 5 迁移完成（新绿旧删同 commit）
- [x] 必要 focused verification 已完成
- [x] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift
- [x] 受影响的 owner docs 已同步
- [x] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] `pnpm lint`
- [x] `pnpm test`（17,248 passed / 0 failed）
- [x] `pnpm check`（exit 0，新命中按规则登记 scanner/knip 基线）

## Draft Review Record

- Reviewer / Agent: agent_400a0f78（fresh session）
- Verdict: pass-with-minors（0 Blocker / 0 Major / 3 Minor，全部处置）：Minor-1 债务计数基数——批次 5 台账行落地时重数并写明计数口径；Minor-2 Purpose 已补"条件承接项且条件未满足"消解 Wave 4"硬性承接"措辞张力；Minor-3 oracle 复跑门控删除已显式写明。
- Rounds: 1

## Closure

Status Note: 已收口（2026-11-19）。独立 closure audit（fresh session，agent_26b0ea1a）verdict **approved**（0 Blocker / 0 Major / 3 Minor，Minor 均为已登记事项或本 commit 处置项）：审计会话独立复现 flux dir 105/105 全绿、145/105 计数核对、20 删 ↔ 20 增 1:1 对照、keyPress 判别单测审读（旧实现必红）、4 个新 spec 强度对照抽查（theme-switcher / event-prevention / m5-mobile-showcase / map-dark-redraw，`git show HEAD~1:` 对照无降级）、台账/roadmap/daily log/baselines 一致性、Deferred 诚实性（P1-MA9.2-001 5th member live 核验仍 open → AD-1 successor）。

Closure Audit Evidence:

- Auditor / Agent: agent_26b0ea1a（fresh session，三件套输入）
- Evidence: verdict approved（0B/0M/3Minor）；独立复现 `node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux` 105 passed / 0 failed；计数 `ls tests/e2e/*.spec.ts | wc -l` = 145、flux 105；`git show --name-status HEAD` 20 D ↔ 20 A 对照；minor-3（Closure Gates 命令格）随本 writeback commit 勾选落定。

Follow-up:

- 见 Non-Blocking Follow-ups；无 remaining plan-owned work。

## Deferred But Adjudicated

### E3 剩余批次（约 145 spec，含 visual/screenshot/addInitScript/setInputFiles/download/touch/clipboard 类）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: Wave 5 明确为批次 5；visual/infra 类需截图通道与 helper 退役专项（E4 前置），addInitScript/setInputFiles/download/touch 桥未建。
- Successor Required: `yes`
- Successor Path: E3 Wave 6..N plan；visual/infra 专项 plan（E4 前）

### ai-widgets console 零错误守卫恢复（Wave 4 移交，继续挂起）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 挂起条件未解除——P1-MA9.2-001 第 5 成员（ai-chat invoke-model 契约）live 核验仍 open（plan 748 Deferred，successor = AI Debugger Copilot roadmap AD-1）；strict 诊断未消除前补回守卫即红。
- Successor Required: `yes`
- Successor Path: AD-1 invoke-model 契约专项落地后，在 `tests/e2e/flux/ai-widgets-button-actions.flux-spec.ts` 补回 console 零错误断言

## Non-Blocking Follow-ups

- Wave 2 回灌的缺口（Locator.focus/遮挡检测/keyboard.type 双插/getByRole 语义）：批次 5 实际触发时修复，否则守则绕行。
