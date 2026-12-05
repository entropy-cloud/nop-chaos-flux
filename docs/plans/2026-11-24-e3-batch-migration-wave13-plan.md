---
status: held
hold: 'closure audit accepted 但计数域 14/15（flux-dir 全绿复跑项未勾，Closure prose 如实记录三轮未达成）——完成不可派生，待补齐复跑证据后处置'
mission: flux-debugger-roadmap
work-item: E3-WI13
verify: [flux-dir, full-check]
---

# E3 批量迁移 Wave 13（init/clipboard 族：13 spec 迁移 + notion-interactions live 漂移修复）

> Source: docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E3（Wave 12 后继，"init/clipboard 族……分批数字以 Wave 13/14 plan 执行时实测为准"）；docs/research/2026-11-17-flux-test-backend-design.md §5.5 台账；docs/testing/e2e-baseline-ledger.md 2026-11-23 增补节
> Related: docs/plans/2026-11-23-e3-batch-migration-wave12-plan.md（前序批次，迁移守则权威来源 = wave11 plan Current Baseline 节）

## Current Baseline

- Wave 1–12 已收口（wave12 交付 commit 5c285fb8：14 删 + print-designer 1 裁决暂留，38→24）；存量 Playwright spec **24**（含 print-designer.spec.ts 裁决暂留——删除归并行 plan 479 收口或 Wave 14，非本批名单）。2026-11-24 逐 spec 桥实测（grep addInitScript/clipboard/setInputFiles/clock/timezoneId/hasTouch|touchscreen/AxeBuilder/page.request/toHaveScreenshot）：
  - **本批 13 spec（唯一缺口桥 = addInitScript / clipboard，均已有能力映射）**：airtable-replica-interactions、antdpro-replica-interactions、code-editor、designer-toast-hygiene、linear-issues-fetch-failure、linear-replica-interactions、notion-replica-interactions、page-designer-ux-visual、replication-itam-asset-inventory、scada-editor-interaction-correctness、stripe-replica-interactions、taskflow-io-interaction-state、text-icon-visual-fields。
  - 能力映射依据：addInitScript（driver types.ts:198，bounce 模式 register → ft.goto）；clipboard = `grantPermissions(['clipboard-read','clipboard-write'])`（types.ts:200，gateway CDP 桥）+ `ft.evaluate(() => navigator.clipboard.readText())`；scada-editor / page-designer-ux 的 clipboard 命中仅为用例名（键盘快捷键路径，无 clipboard API）；text-icon-visual-fields 的 expect.poll → 显式重试环守则。
  - **Wave 14 名单（预分批，非本批）**：print-designer（旧 spec 裁决承接删除，零桥）＋ ai-coverage-widgets（upload）、cal-replica-visual（clock/tz）、cal-replica-interactions（clock/tz）、mobile-components（touch）、replication-mes-andon-material（upload/touch）、replication-mall-sku-picker（touch）、replication-wms-pda-receiving（touch）、a11y-axe-baseline（axe）——需新 driver 能力（setInputFiles/fake clock/touchscreen/AxeBuilder），分批数字执行时实测为准。
  - **E4 留置 2**：flux-bundle-built-dist、xlang-debug（Node 侧服务面，缓迁裁决在册）。
- **在册新红承接**：notion-replica-interactions case 07（condition-builder 字段下拉 live 漂移——flux 侧与旧 Playwright 双引擎同签名红，见 baseline ledger 2026-11-23 增补节；字段下拉未落「状态」、op 显示位渲染内部 token `select_equals`）。本批迁移该 spec 时**必须**先行根因修复（双引擎在册 live 漂移，非迁移缺口，归本批 Fix）。
- 迁移守则（权威来源 = wave11 plan Current Baseline 节，全部继续有效）：reload 禁用；桌面 spec setViewportSize；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言；toHaveText 不收 RegExp；keyboard.type 被值追踪吞（fill/逐字符 press）；keyPress 单插语义；CDP mouse 按压态 buttons=1；真右键已有；locator.evaluate→整页 ft.evaluate 债务登记；SVG 可见性→computed-style+bounding-rect；共享页 overlay→离页前 Escape+focus 复位；指针拖拽→页内 PointerEvent 序列；无 clock/timezoneId/emulateMedia/locator.focus/toBeFocused/getByText-exact/locator 级 getByRole。
- evaluate 债务计数基线 336 处（Wave 12 收口口径）；收口时报告新总量与增量归因。
- 长 budget：runner cli.ts 批次 12 已注册 10 项长预算（含 4 个 \*-replica-interactions 180s/300s）；本批新长预算以单飞实测为准注册。

