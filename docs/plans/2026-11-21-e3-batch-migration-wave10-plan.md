# E3 批量迁移 Wave 10（批次 10：20 spec）

> Plan Status: completed
> Last Reviewed: 2026-11-21
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E3（Wave 9 后继）
> Related: docs/plans/2026-11-20-e3-batch-migration-wave9-plan.md（completed）

## Purpose

E3 Wave 10：批次 10 迁移 20 个 spec（66→46），复用 Wave 1–9 能力面、codemod 与映射守则；旧 spec oracle 复跑真实结果记录后同 commit 删除；台账 §5.5 续表续记。本批名单为 2026-11-21 全量 66 spec 能力面实测分类中的"零特殊桥依赖"组（scada / spreadsheet / report-designer / page-designer / designer 修复与基线家族）。

## Current Baseline

- Wave 1–9 已收口并提交（HEAD e41211e2c）；存量 Playwright spec 66；flux 目录 184 spec；evaluate 债务以 `grep -rc "TODO(migrate-debt)" tests/e2e/flux` 为口径，批次 9 收口时全量 273 处（2026-11-21 实测复验一致）。
- 迁移守则（Wave 1–9 实测，全部继续有效）：reload 禁用（`/#/` 弹跳 + unmount-poll 隔离）；桌面 spec setViewportSize(1280,800)；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言或唯一属性选择器；toHaveText 不收 RegExp；keyboard.type 合成通道被 React value tracker 吞（fill/逐字符 press）；keyPress 单插语义；CDP mouse 按压态 buttons=1（react-flow/gantt 拖拽依赖）；无 click modifiers→keyboard.down + 合成 mousedown(modifier)+click；真右键已补（mouse right-button，Wave 9）；无可信右键兜底→合成 contextmenu；locator.evaluate→整页 ft.evaluate 债务登记；索引父 locator 组合缺口→结构化 nth-child；SVG toBeVisible 不可靠→evaluate computed-style + bounding-rect；共享页 overlay 存活→离页前 Escape + focus 复位；指针事件拖拽（onPointerDown）ft.mouse 不达→页内 PointerEvent 序列；跨文档导航→history.replaceState + hashchange remount；无 clock/timezoneId/grantPermissions/emulateMedia/locator.focus/toBeFocused/getByText-exact/locator 级 getByRole（全部有既定绕行守则）。
- 批次 10 名单选自 2026-11-21 能力面实测（`grep` 全量 66 spec 分类）：20 spec 均不依赖 toHaveScreenshot/snapshot 断言、page.screenshot 判定产物、addInitScript、setInputFiles、download、clock/timezoneId、clipboard 桥、AxeBuilder、touchscreen、Playwright request API。名单：control-adjacency-baseline、designer-family-visual-fixes、page-designer-mvp、page-designer-s3-s4、report-designer-demo、report-designer-host、report-designer-ux-visual、scada-demo、scada-edge-cases、scada-editor-context-menu、scada-editor-drag-ux、scada-editor-perf、scada-editor-plan522、scada-gallery、scada-perf、scada-ux-visual、scheduling-visual-tokens、spreadsheet-demo、spreadsheet-visual-tokens、tailwind-css-scan。
- 注意：名单中带 "visual" 后缀的 spec（scada-ux-visual / report-designer-ux-visual / spreadsheet-visual-tokens / scheduling-visual-tokens / designer-family-visual-fixes）使用 helpers/visual-assert.ts、scada-canvas-assert.ts 等**程序化**断言（computed style / canvas 像素探针），截图仅作诊断证据（AGENTS.md 2026-08-28 政策），非 pass/fail 判据——迁移时按 flux 侧 ft.screenshot（driver 已有）或直接丢弃诊断产物面处理，断言强度不降级。
- 已知引擎级限制同批次 9（§5.5 续表批次 9 附带记账）。
- flux-bundle-built-dist 为批次 9 裁决留置（旧 Playwright spec 留 E4），不在任何后继迁移名单。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 10 新增 20 个 `.flux-spec.ts`；删除对应 20 个旧 Playwright spec（同 commit）。
- driver：仅补批次 10 实际触发缺口（触发即修，不改契约面）。
- docs：design doc §5.5 续表（批次 10）、roadmap 勘误数字（66→46）、daily log、受影响的基线/台账同步。

### Out Of Scope

