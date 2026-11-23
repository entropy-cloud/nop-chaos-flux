# E3 批量迁移 Wave 12（特殊桥能力建设 I：initScript / clipboard / download 三桥 + 19 spec 迁移）

> Plan Status: active（draft review pass iteration 1 后激活）
> Last Reviewed: 2026-11-22
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账批次 11 Deferred）、roadmap docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E3（Wave 11 后继）
> Related: docs/plans/2026-11-22-e3-batch-migration-wave11-plan.md（completed）

## Purpose

E3 Wave 12：特殊桥依赖三桥能力建设——initScript（`Page.addScriptToEvaluateOnNewDocument`，runner 侧注册、下一次 goto/bounce 生效）、clipboard（`Browser.grantPermissions`，页内 `navigator.clipboard.readText`）、download（`Browser.setDownloadBehavior` + `Browser.downloadWillBegin` 事件捕获 `suggestedFilename`）——全部经既有 gateway 页→Node CDP relay 通道（real-input 同族先例），runner 侧落地、driver 侧暴露最小 API 面；随后迁移仅需这三桥的 19 个 spec（38→19）。旧 spec oracle 复跑真实结果记录后同 commit 删除；台账 §5.5 续表续记。剩余 17 特殊桥依赖 spec（visual/shotAssert 族 10 + clock/touch/axe/upload 族 6 + flux-bundle/xlang 留置 2 减本批触碰面）归 Wave 13+。

## Current Baseline

- Wave 1–11 已收口并提交（HEAD 4671ceb4d）；存量 Playwright spec 38（36 特殊桥依赖 + flux-bundle 留置 1 + xlang-debug 留置 1）；flux 目录 212 spec；evaluate 债务口径全量 304 处（2026-11-22 Wave 11 收口实测）。
- gateway 页→Node relay 既有通道：real-input.ts（CDP Input domain relay）为同族先例；runner CdpClient.send(method, params, sessionId) 为注册面。
- 迁移守则（Wave 1–11 实测，全部继续有效）：reload 禁用（bounce + unmount-poll 隔离）；桌面 spec 首行 `ft.setViewportSize(1280, 800)`（runner 无默认视口，批次 11 两处实证）；getByLabel→`[aria-label]`/label 关联选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；keyboard.type→fill/逐字符 press；keyPress 单插语义；真右键已补；SVG toBeVisible→computed-style + bounding-rect；共享页 overlay 离页前 Escape + focus 复位；指针拖拽→页内 PointerEvent 序列。
- 批次 12 名单（2026-11-22 能力面 grep 实测，19 spec 仅依赖 initScript/clipboard/download 三桥，零命中 shotAssert/axe/touch/upload/clock/emulateMedia/route/newContext 等其余特殊桥）：
  - initScript 族（9）：airtable-replica-interactions、antdpro-replica-interactions、designer-toast-hygiene、linear-issues-fetch-failure、linear-replica-interactions、notion-replica-interactions、replication-itam-asset-inventory、stripe-replica-interactions、taskflow-io-interaction-state。（审查勘误：replication-mall-sku-picker 的 addInitScript 命中为注释非实调，不入本批。）
  - clipboard 族（6）：code-editor、page-designer-ux-visual、scada-editor-interaction-correctness、text-icon-visual-fields（交集 initScript：linear/notion interactions）。审查披露：page-designer-ux-visual 与 scada-editor-interaction-correctness 的 clipboard 命中为用例标题/键序复制语义（DOM 断言，不经 navigator.clipboard）——此两 spec 不实际行使新 clipboard 桥，迁移时如实记录。
  - download 族（6）：download-action、print-designer（复核项已证实：`waitForEvent('download')` + `suggestedFilename()` 真调用）、replication-crm-sales-dashboard、replication-itam-depreciation-dashboard、replication-mall-distribution、replication-wms-stock-ledger。（审查勘误：stripe-replica-interactions 的 download 命中为注释——"RendererEnv 无 download 通道，语义模拟为终态"，非 download 依赖，经 initScript 入本批。）
  - 族计数与名单口径：19 = 9 initScript + 6 clipboard + 6 download − 交集（linear/notion/stripe）3；执行期任一 spec 实测发现未建能力依赖→Failure Path w12-spec-unportable（替补或裁决缓迁）。
