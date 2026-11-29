# Flux 原生 Trace 与诊断控制台 Roadmap（白盒深挖 · 报告与交互/美学全面超越）

> Last Updated: 2026-11-29
> Source: `docs/research/2026-11-29-reporting-ui-ux-visual-comparison.md`（三侧实测 UI/UX 评审）、`docs/testing/reporting-alignment-matrix.json`（TR7 冻结矩阵 declared 缺口）、`docs/backlog/flux-test-reporting-roadmap.md`（TR1–TR8 交付面）
> 需求方裁决（2026-11-29）：**不照抄 Cypress/Playwright 实现与功能**——以 flux 自身模型特点做最合适、最深入的设计；debugger/测试体系只服务 flux 体系，深度挖掘 flux 内部能力与知识（内核事件树、cid↔schema 映射、scope 快照、语义通道、会话录制），在功能、交互、界面美观三个层面彻底超越。

## Purpose

本文是**白盒 trace 与诊断控制台轨道**的阶段索引与状态面，按 `docs/backlog/00-roadmap-authoring-guide.md` 拟制。目标：把三侧实测评审暴露的落后面（trace/DOM 回放、命令树、code frame、交互面、视觉打磨）以 **flux 原生架构**消除并反超——不是复刻 Playwright trace viewer 或 Cypress runner 的形态，而是做黑盒工具原理上做不到的白盒深trace。

**核心架构立场（全轨红线）**：flux 是 schema 驱动渲染体系，测试运行在内核之上——每一步都可以是**语义事件**（cid + schema 节点 + 动作 + scope 状态），而非黑盒的 DOM 操作猜测。本轨所有工作项必须优先消费内核既有面（`log-tree.ts` 事件树、`snapshot-repository.ts`、DevSession 录制、why 通道、编译器 cid 映射），禁止以「照抄对手形态」为设计出发点；确需形态对齐处（如步进回放交互）以 flux 白盒数据为引擎、形态为壳。

**诚实红线（沿用）**：涉及「超越」结论表述的解禁，仍以 flux-test-reporting-roadmap TR8 人工双盲门禁 + 本轨 WT6 复测裁决为准；任何工作项交付不得提前声称全面超越。

## Phase Status

> **这是全文件唯一的动态状态区。更新状态只改这里。**
> 状态流转：plan 通过独立 draft review → `todo` 改 `planned`；plan 通过 closure audit → `planned` 改 `done`（不得提前）。

- WT1. 白盒步骤树（内核事件树贯通报告命令树 + spec 内核附着保障）: `todo`
- WT2. flux trace viewer v1（内核事件时间轴 + CDP 关键帧真实渲染步进回放 + scope 快照面板）: `todo`
- WT3. cid→schema 代码帧（schema JSON 片段 + 绑定表达式 + 渲染器类型锚定，替代行号映射）: `todo`
- WT4. 交互式诊断控制台（live 内核事件流 + 单 spec 重跑 + 语义探针，白盒形态超越交互 runner）: `todo`
- WT5. 报告/控制台 UI/UX 设计系统 pass（tokens、信息层级、暗/亮、键盘导航、视觉打磨 + 错误重复渲染修复）: `todo`
- WT6. 收官复测（同一实测协议 vs Playwright/Cypress 复测 + 美学人工评审门禁，产出全面超越裁决输入）: `todo`

## Framework / Platform Reuse

以下能力已存在，**不得重建**，只做组装与深挖：

| 能力                                     | 提供方                                                                                                                                    | 说明                                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 内核事件树                               | `nop-debugger/src/log-tree.ts`（`buildLogTree` 经 `parentEventId` 建树）+ driver `startLogEmit`（TR1 已透传 parentId/耗时）               | WT1 的数据源：树形语义事件天然存在，之前报告命令树为空仅因 fixture 未附内核                            |
| 会话录制/回放                            | `nop-debugger/src/{recorder.ts,session-bridge.ts,session-cache.ts}`（startRecording/stopRecording/replaySession，divergences 带步与路径） | WT2 回放引擎与 TR6 已接的臂/停流                                                                       |
| 快照库                                   | `nop-debugger/src/snapshot-repository.ts` + driver `snapshotPath().writtenAtStep`（TR6 消费面）                                           | WT2 步进回放的逐帧锚                                                                                   |
| CDP 真实渲染帧                           | TR2 `Page.startScreencast`/`captureScreenshot` + nop-debugger `capture/cdp-channel.ts` 关键帧                                             | WT2 时间轴帧源（真实合成器输出，非 foreignObject DOM clone——架构上规避 Playwright DOM 快照的保真缺陷） |
| cid↔schema 映射                          | flux-compiler 编译产物（schema 节点 ↔ cid）+ `RendererComponentProps` 契约                                                                | WT3 代码帧引擎：黑盒只能给 TS 行号，flux 能给 schema 节点 + 绑定表达式 + 渲染器类型                    |
| scope 快照/why 通道                      | 内核 `why(cid)`（verdict/parts/evidence）+ scope path 快照                                                                                | WT2/WT4 语义面板（TR6 语义卡已贯通）                                                                   |
| 报告器/查看器骨架                        | TR1–TR5：四级模型、assert.result 通道、html viewer（过滤/搜索/历史/flake/趋势/语义卡/分歧表）                                             | WT1/WT3/WT5 全部在此面上增量                                                                           |
| `@nop-chaos/ui` + Tailwind v4 程序化编译 | ui 组件库 + TR4 D1 `compile()` 管线                                                                                                       | WT4/WT5 交互与美学面的组件与样式引擎                                                                   |

