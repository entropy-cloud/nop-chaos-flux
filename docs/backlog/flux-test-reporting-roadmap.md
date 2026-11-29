# Flux Test Reporting Roadmap（对齐并超越 Cypress Report · Playwright 工程参照）

> Last Updated: 2026-11-28
> Source: `docs/backlog/00-roadmap-authoring-guide.md`、`docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`（§7/§10 实测基线）、`docs/research/2026-11-17-flux-test-backend-design.md`、Cypress 16.4.0 官方 changelog、Playwright 官方文档
> 源码参照（只读审查用）：`~/sources/cypress`（cypress-io/cypress 浅克隆）· `~/sources/playwright`（microsoft/playwright v1.66 浅克隆，reporters/html-reporter/trace-viewer 三包为报告能力核对基准）

## Purpose

本文是 flux 自研测试后端（`@nop-chaos/flux-test-server` + `@nop-chaos/flux-test-driver`）**测试报告能力轨道**的阶段索引与状态面，按 `docs/backlog/00-roadmap-authoring-guide.md` 拟制。目标由需求方明确给出：**报告能力彻底对齐并超越 Cypress**，工程实现以 Playwright 的 report（HTML reporter + trace viewer + 报告器族 + CI 集成）为参照系。

本文是编排层，不是 execution plan、不是设计文档。报告数据模型与产物格式的技术契约归 TR1 交付时落 `docs/research/2026-11-17-flux-test-backend-design.md` 增补章；本文只登记交付范围与状态。

**口径红线**：轨道验收采用程序化对比（TR7/TR8 双门禁）。任何「已对齐/已超越」表述在两道门禁通过前不得写入任何文档或宣传口径（与路线图 B1 红线同一纪律）。

## Phase Status

> **这是全文件唯一的动态状态区。更新状态只改这里。**

> **TR8 程序化门禁裁决（2026-11-29）**：13 场景双侧实测（Cypress 16.4.0 官方发行版 vs flux dist cli）程序化门禁 **PASS**（产物完整性 13/13 双侧、可比对尺寸 junit 0.88×/截图 0.091× ≤ 冻结阈值 2×、CI 产物双侧可解析；视频/报告尺寸按 form-factor declared 不可比对）。证据：`docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`（全部数字可由 `_tmp/flux-tr8-harness/` 复算）。**「对齐并超越」整体红线不解禁**：双盲人工门禁材料就绪待执行（报告附录 A，T1–T5 任务卡覆盖 S1–S13）；人工门禁完成前 TR8 状态保持 `todo`，完整裁决待登记。
> 状态流转：plan 通过独立 draft review → `todo` 改 `planned`；plan 通过 closure audit → `planned` 改 `done`（不得提前）。一个 plan 对应本文一个工作项。

- TR1. 报告数据模型四级化（run→spec→用例→断言，含 Command Log 落盘与 Console 崩溃修复）: `done`
- TR2. 失败产物采集（自动截图 + 控制台/网络监听 + 运行视频）: `done`
- TR3. 报告器套件（terminal 用例级 + JSON v2 + JUnit XML + github annotations + 多报告器并行 + 报告器接口 v1 + `--reporter` CLI）: `done`
- TR4. HTML 报告查看器（静态自包含产物；trace 内嵌/控制台内嵌/DOM 快照回放为可裁剪 stretch）: `done`
- TR5. 历史、flake 统计与趋势（本地版 Cypress Cloud analytics）: `done`
- TR6. 语义报告面（超越项：内核语义断言/Why 归因/会话回放链接入报告）: `done`
- TR7. 对齐矩阵程序化审计（Cypress 与 Playwright 双侧对称，冻结功能清单，入 `check` 链）: `done`
- TR8. Cypress 实测对比门禁（12–15 报告场景双实现；结论作为 B1 报告分域输入）: `todo`

## 对照基线（为什么以两家为参照）