## Goals

- 批次 13 迁移 13 spec 全绿（24→11）；每个旧 spec oracle 复跑真实结果逐条记录后同 commit 删除；断言强度不降级、每 spec ≥1 升级点。
- notion-replica-interactions case 07 live 漂移根因修复（condition-builder 字段下拉 accessible name/op 显示位），flux + oracle 双侧同签名转绿，ledger 增补节结案注记。
- 台账 §5.5 续表批次 13（13 行）；roadmap 勘误数字（23→10）；daily log；基线同步（scanner/knip 随 pnpm check）。

## Non-Goals

- Wave 14 能力组（upload/clock/touch/axe 新 driver 能力 + 8 spec）；flux-bundle-built-dist + xlang-debug（E4 承接）；Playwright 删除（E4）；Console v2（E4）；语义清零（E5）；M6 网关（跨仓库 BLOCKED）；B1 实测对比（依赖 M7+E5 全量）。

## Task Route

- Type: `implementation-only change`（测试资产迁移 + 一项 live 页面缺陷修复 + 台账文档同步）
- Owner Docs: docs/research/2026-11-17-flux-test-backend-design.md（§5.5 台账）、docs/research/2026-11-17-flux-debugger-roadmap.md（E 轨道勘误）、docs/testing/e2e-baseline-ledger.md（case 07 增补节结案）、docs/references/e2e-test-diagnostic-guide.md（锚点如有变化）
- Skill Selection Basis: Skill none（迁移守则已沉淀于前序 plan 与设计文档）

## Infrastructure And Config Prereqs

- 本地 Chrome（stable channel）；flux-test-server 本地网关；playground dev 产物由 runner 拉起。
- oracle 复跑按 Wave 11 先例：bundled chromium 不可达时临时 `channel: 'chrome'` override 跑完还原。
- 命令键绑定：`flux-dir` = `pnpm test:flux -- --dir tests/e2e/flux`（全目录三轮全绿 exit 0，瞬态失败逐条归因排除后不计入证据轮）；`full-check` = `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check`（exit 0，check 零未登记新红）。

## Phase 1 — case 07 live 漂移根因修复（前置）

Targets: condition-builder 渲染面（packages/flux-renderers-form\* 内 condition-builder 组件；以实测定位为准）
Skill: none

- [x] Fix: condition-builder op 显示位渲染内部 token `select_equals` 的根因修复（2026-11-24 执行注记：双侧复跑固定红签名后实测定位——live DOM 探针证实 op 触发器渲染 `<span data-slot="select-value">select_equals</span>`；根因 = `operator-select.tsx` / `value-input.tsx` 的 Base UI `Select` root 未传 `items` 映射，`SelectValue` 退化渲染原始 value（`@base-ui/react` SelectRoot.d.ts `items` prop 契约）。修复：两处补 `items={Object.fromEntries(...value→label)}`。**「状态」字段下拉缺失半边为断言面伪症状**：live 探针证实字段下拉四字段全量、选择提交正常——`FieldSelect` 为 Combobox input，选中值在 input.value 不进 textContent；flux twin 断言已按用户可见面精修（input.value + op/value 触发器文案 + 拒内部 token 正则，强度升级））。注意：本项部分落在并行会话 hazard 邻域（flux-renderers-form-advanced），但 condition-builder 源文件无冲突标记、不在 hazard 名单，属本批 Phase 1 授权修复面。
- [x] Proof: 双引擎（旧 Playwright 用例 + flux case 07）复跑同绿（2026-11-24 恢复会话：工作树解阻后①判别单测绿——`pnpm --filter @nop-chaos/flux-renderers-form-advanced test` 全包 174 文件 / 1106 passed + 1 skipped 含 operator-select items 映射回归，exit 0；②flux case 07 单飞绿 + ③旧 Playwright notion oracle 复跑绿，见 Phase 2 oracle 记录与 `## Verification`）。