- flux-bundle-built-dist 与 xlang-debug 留置（E4），不在名单。
- 断言强度铁律同前序批次：每 spec ≥1 升级点；终态无 DOM 判断（例外白名单不变）。

## Scope

### In Scope

- runner 侧（packages/flux-test-server）：三桥 gateway relay 端点（initScript 注册 / grantPermissions / download 捕获事件面），带判别单测。
- driver 侧（packages/flux-test-driver）：`FtGlobal` 新增 `addInitScript(source: string)`、`grantPermissions(origins, permissions)`、`waitForDownload()` 三 API + 类型 + 判别单测。
- `tests/e2e/flux/`：批次 12 新增 19 个 `.flux-spec.ts`；删除对应 19 个旧 Playwright spec（同 commit）。
- docs：design doc §5.5 续表（批次 12）、roadmap 勘误数字（38→19）、daily log、基线同步（scanner/knip 随 pnpm check 复验）。

### Out Of Scope

- visual/shotAssert 族（Page.captureScreenshot 像素级通道，Wave 13+）；clock/touch/axe/upload 桥（Wave 13+）；flux-bundle/xlang 留置（E4）；Playwright 删除（E4）；Console v2（E4）。

## Goals

- 三桥能力面落地（runner + driver + 判别单测）；批次 12 迁移 19 spec 全绿（38→19）；旧 spec oracle 复跑真实结果记录后同 commit 删除；台账续表 19 行 + 能力面记账。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）；M6 网关（跨仓库 BLOCKED）；shotAssert/axe/touch/upload/clock 能力建设（Wave 13+）。

## Failure Paths

| 编号                | 触发                                                     | 行为                                                   | 可重试 | 表现          |
| ------------------- | -------------------------------------------------------- | ------------------------------------------------------ | ------ | ------------- |
| w12-spec-unportable | 执行期发现 spec 依赖未建能力（实测漏判）                 | 换入替补或裁决缓迁并记录理由                           | 是     | 名单勘误附注  |
| w12-oracle-red      | 旧 spec oracle 复跑出现红                                | 与 e2e-baseline-ledger 逐条对账归因                    | 是     | §5.5 续表注记 |
| w12-bridge-gap      | 三桥实现与 Playwright 语义不等价（如 download 事件时序） | driver 触发即修 + 判别单测；不可等价面按裁决披露       | 是     | 记账行        |
| w12-init-timing     | initScript 注册晚于页面首次加载（bounce 前生效语义不符） | 注册提前至 spec session 建立、goto 前生效；守则落 §5.5 | 是     | 记账行        |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果；断言强度不降级，每 spec ≥1 升级点）。三桥能力面本身为测试基建契约，判别单测先行（恰红→绿）。

## Execution Plan

### Phase 1 - 三桥能力建设（runner + driver）

Status: pending
Targets: `packages/flux-test-server/src/`（gateway/bridge 端点）、`packages/flux-test-driver/src/`（ft.ts/types.ts）、各 `*.test.ts`

- Item Types: `Add | Proof`

- [ ] initScript 桥：driver `ft.addInitScript(source)` → gateway → runner `Page.addScriptToEvaluateOnNewDocument`；**launcher 侧首载时序 plumbing 为显式执行项**（`launcher.newPage` 现状立即导航——注册须先于首次导航生效：defer first navigation 或 session setup 传入 initScripts，审查 Major-1；linear-issues-fetch-failure / replication-itam-asset-inventory / taskflow-io / antdpro 四 spec 的 fetch mock 均要求首载生效）。Proof：判别单测——未注册时 hook 缺失恰红、注册后首载与 bounce 双路径生效绿。
- [ ] clipboard 桥：driver `ft.grantPermissions(origins, permissions)` → gateway → runner `Browser.grantPermissions`；页内 `navigator.clipboard.writeText/readText` 通路 Proof（未授权恰红→授权绿）。
- [ ] download 桥：runner `Browser.setDownloadBehavior({behavior:'allow', downloadPath: _tmp})` + `Browser.downloadWillBegin` 事件捕获；driver `ft.waitForDownload()` 返回 `{ suggestedFilename }`（Proof：真实 download action 触发恰红→桥绿）。runner cli `specTimeouts` 预留重 spec 注册（print-designer PDF 等待、replication dashboard 族可能超 30s 默认——审查 Minor-5，触发即注册）。
- [ ] 三桥单测全绿（vitest，flux-test-server + flux-test-driver 包内）。

