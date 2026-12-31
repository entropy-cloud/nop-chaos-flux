# DeepSeek Harness Replica — 复杂页面示例设计

> Owner doc: `docs/components/deepseek-harness-replica/design.md`
> Source requirement: 用 Flux JSON 在 playground 复刻 deepseek-harness（`~/ai/deepseek-harness`，v0.3.0-rc.1）的会话界面。
> Related: `docs/backlog/deepseek-harness-replica-roadmap.md`

## 1. 目标与范围

在 playground `complex-pages` 体系内新增一个复杂页面示例 `deepseek-harness-console`：以 Flux JSON schema 复刻 DeepSeek Harness 的桌面会话界面，包括三栏布局、消息流（全消息类型）、嵌入式工具窗口（终端/差异/文件读取/搜索/Web）、composer 与全部按钮操作、HITL 审批与问询接管。

- 复刻对象是 **UI 结构与交互逻辑**，不是真实 LLM 后端：所有消息数据来自页面内 mock 数据域与本地 action，通过 harness 的状态机形态驱动渲染。
- 样式对齐 harness 的设计 token（`--dsw-static-*` → 页面级 CSS 变量映射），浅色为基线，暗色变量预留。
- 必须有**独立的界面验收任务**：`deepseek-harness-visual.flux-spec.ts`（将落位 `tests/e2e/flux/`，M1-WI4）逐区域截图 + 程序化断言（截图不进 git，见 AGENTS.md artifacts 规则）。

## 2. 关键性要素（harness UI 清单）

Harness 前端位于 `packages/client/ui-*`（React 19 + CSS Modules + design token），核心区域：

| 区域     | harness 实现文件（`~/ai/deepseek-harness/` 前缀省略）                  | 要点                                                                                               |
| -------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------ | --------------------------------------- |
| 三栏框架 | `client/ui-layout/src/client/AppFrame.tsx`、`columns.ts`               | `sidebar                                                                                           | center | rightbar` grid，拖拽分隔条，窄屏 drawer |
| 左侧栏   | `ui-sidebar/src/client/SidebarRoot.tsx`                                | 品牌/折叠轨、New Session、面板导航、设置页脚                                                       |
| 会话列表 | `ui-workspace/src/client/rows/WorkspaceBrowser.tsx`                    | 分组/搜索/置顶/归档/重命名/拖拽排序                                                                |
| 会话骨架 | `ui-conversation/src/client/skeleton/`（`ConversationSession.tsx` 等） | header 面包屑 + 视图 tabs、scrollport、composer、ContextMeter                                      |
| 消息流   | `ui-chat/src/client/chat/ChatView.tsx`、`ChatFlow.tsx`                 | 按 `seq` 排序的 node 注册表 + 分组（step group / turn process 折叠）、TurnNavigator 右侧回合导航轨 |
| Composer | `ui-conversation/src/client/skeleton/InputBar.tsx`、`input/`           | Lexical 编辑器、命令 chip、引用 chip、提交策略                                                     |
| 右侧面板 | `ui-sidebar-right/src/client/`（`tab-registry.ts`）                    | 工具/文件/浏览器/终端/文档预览 tab host                                                            |
| 空态     | `ui-conversation/src/client/skeleton/EmptyHero.tsx`                    | 建议会 prompts                                                                                     |

### 2.1 消息类型（Conversation node union）

权威定义：`ui-conversation/src/client/contract/records.ts`。复刻需覆盖的类型：

| Node kind               | 渲染形态                                                                                                       | 复刻优先级 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- | ---------- |
| `user`                  | 右对齐气泡（`UserStyleBubble`），附件缩略图，copy/branch/timestamp 图标操作                                    | P0         |
| `steering`              | 运行中插话，同 user 气泡 + `data-pending-steering`；pending 阶段为本地回显                                     | P1         |
| `assistant`             | 全宽正文；`AssistantBlock[]`：text/reasoning/image/tool-call/other；流式 `data-streaming`；中断 "stopped" 标记 | P0         |
| reasoning 块            | `ReasoningRow` 折叠行：think 图标 + shimmer 摘要，展开正文，逐块独立 disclosure                                | P0         |
| `tool-result`           | 折叠 ToolRow（见 §2.2），preparing→start→result 三态，子调用嵌套                                               | P0         |
| `context`               | 折叠 disclosure；body form：instructions/catalog/snapshot/notice/relay/recall                                  | P2         |
| `command`               | 斜杠命令卡（`GenericCommandCard`/`CompactionCommandCard` + status row）                                        | P2         |
| compaction              | 检查点卡                                                                                                       | P3         |
| model-retry             | 重试倒计时折叠行（scheduled/started/cancelled）                                                                | P1         |
| turn-error / max-tokens | StateDot + 本地化消息 + 错误码 chip                                                                            | P1         |
| inherited-history       | fork/rewind 分支分隔行                                                                                         | P1         |
| unknown                 | JsonBlock 兜底                                                                                                 | P3         |