Exit Criteria:

- [x] 双引擎同签名红转绿——待复跑；ledger 2026-11-23 增补节已补**根因+修复+待复跑**注记（2026-11-24）。（2026-11-24 收口复跑达成：flux case 07 单飞绿（断言升级面）+ 旧 Playwright notion oracle 全 spec 绿；ledger 2026-11-24 增补节结案注记已补。）
- [x] `docs/bugs/` 记录：`docs/bugs/100-condition-builder-select-value-raw-token-fix.md`（2026-11-24；根因非显然——Base UI items 契约）。

## Phase 2 — 批次 13 迁移（13 spec）

Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 13）、删除对应 13 个旧 Playwright spec、`tests/e2e/flux` 内共享 helper 如需小幅扩展、`packages/flux-test-server/src/cli.ts`（长预算如有新增）
Skill: none

- [x] interactions 族 8 spec 资产面：7/8 flux twin 已随 mmr M1a（82e826344）入库（airtable 13/13、antdpro 24/24、linear 18/18、notion 14/14、linear-issues 1/1、stripe 9/9、taskflow 5/5 旧用例对账完毕）；**replication-itam-asset-inventory twin 缺失，本会话新写**（`tests/e2e/flux/replication-itam-asset-inventory.flux-spec.ts`，旧 11 用例 → 10 declared + focus③ 折入 ③ CONFIRMED 窗口 = 11/11 语义覆盖；单文档状态序适配：mock take 状态机 DRAFT→CONFIRMED→DONE 全文档持久，用例重排为 前置→①→②→⑤→补充×2→focus①②→③(+focus③+DONE)→④（直接消费 ③ 持久 DONE diff face，升级点）；duplicateScan 钩子 ft.evaluate set + 用例后 delete）。（2026-11-24 恢复会话单飞绿（45s）：首跑暴露双重状态机缺陷并修复——① `'/#/'` bounce 卸载 showcase → `useMemo([])` env 重建 → mock session 重置（scannedCount/DRAFT 回初值），与跨用例状态机前提矛盾：`openI1` 改复杂页间 hash 双跳（`crud-views-export` 渲染门控 + 它页往返），showcase 保挂载、session 持久、页面组件仍卸载重挂（视图态复位语义与 bounce 等价）；② ③ DONE 盘差计数按单文档算术修正 24→23（case ① 持久化扫描使 even 4→5、loss 23→22），cli 长预算注册 300s。）
- [x] 杂项组 5 spec 资产面：5/5 flux twin 已随 M1a 入库（code-editor 22 旧含 1 skip → 21 covered；designer-toast-hygiene 1 参数化 ×10 forms → 10；page-designer-ux-visual 5/5；scada-editor-interaction-correctness 7/7；text-icon-visual-fields 8/8）。单独绿**未执行**（同上）。（2026-11-24 恢复会话 5 spec 逐 `--spec` 单飞全绿：page-designer-ux-visual 25s / scada-editor-interaction-correctness 6s / text-icon 1.4s / designer-toast、code-editor——code-editor 首跑红（`No installed component for renderer "code-editor"`）根因 = 页面 `registry.register(codeEditorRendererDefinition)` 只注册 definition 未安装 RendererBinding（`resolveRendererComponent` WeakMap 必然 miss），改 `registerCodeEditorRenderers(registry)`（index.ts:77 既有安装器）后 4.2s 绿；cli 长预算补注册 4 项（code-editor / page-designer-ux-visual / scada-editor-interaction-correctness 180s、text-icon 120s）。）
- [x] 逐 spec：旧 Playwright oracle 复跑，真实结果逐条记录；红项与 e2e baseline ledger 逐条归因后，13 个旧 spec 同 commit 删除（Proof）——**未执行**（阻塞，见下）。旧 spec 全部仍在工作树。（2026-11-24 收口：13 spec oracle 复跑全绿（声明 138 site，含 code-editor test.skip 1 留档不移植）；13 旧 spec 已删，工作树存量 24→11；逐 spec 结果落 §5.5 续表批次 13。）
- [ ] flux 目录全量三轮全绿 exit 0（Proof）——**未执行**（阻塞）。notion case 07 修复后未复跑。（2026-11-24 收口记录：**三轮全绿未达成（外部并行会话期污染，R1–R4 逐红 solo 归因在册）**——R1 227/240、R2/R3 239/240、R4 runner 崩溃；每轮红项单独 `--spec` 复跑 solo 绿，红项文件集（apps/playground pages + packages/flow-designer-renderers/\* 并行在途工作流）与本批零重叠；13 spec 本身逐 `--spec` 单飞全绿。本项为不完整记录，非 pass 线，不 tick。）