Exit Criteria:

- [ ] 三桥判别单测恰红→绿（无桥时报错语义明确）；`pnpm --filter @nop-chaos/flux-test-server test` 与 `pnpm --filter @nop-chaos/flux-test-driver test`（或等价 turbo 面）全绿。

### Phase 2 - 批次 12 迁移（19 spec）+ oracle 复跑

Status: pending
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 19）、删除对应 19 个旧 spec、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [ ] 批次 12 名单 19 spec 逐个：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿。
- [ ] 旧 spec oracle 复跑（真实结果逐条记录；红项与 e2e-baseline-ledger 逐条归因）——确认后 19 个旧 spec 同 commit 删除（存量 19）。
- [ ] 台账续表（19 行 + 三桥能力记账）+ roadmap 勘误数字（38→19）+ daily log + 基线同步（scanner/knip 随 pnpm check 复验）。

Exit Criteria:

- [ ] `pnpm test:flux -- --dir tests/e2e/flux` 全绿 ×3 exit 0（231 = 存量 212 + 批次 12 新增 19；三轮全绿、瞬态失败逐条归因排除后不计入证据轮）。
- [ ] 存量 Playwright spec 19（19 删）；oracle 真实结果记录在案（§5.5 续表批次 12）。
- [ ] 台账 + roadmap + daily log + 基线同步完成。

## Closure Gates

- [ ] 所有 in-scope confirmed live defects 已修复
- [ ] 所有 in-scope confirmed contract drifts 已收敛
- [ ] 行为/契约结果已达成（三桥落地 + 批次 12 迁移完成：新绿旧删同 commit）
- [ ] 必要 focused verification 已完成（test:flux dir 全绿 ×3 + oracle 真实结果归因 + 三桥判别单测）
- [ ] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift
- [ ] 受影响的 owner docs 已同步
- [ ] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据
- [ ] `pnpm typecheck`（exit 0）
- [ ] `pnpm build`（exit 0）
- [ ] `pnpm lint`（exit 0）
- [ ] `pnpm test`（全绿）
- [ ] `pnpm check`（exit 0，零未登记新红）

## Draft Review Record

- Reviewer / Agent: agent_baf2fa9a（fresh session）
- Verdict: pass（iteration 1，0 Blocker / 1 Major / 5 Minor）——Major-1（initScript 首载时序 launcher plumbing 显式化）与 Minor-2/3/4/5（族计数勘误、stripe/print-designer 命中性质披露、specTimeouts 预留）已全部并入本计划。审查实证：launcher browser 级 CDP flatten sessions、gateway onRequest relay 先例、exit criteria 计数 212/38/231/19 全部 live 复核。

## Deferred But Adjudicated

### 剩余特殊桥依赖 spec（Wave 13+）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 17 spec 依赖 shotAssert（visual 族 ~10，Page.captureScreenshot 像素级通道）/ clock / touch / axe / upload 能力面，本批三桥不覆盖。
- Successor Required: `yes`
- Successor Path: Wave 13+ 按能力就位分批（clock/touch/upload/axe 一批、shotAssert 一批）；flux-bundle/xlang 留置 E4。

## Non-Blocking Follow-ups

- gantt-scale-today 硬编码 `2026` 年标签断言：2027 年前改为运行时派生（批次 8 登记）。
- SVG 可见性 driver 候选修复（批次 7 登记）：实际触发时修复 + 判别单测，否则守则绕行。

## Closure

Status Note: <<收口时填写>>

Closure Audit Evidence:

- Auditor / Agent: <<待 closure audit>>
- Evidence: <<待补>>

Follow-up:

- <<收口时填写或 no remaining plan-owned work>>