辅助要素：RunningStatus + 动画 whale-tail（运行中、断连暂停）、"scroll to bottom" 浮标、"Load earlier history" 五态按钮、turn usage pills（token/耗时）。

### 2.2 嵌入式窗口（inline ToolRow 与右侧面板）

| 窗口      | harness 实现                                    | 折叠摘要                         | 展开体                                                 |
| --------- | ----------------------------------------------- | -------------------------------- | ------------------------------------------------------ |
| 终端输出  | `ui-primitives` `TerminalBlock` + ExitCodeBadge | 命令行 + 运行态                  | ANSI 风格输出 + 退出码徽标                             |
| 差异查看  | `DiffBlock` + `diffTotals`                      | 文件名 +N/−N                     | 着色 diff 行                                           |
| 文件读取  | `ReadBlock` / `read-family-row` / 图片画廊      | 路径 + 行范围                    | 带行号源码 / 图片                                      |
| 搜索结果  | `SearchBlock`                                   | 匹配数                           | 截断的匹配行 + 定位                                    |
| Web 抓取  | `WebBlock`                                      | URL + 状态                       | 摘录                                                   |
| 代码高亮  | `CodeBlock`（shiki）                            | 语言 + 首行                      | 高亮代码（流式增量高亮）                               |
| 问询 HITL | `AskQuestionCard` + `QuestionComposer`          | —                                | **接管 composer 区**，选项/自由文本回复                |
| 审批 HITL | `ui-approval/ApprovalCard.tsx`                  | 等待条 + StateDot + 警告 popover | **接管 composer 区**：Allow/Reject + 记住选择 checkbox |
| 计划/Todo | `PlanCard`、`TodoPanel`/`TodoDock`              | done·active·pending 计数         | 逐项 StateDot                                          |
| 通用兜底  | `GenericToolCard` + `ToolDetails`               | 工具名                           | 字段列表/JSON                                          |

### 2.3 按钮与控件（composer 区为主）

| 控件                         | harness 槽位/实现                    | 行为                                                                                                                        |
| ---------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 主按钮（Send/Stop/Continue） | polymorphic，`resolveSubmitMode`     | 空闲+有草稿=Send；运行中+空草稿=Stop（方块）；运行中+草稿=Send(steer/queue)；有可恢复失败=Continue（三角）；sending=spinner |
| + 命令                       | slash 命令 combobox                  | 打开命令菜单                                                                                                                |
| 计划模式开关                 | `ui-plan/PlanModeControl.tsx`        | plan mode toggle                                                                                                            |
| 模型选择                     | `ui-model-selection/ModelSelect.tsx` | 运行中仍可用                                                                                                                |
| 附件                         | 隐藏 file input + paste + drop       | 图片上限预检，失败 Toast + 单附件重试                                                                                       |
| ContextMeter                 | `ContextMeter.tsx`                   | 上下文占用条                                                                                                                |
| Stop 快捷键                  | `useStopShortcut`                    | tooltip 键位提示                                                                                                            |
| 消息操作                     | `MessageIconActions.tsx`             | copy（✓ 反馈）/ branch(fork)                                                                                                |
| 会话头                       | 面包屑、tabs、more 菜单、pin         | 面包屑可点击导航父会话                                                                                                      |
| 会话列表行                   | 搜索/分组菜单/置顶/归档/删除/拖拽    | 会话管理                                                                                                                    |
| 右栏 tabs                    | `tab-registry.ts` + overflow 菜单    | tab 显示/固定/全屏                                                                                                          |
| 回合导航轨                   | `TurnNavigator.tsx`                  | 点击滚动到对应 turn                                                                                                         |