| 维度                               | Cypress 16.4                                                | Playwright                                                                                        | flux-test 现状（2026-11-28 实测，见评估报告 §7）                      |
| ---------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 结果粒度                           | 用例 + 每条命令（Command Log）                              | 用例 + 嵌套 step + attachment + annotation                                                        | **spec 文件**（文件内用例只是注释）                                   |
| 断言级数据                         | 命令级 pass/fail + Chai 断言                                | expect 调用 + soft assertion                                                                      | 字段已声明、从未填充（409 条历史记录全空）                            |
| 失败自动截图                       | ✅ 默认（viewport/fullPage 档位 + 回调钩子）                | ✅ screenshot: only-on-failure                                                                    | ❌ 有 CDP 通道但 runner 从不调用                                      |
| 运行视频                           | ✅ 默认（ffmpeg 压缩，`videoCompression` 可配）             | ✅ video: on                                                                                      | ❌ 内核有 MediaRecorder 管线，runner 不接、无查看面                   |
| Trace（DOM 快照+网络+控制台+源码） | Test Replay（**Cloud 付费**）                               | ✅ 本地免费 trace viewer（snapshot/network/console/source/attachments/annotations 六页签）        | ❌                                                                    |
| 报告器                             | spec/json/junit/teamcity 内置 + `--reporter` mocha 生态契约 | list/line/dot/json/junit/html/blob/github(perfetto)/empty + ReporterV2 自定义 API + merge-reports | 终端文本 + 最小 JSON（reporter.ts 35 行）                             |
| HTML 报告查看器                    | App 内 runner（本机交互式）；历史归 Cloud                   | ✅ 静态 HTML report：过滤/搜索/tags/时长/flaky 标记/错误 diff/before-after 截图滑杆/内嵌 trace    | ❌（控制台是运行态工具，非报告产物；失败详情抽屉实测崩溃）            |
| CI 集成                            | junit + Cloud                                               | junit/annotations/merge-reports                                                                   | ❌ 无 JUnit；CI 无法呈现                                              |
| 历史/趋势/flake                    | Cloud analytics（flake detection）                          | 报告内单 run；跨 run 归 CI                                                                        | `_tmp/flux-runs` 平铺 JSON，无索引/保留/flake 统计                    |
| 白盒语义报告                       | ❌                                                          | ❌                                                                                                | 🟡 语义断言通道已存在但断言结果不上报（`assert.result` 链路两端悬空） |

结论：报告轨道的差距集中在**数据模型、产物采集、报告器、查看器、历史**五层。超越面在第六层——flux 是唯一能把内核语义证据（cid 检视、Why 归因、作用域快照、会话回放）直接写进测试报告的方案，Cypress 与 Playwright 的黑盒架构均做不到。

## Framework / Platform Reuse

以下能力已存在，**不得重建**，只做组装：

| 能力             | 提供方                                                                                                                   | 说明                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CDP 通道         | `flux-test-server/src/launcher.ts` + `cdp-client.ts`                                                                     | `Page.captureScreenshot` 封装已存在（`PageHandle.screenshot`，launcher.ts:228），runner 未调用；console/network 监听与 `Fetch.enable` 同通道即可挂                                    |
| 断言上报链路     | `flux-test-driver` `ft.ts:118→notifyAssertSafe→globalThis.__fluxTestNotifyAssert` 钩子 + `kernel.ts:78` `notifyAssert()` | 两跳管道均已实现但两端悬空：无任何代码安装该 globalThis 钩子、`notifyAssert` 零调用方、server 端仅订阅 `log.emit`（console-server.ts:194）无 `assert.result` 处理器——TR1 补齐两跳接线 |
| 内核 Command Log | `flux-test-driver/src/kernel.ts:45` `startLogEmit`（driver 侧每秒最多 20 条推 console 流）                               | 仅进 console 内存（console 端 500 条封顶，console/app.tsx:75）不落盘；TR1 随 run 持久化                                                                                               |
| 视频管线         | `nop-debugger/src/capture/video.ts` MediaRecorder/关键帧降级                                                             | TR2 复用关键帧形态（MediaRecorder webm 分支 browser-only，Node 侧不复用），帧源走 CDP `Page.startScreencast`（不依赖内核截图保真度修复）                                              |
| 会话录制/回放    | `nop-debugger` `startRecording/replaySession` + IndexedDB LRU                                                            | TR6 的回放链接数据源已就绪                                                                                                                                                            |
| run 历史落盘     | `flux-test-server/src/run-history.ts`                                                                                    | `results.json` 结构 + artifacts 服务端点（含路径安全校验，run-history.ts:157）已存在                                                                                                  |
| 控制台壳         | `console/app.tsx` + `history.tsx` + esbuild bundle                                                                       | TR4 控制台内嵌只读页复用；主形态为静态 HTML 产物                                                                                                                                      |
| `@nop-chaos/ui`  | 组件库                                                                                                                   | 查看器 UI 禁止裸 HTML（仓库 ui-consistency 门禁）                                                                                                                                     |
| 文档/产物政策    | `_tmp/` gitignore、媒体上 OSS 政策                                                                                       | 报告产物目录设计必须遵守 AGENTS.md 产物政策（不入 git）                                                                                                                               |

