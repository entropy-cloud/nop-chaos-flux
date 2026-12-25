# Flux DevTools 实施路线图（内置调试器 · nop-entropy 集成）

- 日期：2026-11-17（v2，与详细设计对齐）
- 上游分析：[2026-11-17-flux-debugger-cypress-deep-analysis.md](./2026-11-17-flux-debugger-cypress-deep-analysis.md)
- 详细设计：[总体设计](./2026-11-17-flux-devtools-design.md) · [截图与媒体采集专章](./2026-11-17-flux-devtools-capture-design.md) · [测试后端（替代 Playwright）](./2026-11-17-flux-test-backend-design.md)
- 性质：分阶段路线图。每阶段落地时按 `docs/age-guides/plan-authoring-and-execution.md` 立正式执行计划（本文件不替代之）。
- 原则：所有插桩仅经三个既有 seam——`RendererPlugin`、RendererEnv 装饰、`ScopeStore.setSnapshot` 拦截；renderer 包零反向依赖；无监听者零成本。

---

## 阶段总览

| 阶段 | 主题                            | 设计章节                   | 依赖                | 相对 Cypress                                         |
| ---- | ------------------------------- | -------------------------- | ------------------- | ---------------------------------------------------- |
| M0   | 协议冻结（前置）                | 总体 §10.2                 | —                   | —                                                    |
| M1   | 稳定性 + 快照地基               | 总体 §3、§4                | M0                  | 追平 whenStable / snapshot 骨架                      |
| M2   | 时间旅行 UI + 截图地基          | 总体 §5 · 采集 §1–§4、§6   | M1                  | 追平 DOM 时间旅行，**超越**（store 快照 + 内置截图） |
| M3   | 断言等待 + 视觉基线对比         | 总体 §6 · 采集 §8          | M1                  | 追平 retry-ability，**超越**（schema 感知忽略区）    |
| M4   | 语义层 Why 面板 + 依赖图        | 总体 §7                    | M1                  | **超越**（低代码专属）                               |
| M5   | 录制回放 + 视频录制             | 总体 §8 · 采集 §7          | M1–M3               | **超越**（Cypress 无会话回放）                       |
| M6   | Java 网关 + 全栈拦截 + 媒体归档 | 总体 §10 · 采集 §9         | M0、M1（M5 后全量） | **超越**（全栈改包）                                 |
| M7   | 生产诊断模式 + AI 深化          | 总体 §9 · 采集 §2.1 通道 A | M4–M6               | **超越**                                             |

### E 轨道：e2e 测试后端（彻底替代 Playwright）

设计：[测试后端设计](./2026-11-17-flux-test-backend-design.md)。目标：`tests/e2e/` 全部 244 个 spec 迁移到自研测试后端（真实浏览器 + 页内内核驱动，Cypress 模式但无代理/扩展/driver 层），并全面转向 `ft.expect` 业务语义断言（终态无 DOM 判断），最终删除 `@playwright/test` 依赖与 `playwright.config.ts`。

| 阶段 | 主题                                                                                                                                        | 依赖   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| E1   | flux-test-server 骨架（裸 CDP launcher / 本地网关 / runner / reporter）+ 页内驱动 + `ft.expect` 语义断言骨架 + Locator 兼容层（迁移脚手架） | M0、M1 |

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-e1-flux-test-backend-foundation-plan.md`）：**收敛**——`@nop-chaos/flux-test-server`（裸 CDP launcher/本地网关/runner/reporter/spec-loader/CLI，36 单测）+ `@nop-chaos/flux-test-driver`（installFt 绑定 `window.__NOP_DEBUGGER_API__`、ft 全局、ft.expect 骨架 meta/prop/rendered/scope/event/snapshotPath、Locator 兼容子集，43 单测）落地；真实 Chrome 冒烟链路绿（playground 首页 → 内核 attach → stability → Locator → kernel 语义检查），fail-as-expected 判别通路绿（标记=exit 0 / 无标记=exit 1）。deferred：ft.expect reaction()/visual() 断言与 JUnit reporter（归 E3）；Console UI 归 E2；存量 247 spec 迁移未动。附带修复：playground App.tsx DevToolsHost 面板挂载早于内核 assignment 的竞态崩溃（判别性回归测试 `app-devtools-host.test.tsx` 恰红→绿）。
> | E2 | **Test Console v1**（Launchpad spec 选择 + Runner：Command Log 树/页面预览/时间旅行 scrub）+ 试点 2 spec + 缺口清单回灌 | E1、M2 |

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-e2-test-console-v1-plan.md`）：**收敛（范围裁决收窄）**——Console v1 交付 Launchpad（spec 列表 + 单飞 run 409）+ Runner 结果流 + 内核 Command Log 树（driver log.emit 20 条/秒限频、丢弃计数入 payload）；T0 试点 2 spec 迁移完成（boolean-control-value-contract + ai-chat-ux-visual，新全绿 + 旧 Playwright spec 同 commit 删除，247→245，断言强度不降级：poll→stability 门控升级、真实输入 hover）；缺口清单 6 条回灌设计文档 §5.2。**范围裁决**：页面预览 iframe 投影与时间旅行 scrub 裁定为 E3 Console 增强工作面（需被测页 iframe 投影 + 跨 frame 网关通道），不阻塞 E2 收口——上表 E2 行原文"页面预览/时间旅行 scrub"按此勘误，归 E3。
> | E3 | 双引擎 CI（Playwright 为 oracle 对照）+ 批量迁移（4–6 批，每批 ≤20 spec，"引擎替换→语义重写"两步） | E2、M3–M4 |

