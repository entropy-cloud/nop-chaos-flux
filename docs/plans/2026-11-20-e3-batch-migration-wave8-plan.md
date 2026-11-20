# E3 批量迁移 Wave 8（批次 8：20 spec）

> Plan Status: active
> Last Reviewed: 2026-11-20
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap E 轨道 E3（Wave 7 后继）
> Related: docs/plans/2026-11-20-e3-batch-migration-wave7-plan.md（completed）

## Purpose

E3 Wave 8：批次 8 迁移 20 个 spec（105→85），复用 Wave 1–7 能力面、codemod 与映射守则；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除，台账 §5.5 续表续记。

## Current Baseline

- Wave 1–7 已收口并提交（HEAD a7bc9ef26）；存量 Playwright spec 105；flux 目录 145 spec；evaluate 债务以 `grep -c "TODO(migrate-debt)"` 注释出现次数为口径，批次 7 收口时全量 195 处（2026-11-20 实测）。
- 迁移守则（Wave 1–7 实测，全部继续有效）：reload 禁用（hash 路由反弹隔离）；桌面 spec setViewportSize(1280,800)；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言或唯一属性选择器；toHaveText 不收 RegExp；keyboard.type 合成通道被 React value tracker 吞（fill 兜底或逐字符 press 走真实 CDP 桥）；keyPress 单插语义；CDP mouse 按压态 buttons=1（react-flow/resizable 拖拽依赖）；locator.evaluate→整页 ft.evaluate 债务登记；索引父 locator 组合缺口→结构化 nth-child；无 click modifiers 携带→keyboard.down + evaluate 合成或 mousedown(modifier)；SVG 元素 toBeVisible 失效→evaluate computed-style + bounding-rect 白盒（批次 7 登记 driver 候选修复，批次 8 触发时修复或绕行）；跨文档导航中断 evaluate 通道（query 变化→history.replaceState + hashchange remount）；无 clock/timezoneId/grantPermissions/emulateMedia；共享页 overlay 存活→离页前 Escape + focus 复位；`/#/` 弹跳复位 + unmount poll（stability 门可先于 React hashchange 返回）。
- 批次 8 名单选自能力面实测分类（2026-11-20 复测）：全部 20 spec 均不依赖 toHaveScreenshot/snapshot 断言、page.screenshot 产物、addInitScript、setInputFiles、download 事件、clock.install/timezoneId、clipboard 桥、AxeBuilder、touchscreen。gantt 家族 ×9 + debugger 家族 ×5（`__NOP_DEBUGGER_API__` 白盒用例，flux 引擎同内核通道天然可达）+ 设计器/lab 家族 ×6。
- 已知引擎级限制同批次 7（§5.5 续表批次 7 附带记账）。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 8 新增 20 个 `.flux-spec.ts`；删除对应 20 个旧 spec（同 commit）。
- driver：仅补批次 8 实际触发缺口（触发即修，不改契约面；SVG 可见性候选修复若触发按契修补 + 判别单测）。
- docs：design doc §5.5 续表（批次 8）、roadmap 勘误数字（105→85）、daily log、受影响的基线/台账同步。

### Out Of Scope

- 其余 85 个 spec（Wave 9+）；visual 断言类、axe 类、clipboard/download/fileUpload/initScript/touch 桥依赖类（E4 前专项或后续批次）；Playwright 删除（E4）；Console v2（E4）。

## Goals

- 批次 8（20 spec）迁移全绿；20 个旧 spec oracle 复跑真实结果记录后同 commit 删除（105→85）；台账续表 20 行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）；M6 网关（跨仓库 BLOCKED）。

## Failure Paths

| 编号                 | 触发                           | 行为                                                                                                   | 可重试 | 表现          |
| -------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------ | ------ | ------------- |
| w8-spec-unportable   | spec 依赖未建能力              | 换入同复杂度替补并记录理由                                                                             | 是     | 名单勘误附注  |
| w8-oracle-red        | 旧 spec oracle 复跑出现红      | 与 e2e-baseline-ledger 逐条对账归因（本批 diff 不触及 Playwright 面，红=在册 pre-existing 或转绿更正） | 是     | §5.5 续表注记 |
| w8-debugger-whitebox | debugger 白盒 API 用例语义漂移 | 按 `__NOP_DEBUGGER_API__` V2 契约（flux-test-driver installFt 同内核）正向改写，不降级                 | 是     | §5.5 续表     |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果）。