## 3. 可用操作与逻辑转换关系（状态图）

状态机骨架（来源：`packages/client/store` + `ui-conversation` 投影层）：

```
                    ┌────────────────────────────────────────────┐
                    │              composer input machine        │
 idle ──输入──▶ draft ──Send──▶ adjudicating(斜杠命令?) ──▶ submitting ──▶ sending
   ▲                │                                            │
   │                └──运行中+Send──▶ steering/queue 排队          ▼
   │                                                    PendingSubmission 本地回显
   │                                                    （steering: RunningStatus 之后）
   │                                                             │ durable node 到达
   │                                                             ▼ (rpcId 匹配，回显抑制)
   └── Stop/中断 ◀────────────── running（turn 进行）◀──── assistant step node 出现
                    │                                             │
                    │ tool-call: preparing ──▶ start(running,     │ 每个 block 流式追加
                    │   shimmer 可展开) ──▶ result(ok/error/stopped, 退出码/diff 统计)
                    ▼                                             │
             interrupted: 部分 assistant 冻结 + "stopped" 标记     │
             + INTERRUPTED turn-error 行                          │
                                                                  ▼
   失败分支: llm/retry ─▶ ModelRetry 行(倒计时) ─▶ 重试成功→继续 / 终态失败→TurnError
                                                      + composer Continue 按钮
   HITL 分支: tool 需要授权/问询 ─▶ Approval/Question 卡【接管 composer 区】
             ─▶ Allow/Esc=Reject/记住选择 或 选项回复 ─▶ answered(aria-busy) ─▶ 恢复 composer
```

关键转换规则（复刻必须遵守）：

1. **Send 三分支**由提交策略决定：空闲→普通 user 消息；运行中→steering（插队，pending 气泡显示在 RunningStatus 之后，durable `steering` 节点到达后替换）；排队策略→queue dock。
2. **本地回显生命周期**：`PendingSubmission` 立即出现 → durable node 按 `rpcId` 到达 → 回显消失（不闪烁替换，位置由 ChatFlow leading/opening rows 决定）。
3. **工具行三态**：preparing（不可展开）→ start（shimmer、可展开、运行态）→ result（ok/error/stopped，ExitCodeBadge 或 diff 统计进折叠摘要）。
4. **回合折叠**：turn 完成后在下一次输入时折叠（`collapseTiming: next-input`），reasoning+tool 行折叠进 "thinking" process disclosure；点击 re-reveal。
5. **HITL 接管优先级最高**：approval/question 存在时 composer 区被替换，Enter=Allow、Esc=Reject；应答通道失败则重新启用；`requestKey` 变化重置卡片状态。
6. **fork/branch**：消息 branch 按钮 → `forkAt` 创建子会话；子会话头部渲染 inherited-history 分隔行；面包屑沿 `deriveAncestry` 导航父链。
7. **会话切换**：列表点击 → `open(sessionId)`，composer 重置、草稿按会话持久化恢复、滚动初始化。
8. **历史分页**：滚顶哨兵触发 loadOlder，按钮五态（more/loading/processing/error/start）；fork 场景隐藏。
9. **连接态**：断连暂停 RunningStatus 动画；`promptError` 走 composer 上方 Toast。

## 4. Flux 复刻映射

