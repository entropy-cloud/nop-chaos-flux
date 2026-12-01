# Flux 原生 Trace 与诊断控制台 Roadmap（白盒深挖 · 报告与交互/美学全面超越）

> Last Updated: 2026-11-29（iteration 2 双审查员修订版）
> Source: `docs/research/2026-11-29-reporting-ui-ux-visual-comparison.md`（三侧实测 UI/UX 评审）、`docs/testing/reporting-alignment-matrix.json`（TR7 冻结矩阵 declared 缺口——**快照回放/逐步记录面** cut，console/network/attachments 页签已实现）、`docs/backlog/flux-test-reporting-roadmap.md`（TR1–TR8 交付面）、console inline-style 未接 Tailwind 事实（TR4 基线勘察，`console/app.tsx` inline style + ui 组件样式未生效）
> 需求方裁决（2026-11-29）：**不照抄 Cypress/Playwright 实现与功能**——以 flux 自身模型特点做最合适、最深入的设计；debugger/测试体系只服务 flux 体系，深度挖掘 flux 内部能力与知识（内核事件树、cid↔schema 映射、scope 快照与 diff、表达式求值/反应图、语义通道、会话录制），在功能、交互、界面美观三个层面彻底超越。
> 审查记录：iteration 1 双审查员（能力深度 lens / 仓库规范 lens）均 reject（合计 4+3 Major）；iteration 2 为全量修订版——修订裁定见文末「审查记录」。

## Purpose

本文是**白盒 trace 与诊断控制台轨道**的阶段索引与状态面，按 `docs/backlog/00-roadmap-authoring-guide.md` 拟制（guide §Naming 提及 `docs/components/`，仓库实践已定型于 `docs/backlog/`，沿用后者）。目标：把三侧实测评审暴露的落后面以 **flux 原生架构**消除并反超——不是复刻 Playwright trace viewer 或 Cypress runner 的形态，而是做黑盒工具原理上做不到的白盒深 trace。

**核心架构立场（全轨红线）**：flux 是 schema 驱动渲染体系，测试运行在内核之上——每一步都可以是**语义事件**（cid + schema 节点 + 动作 + scope 状态），而非黑盒的 DOM 操作猜测。本轨所有工作项必须优先消费内核既有面（`log-tree.ts` 事件树、`recorder.ts`/`session-bridge.ts` 会话录制、`snapshot-repository.ts`、`why-bridge.ts` 表达式求值/反应图、编译器 cid 映射），禁止以「照抄对手形态」为设计出发点；确需形态对齐处（如步进回放交互）以 flux 白盒数据为引擎、形态为壳。

**白盒三联的能力边界（诚实披露，全轨适用）**：「语义事件 × CDP 真实渲染帧 × scope 状态」相对 Playwright DOM 快照存在真实倒退面，各工作项必须在其面内如实补偿并披露：①真实渲染帧无法事后检视任意元素的 hover/focus/滚动位置/可访问树，也无法做帧内文本搜索——补偿 = scope/why/表达式面板按步联动给出**语义层**的等价答案（状态为什么是这样），但「像素层任意检视」能力确属放弃，披露于 trace viewer 交付面；②`Page.startScreencast` 帧稀疏 + 合成器时序抖动，无视觉变化事件必然多事件共用一帧——补偿 = 事件边界触发 `captureScreenshot` 补帧通道（与 screencast 双通道取舍在 plan Decision 论证）+ 帧↔事件对齐策略显式设计；③「替代并超越」仅指白盒语义深度维度，不承诺像素级能力超集。

**诚实红线（沿用）**：「TR8 门禁 scoped 的报告对比结论」解禁于 TR8 人工双盲门禁本身；「flux 原生全面超越（功能/交互/美学三维度）」的整体表述解禁于本轨 WT8 裁决（WT8 汇同 TR8 人工门禁，条件为合取、严于 TR8 单独门槛，不放松彼轨红线）。两条红线归属不同、互不放松。

## Phase Status

> **这是全文件唯一的动态状态区。更新状态只改这里。**
> 状态流转：plan 通过独立 draft review → `todo` 改 `planned`；plan 通过 closure audit → `planned` 改 `done`（不得提前）。

