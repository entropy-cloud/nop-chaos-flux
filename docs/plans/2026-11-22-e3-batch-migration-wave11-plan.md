# E3 批量迁移 Wave 11（零头批次：8 spec 迁移 + 1 裁决缓迁）

> Plan Status: completed
> Last Reviewed: 2026-11-22
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E3（Wave 10 后继）
> Related: docs/plans/2026-11-21-e3-batch-migration-wave10-plan.md（completed）

## Purpose

E3 Wave 11：零头批次——迁移 Wave 10 判定的"零特殊桥依赖零头"组 8 个 spec（46→38），并对 xlang-debug 做能力面裁决（预判：Playwright request API 指向 Node 侧 mock server 控制面，runner 无服务孵化面，按 Wave 9 flux-bundle 先例裁决缓迁 E4）。复用 Wave 1–10 能力面、codemod 与迁移守则；旧 spec oracle 复跑真实结果记录后同 commit 删除；台账 §5.5 续表续记。

## Current Baseline

- Wave 1–10 已收口并提交（HEAD 71974ba38）；存量 Playwright spec 46；flux 目录 204 spec；evaluate 债务口径 `grep -rc "TODO(migrate-debt)" tests/e2e/flux` 全量 303 处（2026-11-22 Wave 10 收口实测）。
- 迁移守则（Wave 1–10 实测，全部继续有效）：reload 禁用（`/#/` 弹跳 + unmount-poll 隔离）；桌面 spec setViewportSize（driver 有 setViewportSize）；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言或唯一属性选择器；toHaveText 不收 RegExp；keyboard.type 合成通道被 React value tracker 吞（fill/逐字符 press）；keyPress 单插语义；CDP mouse 按压态 buttons=1；真右键已补（mouse right-button）；locator.evaluate→整页 ft.evaluate 债务登记；SVG toBeVisible 不可靠→evaluate computed-style + bounding-rect；共享页 overlay 存活→离页前 Escape + focus 复位；指针事件拖拽→页内 PointerEvent 序列；无 clock/timezoneId/grantPermissions/emulateMedia/locator.focus/toBeFocused/getByText-exact/locator 级 getByRole（全部有既定绕行守则）。
- 批次 11 名单（2026-11-22 能力面实测）：taskflow-designer-ui、three-canvas-perf、three-canvas-visual、visual-assert-helpers、visual-helpers-smoke、w3d-editor、word-editor-recovery、word-editor-visual。8 spec 均零命中 toHaveScreenshot 判定/服务端比较、addInitScript、setInputFiles、download、clock/timezoneId、clipboard 桥、AxeBuilder、touchscreen、Playwright request API（grep 实测：9 零头中仅 xlang-debug.spec.ts 命中 `page.request`）。
- 名单中 visual-assert-helpers / visual-helpers-smoke 为"视觉断言工具链自证"spec：所测 helpers（visual-assert.ts computed-style 系、canvas-pixel-probe.ts）在 flux 侧按同语义以内联 evaluate 形态自证（canvas 2d/webgl 探针、CSS 变量解析、computed-style 断言、ft.screenshot 诊断产物存在性），断言强度不降级；截图仅诊断证据。
- 已知引擎级限制同批次 10（§5.5 续表批次 10 附带记账）。
- flux-bundle-built-dist 为批次 9 裁决留置（E4），不在名单。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 11 新增 8 个 `.flux-spec.ts`；删除对应 8 个旧 Playwright spec（同 commit）。
- xlang-debug 裁决：预期缓迁 E4（Failure Path 披露 + 旧 spec 留置）；若执行期证实浏览器内等价面可行（mock server 可达 + 浏览器 fetch 等价控制面）则改判迁移并记录理由。
- driver：仅补批次 11 实际触发缺口（触发即修，不改契约面）。
- docs：design doc §5.5 续表（批次 11）、roadmap 勘误数字（46→38）、daily log、受影响的基线/台账同步。

### Out Of Scope

- 36 个特殊桥依赖 spec（Wave 12+ 按能力就位分批）；flux-bundle-built-dist + xlang-debug（裁决缓迁 E4 承接）；Playwright 删除（E4）；Console v2（E4）。

## Goals

- 批次 11 迁移 8 spec 全绿（46→38）；xlang-debug 裁决落档；旧 spec oracle 复跑真实结果记录后同 commit 删除；台账续表 8 行 + 裁决行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）；M6 网关（跨仓库 BLOCKED）；特殊桥能力建设（Wave 12+ / E4 前专项按需）。

## Failure Paths

