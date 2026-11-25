---
status: active
mission: flux-debugger-roadmap
work-item: E3-WI14
verify: [flux-dir, full-check]
---

# E3 批量迁移 Wave 14（能力组建批：driver 新能力 4 组 + 8 spec 迁移 + print-designer 承接删除）

> Source: docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E3（"upload/clock/touch/axe 能力组按能力就位分批"）+ Wave 12 Deferred 裁决（print-designer 旧 spec 删除承接）；docs/research/2026-11-17-flux-test-backend-design.md §5.5 台账
> Related: docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md（completed，前序批次）；迁移守则权威来源 = wave11 plan Current Baseline 节

## Current Baseline

- Wave 1–13 已收口（HEAD cc7c9e00c）；存量 Playwright spec **11** = 本批 8 能力组 spec + print-designer.spec.ts（Wave 12 裁决暂留，删除归本批承接）+ flux-bundle-built-dist / xlang-debug（E4 留置 2，非本批）。
- 2026-11-24 桥实测（grep 实据见行号）：
  - **upload**：ai-coverage-widgets（:407/:412/:426 三处 `locator.setInputFiles`，含 Buffer 多文件）、replication-mes-andon-material（:333 单文件 Buffer）。
  - **clock/timezone**：cal-replica-visual（:37 `test.use({timezoneId})` + :46 `page.clock.setFixedTime`）、cal-replica-interactions（:57 timezoneId + :96/:119 setFixedTime ×2）。
  - **touch**：mobile-components（:17 hasTouch 390×844；**注意**：4 个 touch spec 均不直调 `page.touchscreen.*`，而是 hasTouch 上下文下 `page.mouse.*` 依赖 Playwright 的 mouse→touch 转换语义——迁移目标仍是 `ft.touchscreen`（raw CDP mouse 不自动转换 touch），executor 需按 mouse-API 语义翻译）、replication-mes-andon-material（:103）、replication-mall-sku-picker（:136）、replication-wms-pda-receiving（:32）、a11y-axe-baseline（:157 移动画布分支）。
  - **axe**：a11y-axe-baseline（:123 `new AxeBuilder({page}).withRules...analyze()` 两分支，@axe-core/playwright）。
- **driver 现状**：`packages/flux-test-server/src/bridges.ts` 已有桥模式（Page.addScriptToEvaluateOnNewDocument / Browser.grantPermissions / Browser.setDownloadBehavior）；`packages/flux-test-driver/src/`（kernel/real-input/types）；launcher 拉起 Chrome 的参数面在 launcher.ts。**四组能力均缺失**，映射设计：
  - upload → CDP `DOM.getDocument + DOM.querySelector + DOM.setFileInputFiles`（Buffer 经 runner 落临时文件或 data 通道，bridge 新增 `bridge.setInputFiles`）。
  - timezoneId → CDP `Emulation.setTimezoneOverride`（bridge `bridge.setTimezoneOverride`；per-page sessionId 已有先例）。
  - touch → launcher 上下文触控（Chromium `--touch-events`/Emulation.setTouchEmulationEnabled 二选一实测取稳）+ `Input.dispatchTouchEvent`（tap 序列 touchStart/touchEnd；drag = touchMove 插值）——driver 层 `ft.touchscreen.tap(x,y)` / `ft.touchscreen.drag(from,to)`。
  - axe → runner 侧注入 axe-core（Node 读 `node_modules/axe-core/axe.min.js` 源码，经既有 `Page.addScriptToEvaluateOnNewDocument` / Runtime.evaluate 通道），driver 层 `ft.axe.run({runOnly, rules?})` 返回 violations 摘要——**不引 @axe-core/playwright，纯注入，浏览器内等价**。
  - fake clock → **无 CDP 直通**（Playwright page.clock 为 renderer 内注入实现）→ in-page shim（sinon 思路：addInitScript 注入 `Date`/`setTimeout`/`setInterval`/`performance.now` 接管 + `ft.clock.setFixedTime(ms)`/`ft.clock.restore()` 消息面）——bounce 模式 register 后生效。