> 落地状态（2026-11-19 勘误附注，Wave 1 plan `docs/plans/2026-11-18-e3-batch-migration-wave1-plan.md` + Wave 2 plan `docs/plans/2026-11-19-e3-batch-migration-wave2-plan.md`）：**部分收敛（Wave 1–5）**——批次 1 迁移 20 spec 完成（245→225）；批次 2 迁移 20 spec 完成（225→205，oracle 101 用例复跑绿）；批次 3 迁移 20 spec 完成（205→185，oracle 45+1skip；附带修复 flux-basic 装饰环境竞态 docs/bugs/15 与 runner 存储隔离 docs/bugs/16）；批次 4 迁移 20 spec 完成（2026-11-19，plan docs/plans/2026-11-19-e3-batch-migration-wave4-plan.md，185→165，oracle 57+2skip 复跑绿；附带索引 locator 全方法委托与嵌套谓词泄漏两处 driver 契约修复）；批次 5 迁移 20 spec 完成（2026-11-19，plan docs/plans/2026-11-19-e3-batch-migration-wave5-plan.md，165→145，oracle 98+1skip 复跑全绿；附带 keyPress 单 keyDown 携带 text 修复 preventDefault 击穿、CDP 拖拽按钮态两处 driver 契约修复；Wave 4 移交 map-dark-redraw / theme-switcher 随迁完成）；台账落设计文档 §5.5 及其续表；驱动能力补齐（expectWeb web 断言 shim、嵌套 locator/boundingBox/selectOption/check、keyboard Chord/mouse 拖拽真实输入、setViewportSize、getByRole 基础版、SVG 可见性修复、expectNoPageErrors 白盒 helper）；Console Watch 模式 + 断言详情抽屉；迁移 codemod（scripts/e2e-migrate-codemod.mjs）。Deferred：剩余约 125 spec 批次（E3 Wave 7..N 后继 plan，visual/axe/触摸类按能力就位分批）、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-20 勘误附注，Wave 6 plan `docs/plans/2026-11-19-e3-batch-migration-wave6-plan.md`）：**部分收敛（Wave 1–6）**——批次 6 迁移 20 spec 完成（145→125，oracle 229+9 红逐条归因：8 pre-existing 在册 + 1 为 kanban boardLive 修复解除 test.fail 棘轮的预期反转；台账落设计文档 §5.5 续表批次 6）；附带 kanban boardLive effects 重绑产品修复与 launcher 临时 profile 清理。
> 落地状态（2026-11-20 勘误附注，Wave 8 plan `docs/plans/2026-11-20-e3-batch-migration-wave8-plan.md`）：**部分收敛（Wave 1–8）**——批次 8 迁移 20 spec 完成（105→85，oracle 147 passed + 1 skipped + 5 FAILED 逐条归因：4 项在册 pre-existing + 1 项新披露 time-bomb（gantt 周窗硬编码断言失活，flux 侧运行时派生修复）；台账落设计文档 §5.5 续表批次 8）；runner 批次 8 长预算超时 6 项注册；debugger-meta-diagnostic skip specimen 转正。Deferred：剩余约 85 spec（visual 断言/axe/clipboard/download/fileUpload/initScript/touch 桥类按能力就位分批，Wave 9..N 后继 plan）、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-21 勘误附注，Wave 9 plan `docs/plans/2026-11-20-e3-batch-migration-wave9-plan.md`）：**部分收敛（Wave 1–9）**——批次 9 迁移 19 spec 完成 + 1 项裁决缓迁（flux-bundle-built-dist：Node 侧构建/服务面不可浏览器内等价，Failure Path 披露、旧 spec 留 E4；85→66，oracle 94/94 全部通过 + 9 flaky 重试后通过，exit 0；台账落设计文档 §5.5 续表批次 9）；**新确诊并修复 1 项产品缺陷**（engagement gate 对 base-ui 触发器的程序化聚焦失明——原生手势轨迹兜底，docs/bugs/100，两引擎同签名披露）；driver 补齐 mouse right-button 真实右键。Deferred：剩余约 66 spec（visual 断言/axe/clipboard/download/fileUpload/initScript/touch 桥类按能力就位分批，Wave 10..N 后继 plan）、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-20 勘误附注，Wave 7 plan `docs/plans/2026-11-20-e3-batch-migration-wave7-plan.md`）：**部分收敛（Wave 1–7）**——批次 7 迁移 20 spec 完成（125→105，oracle 124 passed + 28 FAILED 逐条对账在册 pre-existing：26 F1 console 守卫族 + 2 F7 45s 超时族；台账落设计文档 §5.5 续表批次 7）；台账三处先行转绿更正（component-handles / crud-demo / ai-bubble-content corner-avatar）；runner 批次 7 长预算超时注册。Deferred：剩余约 105 spec（visual 断言/axe/clipboard/download/fileUpload/initScript/touch 桥类按能力就位分批，Wave 8..N 后继 plan）、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-22 勘误附注，Wave 10 plan `docs/plans/2026-11-21-e3-batch-migration-wave10-plan.md`）：**部分收敛（Wave 1–10，跳号勘误：Wave 9 之后为 Wave 10）**——批次 10 迁移 20 spec 完成（66→46，零特殊桥依赖组：scada / spreadsheet / report-designer / page-designer / designer 修复与基线家族；oracle 声明口径 108 site → 展开 133 用例 = 130 passed + 2 failed + 1 flaky，3 红全部对账在册 pre-existing——F2 page-designer-s3-s4 / F8 scada-perf / F9 scheduling-visual-tokens kanban ring；flux 侧 133/133 同语义覆盖绿，含 4 处强化：scada-editor-perf 操作真实改态、scada-editor-plan522 previewInject 实读、scada-ux-visual 全 9 键暗色令牌 + terminal fill、scheduling-visual-tokens gantt bars 实渲染与 tailwind-css-scan vacuous-pass 闭合；台账落设计文档 §5.5 续表批次 10；债务计数 303）；批次 9 两处随迁精修（calendar-interaction-state 长按窗重试分级 + replication-iot getOption 防御读取）；runner 批次 10 长预算超时注册 13 项。Deferred：剩余约 46 spec（Wave 11 零头 9 + 特殊桥依赖 36（visual shotAssert/axe/clipboard/download/upload/initScript/clock/touch 类按能力就位分批，Wave 12+）+ flux-bundle 留置 1（E4 承接））、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> | E4 | 收尾：删 Playwright 依赖/config + DOM 断言门禁（白名单只减不增）+ 迁移 handbook 定稿；**Console v2**（会话/诊断页：历史 run、DevSession 回放、视觉 diff 画廊） | E3 全绿、M5 |
> 落地状态（2026-11-22 勘误附注，Wave 11 plan `docs/plans/2026-11-22-e3-batch-migration-wave11-plan.md`）：**部分收敛（Wave 1–11）**——批次 11 迁移 8 spec 完成 + 1 项裁决缓迁（xlang-debug：Node 侧 mock server 控制面不可浏览器内等价，E4 承接；46→38，oracle 41/41 全部通过 exit 0——stable Chrome channel 口径，bundled chromium 下载不可达时临时 override 跑 oracle 后还原；台账落设计文档 §5.5 续表批次 11）；两项能力面实测勘误（visual-contrast 像素桥→WCAG computed 比值通道、captureVisualEvidence→ft.screenshot hash 断言，均记录于批次 11 记账）；WorkbenchShell 宽视口守则两处实证补充。Deferred：剩余 38 spec（36 特殊桥依赖（visual shotAssert/axe/clipboard/download/upload/initScript/clock/touch 类按能力就位分批，Wave 12+）+ flux-bundle 留置 1（E4）+ xlang-debug 留置 1（E4））、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-24 勘误更正，Wave 12 收口审计裁决）：批次 12 迁移 15 spec 完成，其中 **14 个旧 spec 同 commit 删除（38→24）**；print-designer 旧 spec 1 项裁决暂留（并行 visual-quality 工作流 plan 479 对其有 staged 变更、工作树 merge 态，删除归并行收口或 Wave 14 承接；flux 后继 print-designer.flux-spec.ts 已 M1a 入库全绿，无覆盖缺口）。原始 2026-11-23 附注：批次 12 迁移 15 spec（`waitForEvent('download')` → `ft.waitForDownload` 既有能力映射；oracle 118 声明 site = 112 passed + 2 failed + 4 skipped，2 红逐条对账在册 F1 stripe-replica-visual 语料、4 skipped 在册 skip 面清单；台账落设计文档 §5.5 续表批次 12）；flow-designer-ui 的 `test.skip` 捕获标本按 code-editor 先例不移植留档、readme 三 skip 用例转 runnable 可见性门禁。Deferred：剩余 24 spec（print-designer 旧 spec 1 暂留 + init/clipboard 族与 upload/clock/touch/axe 能力组——分批数字以 Wave 13/14 plan 执行时实测为准 + flux-bundle-built-dist 留置 1（E4）+ xlang-debug 留置 1（E4））、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-24 勘误附注，Wave 13 plan `docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md`）：**部分收敛（Wave 1–13）**——批次 13 迁移 13 spec 完成（init/clipboard 族，零新 driver 能力：addInitScript bounce 桥 + clipboard grantPermissions CDP 桥均既有映射；**24→11：13 个旧 spec 删除**；print-designer 裁决承接 1 暂留归 Wave 14）；oracle 复跑 13 spec 全绿（声明 138 site，含 code-editor test.skip 1 留档不移植；台账落设计文档 §5.5 续表批次 13）；notion case 07 双引擎在册新红根因修复（condition-builder Base UI Select items 映射，docs/bugs/100）并双引擎复跑同签名转绿收口（ledger 2026-11-24 增补节结案）；evaluate 债务 336→337（+1 notion 可见面 cells 过滤 TODO）。flux-dir 三轮全绿未达成（外部并行会话期污染，R1–R4 逐红 solo 归因在册——红项文件集与本批零重叠，13 spec 逐 --spec 单飞全绿）。Deferred：剩余 11 spec（Wave 14 能力组 8 spec（upload/clock/touch/axe）+ print-designer 旧 spec 裁决承接删除 1 + E4 留置 2（flux-bundle-built-dist、xlang-debug））、CI 化双引擎对照（E4）、Console 预览 iframe 投影 + 时间旅行 scrub（E4 Console v2）。
> 落地状态（2026-11-24 勘误附注，Wave 14 plan `docs/plans/2026-11-24-e3-batch-migration-wave14-plan.md`）：**部分收敛（Wave 1–14，E3 批量迁移收官）**——批次 14 迁移 8 spec 完成（upload→bridge.setInputFiles CDP 桥、timezone→Emulation.setTimezoneOverride、touch→Emulation.setTouchEmulationEnabled+Input.dispatchTouchEvent、axe→axe-core 纯注入、fake-clock→in-page shim 按 Playwright setFixedTime 官方语义；五组合一 smoke spec）+ print-designer.spec.ts 承接删除（Wave 12 裁决；旧 spec 8 红归并行 plan 479 staged 变更 live 漂移，flux 后继全绿），**11→2：9 个旧 spec 同批删除**，仅剩 E4 留置 flux-bundle-built-dist、xlang-debug；oracle 复跑真实结果逐条在册（8 spec 全绿语义 + 2 项在册红归因）；en-route driver 契约修复：locator 点击坐标 clamp 进视口（横向溢出元素打空）。台账落设计文档 §5.5 续表批次 14；evaluate 债务 337→361。Deferred：E4（flux-bundle/xlang 2 spec + 删 Playwright 依赖/config + DOM 断言门禁 + Console v2）、E5（T4 语义清零）。措辞受 B1 收官红线约束：E3 批量迁移完成 ≠ "全面超越 Cypress"（B1 实测前不得声称）。
> 落地状态（2026-11-26 勘误附注，E4 plan `docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md`）：**收敛（E 轨道 E1–E4 全链收口）**——flux-bundle-built-dist（Node 侧 vite 构建 + 静态服务 + 真浏览器加载冒烟，2 用例）与 xlang-debug（mock server 孵化 + vite dev 代理 + CDP 真浏览器执行体，5 用例）两个留置验证面以 vitest Node harness 承接（入 `pnpm test:scripts`），旧 spec oracle 复跑 7/7 全绿后同批删除，**tests/e2e 零 Playwright spec 残留（存量 2→0）**；`@playwright/test`、`@axe-core/playwright`、`playwright.config.ts`、`test:e2e*` 脚本全量删除（lockfile 实测 playwright 运行时包全量消失）；DOM 断言门禁落地（`check:e2e-dom-assertion-gate` 入 check 链，基线 visual 19/axe 5/realInput 684/crossTab 0/evaluate 1736 只减不增）；ci.yml e2e job 改 flux runner 通道；Console v2 三面（历史 run 持久化/诊断页/视觉 diff 画廊）2026-11-25 落地；handbook 定稿 `docs/references/e2e-migration-handbook.md`。Deferred：E5（T4 语义清零——删兼容层与 DOM 白名单本身）、capture-visual-matrix.mjs 深导入承接（reopen = plan 479 收口）、runner 自持 dev server 生命周期 infra finding（Wave 14 登记，E4 未承接，后继 runner plan）。措辞受 B1 收官红线约束：E 轨道收口 ≠ "全面超越 Cypress"（B1 实测前不得声称）。
> | E5 | T4 语义清零：删兼容层与 DOM 白名单，`ft.expect` 成为唯一断言写法 | E4 + M4 全量落地 |
> 落地状态（2026-11-26 勘误附注，E5 plan `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md` Phase 1）：**部分落地 + 阻断性发现在册**——`ft.expect.why(cid)` 语义归因断言通道落地（verdict/part/evidenceType + cid().visible()/hidden() + meta/prop 快捷面；driver 单测先红后绿，95→97 全绿）；`ft.expect.scope` 错绑面板快照缺陷修复（重绑内核 V2 waitForScopePath/getLatestSnapshotScopes，2 判别单测恰红→绿）；§5.1 缺口清单回灌 5 条。**阻断性发现：内核语义数据面在 runner 上下文整体不活**——全 playground 路由 DOM 零 data-cid（编译 cid enrichment 未落 props）、inspectByCid/why/evaluateNodeExpression/ForestSnapshot 均不可用，可活面仅 stability/event/errors/inspectByElement 派生面——**Phase 2 批量语义改写（13 Wave）与 Phase 3 兼容层删除在此闭合前不可开工**，前置工作项"内核语义数据面 runner 活性"待立（归 nop-debugger 内核侧 plan）。pilot 改写诚实失败已还原（scope 通道 live 无数据；visual spec 几何/文本断言无语义等价物——终态归属裁决待 §5.1 注记）。
> 落地状态（2026-11-26 勘误附注二，kernel plan `docs/plans/2026-11-26-kernel-semantic-data-plane-runner-liveness-plan.md`）：**阻断解除**——上条"数据面不活"根因实测改判：非内核缺陷，而是 playground 消费侧装配缺口（85 页仅 5 页 wire controller；data-cid enrichment 本来就活——flux-basic 45 / boolean 15 实测；App.tsx 无 no-op stub 分支）。kernel plan Phase 1 修复 pilot 路由（boolean-control-value-contract 页接线）后 inspectByCid/why/evaluateNodeExpression 实测 RESOLVED/真实 verdict，新增 `ft.evalNode` 语义求值通道（driver 97→101 单测）；pilot `boolean-control-value-contract` 语义改写单飞绿 ×2（断言 site 4→1，仅剩真实输入 locator）。**E5 Phase 2 批量语义改写（13 Wave）解锁**，执行仍归后继会话分 Wave；残缺口在案：`ft.scope()` 同型错绑未修、scope-path/ForestSnapshot 通道对 form 字段值不可用（form store 非 scope store）、visual 几何/文本面终态裁决（§5.1 缺口 4）。
> 落地状态（2026-11-28 勘误附注，E5 plan `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md` Phase 2–4）：**收敛（终态裁定 B）**——Phase 2 Wave 1–13 收官（本会话交付 Wave 10–13 四批 67 spec：存活改写 117 处语义门 + 逐 spec 注释档，249/249 全量注释档覆盖；门禁五类目零变化、TODO 361 保持）；Phase 3 用户裁决 B 终态裁定：门禁五类目基线永久生效、handbook §4 七类永久白名单终态、ft.expect = 内核语义断言唯一入口（185 处语义门实测），原"删兼容层/三模式零命中/TODO 361→0"三项经逐 site 实测证据裁定不可达、转 deferred kernel plan（内核语义锚扩展）；Phase 4 台账四处一致。**E 轨道 E1–E5 全链收敛**；B1 实测对比仍为收官门禁（本行措辞受 B1 红线约束，不声称超越）。