| harness 要素                    | Flux 方案                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 三栏框架                        | `flex`/`grid` 布局渲染器 + 页面级 CSS 变量（harness token 映射）；右栏用 `tabs`                                                                                                                                                                                                                                                                                                                            |
| 会话列表                        | 静态 mock 数据 + `list`/`card` + 右键/菜单 action                                                                                                                                                                                                                                                                                                                                                          |
| user 气泡                       | `ai-bubble`（placement/shape 契约已含 `BUBBLE_PLACEMENT_LITERALS`/`BUBBLE_SHAPE_LITERALS`）                                                                                                                                                                                                                                                                                                                |
| assistant 正文 + reasoning 折叠 | `ai-message-list`/`ai-bubble`（rich-text）+ `collapse`；流式用 mock 增量事件驱动                                                                                                                                                                                                                                                                                                                           |
| 工具行                          | `ai-tool-call` + 按工具类型的自定义渲染区（terminal/diff/read/search/web 用 `static`/`html`/代码块渲染器承载 mock 内容）                                                                                                                                                                                                                                                                                   |
| markdown/代码高亮               | `flux-renderers-content` 富文本 + 代码块能力                                                                                                                                                                                                                                                                                                                                                               |
| composer（M3-WI2 胶囊卡）       | `ai-sender`（含附件）+ `ai-prompts`（命令菜单——非驻留，由 "+" 圆钮或草稿 "/" 触发）；胶囊卡两段式（文本行+控制行）由 `.dsh-composer-area` 页面 CSS 承载，发送位 running 态蓝圆 Stop（渲染器纯样式分支 + steer tooltip 切换，见 ai-sender.tsx M3-WI2 注记）                                                                                                                                                 |
| 会话管理                        | `ai-conversations`（列表/切换/持久化已有引擎）                                                                                                                                                                                                                                                                                                                                                             |
| HITL 审批/问询                  | `ai-tool-call` pending-approval footer（`onApproval` approve/reject + Esc focus trap；"记住选择"与 Enter/Esc=Allow/Reject 键位为页面级组合）；接管=条件渲染替换 composer 区。M3-WI2：审批卡上方警告条（StateDot+等待审批）+ warn 描边 + 15px/500 标题 + 13px 代码块（页面 schema/CSS）；"记住选择" 入卡内 action 行（绝对定位左下）；问询卡编号选项（CSS counter）+ 选中高亮 + 分页器 + Skip + 最小化/关闭 |
| Todo/Plan                       | `steps`/`card` + 状态徽标                                                                                                                                                                                                                                                                                                                                                                                  |
| turn 导航轨、上下文 meter       | `progress`/锚点 action + 自定义 mock 域                                                                                                                                                                                                                                                                                                                                                                    |
| 消息引擎                        | `flux-renderers-ai` 的 framework-agnostic message engine + React adapter（`packages/flux-renderers-ai/src/engine`、`adapters`）                                                                                                                                                                                                                                                                            |

样式对齐策略：页面 CSS 定义 `--dsh-repl-*` 变量，值取自 harness `ui-theme/src/styles/design-platform.css`（品牌蓝 `rgb(65,118,230)`、绿 `rgb(34,197,94)`、红 `rgb(242,90,90)`、bluish-neutral 灰阶、0.5px hairline、`data-state`/`data-streaming`/`data-tool` 属性化状态约定）。遵守本项目 Renderer Styling Contract：布局标记类不内联视觉样式，页面样式集中在 replica 页面 CSS。

## 4a. M2-WI1 落地要素（视图切换 / 轨迹视图 / ContextMeter / GoalBar）

- **视图切换**：`dsh-view-tabs` 受控绑定 page 变量 `dshActiveView`（`valueOwnership: 'scope'` + `valueStatePath`，沿用 notion-database/pih-workspace 的既定 tabs 受控模式）；`mountOnEnter + unmountOnExit` 保证 chat/轨迹互斥挂载（不双挂载）。消息流 `dsh-flow` 整体移入 chat tab body（testid/class 不变，`.dsh-flow > *` shrink 修复随容器迁移），轨迹 tab body 为 `dsh-traj-view`。高度链经 `.dsh-view-tabs [data-slot='tabs-root']/[data-slot='tabs-content']` flex 下传。
- **轨迹视图**（`dsh-traj-view`）：工具栏 = 时长/实际时间 toggle（`dshTrajDurationMode`）+ 轮次/调用/子调用三个 collapse 钮（各自布尔，`active` 态）+ 搜索输入（`dshTrajSearch`，input-text）；turn loop 渲染 `dshTrajectoryTurns`——每轮 sticky 头「第 N 轮」+ 输入/输出/思考/时间 legend，记录行 = 事件列（84px kind chip badge：user 蓝 / context 绿 / tool·subtool 琥珀 / assistant(message) 紫 / system·goal 灰）+ 内容列 text + tool 行内联 `→ resultText` + 右对齐 tabular 时间；行 `visible` 支持 CONTAINS 搜索过滤与折叠开关；goal 来源行 label「目标」。
- **ContextMeter**：trigger 环为 `html` 渲染器内联 SVG donut（`stroke-dasharray` 由 `${dshContextUsed}` 驱动，周长 40.84），替代原 conic-gradient 硬编码；点击弹 264px 浮层（绝对定位于 composer 卡上方偏右，menu 浮面底 + shadow + radius-lg）：标题行「上下文已用 + toned 百分比 + `~used / window` 右对齐」→ 4px 三段条（system/tools/messages 段宽 = breakdown/window 表达式计算，余量灰 track）→ 3 行 8×8 色块图例（系统提示词/工具定义/对话消息 + `~tokens`）。数据 `dshContextBreakdown` 与 62% 自洽（18.4k + 21k + 39.96k = 79.36k / 128k）。
- **GoalBar**（`dsh-goal-bar`）：composer 胶囊卡上方 36px 条卡，`visible: dshGoal && phase !== 'complete'`；goal icon 14px + 阶段 label（active→进行中的目标 / paused→已暂停的目标 / blocked→受阻的目标，其余→待继续的目标）+ objective 截断 ellipsis + 三个 28×28 圆形图标钮（edit→同条内联输入条 save/cancel 写回 objective；clear→phase complete 整条卸载；pause⇄resume 切 phase）。`/goal 创建目标` 入 `dsh-command-menu`，onSelect 分支：回显 kind `goal-command` 气泡（右对齐 + `/goal` command-chip 前缀，经 `dshEchoMessages` loop）并置 `dshGoal`；其余命令保持 toast 分支。