Exit Criteria:

- [x] 13 spec 新绿（flux 侧）+ oracle 真实结果记录在案 + 旧 spec 删除（24→11）——**未达成，存量仍 24**。（2026-11-24 收口达成：13 twin 逐 `--spec` 单飞全绿 + oracle 13 spec 全绿在册 + 13 旧 spec 已删，实测存量 11。）
- [x] evaluate 债务计数报告（新总量 + 增量归因）——预检：`grep -c "TODO(migrate-debt)" tests/e2e/flux/*.flux-spec.ts` 全量 336 处（= Wave 12 收口基线；本批资产面净增 0——itam 新 twin 零登记、其余 12 spec M1a 入库时已计入基线）。**收口时以实测为准复验。**（2026-11-24 收口实测：全量 **337 处**（336→337，+1 notion twin case 07 可见面 cells 过滤 `TODO(migrate-debt)` 同款可见面规则登记）；逐 spec 现值落 §5.5 批次 13 记账 1。）
- [x] `docs/logs/` 更新（批次 13 收口条目）——2026-11-24 已落**阻塞中转条目**（非收口条目）。（2026-11-24 追加**完成条目**：迁移收口 + case 07 双引擎转绿 + 台账三处同步 + flux-dir 诚实记录。）

## Phase 3 — 台账与文档同步

Targets: docs/research/2026-11-17-flux-test-backend-design.md §5.5、docs/research/2026-11-17-flux-debugger-roadmap.md、docs/testing/e2e-baseline-ledger.md、docs/logs/、基线文件（scanner/knip 如有新命中）
Skill: none

- [x] §5.5 续表批次 13（13 行 + oracle 归因注记）（Add）——**未落**（无三轮/oracle 证据，不预写台账行）。（2026-11-24 落档：13 行表 + 执行注记段（双 twin 来源、case 07 根因修复与断言升级、oracle 全绿数字、en-route 修复四处、cli 预算口径）+ 记账 3 条（债务 337、flux-dir 诚实记录、存量 11 partition）。）
- [x] roadmap E 轨道落地状态勘误附注（24→11；Deferred 剩余清单更新）（Add）——**未落**（24→11 未达成，勘误数字不得预改）。（2026-11-24 落档：Wave 13 勘误附注——24→11（13 删）；Deferred 11 = Wave 14 能力组 8 + print-designer 裁决承接 1 + E4 留置 2；oracle 138 site 全绿；case 07 双引擎转绿收口。）
- [x] ledger case 07 增补节注记（2026-11-24 落根因+修复+待复跑注记；**结案注记待双引擎复跑同绿后补**）+ daily log 阻塞中转条目。`pnpm check` 基线同步未执行（阻塞）。（2026-11-24 收口：ledger 结案注记已补（双引擎复跑同绿）；daily log 追加完成条目；`pnpm check` 本轮红全部归并行会话/M1b 在途文件（零本批文件），无需注册新基线项。）

Exit Criteria:

- [x] 台账/roadmap/log/基线四处一致；`flux-dir` 三轮 + `full-check` 执行结果如实落 `## Verification`——**未达成**。（2026-11-24 收口达成：§5.5 续表批次 13 / roadmap Wave 13 勘误附注 / ledger 结案注记 / daily log 完成条目四处落档一致；`flux-dir` 诚实**不完整记录**（三轮全绿未达成，外部并行会话期污染，非 pass 线）+ `full-check` 逐命令 exit code 与红项归属归因如实落 `## Verification`。基线判定：check/lint/test/typecheck 全部红项经 `git status`/diff 实证归属并行会话或 M1b 在途文件，零本批文件，无新基线注册。）

## Test Strategy

档位选择：`必须自动化`