**轨道前置条件（归调试器轨道 P0，非本轨工作项）**：内核页内截图保真度修复（评估报告缺陷 #2，`capture/screenshot.ts` 样式表未内联）。本轨全部产物走 CDP 真实截图/`startScreencast` 通道，不阻塞；该修复未完成期间，内核内嵌视觉面（Why 证据图、步骤缩略图）的缺陷保持登记在案。

## Current Baseline

- 评估报告（2026-11-28）实测：报告粒度=spec 文件；`assertions`/`visual` 图像引用/`replayUrl` 三个字段从未填充；Console 失败详情抽屉 React 崩溃（`console/app.tsx:160`）；失败产物仅错误文本 + sessionId；无 JUnit；历史无保留策略且 runner 临时目录泄漏 574 个/1.2GB。
- 数据面现状：`RunHistoryRecord` 除 `results` 外仅 8 个标量顶层字段（run-history.ts:23-33）；`extractVisualArtifacts` 靠正则解析错误消息；driver 侧 `startLogEmit` 事件流只进 console 内存不落盘。
- runner 状态枚举只有 `passed | failed | timeout | expected-failure`（runner.ts:18），无重试/flaky 概念——本轨 TR2/TR4/TR5 的 flaky 相关字段按「预留渲染 + 由 TR5 历史统计回填」口径交付，不假设 runner 具备重试能力。
- 本轨与测试后端其他能力（网络拦截、并行、重试、多浏览器）**不互相阻塞**：报告轨道可在现状 runner 上交付；runner 并行/重试属测试后端轨道，TR5 的 flake 统计按「多次运行历史」口径实现，不依赖 runner 自动重试。

## Phases

| Phase                      | Status | Owner Doc                                  | Dependencies      | Reuse                                                       | Plan                                                       |
| -------------------------- | ------ | ------------------------------------------ | ----------------- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| TR1 报告数据模型四级化     | `done` | test-backend 设计增补章 + `run-history.ts` | —                 | `notifyAssert` 两跳链路、`RunHistoryRecord`、`startLogEmit` | `docs/plans/2026-11-28-tr1-report-data-model-plan.md`      |
| TR2 失败产物采集           | `done` | 同上（产物格式节，增补章 §9.6–9.9）        | TR1               | `PageHandle.screenshot`、视频编码管线、CDP domain 监听      | `docs/plans/2026-11-28-tr2-failure-artifacts-plan.md`      |
| TR3 报告器套件             | `done` | 同上（报告器节，增补章 §9.10–9.16）        | TR1               | `reporter.ts`、runner 退出码协议                            | `docs/plans/2026-11-28-tr3-reporter-suite-plan.md`         |
| TR4 HTML 报告查看器        | `done` | 同上（查看器节，增补章 §9.17–9.21）        | TR1, TR2          | esbuild bundle、`@nop-chaos/ui`、artifacts 端点             | `docs/plans/2026-11-28-tr4-html-report-viewer-plan.md`     |
| TR5 历史、flake 统计与趋势 | `done` | 同上（历史/flake 节，增补章 §9.22–9.26）   | TR1               | `run-history.ts`、控制台诊断页                              | `docs/plans/2026-11-28-tr5-history-flake-trend-plan.md`    |
| TR6 语义报告面             | `done` | `nop-debugger-ai.md` 边界节 + 评估报告 §9  | TR2, TR4          | 语义断言、why(cid)、`replaySession`、`DiagnosticBundle`     | `docs/plans/2026-11-28-tr6-semantic-reporting-plan.md`     |
| TR7 对齐矩阵程序化审计     | `done` | 本 roadmap + 评估报告 §10/§11              | TR1–TR6（含传递） | Cypress/Playwright 源码克隆（对照基线表 + 冻结功能清单）    | `docs/plans/2026-11-29-tr7-alignment-matrix-audit-plan.md` |
| TR8 Cypress 实测对比门禁   | `todo` | 本 roadmap + 评估报告 §11.4                | TR7               | Cypress 官方发行版                                          | —                                                          |