- WT1. 白盒步骤树（内核事件树贯通报告命令树 + spec 内核附着保障 + realInput 事件覆盖验证）: `done`
- WT2. 内核事件级录制增强（recorder 能力扩展：事件边界锚 + 合成输入覆盖，缓解评估缺陷 #7）: `done`
- WT3. flux trace viewer v1（内核事件时间轴 + 事件边界补帧/双通道取舍 + 步进回放 + scope diff/why 侧栏 + 分歧高亮 + 自包含产物）: `done`
- WT4. cid→schema 代码帧（cid→id 反向索引前置 + schema JSON 片段 + 绑定表达式 + 渲染器类型锚定 + 错误重复渲染修复）: `done`
- WT5. 交互式诊断控制台核心（live 内核事件流 + 单 spec 重跑控制通道 + console Tailwind 接线）: `done`
- WT6. 语义探针与反应面（expect.cid/why 探针 + explainValue/explainMeta + dependencyGraph 反应快照 + 步进间 scope diff 面板）: `done`
- WT7. 报告/控制台 UI/UX 设计系统 pass（tokens、信息层级、暗/亮、键盘导航、视觉打磨；美学=人工评审门禁）: `done（程序化面；美学门禁延 WT8）`
- WT8. 收官复测与裁决（冻结新增场景清单 + 三维 rubric 预注册 + 同协议复测 + 美学评审汇总，产出全面超越裁决输入）: `in_progress（裁决输入齐备；待需求方人工裁决合闸后翻 done）`
- WT9. 像素层回放增强（开关式 DOM 快照回放 + 逐事件补帧）: `done（2026-11-30 需求方指令重开——原「DOM-clone 形态复刻」不在本轨的裁剪由需求方本人解除；范围：trace.captureDomSnapshots 开关→事件边界 DOM.captureSnapshot 落盘→viewer DOM 快照回放页签（hover/focus/滚动/可访问树事后检视）；帧策略裁定（2026-11-30 需求方授权按使用者价值由 AI 裁定、双独立子代理共识确认）：b 逐事件强制补帧 / c mutation 侦测选择性补帧 双开关并存、默认 c（使用者价值：默认小产物快回放，需逐帧画面时开 b——非二选一）；产物体积上限沿 TR2 caps+truncated 语义；plan 待起草）

## Framework / Platform Reuse

以下能力已存在，**不得重建**，只做组装与深挖（映射缺口如实标注）：

| 能力                                     | 提供方                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 说明                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 内核事件树                               | `nop-debugger/src/log-tree.ts`（`buildLogTree` 经 `parentEventId` 建树）+ driver `startLogEmit`（TR1 已透传 parentId/耗时）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | WT1 数据源：树形语义事件天然存在，报告命令树为空仅因 fixture 未附内核 |
| 会话录制/回放                            | `nop-debugger/src/{recorder.ts,session-bridge.ts,session-cache.ts}`（startRecording/stopRecording/replaySession，divergences 带步与路径；`computeWrittenPathHashes`/`computeCheckpointHashes` 已具备步级 hash 基础）                                                                                                                                                                                                                                                                                                                                                                                                                                                | WT2 扩展基座 + WT3 回放引擎（TR6 已接臂/停流）                        |
| 快照库                                   | `nop-debugger/src/snapshot-repository.ts` + driver `snapshotPath().writtenAtStep`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | WT3 步进回放逐帧锚                                                    |
| CDP 真实渲染帧                           | TR2 `Page.startScreencast`/`captureScreenshot` + nop-debugger `capture/cdp-channel.ts` 关键帧                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | WT3 帧源（真实合成器输出；能力边界见 Purpose 披露条款）               |
| cid↔schema 映射                          | **勘误（2026-11-29 WT4 plan 对抗核实；原表述「`compiled-cid.ts` `CompiledCidState` id→cid 单向，WT4 须先补反向索引」有误）**：`byId` value 实为 **templateNodeId（编译期编号）**，与运行时 mounted cid（`flux-runtime/runtime-factory.ts` `allocateMountedCid`）是两个不相交数字空间，反演 byId 达不成 cid→schema；**cid→schema 桥已存在**——`flux-react/use-node-debug-data.ts` 按 mounted cid 发布 `{nodeId, path, rendererType, nodeInstance}`，`nodeInstance.templateNode.schema` 即原始 schema 节点，读取通道 `getHandleDebugData(cid)`；WT4 已在其上落 `inspectByCid → schemaFrame` 出口，反向索引仅为 debugData 未覆盖场景的降级候选（Decision 结论：未启用） | WT4 已消费该桥（零新增索引、零编译器侵入）                            |
| scope/why/求值/反应面                    | 内核 `why(cid)`（verdict/parts/evidence）、`why-bridge.ts` `explainValue`/`explainMeta`、`dependency-graph.ts`（listReactions 含 fireCount/dependencies）、scope path 快照                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | WT3/WT6 语义面板与探针引擎                                            |
| live 内核事件流                          | console-server kernel event stream 向 console peer 扇出（`gateway.ts` 为 ws 桥）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | WT5 live 面数据通路                                                   |
| 报告器/查看器骨架                        | TR1–TR5：四级模型、assert.result 通道、html viewer（过滤/搜索/历史/flake/趋势/语义卡/分歧表）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | WT1/WT4/WT7 增量面                                                    |
| `@nop-chaos/ui` + Tailwind v4 程序化编译 | ui 组件库 + TR4 D1 `compile()` 管线                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | WT5/WT7 交互与美学面引擎                                              |
| TR8 实测协议                             | `_tmp/flux-tr8-harness/`（13 场景双实现 harness，可一键重跑）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | WT8 复测协议基座（新增场景须冻结后并入）                              |

## Current Baseline

- 三侧实测评审（2026-11-29）确认的落后面（①–⑤ 出处 = 对比报告 §5；⑥ 出处 = TR4 基线勘察）：①无 DOM 快照回放/trace viewer（Playwright trace 有逐动作 Before/After 快照 + action 列表 + Console/Network/Source 页签）；②报告命令树空（fixture 未附内核——内核事件树本身存在，贯通缺口）；③无行号 code frame（`hasCodeFrame:false`）；④错误文本重复渲染两处；⑤无交互式 runner 形态；⑥console 运行态 UI inline style 未接 Tailwind（ui 组件样式未生效）。
- 领先面（须保持并加深）：历史/flake/趋势唯一家、语义证据卡、回放分歧表（步/路径/期望/实际）、产物持久化、550KB 自包含单文件。
- TR7 冻结矩阵对 trace **快照回放/逐步记录面** cut 为 declared（`pw-tv-snapshot-tab` 等行；console/network/attachments 页签已实现非缺口）——本轨即该 declared 的解除轨道：以白盒架构交付**语义深度更强**的 trace，非补 DOM-clone 形态。
- DevSession 录制覆盖自动化分发动作（评估缺陷 #7：合成输入录制薄）；realInput 桥（TR1 locator real-input）走 CDP 原生输入、绕过 automation dispatch——其是否产生内核 action 事件**未经验证**，WT1 须裁决（验证或补 driver 侧事件注入）。
- 与 flux-test-reporting-roadmap 的承接关系：彼轨 TR4 stretch「trace 视图内嵌/DOM 快照逐帧回放/控制台内嵌」由本轨 WT3/WT5 承接，不再在彼轨回填（防双重认领）。

## Phases

| Phase                    | Status                                       | Owner Doc                                                                                                                                  | Dependencies | Reuse                                                        | Plan                                                                                                     |
| ------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| WT1 白盒步骤树           | `done`                                       | `docs/research/2026-11-17-flux-test-backend-design.md` 增补章（新 §10 白盒 trace 节）                                                      | —            | `log-tree.ts`、`startLogEmit`、TR1 四级模型                  | `docs/plans/2026-11-29-wt1-whitebox-step-tree-plan.md`                                                   |
| WT2 内核事件级录制增强   | `done`                                       | 同上（录制节）                                                                                                                             | WT1          | `recorder.ts`/`session-bridge.ts`、realInput 桥              | `docs/plans/2026-11-29-wt2-kernel-event-recording-plan.md`                                               |
| WT3 flux trace viewer v1 | `done`                                       | 同上（trace viewer 节）                                                                                                                    | WT1, WT2     | snapshot-repository、CDP 双通道帧、scope/why 面板            | `docs/plans/2026-11-29-wt3-trace-viewer-v1-plan.md`                                                      |
| WT4 cid→schema 代码帧    | `done`                                       | 同上（代码帧节）                                                                                                                           | —            | `compiled-cid.ts`（+反向索引前置）、`RendererComponentProps` | `docs/plans/2026-11-29-wt4-cid-schema-codeframe-plan.md`                                                 |
| WT5 交互式诊断控制台核心 | `done`                                       | 同上（控制台节）                                                                                                                           | WT1          | console-server live 流、`@nop-chaos/ui`、TR4 Tailwind 管线   | `docs/plans/2026-11-29-wt5-diagnostic-console-core-plan.md`                                              |
| WT6 语义探针与反应面     | `done`                                       | 同上（探针节）                                                                                                                             | WT5          | `why-bridge.ts`、`dependency-graph.ts`、recorder hashes      | `docs/plans/2026-11-29-wt6-semantic-probe-reaction-plan.md`                                              |
| WT7 UI/UX 设计系统 pass  | `done（程序化面；美学门禁延 WT8）`           | `docs/architecture/styling-system.md` 对齐注                                                                                               | —            | TR4 Tailwind `compile()` 管线、`@nop-chaos/ui`               | `docs/plans/2026-11-29-wt7-design-system-pass-plan.md`                                                   |
| WT8 收官复测与裁决       | `todo`（程序化面复测通过；人工裁决待需求方） | 本 roadmap + `docs/research/2026-11-29-wt8-verdict-freeze-draft.md`（frozen）+ `docs/research/2026-11-30-wt8-verdict-input.md`（裁决输入） | WT1–WT7      | TR8 harness、人工门禁材料协议                                | `docs/plans/2026-11-30-wt8-final-rerun-and-verdict-plan.md`（翻面 = 需求方在裁决输入文件落笔人工裁决后） |

## Phase Details

### WT1 白盒步骤树

- spec 内核附着保障：测试基建确保每 spec 消费内核事件流（fake kernel 冒烟形态同步升级），报告命令树由内核事件树（`parentEventId` 链）真实填充——树节点是**语义步**（cid + schema 动作 + 耗时 + pass/fail），非黑盒命令猜测。
- **realInput 事件覆盖裁决**：实测验证 CDP 原生输入是否产生内核 action 事件；不产生则在 driver realInput 桥补内核事件注入（或在 plan Decision 记录等效覆盖方案）——缺陷 #7 缓解以验证为先，不做未验证断言。
- 断言/语义卡挂接步骤节点（点开即见该步触发的断言与语义证据——黑盒工具无此关联）。
- 档位：必须自动化（fixture 内核事件注入 → 树形渲染与关联判别；realInput 覆盖验证判别）。

### WT2 内核事件级录制增强

- recorder 能力扩展：事件边界锚（内核事件到达即落录制锚点，不依赖自动化动作分发）；合成输入路径覆盖（承接 WT1 裁决结论：bridge 注入或等效通道）。
- 验收锚：录制会话在合成输入驱动的 spec 中 steps 覆盖率对齐内核事件数（缺陷 #7 的可度量缓解）。
- 档位：必须自动化（事件锚落盘判别、覆盖率断言）。

### WT3 flux trace viewer v1

- **架构**：时间轴 = 内核事件树（白盒语义，含 WT2 事件锚）；帧 = screencast 流 + 事件边界 `captureScreenshot` 补帧双通道（取舍 Decision）；状态 = scope 快照 + why 证据。三联能力边界按 Purpose 披露条款如实呈现（像素级任意检视能力放弃，以语义面板补偿）。
- 交互面：时间轴 scrubbing、步进前进/后退、帧↔事件对齐（对齐策略显式设计：稀疏帧多事件共帧的呈现语义）、**步进间 scope diff 面板**（步骤 N→N+1 写了哪些路径、值如何变化——基于 recorder 已有 `computeWrittenPathHashes`，黑盒工具完全缺失的白盒杀手面）、why 侧栏随步联动、分歧步高亮（复用 replaySession divergences）。
- 产物形态：报告内嵌 trace 面（自包含，沿 TR4 单文件哲学）+ 重负载关键帧走 artifacts 相对引用。
- 档位：必须自动化（事件↔帧对齐判别、步进交互 DOM 断言、scope diff 判别、分歧高亮判别、边界披露条款在交付面呈现的判别）。

### WT4 cid→schema 代码帧

- **前置**：cid→id 反向索引（消费侧反演 byId 或 compiler 侧补索引——plan Decision 论证取换单向映射现状）。
- code frame 不做 TS 行号映射，做 **schema 帧**：cid → schema JSON 片段（高亮命中节点）+ 绑定表达式 + 渲染器类型 + 区域路径——比行号更接近 flux 用户的真实根因面。
- `hasCodeFrame:false` 场景消除（凡有 cid 即有 schema 帧；无 cid 的纯 driver 断言如实标注「非渲染树断言」）。
- 顺带修复：错误文本重复渲染两处（信息层级归一，单一 owner）。
- 档位：必须自动化（cid→schema 帧内容判别、无 cid 降级判别、重复渲染消除回归）。

### WT5 交互式诊断控制台核心

- live 内核事件流实时渲染（步骤树随流更新）+ **单 spec 重跑控制通道**（新增双向 runner 控制面——现网关为单向事件扇出，控制通道为新增面，plan 须声明）+ console 运行态 UI 接入 TR4 Tailwind `compile()` 管线（废除 inline style 未生效问题）。
- **基线勘误（WT5 执行登记，2026-11-29；对抗核实）**：「现网关为单向事件扇出」表述不完整——HTTP `POST /api/run` 单 spec 程序化重跑端点（basename 解析 + path-traversal guard + 409 单飞）与 Node→console `console.run.started/finished/watch.state/log` 推送均已存在；本项真正新增的是 **双向 peer 命令通道正式化**（console 经 gateway request-frame 发 `console.command.*`，经 mux 前缀分发与 runner 按 run 注册的页内输入通道并存）。详见 design doc §10.5 与 WT5 plan Baseline 节。
- **超越口径**：Cypress runner 是黑盒命令日志 + 猜测式重试；flux 控制台是语义事件流——可对运行中页面现场追问内核状态（黑盒原理性不可达）。
- 档位：必须自动化（live 流渲染、重跑控制回路判别、Tailwind 生效判别）。

### WT6 语义探针与反应面

- 语义探针升级：对运行中页面直接发 `expect.cid/why` 探测即时回报（TR6 通道复用），并纳入 **`explainValue`（表达式求值解释）/`explainMeta`（props/meta 解析）/`dependencyGraph`（反应快照：listReactions 含 fireCount/dependencies）**——把「深挖 flux 内部知识」做实的主干面，黑盒原理性不可达。
- 步进间 scope diff 面板进报告/控制台（WT3 面板的控制台形态承接）。
- 档位：必须自动化（探针回路判别、反应快照渲染判别、scope diff 面板判别）。

### WT7 UI/UX 设计系统 pass

- 报告 viewer + 诊断控制台统一设计 pass：设计 tokens（色彩/间距/字号阶梯）、信息层级（摘要→列表→详情三级动线）、暗/亮主题、键盘导航（步进/搜索/下钻）、空态/加载态、过渡动画；语义卡/分歧表/时间轴/步骤树视觉打磨。
- 程序化验收：tokens 应用率、键盘导航 DOM 断言、主题切换判别。
- 美学验收：**人工评审门禁**（agent 不得自评美学）——产出双实现对照材料（flux vs Playwright report 同场景截屏包）+ 结构化评分表；评分表设计在 WT8 冻结裁决文件中统一（防两处 rubric 分叉）。
- 档位：程序化必须自动化 + 美学人工门禁。

### WT8 收官复测与裁决

- **冻结前置（复测运行前完成，沿 TR7 冻结纪律）**：新增 trace/交互场景清单 + 三维度（功能/交互/界面美观）裁决 rubric 冻结入独立文件（含 WT5/WT6 交付面的验收场景、美学评分表模板、程序化指标与人工评分的合并规则）——「同一 TR8 协议复测」的口径以冻结文件为准，未冻结场景不得临场加入。
- 复测：冻结协议 vs Playwright/Cypress 最新版；三侧截屏对照包更新；汇同 WT7 美学人工评审 + TR8 人工双盲门禁，产出「全面超越」完整裁决输入。
- 档位：必须自动化（协议复跑、数字可复算）+ 人工裁决门禁。

## Dependency Graph

```mermaid
TD
  WT1[WT1 白盒步骤树] --> WT2[WT2 内核事件级录制增强]
  WT1 --> WT3[WT3 trace viewer v1]
  WT2 --> WT3
  WT1 --> WT5[WT5 诊断控制台核心]
  WT5 --> WT6[WT6 语义探针与反应面]
  WT4[WT4 cid→schema 代码帧]
  WT3 --> WT8[WT8 收官复测与裁决]
  WT4 --> WT8
  WT5 --> WT8
  WT6 --> WT8
  WT7[WT7 UI/UX 设计 pass] --> WT8