## Current Baseline

- 三侧实测评审（2026-11-29）确认的落后面：①无 DOM 快照回放/trace viewer（Playwright trace 有逐动作 Before/After 快照 + action 列表 + Console/Network/Source 页签）；②报告命令树空（fixture 未附内核——内核事件树本身存在，贯通缺口）；③无行号 code frame（`hasCodeFrame:false`）；④错误文本重复渲染两处；⑤无交互式 runner 形态；⑥console 运行态 UI inline style 未接 Tailwind（ui 组件样式未生效）。
- 领先面（须保持并加深）：历史/flake/趋势唯一家、语义证据卡、回放分歧表（步/路径/期望/实际）、产物持久化、550KB 自包含单文件。
- TR7 冻结矩阵已把 trace 整面 cut 为 declared——本轨即该 declared 的解除轨道：以白盒架构交付**更强**的 trace，而非补 DOM-clone 形态。
- 现有 DevSession 录制覆盖自动化分发动作（评估缺陷 #7：合成输入录制薄）——WT1/WT2 须一并设计内核事件级录制增强，不能只依赖动作录制。

## Phases

| Phase                    | Status | Owner Doc                                                     | Dependencies | Reuse                                                    | Plan |
| ------------------------ | ------ | ------------------------------------------------------------- | ------------ | -------------------------------------------------------- | ---- |
| WT1 白盒步骤树           | `todo` | 增补章（新 §10 白盒 trace 节，落 flux-test-backend 设计文档） | —            | `log-tree.ts`、`startLogEmit`、TR1 四级模型              | —    |
| WT2 flux trace viewer v1 | `todo` | 同上（trace viewer 节）                                       | WT1          | recorder/session-bridge、snapshot-repository、CDP 关键帧 | —    |
| WT3 cid→schema 代码帧    | `todo` | 同上（代码帧节）                                              | —            | flux-compiler cid 映射、`RendererComponentProps`         | —    |
| WT4 交互式诊断控制台     | `todo` | 同上（控制台节）                                              | WT1, WT2     | console app、gateway live 流、`@nop-chaos/ui`            | —    |
| WT5 UI/UX 设计系统 pass  | `todo` | `docs/architecture/styling-system.md` 对齐注                  | —            | TR4 Tailwind `compile()` 管线、`@nop-chaos/ui`           | —    |
| WT6 收官复测与裁决输入   | `todo` | 本 roadmap + TR8 报告协议                                     | WT1–WT5      | TR8 harness、人工门禁材料协议                            | —    |

## Phase Details

### WT1 白盒步骤树

- spec 内核附着保障：测试基建确保每 spec 消费内核事件流（fake kernel 冒烟形态同步升级），报告命令树由内核事件树（`parentEventId` 链）真实填充——树节点是**语义步**（cid + schema 动作 + 耗时 + pass/fail），非黑盒命令猜测。
- 断言/语义卡挂接步骤节点（点开即见该步触发的断言与语义证据——黑盒工具无此关联）。
- 档位：必须自动化（fixture 内核事件注入 → 树形渲染与关联判别用例）。

### WT2 flux trace viewer v1

- **架构立场**：时间轴 = 内核事件树（白盒语义），帧 = CDP 关键帧真实渲染（事件边界触发截图，保真无 DOM-clone 缺陷），状态 = scope 快照 + why 证据——三者联动；Playwright 的 DOM 快照按TR7 declared 由本轨以「语义事件 + 真实渲染帧 + scope 状态」的白盒三联**替代并超越**，不复刻其 DOM 形态。
- 交互面：事件时间轴 scrubbing、步进前进/后退、帧与事件对齐、scope/why 侧栏随步联动、分歧步高亮（复用 replaySession divergences）。
- 录制增强：内核事件级录制（不依赖动作录制，缓解缺陷 #7 薄会话）——事件边界即回放锚。
- 产物形态：报告内嵌 trace 面（自包含，沿 TR4 单文件哲学）+ 重负载关键帧走 artifacts 相对引用。
- 档位：必须自动化（事件↔帧对齐判别、步进交互 DOM 断言、分歧高亮判别）。