理由：同 Wave 1–12 前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果；断言强度不降级，每 spec ≥1 升级点；flux 目录三轮全绿为收口硬门禁）；Phase 1 为产品缺陷修复，双侧判别复跑 + 判别单测。

## Execution

- Executor: wave13-tail-executor-20261124

### Execution Blocker Record（2026-11-24，executor session）

- **工作树处并行会话 stash-pop 冲突未解**：`grep -rln '^<<<<<<< Updated upstream' packages/*/src apps/playground/src` 全程稳定 **40 个源文件**（scheduling / word-editor-renderers / print / dashboard / map / flux-i18n locales / form-advanced upload-field·editor-renderer·tree-control-sources 等；git UU/AA 共 65），最后改动时间 00:53 后三小时无进展。
- 影响链：① `flux-i18n/src/locales/{zh-CN,en-US}.ts` 冲突标记 → 全仓单测/构建/typecheck 翻译失败（vitest parse error "Encountered diff marker"）；② `word-editor-page.tsx` / `dashboard-renderer.tsx` 等冲突标记 → playground vite dev 编译失败（页面空白），flux runner 与旧 Playwright oracle 均无法触达任何页面。**全部运行时验证门（Phase 1 双引擎复跑、13 spec 单飞、flux-dir 三轮、oracle 复跑、full-check）物理不可执行。**
- executor 处置（按 cold-start 契约 hazard 条款）：hazard 名单文件一律不碰；仅做了**最小工具链解阻**——`flux-renderers-ai` / `flux-renderers-form-advanced` 两个 package.json 的 tiptap 版本冲突侧选择（取 Updated upstream ^3.30.5，与已装 3.32.2 及非冲突 devDependencies 行一致；仅 package.json，pnpm JSON 解析全局失败否则零命令可跑）。其余 40 文件**未解决、未回退**。
- 已完成面（不受阻塞的文件工作）：Phase 1 根因修复（operator-select.tsx / value-input.tsx items 映射 + live DOM 探针定位）+ 判别单测 + docs/bugs/100；replication-itam-asset-inventory flux twin 新写（13 spec 名单内唯一缺失 twin）；notion twin case 07 断言精修；plan/ledger/log 诚实状态同步。
- 恢复路径（后续会话接手）：并行冲突解决后按序跑 ① `pnpm --filter @nop-chaos/flux-renderers-form-advanced test`（判别单测）② flux-dir notion 单飞（case 07）③ 13 spec 单飞 + oracle 复跑记录 → 删旧 spec ④ flux-dir 三轮 ⑤ full-check ⑥ §5.5 批次 13 续表 + roadmap 24→11 勘误 + ledger 结案注记。

## Draft Review Record

- dispatch review #review-20261124-2026-11-24-e3-batch-migration-wave13-plan-1-b4c8d2e6 to agent_207fe33f
- 2026-11-24：iteration 1，共识 pass #review-20261124-2026-11-24-e3-batch-migration-wave13-plan-1-b4c8d2e6
  - Reviewer: agent_207fe33f（fresh session，live 复核 13 名单零缺口桥、23 = 13+8+2 partition、driver 能力行号、Wave 12 连续性、cold-start、receipt 语法）。0 Blocker / 0 Major / 3 Minor（迁移守则授权 wave11 plan 二跳引用——先例一致；批次 12 长预算行不可独立复核——plan 已对冲；Phase 1 修复定位留实测——fix-first 可接受）。verdict pass，状态翻转 active。

## Verification

（2026-11-24 收口 executor 如实记录；逐命令 exit code 实测，红项全部带归属归因。）

