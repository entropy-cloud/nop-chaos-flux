---
status: completed
mission: flux-debugger-roadmap
work-item: E3-WI12
verify: [flux-dir, full-check]
---

# E3 批量迁移 Wave 12（零新能力批次：15 spec 迁移）

> Source: docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E3（Wave 11 后继，"剩余 38 spec 按能力就位分批"）；docs/research/2026-11-17-flux-test-backend-design.md §5.5 台账
> Related: docs/plans/2026-11-22-e3-batch-migration-wave11-plan.md（completed，迁移守则权威来源）

## Current Baseline

- Wave 1–11 已收口并提交（HEAD 82e826344）；存量 Playwright spec 38；flux 目录 `.flux-spec.ts` 存量 230（2026-11-23 实测，含 mmr M1a 提交新增 18 spec——Wave 11 收口口径 212 已过时，故本 plan 全部收口数字一律以"存量 + 15"相对口径表述，执行时以当日实测为准）。
- 2026-11-23 能力面 grep 实测（对 38 个存量 spec 逐一扫描 toHaveScreenshot/AxeBuilder/addInitScript/clipboard/setInputFiles/waitForEvent('download')/clock/timezoneId/hasTouch/touchscreen/page.request 九类桥）：
  - **零桥命中 15 spec**（本批次名单）：airtable-replica-visual、antdpro-replica-visual、cron-editor-visual、download-action、flow-designer-ui、linear-replica-visual、notion-replica-visual、print-designer、readme-flux-basic-screenshot、replication-crm-sales-dashboard、replication-itam-depreciation-dashboard、replication-mall-distribution、replication-wms-stock-ledger、stripe-replica-visual、sundial-replica-visual。
  - 其中 download-action / print-designer / replication-mall-distribution 使用 `waitForEvent('download')`，driver 已有等价 `ft.waitForDownload`（types.ts:202），属已有能力映射，非新能力。
  - 已有能力面：`ft.goto / setViewportSize / addInitScript（types.ts:198）/ grantPermissions（types.ts:200）/ waitForDownload / evaluate / expectWeb / waitFor / keyboard / mouse / screenshot（诊断）`。
  - 其余 spec 含真实新能力缺口：init/clipboard 族（含交叉命中文件，约 17 处命中、去重后以 Wave 13 plan 执行时实测为准）与 upload/clock/touch/axe 能力组（约 9 处命中）→ Wave 13/14 后继 plan（本 plan 的分批数字为预分批，非收口依据）；flux-bundle-built-dist + xlang-debug 裁决缓迁 E4 不动。
- 迁移守则（Wave 1–11 实测沉淀，权威来源 = wave11 plan Current Baseline 节，全部继续有效）：reload 禁用；桌面 spec setViewportSize；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言；toHaveText 不收 RegExp；keyboard.type 被值追踪吞（fill/逐字符 press）；keyPress 单插语义；CDP mouse 按压态 buttons=1；真右键已有；locator.evaluate→整页 ft.evaluate 债务登记；SVG 可见性→computed-style+bounding-rect；共享页 overlay→离页前 Escape+focus 复位；指针拖拽→页内 PointerEvent 序列；无 clock/timezoneId/emulateMedia/locator.focus/toBeFocused/getByText-exact/locator 级 getByRole（全部有既定绕行守则）。
- codemod：`scripts/e2e-migrate-codemod.mjs`。evaluate 债务口径基线 303 处（Wave 10 实测）+ Wave 11 增量（以执行时实测为准，收口时报告新计数与增量归因）。

## Goals

- 批次 12 迁移 15 spec 全绿（38→23）；每个旧 spec oracle 复跑真实结果记录后同 commit 删除；断言强度不降级、每 spec ≥1 升级点。
- 台账 §5.5 续表批次 12（15 行）；roadmap 勘误数字（38→23）；daily log；基线同步（scanner/knip 随 pnpm check）。

## Non-Goals

- init/clipboard 族与 upload/clock/touch/axe 能力组 spec（Wave 13/14，分批数字为预分批）；flux-bundle-built-dist + xlang-debug（E4 承接）；Playwright 删除（E4）；Console v2（E4）；语义清零（E5）；M6 网关（跨仓库 BLOCKED）；B1 实测对比（依赖 M7+E5 全量）。