### WT3 cid→schema 代码帧

- 错误/断言失败的 code frame 不做 TS 行号映射，做 **schema 帧**：由 cid 反查编译器映射，渲染 schema JSON 片段（高亮命中节点）+ 绑定表达式 + 渲染器类型 + 所在区域路径——比行号更接近 flux 用户的真实根因面。
- `hasCodeFrame:false` 场景消除（凡有 cid 即有 schema 帧；无 cid 的纯 driver 断言如实标注「非渲染树断言」）。
- 顺带修复：错误文本重复渲染两处（信息层级归一）。
- 档位：必须自动化（cid→schema 帧内容判别、无 cid 降级判别、重复渲染消除回归）。

### WT4 交互式诊断控制台

- 白盒形态的交互 runner：console 升级为「诊断控制台」——live 内核事件流（gateway 已有）+ 步骤树实时渲染 + 单 spec/单用例重跑 + 语义探针（对运行中页面直接发 `expect.cid/why` 探测并即时回报）+ 历史/trace 面入口。
- **超越口径**：Cypress runner 是黑盒命令日志 + 猜测式重试；flux 控制台是语义事件流 + cid 探针——可对任意 cid 现场问 why（黑盒原理性不可达）。
- console 运行态 UI 接入 Tailwind 管线（TR4 D1 管线复用，废除 inline style 面未生效问题）。
- 档位：必须自动化（live 流渲染、单 spec 重跑、探针回路判别）。

### WT5 UI/UX 设计系统 pass

- 报告 viewer + 诊断控制台统一设计 pass：设计 tokens（色彩/间距/字号阶梯）、信息层级（摘要→列表→详情三级动线）、暗/亮主题、键盘导航（j/k 步进、/搜索、回车下钻）、空态/加载态、过渡动画；语义卡/分歧表/时间轴的视觉打磨。
- 修复项并入：错误重复渲染（若 WT3 未涵盖）、各面板截断/空态的视觉呈现。
- 验收：美学为**人工评审门禁**（agent 不得自评美学）——产出双实现对照材料（flux vs Playwright report 同场景截屏包）+ 结构化评分表；程序化面（tokens 应用率、键盘导航 DOM 断言、主题切换）自动验收。
- 档位：程序化必须自动化 + 美学人工门禁（同 TR8 人工门禁纪律）。

### WT6 收官复测与裁决输入

- 同一 TR8 实测协议复测（13 场景 + 新增 trace/交互场景）vs Playwright/Cypress 最新版；三侧截屏对照包更新。
- 汇同 WT5 美学人工评审 + TR8 人工双盲门禁，产出「全面超越」完整裁决输入；「对齐并超越」红线解禁与否以该裁决为准。
- 档位：必须自动化（协议复跑、数字可复算）+ 人工裁决门禁。

## Dependency Graph

```mermaid
TD
  WT1[WT1 白盒步骤树] --> WT2[WT2 trace viewer v1]
  WT1 --> WT4[WT4 诊断控制台]
  WT2 --> WT4
  WT3[WT3 cid→schema 代码帧]
  WT1 --> WT6[WT6 收官复测]
  WT2 --> WT6
  WT3 --> WT6
  WT4 --> WT6
  WT5[WT5 UI/UX 设计 pass] --> WT6
```

## Cross-Cutting

- **产物政策**：新增关键帧/trace 产物沿 TR2 通道（run 目录 + 相对引用 + gitignore；对外分享 zip/OSS）。
- **白盒红线**：所有新面必须以内核/编译器数据为引擎；任何「仿对手形态」的提案须在 plan Decision 中论证其 flux 白盒数据引擎与形态差异。
- **不自评美学**：WT5/WT6 的美学裁决为人工门禁；程序化面只验收结构。
- **诚实披露**：各工作项交付按 `docs/logs/` 纪律记录领先/落后逐项结论；「全面超越」表述以 WT6 裁决为唯一解禁点。
- **明确不在本轨**：Playwright DOM-clone 形态复刻（以白盒三联替代）；Cypress Cloud 服务面；跨浏览器矩阵（随测试后端轨道）；motivation/formula 级语义断言扩展（driver 内核轨）。

## Rule

- 状态更新只发生在 Phase Status；plan 交付时按 authoring guide Update Triggers 翻面。
- 工作项粒度 = 一个 execution plan 交付范围。
- 本文件完成（WT6 `done`）时按 guide 执行 completion bugs/lessons summary。