## 4b. M2-WI2 落地要素（富内容嵌入显示）

- **第三轮对话 fixture**（`dsh-msg-user-3`/`dsh-msg-assistant-3`，testid `dsh-msg-user-3`/`dsh-msg-assistant-3`，className 追加 `dsh-bubble-rich`）：一条助手消息依次呈现五种嵌入形态 —— GFM 对照表（6 行×3 列）、行内公式 `$O(n \log n)$`、块级公式 `$$\mathrm{accuracy}=…$$`、```mermaid flowchart（flux 管线 6 节点，中文 label）、带 `dsh-inline-svg` 的多行内联 SVG（品牌色 rect+text+path，role=img）、`dsh-html-callout`受控 HTML 卡片。渲染全部走`ai-bubble` 共享 markdown 管线（`flux-renderers-ai`）：mermaid 经 `MermaidBlock` 懒加载真实渲染（`deterministicIds`供像素基线）；SVG 经`sanitizeHtml allowSvg`安全子集；详见`docs/components/flux-renderers-ai/design.md`§10.4 2026-12-30 重新决策段与`docs/architecture/security-design-requirements.md` R8。
- **验收**：`tests/e2e/flux/deepseek-rich-content-visual.flux-spec.ts`（像素基线 ×2 tag，`--visual compare` pass/fail，基线提交于 `tests/e2e/__snapshots__/visual/deepseek-rich-content-visual/`）+ `deepseek-harness-visual.flux-spec.ts` ⑨ 区程序化断言（table/katex/mermaid svg/inline-svg/callout）+ 页面级 jsdom 单测（`deepseek-harness-console-rich-content.test.tsx`，DOMPurify 在 happy-dom 会破坏含 svg 源故用 jsdom）。

## 5. 非目标

- 不接入真实 LLM provider；不实现 Lexical 富编辑器（用 `ai-sender` 既有输入能力 + 命令 chip mock）。
- 不实现右栏真实终端/浏览器/文档预览的完整功能，只复刻面板结构与 mock 内容。
- 不复刻 i18n 双语、桌面 Electron 壳、设置页群。

## 6. 验收（独立界面验收任务）

- e2e：`deepseek-harness-visual.flux-spec.ts`（落位 `tests/e2e/flux/`，M1-WI4）— 逐区域截图（三栏框架/消息流各类型/composer 各态/工具行各类型/HITL 接管态，12 区域 tag 经 kernel `ft.screenshot` 诊断通道进入 run trace，不落盘 `tests/e2e/artifacts/`——该目录仅剩失败截图 `.failed.png` 通道）+ 程序化断言（locator text / computed style / `data-tool-status`/`data-state` 属性），截图不作为 pass/fail 依据。
- 交互态覆盖：send→回显→durable、steering、工具三态、retry、HITL allow/reject、fork 分隔行、回合折叠。