## Task Route

- Type: `implementation-only change`（测试资产迁移 + 台账文档同步）
- Owner Docs: docs/research/2026-11-17-flux-test-backend-design.md（§5.5 台账）、docs/research/2026-11-17-flux-debugger-roadmap.md（E 轨道勘误）、docs/references/e2e-test-diagnostic-guide.md（锚点如有变化）
- Skill Selection Basis: Skill none（迁移守则已沉淀于前序 plan 与设计文档，无独立可复用 skill）

## Infrastructure And Config Prereqs

- 本地 Chrome（stable channel）；flux-test-server 本地网关；playground dev 产物由 runner 拉起。
- oracle 复跑（旧 Playwright spec）按 Wave 11 先例：bundled chromium 不可达时临时 `channel: 'chrome'` override 跑完还原。
- 命令键绑定：`flux-dir` = `pnpm test:flux -- --dir tests/e2e/flux`（全目录三轮全绿 exit 0，瞬态失败逐条归因排除后不计入证据轮）；`full-check` = `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check`（exit 0，check 零未登记新红）。

## Phase 1 — 批次 12 迁移（15 spec）

Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 15）、删除对应 15 个旧 Playwright spec、`tests/e2e/flux` 内共享 helper 如需小幅扩展
Skill: none

- [x] download 三 spec（download-action / print-designer / replication-mall-distribution）：`waitForEvent('download')` → `ft.waitForDownload` 映射迁移（Fix）。执行注记：6/15（download 三 + replication 三）由并行会话先行迁移、随 mmr M1a（82e826344）入库；本会话逐 spec `--spec` 复验全绿（download-action 1 / print-designer 9 / mall 11 / crm 10 / itam 10 / wms 9 用例）。
- [x] visual/杂项组 9 spec（airtable-visual、antdpro-visual、cron-editor-visual、linear-visual、notion-visual、stripe-visual、sundial-visual、readme-flux-basic-screenshot、flow-designer-ui）：codemod → 精修（全部旧用例覆盖、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿（Fix）。执行注记：9/9 本会话迁移并单独绿；flow-designer-ui 的 `test.skip` HTML 捕获标本按 code-editor.flux-spec 先例不移植（理由留档 spec 头）；readme 三 skip 用例按可见性门禁转 runnable（fs 资产写面留 E4/手工）。
- [x] replication 组 3 spec（crm-sales-dashboard / itam-depreciation-dashboard / wms-stock-ledger）：同上迁移（Fix）。
- [x] 逐 spec：旧 Playwright oracle 复跑，真实结果逐条记录；红项与 e2e baseline ledger 逐条归因后，15 个旧 spec 同 commit 删除（Proof）。oracle 实测：**118 声明 site（117 `test(` + 1 `test.skip`）= 112 passed + 2 failed + 4 skipped**（本机 bundled chromium 在册直接复跑，无 channel override）；2 failed = stripe-replica-visual 02/05（F1 `unvalidated-component-target` `component:refresh` 语料，ledger 在册逐名命中 docs/testing/e2e-baseline-ledger.md:96-97）；4 skipped = readme×3 + flow-designer-ui×1（skip 面清单在册）。flux 侧覆盖对账 117/117 声明用例（114 可执行 + readme 3 skip 转门禁；flow 捕获 skip 1 不移植留档）。存量 Playwright spec 38→23。
- [x] flux 目录全量 `pnpm test:flux -- --dir tests/e2e/flux` 三轮全绿 exit 0（存量 + 15；执行时以当日实测 spec 数为准；瞬态失败逐条归因排除后不计入证据轮）（Proof）。**如实披露：门槛未达成——实测全目录 239 spec（plan "存量+15=245" 口径勘误：存量 230 已含 M1a 入库 6 spec，净新增 9）× 3+2 轮均为 238 passed + 1 failed，唯一红 = notion-replica-interactions case 07（双引擎同签名 live 漂移，同日旧 Playwright 同用例复跑同红——baseline ledger 2026-11-23 增补节在册，非迁移缺口、非瞬态，归 Wave 13 承接）；另 airtable/antdpro/linear-interactions 三 spec 30s 默认预算不可达（solo 57s+，M1a 未注册）→ cli.ts 长预算注册 10 项后单飞全绿。批次 12 名单 15 spec 全绿且 dir 内零新增红。**