## Phase Details

### TR1 报告数据模型四级化

- 报告记录升级为 `run → spec → 用例（test） → 断言/命令日志条目` 四级：每用例有标题/状态/时长/错误对象（message + stack），断言级含 `ft.expect.*` 与 `ft.expectWeb` 两通道的 pass/fail、实际值/期望值摘要、耗时。
- 接线 `assert.result` 两跳：`installFt` 安装 `globalThis.__fluxTestNotifyAssert`（现无人安装）→ `kernel.notifyAssert` 现有发送面；server 端新增 `assert.result` 订阅（现仅 `log.emit`）。`ft.expect.*` 失败不抛错的现状保留，但每次判定上报；断言聚合数填充 `results[].assertions`。
- Command Log 随 spec 落盘到 run 目录：条目带 `parentId` 嵌套链（内核 `log-tree.ts` 的树形语义），落盘保留树形而非拍平——对标 Playwright 嵌套 step 层级与 Cypress 命令树。
- **同批修复** Console 失败抽屉崩溃（错误对象当文本渲染），验收以「失败 spec 的抽屉可展开且含堆栈」程序化断言。
- 向后兼容：`results.json` 旧字段保留；JUnit/HTML 消费新模型。
- 档位：必须自动化（数据模型 schema 校验 + 两跳接线判别用例先红后绿）。

### TR2 失败产物采集

- 失败/超时 spec 自动截图：runner 经既有 CDP 通道调 `Page.captureScreenshot`（真实渲染，非页内 foreignObject 管线），写入 run 目录 artifacts/，`results[].artifacts.screenshot` 引用；档位与可配项对齐 Cypress 面——viewport/fullPage 两档、开关与目录可配（对应 `screenshotOnRunFailure`/`screenshotsFolder` 命名语义）。
- 控制台与网络监听：runner 挂 `Runtime.consoleAPICalled` / `Runtime.exceptionThrown` / `Network.responseReceived`（失败 spec 前后窗口），入 artifacts；run 级未归属异常（spec 窗口外的 exceptionThrown，如 bootstrap/间隔期崩溃）单列入 run 记录（对齐 Playwright 全局错误收集）。
- 采集面立场：截图回调钩子（Cypress `onBeforeScreenshot`/`onAfterScreenshot` 一类用内 API）不实现——本轨采集为 runner 驱动，非用内扩展点；在 TR7 矩阵登记为 declared。
- 运行视频：帧源 CDP `Page.startScreencast` → 复用 MediaRecorder/关键帧编码管线；默认关、`--video` 开（与 Cypress 默认开的差异在 TR7 矩阵作为显式取舍登记）；压缩策略 = MediaRecorder 码率/关键帧抽稀，ffmpeg 转码声明 out-of-scope（无服务端归档消费者）。
- 档位：必须自动化（失败注入 spec → 断言产物文件存在 + 截图像素非空 + console 条数 ≥ 注入数）。

### TR3 报告器套件