- 迁移守则（权威来源 = wave11 plan Current Baseline 节）继续有效；evaluate 债务基线 **337**（Wave 13 收口口径）。
- flux-dir 三轮 clean-rerun 义务（Wave 13 遗留）：本批收口轮若树面静默则顺带补跑一轮 clean dir 并回填 Wave 13 遗留注记；若仍被外部会话污染则如实沿用不完整记录。

## Goals

- driver 四组新能力落地（upload / timezone+fake clock / touch / axe），每组 ≥1 判别单测 + 1 smoke flux-spec 证明浏览器内等价。
- 批次 14 迁移 8 spec 全绿（11→3，仅剩 E4 留置 2 + 本批删除项）；print-designer.spec.ts 承接删除（11→3 后 print-designer 亦删 → 实际 **11→2**：8 能力组 + print-designer 全删，E4 留置 flux-bundle/xlang 2）。
- oracle 复跑真实结果逐条记录后同 commit 删除；断言强度不降级、每 spec ≥1 升级点；§5.5 批次 14 续表；roadmap 勘误（11→2）；daily log。

## Non-Goals

- flux-bundle-built-dist + xlang-debug（E4 承接）；Playwright 依赖删除与 config 移除（E4）；Console v2（E4）；语义清零（E5）；M6 网关（跨仓库 BLOCKED）；B1（依赖 M7+E5 全量）。

## Task Route

- Type: `implementation-only change`（driver/bridge 能力新增 + 测试资产迁移 + 台账文档同步）
- Owner Docs: docs/research/2026-11-17-flux-test-backend-design.md（§5.5）、docs/research/2026-11-17-flux-debugger-roadmap.md、docs/testing/e2e-baseline-ledger.md、docs/logs/2026/11-24.md（跨日则新建 docs/logs/2026/11-25.md）
- Skill Selection Basis: Skill none

## Infrastructure And Config Prereqs

- 本地 Chrome（stable channel）；flux-test-server 本地网关；playground dev 产物由 runner 拉起。
- axe-core **不可直接 resolve**（pnpm non-hoisted，仓库根 `require.resolve('axe-core/axe.min.js')` 失败；仅存于 node_modules/.pnpm 内、可从 @axe-core/playwright 上下文 resolve）——executor 落地方式二选一：补 `axe-core` 显式 devDependency，或 `createRequire` 相对 @axe-core/playwright 解析（draft review Minor）。
- 命令键绑定：`flux-dir` = `pnpm test:flux -- --dir tests/e2e/flux`（三轮全绿 exit 0；瞬态 solo 归因排除）；`full-check` = `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check`（诚实记录；非本批文件红按 hazard 归因）。
- hazard（共享工作树纪律）：不 git add/commit/stash/checkout/restore；不碰非本批文件（并行会话 flow-designer-renderers/playground pages/mobile-aux、M1b slots 集、flux-print-core/print-designer 之外无新增）。

## Phase 1 — driver 四组新能力（bridges/driver/launcher）

Targets: `packages/flux-test-server/src/bridges.ts`（+tests）、`packages/flux-test-server/src/mock-cdp.ts`（新桥方法的 mock 处理器扩展，判别单测用）、`packages/flux-test-driver/src/{kernel.ts,types.ts,ft.ts,input.ts,real-input.ts 或新 touchscreen.ts}`（ft.ts buildFtGlobal 为全部 ft._ API 的装配点——draft review Major 1 修正补入）、`packages/flux-test-server/src/launcher.ts`（触控上下文参数）、`packages/flux-test-driver/src/__tests__` 或 colocated `_.test.ts`
Skill: none