迁移铁律：双引擎期每个 spec "新全绿 + 旧删除"同 commit；断言强度不得降级；终态无 DOM 判断（例外仅视觉截图/axe/真输入/跨 tab 白名单）；失败 spec 自动产出 DevSession 诊断包（复用 M5）。

---

## 终局里程碑 B1：Cypress 实测对比（Bake-off，项目收官门禁）

**目标**：不是"功能清单上写了超越"，而是**用同一组真实场景实测对比 Cypress，逐项证实超越**；对比结论落正式报告，作为项目关闭（closure）的前置门禁。管控界面（DevTools Dock / Test Console）纳入对比范围。

任务：

1. **对比基准集（Benchmark Suite）**：选取 12–15 个代表性场景，每个场景 **Cypress 与 Flux DevTools 各实现一份**（Cypress 版跑在 `~/sources/cypress` 可安装的正式发行版上）：
   - 调试场景 ×5：定位 disabled 之谜、异步数据不渲染归因、接口失败回溯、表达式求值检查、跨 store 状态追踪；
   - 测试场景 ×5：表单交互链、CRUD 流、网络 stub、等待/重试稳定性、失败诊断到根因的耗时；
   - 管控界面场景 ×3：从打开工具到定位一个失败用例根因的全程操作、时间旅行/历史回看、失败会话回放；
   - 工程场景 ×2：接入新项目的成本（配置行数/依赖）、CI 接入。