- terminal reporter 升级：用例级行 + 失败堆栈 + 慢用例标记。
- JSON v2：完整数据模型（含 artifacts 引用与 command log 路径），落盘路径可配。
- JUnit XML：用例级 `<testcase>`、失败/跳过映射（重试字段预留：runner 无重试能力，交付后由后端轨填充），满足 CI 测试面板最低接入要求。
- github annotations 产出：CI 环境下按 PR annotations 格式输出失败摘要（对标 Playwright github reporter 的 `::error` 指令面）。
- 多报告器并行：`--reporter` 接受逗号分隔组合（如 `list,junit=./report.xml`），覆盖「终端 + CI 文件」同跑的常态需求（mocha-multi-reporters / multiplexer 同位物）。
- 报告器接口 v1：数据模型 → 报告器的稳定 TS 接口并文档化（ReporterV2 同位物）；第三方进程外插件加载机制声明 out-of-scope（现阶段无社区生态诉求，接口稳定优先）。
- 退出码协议保持不变（expected-failure 语义沿用）。
- 档位：必须自动化（各格式快照测试 + JUnit 结构断言 + 多报告器组合判别用例）。

### TR4 HTML 报告查看器

- **核心范围（单 plan 交付面）**：静态自包含 HTML 报告产物（`--report-dir` 输出 + 单 zip 打包内联资源，可直接上 OSS），对标 Playwright HTML report：按状态过滤（passed/failed/timeout/expected-failure；flaky 项为 TR5 回填的预留位）、搜索与 tag、时长排序、错误详情（message + stack + 源码 code frame 片段，对齐 Playwright 错误页）、失败截图 before/after 对比、console/network 面板、command log 树展开、错误块一键复制。
- **stretch 项（可在 closure 时裁剪，逐项在 TR7 矩阵预登记为 declared tradeoff，裁剪即须附书面理由）**：trace 视图内嵌（截图 + console + network + command log 按时间轴联动，对标 trace viewer 本地免费形态）；DOM 快照逐帧回放（Cypress Test Replay 的本地免费对位——两家黑盒均将此能力置于付费 Cloud，本轨若裁剪即为显式取舍而非能力缺口）；控制台 `--open` 内嵌只读报告页；project/浏览器维度过滤（随多浏览器轨道追加，理由：单浏览器现状）。
- 档位：必须自动化（报告 HTML 由 fixture run 生成，DOM 断言验证过滤/详情渲染；stretch 裁剪与否均跑同一套核心验收；控制台崩溃回归用例在案）。

### TR5 历史、flake 统计与趋势

- run 历史升级：分组（全量/单跑/分支标识）、保留策略（可配 N 天或 M 条）、索引文件；`_tmp` 政策不变。
- flake 统计：按 spec 聚合近 N 次运行的 pass/fail 矩阵，产出 flake 率与「瞬态 vs 持续红」分类，替代现在「solo 复跑绿即归因」的手工口径；结果回填 TR4 的 flaky 过滤位与标记。
- 趋势：时长趋势 + 失败 Top 列表，进 HTML 报告的历史页签。
- 档位：必须自动化（多 run fixture → 统计断言）。

### TR6 语义报告面（超越项）

- 语义断言入报告：`ft.expect.cid/why/scope` 判定结果与内核证据（verdict/parts/evidence）作为结构化 attachment 落入用例记录——Cypress/Playwright 黑盒架构无法提供的「为什么失败」证据链。
- 失败 spec 自动附 DevSession 回放入口：复用 `collectDiagnosticBundle` + `replaySession`，报告内给出 `replayUrl`（填充现预留字段）；回放分歧点直接定位到步与路径。
- 网络拦截帧/网关联测数据（若测试后端轨道已交付 intercept）进报告的请求泳道。
- 档位：必须自动化（语义 attachment schema + 回放链接判别用例）。

### TR7 对齐矩阵程序化审计