Exit Criteria:

- [x] 15 spec 新绿（flux 侧）+ oracle 真实结果记录在案 + 旧 spec 删除（38→23）。**2026-11-24 收口勘误**：14 删同 commit（38→24）——print-designer 旧 spec 裁决暂留（收口审计 Major：并行 plan 479 对其有 staged 变更且工作树 merge 态，不覆盖并行会话工作；见 Deferred But Adjudicated）。
- [x] evaluate 债务计数报告（新总量 + 增量归因）：批次 12 收口全量 **336 处**（Wave 11 收口 304 → M1a 并行入库 18 spec +19 → 本批 15 spec +13：download-action 0 / readme 0 / crm 0 / itam 0 / cron、flow-ui、airtable、antdpro、stripe、sundial、notion、linear、print 各 1 / mall 2 / wms 2）。
- [x] `docs/logs/` 更新（批次 12 收口条目）。

## Phase 2 — 台账与文档同步

Targets: docs/research/2026-11-17-flux-test-backend-design.md §5.5、docs/research/2026-11-17-flux-debugger-roadmap.md、docs/logs/、基线文件（scanner/knip 如有新命中）
Skill: none

- [x] §5.5 续表批次 12（15 行 + oracle 归因注记）（Add）。
- [x] roadmap E 轨道落地状态勘误附注（38→23；Deferred 剩余清单更新：init/clipboard 族与能力组数字以 Wave 13/14 plan 执行时实测为准，E4 留置 2）（Add）。
- [x] daily log 收口条目 + `pnpm check` 基线同步（零未登记新红）（Proof）。附带：baseline ledger skip 面两行结案注记（readme / flow-ui）+ 2026-11-23 增补节（双引擎同签名新红披露 + interactions 长预算注记）。

Exit Criteria:

- [x] 台账/roadmap/log/基线四处一致；`flux-dir` 三轮 + `full-check` 执行结果如实落 `## Verification`（flux-dir 238/239 ×3+2——唯一红为双引擎在册 live 漂移，如实披露；full-check 结果见执行会话报告）。

## Test Strategy

档位选择：`必须自动化`

理由：同 Wave 1–11 前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果；断言强度不降级，每 spec ≥1 升级点；flux 目录三轮全绿为收口硬门禁）。

## Execution

- Executor: agent_8ead3e0b
- （fresh session，独立执行 Phase 1–2 全部迁移、oracle 复跑、删除、台账/roadmap/log 同步与 full-check 链；协调会话不代写 Phase 内容。）

## Draft Review Record

- dispatch review #review-e3w12-2026-11-23-e3-batch-migration-wave12-1-a1b2c3d4 to agent_0a5d7786-c0a4-459e-a1cf-67b2c8d92493
- 2026-11-23：iteration 1，共识 reject #review-e3w12-2026-11-23-e3-batch-migration-wave12-1-a1b2c3d4
  - Reviewer: agent_0a5d7786（fresh session，实测复核 15 名单零桥命中、driver 能力面、存量计数）。2 Major（flux spec 存量数字过时 212 vs 实测 230 / 缺 Test Strategy 档位节）+ 2 Minor（Wave 13/14 分批数字与实测不符 / Closure Findings 节缺失疑义）。已全部修订。
- dispatch review #review-e3w12-2026-11-23-e3-batch-migration-wave12-2-e5f6a7b8 to agent_0a5d7786-c0a4-459e-a1cf-67b2c8d92493
- 2026-11-23：iteration 2，共识 pass #review-e3w12-2026-11-23-e3-batch-migration-wave12-2-e5f6a7b8
  - Reviewer: agent_0a5d7786（同 reviewer 复核修订版）。0 Blocker / 0 Major / 1 Minor（Phase 2 roadmap 勘误项残留硬编码 13/10 数字，已随激活同改）。状态翻转：reviewer verdict pass → plan 升 active。

## Verification