2. **量化指标（全部程序化采集，禁止印象分）**：
   - 性能：冷启动耗时、单场景执行耗时 P50/P95、内存占用、产物体积；
   - 稳定性：同一场景 N=20 重复运行的 flake 率；
   - 诊断效率：注入的 N 个预置 bug，从"看到失败"到"说出根因"的耗时（人工计时，双人交叉）；
   - 覆盖：功能对照矩阵（本文档 §5 对照表逐项打分： Cypress / Flux / 双方缺失）；
   - 管控界面：任务完成率 + 操作步数 + 用户盲评（3–5 名开发者，双盲对比两套 UI 完成同样任务，收集 SUS 量表分）。
3. **报告与裁决**：
   - 产出 `docs/research/` 对比报告：指标表 + 录屏/截图证据（上传对象存储，遵守媒体产物政策）+ 未超越项清单；
   - **门禁标准**：性能不低于 Cypress（P95 ≤ 110%）、flake 率不高于、诊断效率显著优（中位耗时 < 50%）、对照矩阵无"Cypress 有而 flux 无且未说明取舍"项、UI 盲评 SUS ≥ Cypress；
   - 未达标项回灌 roadmap 形成新一轮 M/E 任务；全部达标方可宣布"全面超越 Cypress 实测成立"。