```

## Cross-Cutting

- **产物政策**：新增关键帧/trace 产物沿 TR2 通道（run 目录 + 相对引用 + gitignore；对外分享 zip/OSS）。
- **白盒红线**：所有新面必须以内核/编译器数据为引擎；任何「仿对手形态」的提案须在 plan Decision 中论证其 flux 白盒数据引擎与形态差异；白盒三联的能力边界披露条款全轨适用。
- **不自评美学**：WT7/WT8 的美学裁决为人工门禁；程序化面只验收结构；评分 rubric 统一冻结于 WT8 裁决文件。
- **红线归属**：TR8 门禁 scoped 的报告对比结论解禁于 TR8 人工双盲门禁；「flux 原生全面超越」整体表述解禁于 WT8（合取 TR8 门禁，严于彼轨、不放松彼轨）。
- **明确不在本轨**：Playwright DOM-clone 形态复刻（以白盒三联替代，像素级任意检视能力如实放弃并披露）；Cypress Cloud 服务面；跨浏览器矩阵（随测试后端轨道）；motivation/formula 级语义断言扩展（driver 内核轨）。
- **Horizon-goal 合规（lesson 19，`docs/lessons/19-horizon-goals-cannot-be-self-narrowed-by-ai-drafting.md`）**：①草案期人工验收输入已落——2026-11-29 三侧实测截屏对比报告（`docs/research/2026-11-29-reporting-ui-ux-visual-comparison.md`，commit c4563a3f9）即本轨工作项清单的裁决依据，非清单推断；②「明确不在本轨」四项中，「DOM-clone 形态复刻」承接需求方「不照抄」裁决原文（签字在案）；**其余三项（Cypress Cloud 服务面 / 跨浏览器矩阵 / motivation-formula 语义断言扩展）为 AI 裁定裁剪，须需求方签字方最终生效**——签字前按 lesson 19 规则视为未达标 scope 候补，任一被需求方纳入即增补工作项；③各 WT plan 起草期凡涉及对本轨交付面（trace/控制台/探针/美学）的裁剪，同样须需求方草案期签字（roadmap-authoring guide 新增 Horizon Goals 节）；④每轮交付自查问句：「本轮是否把『彻底超越』降维成了可门禁的代理指标？」。

## Rule

- 状态更新只发生在 Phase Status；plan 交付时按 authoring guide Update Triggers 翻面。
- 工作项粒度 = 一个 execution plan 交付范围（本版已按 iteration 1 审查裁定由 6 项拆分为 8 项）。
- 本文件完成（WT8 `done`）时按 guide 执行 completion bugs/lessons summary。

## 审查记录

- iteration 2（2026-11-29）：全量修订版提交 2e41773ad 后双审查员复核——A（能力深度 lens）verdict pass（5 项修订逐行核实：单向映射披露/realInput verify-first/三联边界披露/scope diff+探针面/minors 全清；WT8 harness `_tmp` 路径注明仅便捷指针、协议以 tracked 冻结文件为准）；B（仓库规范 lens）iteration 2 指出唯一 Major（WT2 表/图依赖不一致，guide rule 4 表格优先）→ 修正提交 91289a64a → B verdict pass。**双审查员共识达成**。
- iteration 1（2026-11-29）：双审查员并行（A 能力深度 lens / B 仓库规范 lens）均 reject——A：cid→schema 单向映射未披露、realInput 事件覆盖未验证、三联对 DOM 快照盲区未披露、遗漏 scope diff/explainValue/explainMeta/dependencyGraph 高价值面、owner doc 命名、reuse 表缺 live 流指针；B：WT2/WT4 超 single-plan 粒度、WT8 裁决协议未冻结（场景清单/rubric/合并规则）、「整面 cut」措辞过强、⑥项来源引用、TR4 stretch 承接注记、红线归属澄清、guide naming 澄清。全部折入本版：拆分为 8 工作项、新增能力边界披露条款与 realInput 验证裁决项、纳入 scope diff/求值/反应面、WT8 冻结前置、红线归属句、引用与承接补全、owner doc 指向真实设计文档路径。

- WT10. 报告/控制台美学对标精修（需求方 2026-11-30 实机裁定「达不到 PW/CY 美观程度」）: `done（程序化面；美学终裁待需求方实机复看）`——plan 2026-11-30-wt10-visual-parity-polish（status: completed）。程序化验收全绿：wt10-visual-structure 15/15、scoped 275/275（含 dist-css-selectors 守卫）、typecheck/build/lint exit 0、全量 test --force exit 0（full-green verification 在案）、plan-status --check receipt PASS；独立 closure audit（fresh context）结论 **pass**——前次 reject 项（B1 候选正则两处根因/B2 底色/色条压字/空态接入/真并置图）逐条核销，执行后修复链 918623fba·afeb83b10·78ec43ca8·771182a31·daf44fdfc（黑线根因：preflight currentColor 分隔线降 border-subtle 档）。残面如实登记：D5 网络展开、D8 探针面板、图标体系（plan §Deferred）；美学终裁材料三件套就绪（`_tmp/wt10-shots/after/` + `_tmp/ui-summary-3way/` 双盲 REVIEW-A/B + pw-cy-reference），钩子接 §4g → WT8 合闸。

- WT11. 报告取证深度（需求方 2026-11-30 追问 POST body/headers/action 调用内容与结果后立项）: `done（程序化面；美学终判归 WT8 人工合闸）`——五面全交付：①网络工件补 postData/requestHeaders/responseHeaders（requestWillBeSent + 双 ExtraInformation 合流，8KB 截断标记，Authorization/Cookie/Proxy-Authorization/Set-Cookie 按 `<masked:len>` 掩码并留 maskedHeaders 证据），viewer NetworkPanel 展开 body/headers 分组+脱敏标记（network-panel.tsx 独立模块，spec-panels 700 行门回位 551）；②命令树补 detail（入参侧）/result（in-page 已脱敏 exportedData，4KB 截断）取证展开 + kernelEventId 命令→trace 时刻锚点跳转（Tabs 转受控，锚反查不中如实维持；flux-test-driver kernel.ts 仅 additive passthrough，byte-compatible）；③probe 快照只读面：失败/超时 spec 收尾窗口采集 reactions 恒采 + 失败断言 cid/scopePath 种子 why/dependencyImpact（各 ≤3）落 `<base>.probe.json`，报告新增 probe tab 只读呈现，内核缺席如实无工件；④scope diff 升级 revisions 数值前后对照（checkpoint.revisions 3→4 读数，trace panel 只读）；⑤demo-report.mjs 全覆盖新面（脱敏样例/取证展开/跳转/probe/scope revisions）。验证：flux-test-server 288/288（275 基线 + 13 新）+ flux-test-driver 124/124 全绿，typecheck/lint exit 0，oversized gate exit 0；CDP launcher 真机程序化取证在案（\_tmp/wt11-forensics-inspect.mjs 读数：post body/2 masked rows/取证展开/trace-jump 换 tab 锚高亮/probe 3 卡/revisions 读数）。台账 docs/audits/2026-11-30-wt11-forensics-log.md；三方对照材料 \_tmp/wt11-shots/。`