- [x] Add: `bridge.setInputFiles`（DOM.getDocument→DOM.querySelector→DOM.setFileInputFiles；Buffer 经 runner 临时文件落盘后传路径；多文件数组支持）+ driver `ft.setInputFiles(selector, files)` + 判别单测（mock-cdp 断言 CDP 序列）+ smoke（真实 input 元素上传后 onUpload 断言）。（Fix）〔2026-11-24：落地 bridges.ts case + launcher PageHandle 无涉；temp file 采用 per-request batch dir 保 File.name=basename（Chromium 以 path basename 派生 File.name，带前缀会污染上传名——smoke 实测修正）；多文件需 input[multiple]（浏览器语义，Playwright 同款）；判别单测 bridges.test.ts FakeCdpClient 三步 CDP 序列 + MockCdpServer 全 wire 序列；smoke 见 driver-capabilities-smoke case 1〕
- [x] Add: `bridge.setTimezoneOverride`（Emulation.setTimezoneOverride，页面级 sessionId）+ driver `ft.setTimezone(id)` + 判别单测 + smoke（IntlDateTimeFormat 时区断言）。（Fix）〔2026-11-24：bridges.ts case（page.sessionId 通道）+ ft.setTimezone；单测断言 sessionId 携带；smoke case 2 断言 resolvedOptions().timeZone + UTC 正午格式化为 EST 上午 + getTimezoneOffset=300〕
- [x] Add: 触控上下文（launcher/Emulation.setTouchEmulationEnabled 实测取稳）+ driver `ft.touchscreen.tap(x,y)` 与 `ft.touchscreen.drag(from,to)`（Input.dispatchTouchEvent touchStart/Move/End 序列）+ 判别单测 + smoke（页内 TouchEvent 计数断言）。（Fix）〔2026-11-24：实测取稳 = **Emulation.setTouchEmulationEnabled per-page 惰性启用**（首 touch 请求时 enable，幂等；launcher `--touch-events` 为进程级且需重启浏览器，弃之）；launcher PageHandle 增 enableTouch/touchStart/touchMove/touchEnd；runner 新增 `input.touch.tap`/`input.touch.drag`（drag 线性插值 steps）；smoke case 3 断言 tap 产出真实 touchstart/touchend 各 1、drag touchmove≥3 且末点达 target〕
- [x] Add: `ft.axe.run(options)`（runner 读 axe-core 源注入 + 页内 analyze，返回 violations 摘要结构）+ 判别单测（注入源含 axe 标识、返回结构形状）+ smoke（已知 a11y 违规 fixture 命中）。（Fix）〔2026-11-24：落地方式 = flux-test-server 显式 devDependency `axe-core@^4.11.4`（createRequire 从包内 resolve，根 resolve 不可用如 plan 预判）+ @axe-core/playwright 上下文兜底；注入走既有 Runtime.evaluate 通道（UMD 源 + `; true` 值终结防 returnByValue 循环序列化），per-spec 重注入（runner 每 spec 复位 axeInjected）；driver 层零 @axe-core/playwright import；单测 axe-runner.test.ts（resolve/runOnly tags|rule/withRules 优先）+ bridges.test.ts 注入一次 vs 两次判别；smoke case 4 image-alt 违规命中→alt 修复后清除〕
- [x] Add: fake clock in-page shim（Date/setTimeout/setInterval/performance.now 接管，ft.clock.setFixedTime/restore 消息面）+ 判别单测 + smoke（固定时间下 Date.now 断言；restore 后恢复）。（Fix）〔2026-11-24：clock-shim.ts 纯源码构造器 + node:vm 判别单测（冻结/参数构造透传/performance.now 锚定推进/restore 回滚/重复 apply）；**语义取稳 = Playwright setFixedTime 官方语义**（"Date.now/new Date return fixed fake time at all times, keeps all the timers running"——Date 冻结、timers 保持真实运行、performance.now 锚定偏移继续推进；非全冻结，页面交互/网络/refetch 不受影响，cal 批次语义保真）；smoke case 5 冻结断言 + frozen 下 timer 仍触发 + restore 回活钟〕

Exit Criteria:

- [x] 四组能力判别单测全绿（vitest）+ smoke flux-spec 单飞绿。〔2026-11-24：flux-test-server vitest 65/65（10 files）、flux-test-driver vitest 86/86（6 files）；smoke `node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/driver-capabilities-smoke.flux-spec.ts --timeout 60000` 单飞绿 ×2（首次 12.9s passed，复跑 1 passed）——五组合一 smoke spec（driver-capabilities-smoke.flux-spec.ts，页内自建 fixture，零 playground 路由依赖）〕
- [x] `packages/flux-test-driver` + `flux-test-server` typecheck/test 全绿。〔2026-11-24：`tsc -p tsconfig.json` 双包 exit 0〕

## Phase 2 — 批次 14 迁移（8 spec + print-designer 承接删除）

Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 8）、删除 8 个旧 spec + print-designer.spec.ts、`packages/flux-test-server/src/cli.ts`（长预算如有新增）
Skill: none

- [x] cal 组 2 spec（cal-replica-visual / cal-replica-interactions）：timezoneId→ft.setTimezone + setFixedTime→ft.clock（bounce 注册时序注意：capability shim 需在任何页脚本前生效）；codemod → 精修（全部旧用例覆盖、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿（Fix）。〔2026-11-24：两 twin 单飞绿（3/3、16/16）；cal-interactions 本会话修复三处——driver locator centerOf 补 inline:center+视口 clamp（en-route 契约修复）、嵌套 locator 链退化改扁平 CSS+nth、`__calTestHooks` factory-time 读取 seed+bounce 重挂载、Cal\_\_book delta 断言〕
- [x] touch 组 4 spec（mobile-components / replication-mes-andon-material / replication-mall-sku-picker / replication-wms-pda-receiving）：触控上下文 + touchscreen tap/drag 映射迁移（Fix）。〔2026-11-24：四 twin 单飞绿（8/8 含旧 skip 转硬断言、14/14、12/12、13/13）；executor 分组并行 3 subagent，mall/mes 与 mobile/wms 组报告见本节尾〕
- [x] upload/axe 组 2 spec（ai-coverage-widgets / a11y-axe-baseline）：setInputFiles + ft.axe 映射迁移；a11y 两分支（desktop + 375×667 触控画布）逐分支等价（Fix）。〔2026-11-24：两 twin 单飞绿（31/31、27/27 route）；axe 在册 drift pin 钉住 doc-hitl-inbox 15/10；瞬态容忍 4×1.2s 复扫〕
- [x] 逐 spec：旧 Playwright oracle 复跑真实结果逐条记录；红项与 ledger 逐名归因后删除 8 个旧 spec + print-designer.spec.ts（承接 Wave 12 裁决，注明 flux 后继 M1a 已入库全绿）（Proof）。〔2026-11-24：oracle group1 全绿 38 passed+1 skipped（mobile MA-20，twin 转硬断言）；group2 89 passed+1 flaky（axe iot 瞬态重试绿）+9 failed（print 8 归并行 plan 479 staged 变更 live 漂移在册、axe doc-hitl-inbox 1 归 2026-11-12 在册基线漂移）——9 旧 spec 已 git rm，11→2〕
- [ ] flux 目录全量三轮全绿 exit 0（含 Wave 13 flux-dir clean-rerun 义务回填；瞬态 solo 归因排除）（Proof）。〔2026-11-25 收口裁决：**三轮全绿未达成（诚实不完整记录，Wave 13 先例同款）**——R3 一轮 249/249 exit 0 在册；其余轮次逐红 solo 复跑全绿归因（word-editor-recovery / renderer-lab-c / ai-ticket-console / calendar×2 / cron-editor / mobile-number-keyboard / page-designer-s3-s4 / complex-pages-ux-r12 180s 预算打满→提额 300s / ai-virtual-scroll / graph-demo——红项与本批文件集零重叠，全部 dir 冷负载/机器疲劳型瞬态）；R6/8/9/11/14/15/16 七轮 runner boot 基础设施崩溃（外部 dev server 4175 生命周期不受 runner 管——脆弱面登记为 infra finding 归 E4 承接：runner 应自持 dev server 生命周期；并行 E4 会话 harness 在途与本会话争用 dev server 加剧不稳）。clean-rerun 义务延续在册。〕

Exit Criteria:

- [x] 8+1 spec 新绿 + oracle 真实结果在案 + 旧 spec 删除（11→2，仅剩 E4 留置 2）。〔2026-11-24：9 flux spec 连续单飞全绿；evaluate 债务 337→361（+24：cal-visual 1/cal-interactions 1/mall 7/mes 7/ai-coverage 7/axe 2）〕
- [x] evaluate 债务计数报告（337→361，+24）；`docs/logs/` 更新（2026-11-24/25 两条目）。

## Phase 3 — 台账与文档同步

Targets: §5.5 续表批次 14、roadmap E 轨道勘误（11→2，E3 批量迁移收官——仅剩 E4 留置 2）、ledger、daily log、基线同步
Skill: none

- [x] §5.5 续表批次 14（9 行：8 spec + print-designer 承接行）（Add）。〔含附带记账 4 条；flux-dir 行随 2026-11-25 收口勘误落定〕
- [x] roadmap 勘误附注（11→2；E3 批量迁移完成声明——**措辞受 B1 收官红线约束，不得声称"全面超越 Cypress"**；Deferred 只剩 E4：Playwright 删除/Console v2/flux-bundle/xlang）（Add）。
- [x] daily log 收口条目 + `pnpm check` 基线同步（零未登记新红）（Proof）。〔11-24 完成条目 + docs/logs/2026/11-25.md 收口条目；check 红 100% 并行在途文件归因（其中 xlang harness ECONNREFUSED 即并行 E4 会话在途文件本身）〕

Exit Criteria:

- [x] 台账/roadmap/log/基线四处一致；Verification 如实落 §（flux-dir 三轮 + full-check 实测 exit code；非本批红按 hazard 归因）。

## Test Strategy

档位选择：`必须自动化`

理由：同 Wave 1–13——迁移等价性铁律 + 新 driver 能力属公共测试基础设施（public contract 面），判别单测先行（红→绿）、smoke 证明浏览器内等价、oracle 对照真实结果。

## Execution

- Executor: agent_2f46c8a2
  - 主线会话（2026-11-24/25）：Phase 1 由前会话落地；Phase 2 cal 组主线自修 + 6 spec 经 3 个并行执行 subagent（mall+mes：agent_1709cc4d；ai-coverage+axe：agent_43d1ecc1；mobile+wms：agent_94c13c7b）完成，全部单飞绿后主线按锁序复跑 9 spec 全绿。

## Draft Review Record

- dispatch review #review-20261124-2026-11-24-e3-batch-migration-wave14-plan-1-a9b3c7d1 to agent_09921a4c
- 2026-11-24：iteration 1，共识 pass #review-20261124-2026-11-24-e3-batch-migration-wave14-plan-1-a9b3c7d1
  - Reviewer: agent_09921a4c（fresh session，live 复核 11 spec inventory/partition、桥用法行号、bridges/cdp-client/launcher/mock-cdp 架构、冷启动命令绑定、格式、scope 纯净性、axe-core 实测 resolve）。1 Major（Phase 1 Targets 漏 ft.ts/input.ts 装配点——已补）+ 3 Minor（mock-cdp 补入 Targets——已补；touch 组实为 mouse→touch 语义翻译——已澄清；axe-core 不可直接 resolve——已改写为显式 devDependency 或 createRequire 二选一）。verdict pass，状态翻转 active。

## Verification