依赖：M7、E5 全部完成。节奏：约 2–3 周（基准集实现 1 周 + 实测 1 周 + 报告评审 0.5 周）。

> 变更说明（v2）：① 新增 **M0 协议冻结**前置里程碑；② 截图/媒体采集子系统按设计专章拆散嵌入各阶段（v1 仅一句带过）；③ 每个任务标注设计文档章节号，落地 plan 可直接引用。

---

## M0 协议冻结（前置，约 1 周级）

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m0-devtools-protocol-freeze-plan.md`）：**前端半收敛**——JSON Schema 已发布（`packages/nop-debugger/protocol/`，含共享 fixtures）且前端符合性用例全绿；验收后半句"Java（模拟客户端）符合性用例"跨仓库，归 M6 网关实现时执行，本行不做整行 done。

**目标**：前端内核 ↔ Java 网关的全部消息协议先冻结，两端独立开发不阻塞。

任务：

1. 冻结 WebSocket RPC 封包（`{id, method, params}` / `{id, result|error}` / `{event, payload}`）——总体设计 §10.2。
2. 冻结方法清单 v1：`session.attach/detach/heartbeat`、`log.emit`、`intercept.register/resolve`、`capture.upload`、`baseline.get/put`。
3. 冻结 `intercept.frame` phase 帧与 resolve 语义（`continue | modify | shortCircuit` + 超时放行）。
4. 冻结 `ScreenshotResult` / `DevSession` / `VisualBaseline` 数据结构（采集专章 §2、总体 §8.1、采集 §8）——发布为独立 JSON Schema 文件（前端 TS 类型 + Java DTO 由 schema 生成）。

验收：JSON Schema 发布；前端（vitest mock 网关）与 Java（模拟客户端）各过一遍协议符合性用例。

## M1 稳定性与快照地基（flux 仓库内，纯前端）

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m1-stability-snapshot-foundation-plan.md`）：**前端侧收敛**——任务 1–6 全部落地（StabilityTracker、插件三钩子、store 写观察者 + ForestSnapshot 环形、DOM 影子、日志总线 diff/4ms/display-full、`__NOP_DEBUGGER_API__` V2）；验收微基准与 e2e 绿。deferred：Suspense 边界精确计数原归 M2——已于 M2 收口（flux-react suspense-stability provider，2026-11-18 勘误）；dependencyPaths 完整依赖收集归 M4——计数字段已预留。

**目标**：把 Cypress 两大原语（whenStable、惰性快照）+ diff 日志总线落进 flux 运行时与 nop-debugger。（总体设计 §3、§4）

任务：

1. `StabilityTracker`（新模块，flux-runtime，§3.3）：计数器 = 在途 fetcher/stream + scope 变更去抖窗 + Suspense 状态；`whenStable(): Promise<void>` 等待队列；变更事件入调试事件总线。零监听者时退化为空操作。
2. `RendererPlugin` 扩展（flux-core 契约 + flux-runtime 适配，§3.1）：新增 `afterAction`、`onRender`（cid + durationMs + dependencyPaths）、`onExpressionEval`（采样开关，默认关）。
3. store 写观察者（§3.2）：flux-runtime 暴露 `registerStoreWriteObserver`（不做 monkey-patch）；内核按 epoch 收口构造 `ForestSnapshot`（revision 向量对齐 + 结构共享，环形上限默认 200）。
4. DOM 影子（§5.1）：`importNode` 克隆 + 剥 script + CSS 内容 ID 去重 + 惰性 attach（Cypress `cy/snapshots.ts` 移植）。
5. 日志总线升级（§4）：Log 树（嵌套插入）+ diff 触发 + 4ms 节流 + display/full 分层。
6. `__NOP_DEBUGGER_API__` V2 兼容扩展：`getStability()` / `getSnapshotAt(epoch)`。

验收：

- 单测：StabilityTracker 计数/等待/超时语义；scope 森林快照一致性（含 owner 派生 scope）；快照环淘汰与结构共享；插件零监听者快速路径。
- e2e：playground debugger-lab 页演示快照采集与稳定性指示。
- 性能基准：无监听者时渲染路径开销 ≤ 基线噪声（微基准脚本入 `scripts/__tests__/`，入 CI）。