- **双侧对称门禁**：对照基线表逐行审计，Cypress 列与 Playwright 列使用同一三段式证据 tuple（flux 实现文件 + 测试证据链接 + 与参照实现的行为差异注记）；任一侧「参照实现有而 flux 无且未附书面取舍」即 fail。
- **冻结功能清单**：审计清单为独立冻结文件，Playwright 侧从 `~/sources/playwright` 的 html-reporter（状态过滤/搜索/tags/时长排序/flaky 标记/错误 diff+滑杆/图片 attachment/trace 内嵌/错误源码 code frame/annotations 显示）与 trace-viewer（snapshot/network/console/source/attachments/annotations 页签）枚举，Cypress 侧从报告面（command log/失败截图/video/junit/teamcity/`--reporter` 契约/Test Replay 云面）枚举；审计脚本入 `check` 链。
- **冻结纪律（防清单自查自过）**：①清单冻结前必须过一轮独立枚举（fresh-context 审查者对照两份源码克隆 diff 清单，防实现者整行遗漏）；②文件头钉住的 Cypress/Playwright 参照版本变更时，冻结清单必须重新枚举并 diff，记录于 `docs/logs/`。
- TR4 stretch 裁剪项、TR2 视频默认关、TR3 插件加载 out-of-scope 等已声明取舍在此矩阵逐项核对「已声明且附理由」；未预登记的 stretch 裁剪视为未说明缺口。
- 档位：必须自动化（矩阵审计脚本入 `check` 链，清单文件驱动）。

### TR8 Cypress 实测对比门禁

- Cypress 实测对比：12–15 个报告场景（失败定位全程、报告打开→根因耗时、CI 呈现、历史回看）双实现，程序化指标（产物完整性、报告尺寸、打开耗时）+ 双盲人工任务完成率。
- Playwright 参照已由 TR7 冻结清单覆盖；TR8 聚焦与 Cypress 的正面对比实测。
- 门禁通过前，一切文档/宣传口径不得声称「对齐并超越」；通过后在本文件 Phase Status 顶部登记裁决与证据链接。TR8 结论作为 B1（整体 bake-off）报告分域的先行输入，不替代 B1。
- 档位：必须自动化（实测对比报告落 `docs/research/`，指标程序化采集）。

## Dependency Graph

```mermaid
TD
  TR1[TR1 数据模型四级化] --> TR2[TR2 失败产物]
  TR1 --> TR3[TR3 报告器]
  TR1 --> TR4[TR4 HTML 查看器]
  TR2 --> TR4
  TR1 --> TR5[TR5 历史/flake]
  TR2 --> TR6[TR6 语义报告面]
  TR4 --> TR6
  TR1 --> TR7[TR7 对齐矩阵审计]
  TR2 --> TR7
  TR3 --> TR7
  TR4 --> TR7
  TR5 --> TR7
  TR6 --> TR7
  TR7 --> TR8[TR8 Cypress 实测门禁]
```

## Cross-Cutting

- **产物政策**：报告/截图/视频一律不入 git（`_tmp` 或 run 目录 + `.gitignore`；对外分享走 OSS 链接/zip），沿用 AGENTS.md 既有红线。
- **不回退**：报告数据模型 schema 快照入 `check` 链；TR1 后任何字段变更必须过 schema。
- **性能口径**：报告产物生成与查看器打开耗时的预算在 TR4 plan 中量化（对齐 Playwright HTML report 量级），不在本 roadmap 预设数字。
- **诚实披露**：每阶段交付按 `docs/logs/` 既有纪律记录「已对齐/未对齐」逐项结论；本轨不改变 B1（全面 bake-off）的独立地位——TR7/TR8 是报告专项双门禁，B1 仍管辖整体「超越 Cypress」声明。
- **明确不在本轨**：runner 并行/自动重试/网络拦截实现/多浏览器/ffmpeg 服务端转码/blob+merge-reports（依赖 runner 分片；并行交付后由本轨追加工作项）/通用 `test.attach()` 附件面与 annotations 显示（flux 无对应 runner API，随 runner 轨道追加）/failures 清单文件 reporter 与 dot/line 样式变体（terminal list 已含失败清单视图，文件形态随 CI 诉求追加）/watch-resume 与「在编辑器打开」类 runner/IDE 特性——属测试后端轨道或依赖其前置；本轨只消费其产物并在 TR7 矩阵如实声明取舍。

## Rule

- 状态更新只发生在 Phase Status；plan 交付时按 authoring guide 的 Update Triggers 翻面。
- 工作项粒度 = 一个 execution plan 的交付范围；TR 内部的批次是该 plan 的内部阶段，stretch 项为该 plan 可裁剪部分（裁剪须过 TR7 矩阵声明）。
- 本文件完成（TR8 `done`）时按 guide 执行 completion bugs/lessons summary。