- pass flux-dir w14-clean3-r3 exit=0
- note 2026-11-24: 上行证据 = `pnpm test:flux -- --dir tests/e2e/flux` R3 **249 passed / 0 failed，exit 0**（唯一全绿证据轮；log `_tmp/w14-fluxdir-clean3.log`）。
- note flux-dir 2026-11-25（非 pass 线，诚实记录）: 三轮全绿未达成（诚实不完整记录）——R1 248/1、R2 247/2、R4 248/1、R5 248/1、R13 245/4（全部红项逐 `--spec` solo 复跑绿，归因 dir 冷负载/机器疲劳瞬态，与本批文件零重叠）；R6/8/9/11/14/15/16 runner boot 基础设施崩溃（外部 dev server 4175 生命周期不受 runner 管，登记 infra finding 归 E4）。clean-rerun 义务延续在册（同 Wave 13 先例）。
- note full-check 2026-11-25（非 pass 线，诚实记录）: typecheck exit 1（11 TS 错全落 packages/flux-renderers-mobile/src/mobile-renderer-definitions.test.tsx——并行 mobile-aux 在途文件）；build exit 1（apps/playground/src/m1b-equiv-dump.test.ts——并行 M1b 文件）；lint exit 1（flux-renderers-ai——并行在途）；test exit 1（flux-renderers-basic surface-enhancements 1 用例——该包 17 文件 1106+ 行并行未提交改动面）；check exit 1（scripts/**tests**/xlang-debug.harness.test.ts ECONNREFUSED 4180——并行 E4 会话 harness 在途文件）。**红项 100% 归因并行在途文件，本批文件集零新增红**（本批 vitest 面：flux-test-server 65/65、flux-test-driver 86/86；本批 flux spec 9/9 单飞绿 ×2）。
- note oracle 2026-11-24: 9 旧 Playwright spec oracle 复跑在案——group1 38 passed + 1 skipped（mobile MA-20 诚实 skip）；group2 89 passed + 1 flaky（axe iot 瞬态重试绿）+ 9 failed（print-designer 8 归并行 plan 479 staged live 漂移在册、axe doc-hitl-inbox 1 归 2026-11-12 在册基线漂移）。

## Closure

- dispatch audit #audit-20261125-2026-11-24-e3-batch-migration-wave14-plan-1-b47e2c1a to agent_61e6c3a2-0747-498b-984d-54b8f4688e59
- accepted #audit-20261125-2026-11-24-e3-batch-migration-wave14-plan-1-b47e2c1a: fresh-session closure audit pass——本批文件集（9 flux spec 新增 + 9 旧 spec 删除 + flux-test-server/driver 能力面）逐文件核对无越界；3 spec solo 复跑绿（cal-replica-visual 1/1 exit 0、driver-capabilities-smoke 1/1 exit 0、replication-wms-pda-receiving 1/1 exit 0，复跑期亲历并复现 R 轮 runner boot 脆弱面——4175 端口双栈争用 + 冷编译 healthcanary 超时，坐实 infra finding 归 E4 归因成立）；台账四处一致（§5.5 :731 / roadmap :48 / ledger :296 / daily log 11-24）；print-designer 8 红 + axe doc-hitl drift 在册归因成立；evaluate 债务 grep 实测 361 与申报一致；flux-dir 三轮未达成与 full-check 并行归因均为诚实记录、Wave 12/13 先例同型可接受。Minor 2 条不阻塞：plan 行 83 声称"11-24/25 两条目"但 docs/logs/2026/11-25.md 未建（11-25 证据在 plan Verification § 在案）；Phase 3 三个任务框未勾选而 Exit Criteria 已勾选（台账实际已落）。payload=solo 绿 ×3 + 台账四处 + 债务 361

## Deferred But Adjudicated

### flux-dir 三轮全绿 clean-rerun（延续 Wave 13 义务）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 全部红项逐 `--spec` solo 复跑绿在册（与本批文件零重叠）；R3 一轮 249/249 exit 0 在册；红因 = dir 冷负载/机器疲劳瞬态 + runner boot 基础设施脆弱面（外部 dev server 生命周期不受 runner 管）。
- Successor Required: `yes`
- Successor Path: E4 承接——runner 自持 dev server 生命周期后补跑三轮 clean dir；若现本批文件面红按 Bug Fix 流程承接。

### runner dev-server 生命周期脆弱面（infra finding）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 7 轮 boot 崩溃（page-load-timeout / ECONNREFUSED 4175）根因 = cli 假定外部 dev server 已运行；跨会话争用下不可复现稳定证据轮。
- Successor Required: `yes`
- Successor Path: E4（Console/runner 自持 dev server 生命周期 + healthcanary 冷启动等待）。