## M2 时间旅行 UI + 截图地基（面板增强）

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m2-time-travel-capture-plan.md`）：**前端侧收敛**——预览协议（enterPreview/leavePreview/pin/真实输入退出）、S2 foreignObject 截图管线（sha-256 哈希 + 增量复用 + 遮罩 v1 + CaptureError 降级路径）、timeline scrub + 快照 diff、Suspense 计数（M1 Deferred 收口）、autoScreenshot <15ms 微基准绿。deferred：深度预览（显式回写 store）归 M4/M5（协议位与 disabled 按钮已留）；S3 光栅回退与分段滚动拼接为 v2 增强。

**目标**：时间轴 hover/pin 还原"当时的 store 状态 + DOM 影子"；截图子系统 S2 通道上线并挂到步骤树。（总体 §5 · 采集 §1–§4、§6）

任务：

1. 预览协议（§5.3）：`enterPreview(epoch)` = 活 DOM 备份 → DOM 影子挂载 + 遮罩横幅 → 状态层只读虚拟模式；深度预览（显式回写 store，`sourceScopeId:'__devtools'`）为独立按钮；任何真实输入立即退出。`pin` 跨事件保持。
2. `NopDebuggerPanel` 时间轴 scrub + 步骤树渲染（先序遍历嵌套 Log 树）。
3. 快照 diff 视图（§5.4）：相邻 epoch 的 `ScopeChange.paths` 路径级 diff，变更路径 → cid 反查高亮。
4. **截图 S2 通道**（采集 §2.2–§2.4）：foreignObject 管线（克隆清洗 → XHTML 化 → SVG → canvas → WebP）；`ScreenshotResult` 统一结构 + xxhash 内容哈希；CDP/降级标记字段预留给 M6/M7。
5. **cid 元素截图 + 增量截图**（采集 §3、§4）：DOM 结构签名 → 未变复用；步骤树节点挂 `refs.screenshotId`，`autoScreenshot('on-change')` 默认关、面板可开。
6. **脱敏遮罩 v1**（采集 §6）：克隆上遮罩（`[type=password]` + redaction 路径规则），活 DOM 不动。

验收：

- e2e：拖动时间轴 → `page.evaluate` 断言 store 值与 DOM 影子内容一致；退出预览后表单可继续交互；预览期间真实键入即退出。
- 截图：固定 DOM 夹具 → S2 截图 → 与基线像素哈希比对；两次相同 DOM 采集 hash 相同且二次光栅化计数为 0；敏感区域为遮罩色（canvas 像素断言）。
- 性能：自动截图开启时步进耗时增加 < 15ms。

## M3 断言与等待 API + 视觉基线对比（自动化面）

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m3-assertions-visual-baseline-plan.md`）：**前端侧收敛**——waitFor 四类谓词 + assertion:retry 日志 + stableGate、dispatch 二分、YIQ 像素 diff + diffRatio + cid 聚合 + xui:visual-ignore 忽略区（1px 注入判别与忽略区归零均为程序化断言）、2–3 个既有 e2e sleep 改写为 waitFor(stability)。deferred：WaitResult.trace 归 M4（表达式采样开启后）、fake-clock 归 M5（回放时钟需求）；基线网关版本化归 M6。

**目标**：flux 版 retry-ability + 内置视觉回归（schema 感知）。（总体 §6 · 采集 §8）

任务：

1. `waitFor(pred, {timeoutMs, intervalMs, stableGate})`：cid/scope/event/stability 四类谓词；每次重试发 `assertion:retry` Log（面板显示尝试次数与最近失败原因）。
2. 效果/查询二分文档化：`dispatch(action)`（一次）vs `waitFor(...)`（重试）；`__NOP_DEBUGGER_API__` 暴露。
3. **视觉基线对比（本地模式）**（采集 §8）：YIQ 像素 diff（自实现 pixelmatch 算法）、diffRatio、按 cid 聚合区域 diff；`xui:visual-ignore` schema 注解 → 忽略区；`visual` 谓词接入 `waitFor`。基线本地存储（`_tmp/baselines/` 政策 + 网关版本化留 M6）。
4. fake-clock（可选后置）：调试会话内接管 `setTimeout/Date`（sinon 思路），接口按 M5 回放需求设计。

验收：

- 用 waitFor 重写 2–3 个现有 e2e 等待场景并对比稳定性；断言 API 单测。
- 注入 1px diff → diffRatio 阈值行为正确；cid 忽略区生效（程序化断言）。

## M4 语义层 Why 面板 + 依赖图（低代码差异化）

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m4-why-dependency-graph-plan.md`）：**前端侧收敛**——统一 why(cid) 归因（五类 + EvidenceLink + why:<verdict> 自动截图）、依赖图写边（M1 观察者）/派生边/读边（demand-time 检查记录；span 级完整收集器 Deferred）、queryImpact + 2k 降级、selector 三级建议（data-testid 优先）、面板 node-tab Why 区块、demo e2e（归因文本 + evidence 可达 + selector 解析）。deferred：写读竞态检查、writer 身份归因、完整 ScopeDependencyCollector、依赖图可视化——均入 Non-Goals/Deferred 记账。

**目标**：选中节点回答"为什么"。（总体 §7）

任务：

1. Why 归因（§7.1）：五类归因链——meta 归因（disabled/visible）、props 归因、不渲染归因（visible/region/error boundary）、reaction 归因、数据归因（反查快照历史首写 epoch）；产出 `WhyReport` + 可点击 `EvidenceLink`（跳时间轴/cid/表达式）。底座扩展 `explanations.ts`。
2. 依赖图（§7.2）：写边（快照 diff）/读边（依赖收集器）/派生边（region）；>2k 边退化为路径查询。
3. cid 选择器（§7.3）：点选元素 → `data-cid` 直达；附传统 selector 建议（`data-test` > `data-cid` > 最短唯一 CSS）。（2026-11-18 勘误：仓库产物实际为 `data-testid`，M4 落地按 `data-testid` 优先。）
4. Why verdict 自动附截图证据（复用 M2 capture：`tag: 'why:<verdict>'`）。

验收：demo 页构造"disabled 之谜/不渲染之谜"用例，Why 面板给出正确归因（e2e 程序化断言归因文本与 evidence 链接可达）。

## M5 录制与确定性回放 + 视频录制

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m5-record-replay-video-plan.md`）：**前端侧收敛**——DevSession 采集过 M0 schema 校验、确定性回放（checkpoint 哈希分歧检测 + 停驻）、副作用 stub、fake-clock（M3 Deferred 收口）、视频 MediaRecorder/关键帧降级、IndexedDB LRU 缓存、30 步录制→刷新→重放一致 e2e。deferred：UI 事件路径录制（需 action-dispatcher 层 afterAction 录制回调接线，当前录制面为 automation dispatch）、回放 UI 检查器（E4 Console v2）、半真模式、转码/缩略图（M6）。

**目标**：用户会话可录制、可在新 runtime 确定性重放；会话可出视频。（总体 §8 · 采集 §7）

任务：

1. 录制器（§8.1）：归一化输入事件（`FluxActionEvent` 载荷）+ fetcher/stream 响应帧 + fake-clock 事件 + 周期 checkpoint（revision 向量 + 关键路径哈希）；全程 redaction。`DevSession` v1 落 docs 规范（M0 schema）。
2. 回放器（§8.2）：新 `SchemaRenderer` + fetcher stub 走录制响应 + fake-clock；每步比对 checkpoint，分歧记 `Divergence {step, path, expected, actual}` 并可停驻检查；副作用默认 stub（navigate/dialog 记录不执行）。
3. **视频录制**（采集 §7）：`autoScreenshot` 的 canvas 产物 → 录制 canvas → `MediaRecorder`（webm/vp9）事件驱动帧；降级 = 关键帧序列 + 时间戳；产物入本地缓存，转码归档留 M6。
4. 本地会话缓存：IndexedDB LRU（配额 <200MB）。