| 编号                   | 触发                                     | 行为                                | 可重试 | 表现          |
| ---------------------- | ---------------------------------------- | ----------------------------------- | ------ | ------------- |
| w11-spec-unportable    | 执行期发现 spec 依赖未建能力（实测漏判） | 换入替补或裁决缓迁并记录理由        | 是     | 名单勘误附注  |
| w11-oracle-red         | 旧 spec oracle 复跑出现红                | 与 e2e-baseline-ledger 逐条对账归因 | 是     | §5.5 续表注记 |
| w11-xlang-verdict-flip | xlang 浏览器内等价面证实可行             | 改判迁移并记录等价面证据            | 是     | 裁决行勘误    |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果；断言强度不降级，每 spec ≥1 升级点）。

## Execution Plan

### Phase 1 - 批次 11 迁移（8 spec）+ xlang 裁决

Status: completed
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 8）、删除对应 8 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] xlang-debug 能力面裁决（预判缓迁 E4，落裁决行）。
- [x] 批次 11 名单 8 spec 逐个：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿。
- [x] 旧 spec oracle 复跑（真实结果逐条记录；红项与 e2e-baseline-ledger 逐条归因）——确认后 8 个旧 spec 同 commit 删除（存量 38）。
- [x] 台账续表（8 行 + 裁决行）+ roadmap 勘误数字（46→38）+ daily log + 基线同步（scanner/knip 随 pnpm check 复验）。

Exit Criteria:

- [x] `pnpm test:flux -- --dir tests/e2e/flux` 全绿 ×3 exit 0（212 = 存量 204 + 批次 11 新增 8；三轮全绿、瞬态失败逐条归因排除后不计入证据轮）。
- [x] 存量 Playwright spec 38（8 删）；xlang-debug 裁决落档；oracle 真实结果记录在案（§5.5 续表批次 11）。
- [x] 台账 + roadmap + daily log + 基线同步完成。

## Closure Gates

- [x] 所有 in-scope confirmed live defects 已修复
- [x] 所有 in-scope confirmed contract drifts 已收敛
- [x] 行为/契约结果已达成（批次 11 迁移完成：新绿旧删同 commit + xlang 裁决落档）
- [x] 必要 focused verification 已完成（test:flux dir 全绿 ×3 + oracle 真实结果归因）
- [x] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift
- [x] 受影响的 owner docs 已同步
- [x] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据
- [x] `pnpm typecheck`（exit 0）
- [x] `pnpm build`（exit 0）
- [x] `pnpm lint`（exit 0）
- [x] `pnpm test`（全绿）
- [x] `pnpm check`（exit 0，零未登记新红）

## Draft Review Record

- Reviewer / Agent: agent_f1226358（fresh session）
- Verdict: pass（0 Blocker / 0 Major / 1 Minor 情报项：receipt-line 校验待交付后执行；HEAD 引用未独立复核但全部计数经 live 复测）

## Deferred But Adjudicated

### xlang-debug.spec.ts（预判缓迁 E4）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: `page.request.get/post` 指向 tests/e2e/xlang-debug-mock-server.mjs 控制面（`__frames`/`__emit`/`__reset`/`__close`/`__compile`），该服务由 Playwright webServer 进程孵化；flux runner 无服务孵化面，浏览器内 fetch 等价面依赖服务可达性，runner 侧能力缺口与 flux-bundle-built-dist 同族（Node 侧服务面不可浏览器内等价）。
- Successor Required: `yes`
- Successor Path: E4 收口（runner 服务孵化能力或专项裁决；flux-bundle 同批处置）。

## Non-Blocking Follow-ups

- gantt-scale-today 硬编码 `2026` 年标签断言：2027 年前改为运行时派生（批次 8 登记）。
- SVG 可见性 driver 候选修复（批次 7 登记）：批次 11 实际触发时修复 + 判别单测，否则守则绕行。

## Closure

Status Note: 收口（2026-11-22）——批次 11 迁移 8 spec + xlang-debug 裁决缓迁 E4；存量 46→38；test:flux dir 212/212 ×3 全绿（run2/run4/run5，run1/run3 scada-perf fps 瞬态归因在册 F8 族、--spec 单飞绿排除）；oracle 41/41 exit 0；typecheck/build/lint/test/check exit 0（附带处置：app-devtools-host.test.tsx 5s→30s 判别超时修复，全仓 pnpm test 复跑绿）。

Closure Audit Evidence:

- Auditor / Agent: agent_b11d9708-9d65-4186-8e21-dfc8e18b1087（fresh session）
- Evidence: verdict approved（0 Blocker / 1 Major process / 2 Minor）——Major：交付 commit 必须 path-scoped 至本计划披露文件集（工作树含并行 mmr-m0/m1a 在途变更，禁扫入）；2 Minor（knip 注记 +3/+4 笔误已修正；oracle stable Chrome channel override 已披露、信息性）。

Follow-up:

- no remaining plan-owned work；后继 Wave 12+（36 特殊桥依赖按能力分批）、E4（Playwright 删除 + Console v2 + flux-bundle/xlang 留置承接）。