## Execution Plan

### Phase 1 - 批次 8 迁移（20 spec）

Status: completed
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 20）、删除对应 20 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] 批次 8 名单：gantt-bars-and-links、gantt-coverage-gaps、gantt-demo、gantt-drag-links-advanced、gantt-editor-and-keyboard、gantt-gt3-scroll、gantt-keyboard-advanced、gantt-scale-today、gantt-scroll-preservation、debugger、debugger-meta-diagnostic、debugger-m1-stability-snapshots、debugger-m4-why、debugger-m5-record-replay、node-title-subtitle-gap、editor-demos-ux-r10、designer-interaction-state、renderer-lab-interaction-state、renderer-lab-b-interaction-state、interaction-state-flow-designer。
- [x] 每 spec：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿。
- [x] 20 个旧 spec oracle 复跑（真实结果 147 passed + 1 skipped + 5 FAILED，4 红对账在册（F1×2/F2:147/F9:228，补结案注记）+ 1 红新披露 time-bomb（gantt 周窗硬编码失活，flux 运行时派生修复）落 §5.5 续表）——确认后同 commit 删除（存量 85）。
- [x] 台账续表 20 行（债务统一口径 236 处，本批新增 41）+ skip 台账行结案注记 + roadmap 勘误数字 + daily log + 基线同步（scanner 880/387/73 带 notes + knip +20/-2 + 2 死 helper 删除 + select-helpers 死导出移除）。

Exit Criteria:

- [x] `pnpm test:flux --dir tests/e2e/flux` 全绿 ×3 exit 0（165 = 存量 145 + 批次 8 新增 20）+ 批次 20 spec 单独复验全绿。
- [x] 存量 Playwright spec 85；oracle 真实结果记录在案（§5.5 续表批次 8）。
- [x] 台账 + roadmap + daily log + 基线同步完成。

## Closure Gates

- [ ] 所有 in-scope confirmed live defects 已修复
- [ ] 所有 in-scope confirmed contract drifts 已收敛
- [ ] 行为/契约结果已达成（批次 8 迁移完成：新绿旧删同 commit）
- [ ] 必要 focused verification 已完成（test:flux dir 全绿 ×3 + oracle 真实结果归因）
- [ ] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift
- [ ] 受影响的 owner docs 已同步
- [ ] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据
- [ ] `pnpm typecheck`（exit 0）
- [ ] `pnpm build`（exit 0）
- [ ] `pnpm lint`（exit 0）
- [ ] `pnpm test`（全绿）
- [ ] `pnpm check`（exit 0，零未登记新红）

## Draft Review Record

- Reviewer / Agent: agent_3f54bd94（fresh session）
- Verdict: pass-with-minors（0 Blocker / 0 Major / 1 Minor，已处置）
- Rounds: 1
- Findings addressed: Minor-1 批次家族计数口径勘误（gantt ×9 非 ×10、设计器/lab ×6 非 ×5，名单 20 不变）——已就地更正；其余基线计数（105/145/195）、批次 20 名单零特殊桥依赖零命名冲突、§5.5 批次 1–7 续表引用与算术全部实核一致。

## Deferred But Adjudicated

### E3 剩余批次（约 85 spec，含 visual 断言/axe/clipboard/download/fileUpload/initScript/touch 类）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: Wave 8 明确为批次 8；特殊桥能力类按能力就位分批（Wave 9+）或归 E4 前专项。
- Successor Required: `yes`
- Successor Path: E3 Wave 9..N plan；visual/infra 专项 plan（E4 前）

## Non-Blocking Follow-ups

- SVG 可见性 driver 候选修复（批次 7 登记）：批次 8 实际触发时修复 + 判别单测，否则守则绕行。
- CDP 拖拽按钮态修复无独立判别单测（批次 5 登记）：触发时补判别单测。