验收：

- playground 录制 30 步交互 → 刷新页面重放 → 程序化断言最终 store/DOM 与录制终点一致。
- 注入随机数用例能被分歧检测捕获并定位路径。
- 100 步增量媒体总量 < 15MB（WebP）；录制含视频的会话可回看（页面内播放）。

## M6 Java 网关与全栈拦截 + 媒体归档（nop-entropy 侧）

> 状态（2026-11-26 勘误附注，取代 2026-11-18 BLOCKED 附注）：nop-entropy 仓库实位于本机 `~/app/nop-entropy`（旧勘误的 ~/sources 检索面失效），M6 解锁。**M6-WI1 已落地**（nop-entropy 侧 plan `ai-dev/plans/2594-nop-devtools-gateway-wi1.md` completed：新模块 nop-devtools-gateway——M0 协议 Java 符合性闭环〔fixtures 15 valid+21 invalid 正反双向〕+ WSS 容器无关 handler 会话三方法/租约清扫+forceDetach 推送/权限位三值 fail-closed/log 环形缓冲/拦截帧引擎 continue-modify-shortCircuit-超时 degraded + before 帧只读，23/23 测试绿，两轮对抗审查 + 两轮独立 closure audit）；随批修复本仓库 methods.schema.json 两处等值重复 "type" 键（语义不变）。Deferred：服务边界织入 + correlate（WI2）、store/archive/ffmpeg/视觉基线库（WI3）、前端 GatewayClient 接入（WI4，flux 侧后继 plan）。

> 落地状态（2026-11-28 勘误附注，flux 侧 plan `docs/plans/2026-11-28-m6-wi4-gateway-client-plan.md`）：**M6-WI4 前端接入已落地（mock 网关验证边界）**——`@nop-chaos/nop-debugger` 新增 `GatewayClient`（M0 RPC 客户端：connect/attach/heartbeat/detach、pending id 关联 + 超时 reject、事件订阅 `intercept.frame`/`intercept.degraded`/`session.forceDetach`、断连降级）+ TS 协议面同步 WI2 增补两方法（`PROTOCOL_METHODS` 9→11，符合性用例补 `intercept.auditQuery`/`correlate.spansQuery`）+ 控制器集成（`createNopDebugger` 可选 `gateway:{url}` 默认关、store→`log.emit` 差量镜像〔失败静默计数不重排本地〕、`capture.upload` 指数退避重试队列〔失败落 SessionCache record 域、FIFO 重放〕、intercept register/resolve API、`baseline.get/put` 透传）+ 面板集成（timeline 拦截帧列表 continue/modify/shortCircuit + degraded 标记 + auditQuery 视图、correlate 双泳道按 interactionId `spansQuery` 并列渲染、未连接态零 UI）。**诚实边界**：全链验证以 in-process mock WebSocket 网关（协议逐字节过 M0 schema）完成；真实 Java 网关（nop-devtools-gateway WI1–WI3）联调环境验收（M6 验收四条）依赖跨仓库 WSS 环境与鉴权账号，归后继双侧联调 plan。

**目标**：Cypress net-stubbing 的全栈版 + 媒体/会话服务端归档。（总体 §10 · 采集 §9）

任务（nop-entropy 平台工程，Java，模块划分见总体 §10.1）：

> 协议勘误（2026-11-28，nop-entropy plan 2597 WI2）：M0 `methods.schema.json` methods 枚举 +`intercept.auditQuery`/`correlate.spansQuery`（minItems 9→11 + 四 definitions）、`fixtures.json` method-registry 样本 +2——Java 模块快照与符合性用例已同步，flux 侧 nop-debugger vitest 285/285 全绿；前端消费方（GatewayClient）接线归 M6-WI4，sync 状态：schema 已同步、无前端用例缺口（既有用例不枚举 methods 面）。
>
> 落地状态（2026-11-28 勘误附注，nop-entropy plan `ai-dev/plans/2598-nop-devtools-gateway-wi3.md` completed）：**WI3 收敛**——`capture.upload` / `baseline.get/put` 快速失败留置换为真实归档实现：容器无关 `DevToolsArchiveStore` SPI + 文件系统默认实现（对象存储/DB 适配归宿主 successor）、脱敏终检 `RedactionGuard`（M6 验收"漏配规则被拦截"负向用例经真实 handler 落地）、ffmpeg 转码钩子（TRANSCODED/SKIPPED/FAILED 诚实标记入存档元数据）、`VisualBaselineLibrary` 按 key 版本链 append-only；**全部在 frozen M0 definitions 内实现零协议变更**（draft review B1–B4 裁定，超出协议的表达下沉模块内存档元数据）；nop-entropy 侧 54/54 测试绿 + java-lint 0 + 独立 closure audit PASS（A1–A3 修缮）。归档查询/生命周期策略与 GatewayClient（本仓库 WI4）为后继。

1. DevTools Gateway（`api/` + `session/`）：按 M0 冻结协议实现 WSS endpoint、会话 attach/detach/心跳、鉴权 + 权限位（`devtools:debug` / `devtools:intercept-write` / `devtools:replay-others`）、超时自动放行。
2. 服务端拦截（`intercept/`）：服务调用边界织入 phase 帧（`before:handler`/`after:handler`）；前端 resolve（continue/modify/shortCircuit，eventId 关联）；超时 continue 标记 degraded；改参默认禁用 + 会话级确认 + 审计。
3. 全栈关联（`correlate/`）：interactionId ↔ traceId/span，时间轴双泳道（前端 action/api 段 + Java span 段），点击互跳。
4. 归档（`store/`）：`capture.upload`（脱敏终检 → 对象存储 WebP/MP4 + DB 元数据）+ 会话归档 + ffmpeg 转码（webm→mp4 + 缩略图）+ 视觉基线版本化库（`baseline.get/put`，按 schemaFingerprint）。
5. 前端配套：GatewayClient 接入（log 镜像、拦截订阅 UI、上传重试队列、失败本地保留）。

验收（联调环境）：