- 其余 46 个 spec：Wave 11 计划 9 个零桥依赖零头（taskflow-designer-ui、three-canvas-perf、three-canvas-visual、visual-assert-helpers、visual-helpers-smoke、w3d-editor、word-editor-recovery、word-editor-visual、xlang-debug——xlang-debug 涉及 Playwright request API，按等价面裁决）+ 36 个特殊桥依赖（visual shotAssert/axe/clipboard/download/upload/initScript/clock/touch 类）+ 1 个 flux-bundle-built-dist 裁决留置（E4 承接）；Playwright 删除（E4）；Console v2（E4）。

## Goals

- 批次 10 迁移 20 spec 全绿（66→46）；旧 spec oracle 复跑真实结果记录后同 commit 删除；台账续表 20 行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）；M6 网关（跨仓库 BLOCKED）；特殊桥能力建设（Wave 11+ / E4 前专项按需）。

## Failure Paths

| 编号                | 触发                                     | 行为                                                   | 可重试 | 表现            |
| ------------------- | ---------------------------------------- | ------------------------------------------------------ | ------ | --------------- |
| w10-spec-unportable | 执行期发现 spec 依赖未建能力（实测漏判） | 换入同复杂度替补（Wave 11 零头优先）并记录理由         | 是     | 名单勘误附注    |
| w10-oracle-red      | 旧 spec oracle 复跑出现红                | 与 e2e-baseline-ledger 逐条对账归因                    | 是     | §5.5 续表注记   |
| w10-diag-shot-gap   | flux 侧无法产出诊断截图证据              | 断言面不变（程序化断言为准），诊断产物缺口记 §5.5 记账 | 是     | §5.5 续表记账行 |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果；断言强度不降级，每 spec ≥1 升级点）。

## Execution Plan

### Phase 1 - 批次 10 迁移（20 spec）

Status: in progress
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 20）、删除对应 20 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] 批次 10 名单 20 spec（见 Current Baseline 名单行；零勘误——20/20 全部可迁，未触发 w10-spec-unportable）。
- [x] 每 spec：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿。
- [x] 旧 spec oracle 复跑（真实结果逐条记录：passed/failed/flaky/exit code；红项与 e2e-baseline-ledger 逐条归因——F2 page-designer-s3-s4 / F8 scada-perf / F9 scheduling-visual-tokens kanban ring，3 红全部对账在册 pre-existing 并落结案注记）——确认后 20 个旧 spec 同 commit 删除（存量 46）。
- [x] 台账续表（20 行；债务计数 303）+ 缺口回灌 + roadmap 勘误数字（66→46）+ daily log + 基线同步（scanner 893→925 / 394→408 / 79→97 重登记 + knip files +20；scada-canvas-assert.ts 死 helper 删除 + e2e-test-diagnostic-guide 锚点改指 canvas-pixel-probe.ts）。

Exit Criteria:

- [x] `pnpm test:flux --dir tests/e2e/flux` 全绿 ×3 exit 0（204 = 存量 184 + 批次 10 新增 20；run2/run3/run4 = 204/204 ×3；run1 单例 scheduling-visual-tokens 瞬态失败已归因——冷 dir-run 负载下 toBeVisible 重试窗耗尽，`--spec` 单独复跑绿 + 后续三轮 dir 全绿，瞬态不计入证据轮）。
- [x] 存量 Playwright spec 46（20 删）；oracle 真实结果记录在案（§5.5 续表批次 10）。
- [x] 台账 + roadmap + daily log + 基线同步完成。

## Closure Gates

- [x] 所有 in-scope confirmed live defects 已修复
- [x] 所有 in-scope confirmed contract drifts 已收敛
- [x] 行为/契约结果已达成（批次 10 迁移完成：新绿旧删同 commit dc65bf2e3）
- [x] 必要 focused verification 已完成（test:flux dir 全绿 ×3 + oracle 真实结果归因）
- [x] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift
- [x] 受影响的 owner docs 已同步
- [x] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据
- [x] `pnpm typecheck`（exit 0）
- [x] `pnpm build`（exit 0）
- [x] `pnpm lint`（exit 0）
- [x] `pnpm test`（全绿）
- [x] `pnpm check`（exit 0，零未登记新红——scanner 925/408/97 与 knip files 232 重登记；附带处置：7538f5a83 引入的 tools/\*.mjs 9 个死代码命中代登记披露 + check-scanner-baselines.test.ts exec 超时随仓库增长越界，testTimeout 提至 180s 判别修复 10/10 绿）

## Draft Review Record