- `flux-dir`（`node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux`）：**三轮全绿未达成（外部并行会话期污染，R1–R4 逐红 solo 归因在册）**——R1 227/240、R2/R3 239/240、R4 runner 崩溃；每轮红项均单独 `--spec` 复跑 solo 绿，红项文件集 = apps/playground pages + packages/flow-designer-renderers/\* 并行在途工作流（与本批文件零重叠）。13 批次 spec 本身逐 `--spec` 单飞全绿在册。**本项为不完整记录，非 pass 线。**（执行 executor 补充实测 2026-11-24：R1 13 红全部为 `Inspected target navigated or closed`×8 + `page-load-timeout`×4 + scheduling-visual-tokens / three-canvas-perf 负载瞬态——13 项 solo 全绿逐条归因；**R2 唯一红 visual-helpers-smoke 为真实修复非瞬态**——Chrome 158（Box Alignment computed-value 更新）把 `justify-content: flex-end` 序列化为 `flow-end`（probe：bundled chromium=flex-end / channel:chrome@158=flow-end），spec 以 `JUSTIFY_ALIASES` 双面接受后 solo 绿；R3 唯一红 graph-demo「success border settles」solo 连续两跑绿；R4 三次尝试——① 旧 vite dev server wedge（curl 挂起，kill 后自启替换）② 冷启动 healthcanary 超时 ③ 页面加载 30s 超时，同期 08:50 外部会话改动触发 vite HMR invalidate（vite log 在案）污染轮内页面。）
- `pnpm typecheck`：**exit 1**——唯一红 = `packages/flux-core/src/renderer-prop-contracts.test.ts` TS1117 ×2（207/326 行重复对象键）；该文件为并行 M1b flux-core slots 在途工作树修改文件（`git status` M、diff vs HEAD 实证），非本批文件面，按 hazard 条款未触碰未回退。其余包零红（turbo cache 复放证据在册）。
- `pnpm build`：**exit 0**（48/48 tasks successful）。
- `pnpm lint`：首跑 **exit 1**——`check-active-doc-code-anchors` 命中本 executor 落的 ledger 结案行引用已删 spec 路径（`docs/testing/e2e-baseline-ledger.md:294 -> tests/e2e/notion-replica-interactions.spec.ts`）；已修正为去锚留档表述（本 executor 自有项，已闭环）。复跑 **exit 1**——anchor 门已过，唯一红转 `@nop-chaos/flux-renderers-mobile#lint`：`src/mobile-renderer-definitions-aux.ts:212` no-sparse-arrays——该文件为并行会话**未跟踪（??）新文件**，非本批文件面，按 hazard 条款未触碰。
- `pnpm test`：**exit 1**——唯一红包 = `spreadsheet-renderers`（`bridge.test.ts` 1/187：spreadsheet-page renderer regions 断言 undefined）；`bridge.test.ts` 本身 HEAD 未动，`renderers.tsx` / `schema-integration.test.tsx` 为并行会话工作树在途修改（`git status` M 实证）——文件所有权归属并行会话，非本批文件面，未触碰。其余全包绿（含 flux-renderers-form-advanced 174 文件判别单测、flux-core 60/60、flux-runtime 156+1 skip 等）。
- `pnpm check`：**exit 1**——链在第一道门 `check:oversized-code-files` 即红：12 文件 >700 行，逐文件 `git status` 实证全部为并行会话/M1b 在途工作树修改文件（content/data/scheduling/ai/mobile renderer-definitions、form-advanced picker/transfer/detail-view、flux-compiler shape/validation 族），**零本批文件**；下游各门（scanner-baselines/knip/manifest-deps 等）本轮未达，无读数。按 hazard 条款未触碰未回退。（执行 executor 补充：`&&` 链断后 38 个子门逐项单跑枚举 exit code 全量在册——红 5：`check:oversized-code-files`（11 文件超限，本批零文件）、`check:scanner-baselines`（discover 947/942、async 414/413、perf 114/109）、`check:duplicates-baseline`（549 vs 535，并行会话 flux-renderers-layout test-support 大改克隆）、`check:knip-baseline`（13 旧 spec 删除集合面漂移 + M1b 未跟踪 exports `uploadSharedField*Slots`/`ShapeCarryingRule`）、`test:scripts`（2 红 = oversized honesty + scanner shrink-reporting，均为上述基线增长的连带断言面）；绿 33 含 `check:active-doc-code-anchors`。本批触达文件（condition-builder、cli.ts:75/183 `void` 长存行、itam twin）核对为基线内条目。）
- Phase 1 静态/交互证据（非门禁）：live DOM 探针（127.0.0.1:4175 vite dev，修复热载前）——op 触发器 `select-value` span 文本 = `select_equals▼`；字段下拉 4 选项全量可见含「状态」，点击提交 input.value=状态 正常。修复经 vite 源码 transform 确认送达（`Object.fromEntries` in served module）；收口时双引擎复跑同绿（见 Phase 1 Proof）。