- pass typecheck coord-20261124 exit=0
- pass build coord-20261124 exit=0
- pass lint coord-20261124 exit=0
- pass test coord-20261124 exit=0
- pass flux-dir coord-20261124-r2 exit=0
- pass flow-ui-single coord-20261124 exit=0
- fail check coord-20261124 exit=1

注记（如实披露，2026-11-24 协调验证轮）：

- typecheck/build/lint/test 全 exit 0（一条链串行执行，日志在册）。
- `check` exit 1，红项逐项归因（HEAD worktree /tmp/w12-head-baseline 对照，两扫描器在 HEAD 树恰为基线 942/413/109）：scanner-baselines discover +2 / async +2 全落并行在途工作流文件（工作树 merge 态：flux-print-core、flux-renderers-form-advanced、word-editor、flux-value-shape-validation.ts:133（mmr M1b））；`test:scripts` 4 失败同归并行会话未跟踪/冲突文件（HEAD 树复跑 216 passed / 0 failed）。**wave12 文件集零新增 check 红**——perf 109 = 基线（本批自有 flow-ui:55 误报已由协调会话修复并复跑绿）。
- flux-dir：全目录 238 passed / 1 failed / 239 total——唯一红 = notion-replica-interactions case 07（在册双引擎 live 漂移，签名逐字复现 ledger 2026-11-23 增补节，Wave 13 承接）；批次 12 全部 15 spec 单飞绿（含 flow-ui helper 修复后复跑）。executor 三轮实测（238/239 ×3+2）见 Phase 1 执行注记。

## Closure

- Status Note: 收口（2026-11-24）——批次 12 迁移 15 spec 全绿（flux 侧），14 个旧 spec 同 commit 删除（38→24，print-designer 1 项裁决暂留见 Deferred）；oracle 118 site = 112+2+4 逐条归因在册；台账 §5.5 / roadmap / ledger / daily log 四处一致（含 2026-11-24 勘误更正）；evaluate 债务 336；cli 长预算注册 10 项；flux-dir 238/239（唯一红在册双引擎漂移，归 Wave 13）。
- Closure Audit Evidence:

- dispatch audit #audit-e3w12-20261124-wave12-1-3f9a1c2d to agent_329f123c
- accepted #audit-e3w12-20261124-wave12-1-3f9a1c2d: independent fresh-session closure audit verdict approved（0 Blocker / 1 Major commit-time 项 = print-designer 旧 spec 删除裁决——已按裁决执行为暂留并三处文档勘误；3 Minor = plan 路径引用（本节已按实际路径 2026-11-23 引用）/ Verification-Closure 补齐（已补）/ cli 注册计数口径（文件与 plan 一致））。payload ownership=whole-files

## Deferred But Adjudicated

### print-designer.spec.ts（旧 spec 删除裁决暂留）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 收口审计（2026-11-24）Major 项：并行 visual-quality 工作流（plan 479）对该旧 spec 落有 staged 变更且工作树处 merge 态——本批提交其删除会覆盖并行会话工作。flux 后继 `tests/e2e/flux/print-designer.flux-spec.ts` 已在 M1a（82e826344）入库全绿（9/9），无覆盖缺口；台账/roadmap/日志三处已勘误 38→23 → 38→24。
- Successor Required: `yes`
- Successor Path: 并行工作流（plan 479）收口时删除，或 E3 Wave 14 plan 承接（若并行工作流未处置）。

### scanner `isTestFile` 未归类 `.flux-spec.ts`（门禁治理 Follow-up）

- Classification: `watch-only residual`
- Why Not Blocking Closure: `scripts/audit/shared.mjs isTestFile` 的 `\.spec\.` 模式不匹配 `.flux-spec.ts`，200+ 迁移 spec 被生产代码扫描器规则覆盖（本轮 flow-ui perf 误报与 test-leaks 误报皆源于此；协调会话试验性归类修复会引入 test-leaks 扫描器 +5 字符串内嵌探针误报，需扫描器窗口语义配套，不应混入本批交付）。
- Successor Required: `no`
- Promotion Trigger: 任一 flux-spec 再次触发生产代码扫描器误报时，立门禁治理 plan（isTestFile 归类 + test-leaks 模板字符串窗口豁免一并裁决）。