- WT12. 帧密度 + WebM 录制 + 失败边界 GIF（需求方 2026-11-30 提问「回放能力与 PW/CY 一致或超越吗」后立项；WebM 体积已实验坐实）: `todo（范围：①trace 帧从抽稀档（每 4 帧取 1）提为变更驱动全帧——CDP screencast 天然重绘驱动，静止零帧，叠加相同帧去重 + fps 上限；②全程 WebM 录制（页内 MediaRecorder VP8，实验实测：静止 16s=5KB / 中活动 7s=205KB / 60fps 压力 16s=1.67MB，全部可 seek；bitrate 建议 720p@1Mbps / 900p@1.5Mbps）；③环形缓冲失败触发落盘（per-second timeslice 逐秒丢弃，失败 ±3s 窗口实测 ~90KB）；④失败详情顶部内联失败边界 GIF 片段（±3s，几百 KB）——打开报告不点播放器直显失败动态过程；⑤reporter/trace-viewer 消费接线 + MediaRecorder duration=Infinity 元数据处理（seek-to-large 读真实时长）。实验 spike：`\_tmp/webm-spike/`（results.json + webm-spike.mjs）。实现红线：canvas 必须 detached（防 screencast 反馈循环）、帧必须 live-feed（事后批量喂致时间轴压缩）、每帧必须 screencastFrameAck。验收 = 体积断言（常规 spec 工件 <1MB）+ seek/duration 程序化取证 + 双盲美学复评；plan 待起草）`