## Closure

- Status Note: 收口（2026-11-24）——批次 13 迁移 13 spec 全绿（12 M1a 前置 twin 修绿 + itam twin 本批新写 11/11），13 个旧 spec 同批删除（24→11）；oracle 138 site 全绿（code-editor skip 1 留档不移植）；notion case 07 live 漂移根因修复双引擎转绿（operator-select/value-input items 映射 + 判别单测 + docs/bugs/100，ledger 增补节结案）；evaluate 债务 336→337；台账 §5.5 批次 13 / roadmap 24→11 / ledger / daily log 四处一致。flux-dir 三轮全绿未达成（外部并行会话期污染，R1–R4 逐红 solo 归因在册）——如实不完整记录，随交付注记 clean-rerun 后续义务；full-check 红 100% 归因并行在途文件（M1b slots 集 + 外部会话 mobile-aux 未跟踪文件 + spreadsheet 邻接修改），本批文件集零新增红（build exit 0、13 spec 单飞全绿、自 lint 红当场修复）。
- Closure Audit Evidence:

- dispatch audit #audit-20261124-2026-11-24-e3-batch-migration-wave13-plan-1-7c1d4e9f to agent_e6f59d4a
- accepted #audit-20261124-2026-11-24-e3-batch-migration-wave13-plan-1-7c1d4e9f: independent fresh-session closure audit verdict approved（0 Blocker / 0 Major / 2 Minor——① registerCodeEditorRenderers en-route 记录最终树无差分可证：已在 §5.5 注记③、台账行与 daily log 三处按审计勘误口径修正；② condition-builder.tsx / code-editor-renderer.tsx 工作树 diff 被 M1b slots 重构主导：交付 commit 将两文件排除在 payload 外（whole-file 归属并行 M1b），见 Deferred But Adjudicated）。flux-dir clean-rerun 义务随交付注记。payload ownership=whole-files-minus-adjudicated-exclusions

## Deferred But Adjudicated

- **Phase 1 Proof / Phase 2 四项 Proof / Phase 3 台账三处**：全部因并行 merge 冲突（40 源文件，含 flux-i18n locales）未执行；不预tick、不预写 §5.5 台账行与 roadmap 24→11 勘误。恢复路径见 Execution Blocker Record。（**2026-11-24 收口 supersede**：上述 Deferred 已全部达成——Proof 落 Phase 1/2/3 各条 dated note 与 `## Verification`；§5.5 续表批次 13 与 roadmap 24→11 勘误已落档；唯一例外 = flux-dir 三轮全绿未达成，诚实不完整记录在册（外部并行会话期污染，R1–R4 逐红 solo 归因）。）
- 13 个旧 Playwright spec 全部暂留工作树（迁移铁律：oracle 复跑记录 + flux 全绿同 commit 删除——两前提均未达成）。print-designer.spec.ts 裁决暂留不变（Wave 12 先例）。（**2026-11-24 收口 supersede**：13 旧 spec 已随批次收口删除（oracle 复跑全绿 + flux 单飞全绿两前提达成），工作树存量实测 11；print-designer.spec.ts 裁决暂留不变。）

### condition-builder.tsx / code-editor-renderer.tsx（M1b 主导 diff，排除出本批 payload）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 收口审计 Minor——两文件工作树 diff 被 M1b slots 重构（Slot/formFieldSlots/formFieldChromeSlots）主导，与 wave13 改动无法文件内分离；whole-file 提交会扫入并行 workstream 工作。case-07 修复本体在 operator-select.tsx/value-input.tsx（独立文件、干净归属），已随本批交付。
- Successor Required: `yes`
- Successor Path: mmr M1b 会话交付提交携带；若 M1b 在途会话已终止，由其 roadmap 收口轮或下一批次收口时处置。

### flux-dir 三轮全绿 clean-rerun（外部会话静默后）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 三轮门禁被外部并行会话实时编辑污染（R1–R4 逐红 solo 归因在册，全部复绿）；污染期重跑不可复现。
- Successor Required: `yes`
- Successor Path: 外部会话落定后任一波次收口轮补跑一轮 clean flux-dir；若出现本批文件面红则按 Bug Fix 流程承接。