- 时间轴显示同一次交互的前端 action → fetcher → Java span 全链。
- 拦截帧改一个响应参数，前端渲染随之变化（程序化断言）；超时不 resolve → 业务自动放行且面板显示 degraded。
- 无调试权限账号被网关拒绝；拦截帧改参需授权且有审计记录。
- 截图/视频上传经网关二次脱敏校验（漏配规则被拦截的负向用例）。

## M7 生产诊断模式 + AI 深化

> 落地状态（2026-11-18 勘误附注，plan `docs/plans/2026-11-18-m7-production-diagnostics-plan.md`）：**前端侧收敛**——`__FLUX_DEVTOOLS__` 宏裁剪（生产 bundle 内核不可达 + `check:devtools-tree-shake` 门禁入 check 链，静态验证；运行时探针经 no-op controller stub 同形状保证）、诊断包采集/脱敏终检/重放、AI 修复输入聚合（类型定义在 nop-debugger 侧，nop-debugger-ai 消费）。deferred/blocked：CDP 通道 A 与 gateway 上传归 M6（BLOCKED——nop-entropy 仓库不在本机）；AI 建议 schema-patch 完整对接归 nop-debugger-ai 侧。
> 落地状态（2026-11-28 勘误附注，plan `docs/plans/2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan.md`）：**M7 Deferred 两面（CDP 通道 A + 诊断包 gateway 上传）已收口（mock 网关验证边界）**——诊断包网关上传：`gateway` 选项扩展 `{ url, diagnosticUpload? }`（默认关），`collectDiagnosticBundle` 脱敏终检（真实 redactData 接入；`redactionProof.maskApplied` 回填脱敏配置开关——redactData 仅在 enabled 时脱敏，二者等价，评审 M4）后经 `CaptureUploader.enqueue` 以 `kind:"session"`（base64 JSON，M0 冻结 schema 零协议变更）入重试队列：失败落 SessionCache 本地保留 + 指数退避 FIFO 重放，不影响本地诊断包返回值；`diagUpload` 状态（pending/uploaded/failed-local + mediaId/url）经 gateway snapshot 与 store 事件回填、overview tab 仅存在上传记录时显示；CDP 通道 A（采集 §2.1）：宿主注册式钩子 `registerCdpChannel(hook)`——宿主自接 `Page.captureScreenshot`，内核不感知 CDP 协议细节，诊断包采集对关键帧（断言失败/首末帧）追加 `tag:"diag:cdp"` 高保真补图，钩子异常/超时 2s 降级跳过 + `degraded` 标记入 bundle 元数据，S2 通道零退化、未注册时 bundle 键形同形（字节面：默认脱敏开关下本地采集内容较 M7 基线含掩码，属评审 M4 预期修复）；全链 vitest（mock 网关 + mock 钩子）330/330 绿，生产 tree-shake 红线不回退（`check:devtools-tree-shake` kernel-free，新增面全在 playground `__FLUX_DEVTOOLS__` 门控动态 import 内核域）。**宿主注册式边界（诚实边界）**：真实 CDP 接线归宿主/联调面，真实 Java 网关联调验收仍归 M6 四条（跨仓库 WSS + 鉴权，独立联调 plan）；AI 建议 schema-patch 完整对接仍归 nop-debugger-ai 侧。

**目标**：调试能力反哺生产支持与 AI 辅助（`nop-debugger-ai` 已有底座）。（总体 §9 · 采集 §2.1）

任务：

1. 构建开关（§9.4）：`__FLUX_DEVTOOLS__` 构建宏裁剪，生产仅留错误遥测 + 最小诊断包采集器（动态 import）。
2. 诊断包：脱敏 `DevSession`（事件流 + 快照摘要 + schema patch 审计 + **关键帧挑选**：断言失败/Why verdict/首末帧）上传 gateway；工程师开发环境**重放诊断包**复现。
3. CDP 截图通道 A（采集 §2.1）：可选调试通道接入 `Page.captureScreenshot`，用于诊断包高保真补图（跨域资源多的场景）。
4. AI：Why 面板结论 + 会话回放分歧报告 + 视觉 diff 区域作为 AI 修复建议输入（对接既有 `nop-debugger-ai` schema-patch 流）。

验收：

- 脱敏规则单测（敏感字段/敏感画面区域不出现在诊断包）。
- 生产构建产物中 DevTools 全量内核不可达（静态检查 + 运行时探针）。
- 端到端"生产诊断包 → 开发环境重放 → AI 建议"演示用例。

---

## 里程碑节奏建议

- **M0 尽快启动**（纯文档/Schema 工作，无代码风险）；M1–M3 flux 仓库内闭环，完成即"追平 Cypress 核心体验 + 内置截图超越"。
- M4 与 M5 可并行（不同子模块）。
- M6 需要 nop-entropy 平台侧排期：M0 完成即可并行开发网关骨架（用模拟前端联调），M1 完成后接入真内核；M5 完成后归档/转码全量接入。
- **E 轨道**：E1 在 M1 后启动；E3 批量迁移可与 M4/M5 并行推进；E4（删除 Playwright）必须等 244 个 spec 全部迁移且双引擎对照期无差异方可行。
- **B1（终局）**：M7 + E5 全部完成后执行 Cypress 实测对比；对比报告通过门禁标准 = 项目收官。
- 每阶段立正式 plan（`docs/plans/`），走 plan → implement → closure audit 链；跨仓库（M6）单列人工门禁。

## 全局验收（项目级）

1. `pnpm typecheck / build / lint / check / test` 全绿（每阶段）。
2. 性能红线：调试器关闭时渲染路径零额外开销（微基准守护）；开启时 P95 交互延迟增幅 < 10%；自动截图步进增加 < 15ms；增量媒体 100 步 < 15MB。
3. 安全红线：脱敏规则覆盖事件流、快照、录制帧、截图遮罩、上传链路（前端 + 网关双重）；网关拦截默认只读；生产构建全量内核不可达。
4. 协议红线：任何协议变更必须回到 M0 Schema 更新并两端符合性用例同步。
5. **收官红线（B1）**："全面超越 Cypress"必须以 B1 实测对比报告为准，未实测前任何文档/宣传口径不得声称超越。