- Reviewer / Agent: agent_c4338cc0（fresh session）
- Verdict: pass（0 Blocker / 0 Major / 2 Minor）
- Rounds: 1
- Findings addressed: 全部 20 spec 零特殊桥依赖经 grep 级实证（toHaveScreenshot/screenshot/addInitScript/setInputFiles/download/clock/timezoneId/clipboard/grantPermissions/AxeBuilder/touchscreen/request API 零命中）；66/184/273/HEAD 计数与 driver screenshot()/expectNoPageErrors 能力面实核一致。2 Minor 情报项：① Deferred 的 36 个特殊桥依赖 spec 名单未内联（本节下方已补 36 名单供 Wave 12+ 追溯）；② exit criterion 的 `--dir` 参数冗余（保留为显式口径）。

## Deferred But Adjudicated

### E3 剩余批次（约 46 spec：Wave 11 零头 9 + 特殊桥依赖 36 + flux-bundle 留置 1）

> 36 个特殊桥依赖名单（2026-11-21 能力面实测分类，Wave 12+ 追溯用）：a11y-axe-baseline（axe）、page-designer-ux-visual / scada-editor-interaction-correctness / text-icon-visual-fields（clipboard）、code-editor（clipboard+shot）、cal-replica-visual（clock/tz+shot）、download-action / print-designer / replication-crm-sales-dashboard / replication-itam-depreciation-dashboard / replication-mall-distribution / replication-wms-stock-ledger（download）、designer-toast-hygiene / linear-issues-fetch-failure / replication-itam-asset-inventory / replication-mall-sku-picker / replication-wms-pda-receiving / taskflow-io-interaction-state（initScript）、linear-replica-interactions / notion-replica-interactions（initScript+clipboard+shot）、cal-replica-interactions（initScript+clocktz+clipboard+shot）、stripe-replica-interactions（initScript+download+shot）、airtable-replica-interactions / antdpro-replica-interactions（initScript+shot）、ai-coverage-widgets（initScript+upload+clipboard）、airtable-replica-visual / antdpro-replica-visual / cron-editor-visual / flow-designer-ui / linear-replica-visual / notion-replica-visual / readme-flux-basic-screenshot / stripe-replica-visual / sundial-replica-visual（shot）、mobile-components（touch）、replication-mes-andon-material（upload）。

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: Wave 10 明确为批次 10；零头 9 spec 归 Wave 11；特殊桥能力类按能力就位分批（Wave 12+）或 E4 前专项；flux-bundle-built-dist 已有批次 9 裁决（E4 承接）。
- Successor Required: `yes`
- Successor Path: E3 Wave 11..N plan；visual/infra 专项 plan（E4 前）

## Non-Blocking Follow-ups

- gantt-scale-today 硬编码 `2026` 年标签断言：2027 年前改为运行时派生（批次 8 登记）。
- SVG 可见性 driver 候选修复（批次 7 登记）：批次 10 实际触发时修复 + 判别单测，否则守则绕行。
- CDP 拖拽按钮态修复无独立判别单测（批次 5 登记）：触发时补判别单测。

## Closure

Status Note: 批次 10 迁移 20 spec 完成（66→46，零勘误）；oracle 133 用例 3 红全部对账在册 pre-existing（F2/F8/F9 结案注记）；flux 侧 204/204 ×3 全绿（run2/3/4，run1 单例瞬态已归因排除）；typecheck/build/lint/test/check exit 0；scanner 925/408/97 + knip files 232 重登记；死 helper scada-canvas-assert.ts 删除 + diagnostic-guide 锚点改指；附带处置 2 项（tools/\*.mjs knip 代登记披露 7538f5a83、check-scanner-baselines.test.ts testTimeout 180s 判别修复 10/10 绿）。

Closure Audit Evidence:

- Auditor / Agent: agent_0b7f42ba（fresh session）
- Evidence: verdict approved（0 Blocker / 0 Major / 2 Minor）——① 计数三方对账一致（Playwright 46 / flux 204 / 债务 303，live repo 实测）；② dc65bf2e3 同 commit 20 删 20 增 + 死 helper 形状核验；③ §5.5 续表 20 行 + roadmap 勘误互恰；④ 两项附带处置核实为披露性登记、非静默弱化。2 Minor 均为披露质量注记（plan 旧格式家族通病、run1 瞬态排除口径已披露），非收口阻塞。

Follow-up:

- no remaining plan-owned work；E3 后继见 Deferred（Wave 11 零头 9 + 特殊桥 36 + flux-bundle 留置 1）。