- WT13. 控制台运行器管理面对标（运行器三方对照 2026-11-30 `docs/audits/2026-11-30-console-runner-3way-comparison.md` 落后/缺席项收敛）: `done（程序化面；美学终判归 WT8 人工合闸）`——范围①–③ 全部交付：①P1×3——spec 列表搜索（`spec-search`，`/` 聚焦）/目录或区域分组（`spec-group-toggle`，扁平 spec 树按区域前缀聚 91 组）/行密度双档（`spec-density-toggle`）+ 按筛选视图顺序 run-all（`spec-run-all`，进度 n/total，不暗中扩到全树）；②P2×3——运行进度时间轴（`run-timeline.tsx`：root 步序按 `durationMs` 比例分段 + Σ/最慢读数 + 运行后保留可折叠；数据源=既有 command log 步树，零新增采集）、错误行内代码帧（抽公共 `reporters/viewer/code-frame.tsx`，报告面与 `run-result.tsx` 共用；控制台侧 `stack-frame.ts` 解析栈帧 → 只读 `api/source` 源码窗口；run-record 失败断言的 `because` 栈优先于 launcher 包装栈）、结果详情与命令日志标题真实重叠修复（L6，commit 0e042f196）；③P3×2——列表键盘导航（`/` 聚焦先例）+ 上次结果缓存（`last-run.ts`：加载时一次 `/api/runs` 最近窗口折叠出每 spec 最新判定，行内 `spec-last-run` 四色徽标 passed/failed/timeout/—，运行完成就地更新）。领先项保持：本地历史 200 条 + flake/趋势（CY 属 Cloud 付费能力）；flux 独有 7 项增量清单在对照报告 §独有增量。验收 = 逐项程序化取证（CDP launcher 真机 `_tmp/wt13-proof/`：light+dark `data-mode` 回读、800/600 窄视口新面全可达且零横向溢出、时间轴 15 段运行中 / 34 步已完成折叠展开、徽标运行后就地更新、代码帧当前行 `rgba(251,189,35,.15)` dark / `rgba(209,114,5,.15)` light）+ 重跑三方对照场景 1/4 判定翻面；flux-test-server 310/310（288 基线 + 22 新）。

- WT13-F. 控制台亮色对照收敛批（2026-12-01 亮色三方对照 `docs/audits/2026-12-01-console-light-3way-blind-input.md` 落后项 + 滚动条设计修正，需求方指令"需要修复的都自动修复"）: `done（程序化面；S5 内核附着复验待办；美学终判归 WT8 人工合闸）`——①滚动条设计修正（03aebb81c/1a8096776/5d479eeb0：ui ScrollArea 契约升级 8px pill/32px 下限/静息隐显/overscroll-contain；诊断页历史 200 条分页化 26x→1.8x、thumb 21→361px；三层滚动收敛；17 面清单表 docs/audits/2026-12-01-scrollbar-design-fix.md；72/72 断言）。②P2×3（协调者接续限额中断的执行者，提交见 git log WT13-F）：状态过滤 chip（failed chip 249→138 真机取证）+ 列表时长列（s/ms/— 档位）+ 运行中时间轴置顶；328/328 tests。③S5 待办（如实登记）：独立 console server 两条触发路径运行中途均零内核事件流（时间轴诚实空态），与 WT13-proof 环境曾有中途 15 段的差异待诊断——内核附着环境复验后方可做命令日志场景盲评。flux-test-server 328/328（312+4+12）
