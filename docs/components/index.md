# Components Design Index

## Purpose

`docs/components/` 用来沉淀具体组件级设计输入。

这里不是面向最终用户的使用手册，而是面向开发、设计器接入、schema 生成、AI 产码与后续实现的组件契约文档。

AMIS 基线与 Flux 组件覆盖关系请先看：`docs/components/amis-baseline-matrix.md`

组件实现时的包归属和分包策略请看：`docs/components/package-splitting-strategy.md`

每个组件一个目录，至少包含一个 `design.md` 和一个 `example.json`。

批量验证 `example.json` 时，还应同时读取 `docs/components/examples.manifest.json`：

- `runtime` 表示当前仓库里已有注册实现，可直接作为运行时示例验证。
- `targetContract` 表示当前仍是目标契约示例，用于后续实现验证，不应被当成“当前一定可运行”的 schema。
- `declaredButUnregistered` 表示类型已声明但故意未注册，示例用于设计器/实现准备，不应用作现成 registry 的通过样本。

## 目录约定

```text
docs/components/
  index.md
  roadmap.md
  examples.manifest.json
  tabs/
    design.md
    example.json
  table/
    design.md
    example.json
  form/
    design.md
    example.json
```

推荐规则：

- 目录名使用 schema `type` 或稳定组件名，例如 `tabs`、`table`、`form`。
- 组件有明显子域时，可以在组件目录内继续拆分，如 `design.md`、`actions.md`、`notes.md`，但 `design.md` 和 `example.json` 仍应作为最小必备文件。
- 文档描述的是 Flux 最终 DSL 下的契约，不直接复制 AMIS 的 React 实现细节。
- 历史上的组件总表已退役；组件规划与优先级统一收敛到 `docs/components/roadmap.md`。
- AMIS 保留/合并/废弃清单与分波次补文档路线统一维护在 `docs/components/amis-baseline-matrix.md`。

## 单组件文档建议结构

`docs/components/<type>/design.md` 是组件工程契约。每个组件文档至少覆盖以下 16 节；前 12 节是既有工程要求，13–16 节是从 widget-system 提案 §16 合并的四个必备主题。纯展示/布局组件可在某节显式写 `N/A` 并说明原因，不得省略章节；AMIS 对照（第 2 节）可按组件精简，但不得删除。

1. 组件定位
2. 与 AMIS 或既有产品的能力对照
3. Flux 中的 renderer/type 定义
4. schema 设计
5. 字段分类
6. regions 与 slot 约定
7. 运行期状态归属
8. 事件、动作与组件句柄能力
9. 数据源、表达式、导入能力接入点
10. 样式与 DOM marker 约定
11. 实现拆分建议
12. 风险、取舍与后续阶段
13. 值模型：声明 `ValueContract`：`valueKind`、`emptyValue`、`cardinality`、`modeFields`、`boundaryShape`、`normalize`（可选）、`valueAdaptation`（只复用 `transformInAction` / `transformOutAction` 命名）；说明 empty/normalize、number/String 值域与值适配边界。字段定义以 `docs/architecture/capability-contract-model.md` 的 Value Contract Metadata 为准，不另立协议。
14. 键盘与可访问性：写明 role、可访问名称（name）、键盘（keyboard）、焦点（focus）、状态与播报（status-announcement，含 `aria-live`）；对齐 `docs/testing/a11y-family-contracts.md` 的族契约与已登记 gap，不另立 repo-wide AA 声明。
15. 平台适配：写明 `support.platforms`、`support.levels`、`a11yPattern`；覆盖 mobile/touch 交互与滚动锁（scroll lock）归属，链接 `docs/architecture/mobile-responsive-baseline.md` §11.5 与 `docs/architecture/capability-contract-model.md` 的元数据字段表。
16. 反例与边界：禁止用法、不采纳项（含 AMIS 排除与迁移约束）、已知限制与后续阶段。

### 模板差异裁定（WI12）

- **flux-guide 作者页**是面向 schema 作者的精简使用契约：一句话定位 → 源码 → 最小示例 → Props → 事件 → 插槽 → 组件方法 → 值模型 → 键盘与可访问性 → 平台适配 → 反例与边界 → 进阶；四主题可压缩为要点、子节或链接，不复制 16 节工程模板。
- **`docs/components/<type>/design.md`** 是工程契约：必须按上面 16 节写规范细节、schema/状态/风险与证据；flux-guide 页不能替代 design.md。
- **widget-system 提案 §16（`docs/analysis/2026-12-20-widget-system/01-foundations.md:948-1001`）不采纳为第三套维护模板**：不整段照搬其完整骨架、节序或“用途/属性/状态与变体/组合与相关控件”等专有结构，只把现有两套模板共同缺失的四个主题（值模型 / 键盘与可访问性 / 平台适配 / 反例与边界）并入既有模板。
- **覆盖要求**：每个 source 注册 type 都必须有 `docs/components/<type>/design.md`；跨族共享页（如 wheel 5 type 共用 `wheel-picker/design.md`、AI 族总览）只可作为补充，不替代 `<type>/design.md`。历史 31 个缺失由 `scripts/baselines/components-design-coverage-baseline.json` 按 registered-red 管理，新未登记缺失由 `pnpm check:components-design-coverage` 阻断。

## 写作规则

- 优先引用 `docs/architecture/` 中已经确定的机制，而不是重新发明组件私有协议。
- schema 字段要明确区分：静态值、表达式值、region、event、source-enabled value。
- 需要组件内部状态时，先判断是 `local`、`controlled` 还是 `scope` ownership，不要默认全塞进 React 本地 state。
- 对复杂交互控件，组件文档应明确说明实现拆分判断：哪些逻辑应保持在 renderer/view 层，哪些应抽成 pure helpers，哪些在复杂度上升后适合抽成 local controller hook；默认追求边界清晰，而不是机械地把所有组件 renderless/headless 化。
- 如果组件实现预计会涉及 local controller hook、共享运行时 helper 或 domain core 下沉，文档应在“实现拆分建议”一节里明确写出推荐落点，并引用 `docs/references/renderer-implementation-guidelines.md`，避免后续实现时重复发明拆分标准。
- 可被外部动作驱动的交互能力，优先落到 action / component handle，而不是 undocumented imperative ref。
- 样式设计必须遵守 renderer marker contract；视觉布局来自 schema/className/classAliases，而不是 renderer 内硬编码布局。

## 命名与兼容原则

组件文档在命名、schema 契约、动作命名、字段语义上，必须遵守 `docs/references/widget-vocabulary.md`（schema 属性词汇唯一规范源）与 `docs/references/flux-json-conventions.md`（JSON 书写约定）。

- 文档不是 AMIS 属性表翻译，不以保留 AMIS 原字段名为目标；AMIS 命名与 Flux 当前架构约定不一致时，优先采用 Flux 标准名称，并在文档中说明与 AMIS 的语义映射关系。
- 只有在存在明确兼容目标、迁移约束、已落地运行时代码或外部 schema 生态依赖时，才保留 AMIS 旧名称；否则按当前项目标准重新命名。
- schema 属性命名、事件/动作/方法词法、region 与结构/容器 family、ownership/itemKey、variant/intent/level、肯定式布尔、options 标准形状与冻结例外、format/辅助文案、amis 黑名单、样式语义、集合命名、表达式字段与组件级 auto-fetch，一律引用 `docs/references/widget-vocabulary.md` 对应章节；本文档不再维护平行词表。
- 推荐做法：先用 Flux 标准名称写最终建议 schema，再单独增加"与 AMIS 对照"一节说明上游字段到 Flux 字段的映射，不把"当前建议名称"和"兼容别名"混写成同一层正式契约。

## 标准名称速查

原三处并行词表中的"标准名称速查"已收敛至唯一规范页 `docs/references/widget-vocabulary.md`：

- 基础标识、常用 region、结构 renderer 基线、容器 family 摘要：规范页 §1
- 事件 `onXxx` / 动作选择器 / 组件方法词法（含 WI7 仅 `onChange`/`onBlur` 通用事件、`onChange` 唯一值入口）：规范页 §2
- ownership `<axis>Ownership` + `<axis>StatePath`、`OwnershipMode` 与 `itemKey`：规范页 §3
- `variant` / `intent` / `level` 受控词表、Button 13 值兼容集、Decision Rules、`danger` vs `destructive`：规范页 §4
- 肯定式布尔：规范页 §5
- options 标准形状与冻结历史例外（picker/transfer/input-tree/tree-select/table/graph）：规范页 §6
- 格式与辅助文案（`format` vs `valueFormat`、`hint`/`description` vs `remark`/`labelRemark`）：规范页 §7
- amis 黑名单与分类理由：规范页 §8
- 样式语义名称与 UI primitive 对齐：规范页 §9
- 集合能力命名（`items`/`addTrigger`、不默认引入 `xxxSource`）：规范页 §10
- 表达式字段（不发明 `xxxExpr`/`xxxFormula`）：规范页 §11
- 禁止组件级 auto-fetch 与按需交互例外：规范页 §12

组件文档写作直接引用该页，不在此复制详细规范表。

## 常用 Renderer 清单

下面这份清单不是 AMIS 全量组件镜像，而是结合当前 `nop-chaos-flux` 已有 renderer、现有 UI primitives、以及 Flux 简化后的 DSL 方向整理出的常用 renderer 基线。

> **实现进度与编排：** 各 renderer 的实现状态（`runtime`/`targetContract`）见 `docs/components/amis-baseline-matrix.md`；组件实现 roadmap（工作项 / wave / phase 状态 / 依赖）见 `docs/components/roadmap.md`。

### 当前代码已注册的通用 renderer

按 package 家族分组，全部逐条来自对应 `*-renderer-definitions.ts` 注册数组（含 `flux-renderers-content` / `flux-renderers-layout` / `flux-renderers-data` / `flux-renderers-form-advanced` / `flux-code-editor` / `flux-renderers-mobile`）。

**结构 / 基础 / 表面（`flux-renderers-basic`）**

- `fragment`、`loop`、`recurse`、`page`、`container`、`flex`、`text`、`button`、`icon`、`badge`、`dynamic-renderer`、`reaction`、`scope-debug`、`dialog`、`drawer`、`tabs`

**内容 / 反馈 / 多媒体（`flux-renderers-content`）**

- `separator`、`spinner`、`progress`、`empty`、`card`、`link`、`image`、`image-compare`、`json-view`、`markdown`、`html`、`cards`、`alert`、`mapping`、`status`、`audio`、`video`、`carousel`、`qrcode`、`diff-view`

**布局 / 流程 / 动作（`flux-renderers-layout`）**

- `grid`、`collapse`、`button-group`、`dropdown-button`、`steps`、`timeline`、`wizard`
- `resizable/`（L4.6 新布局 type：schema 可表达分栏，plan 514；`design.md` 在案）

**数据（`flux-renderers-data`）**

- `table`、`tree`、`list`、`data-source`、`pagination`、`chart`、`echarts`（独立设计文档，双渲染器并存）、`crud`、`statistics`、`stat-tile`、`sparkline`

> **`service` removed** — AMIS `service` 的"数据加载 + body/empty/error/loading 状态切换"能力，在 Flux 中由 `data-source`（负责数据请求与状态发布）+ `container`/`dynamic-renderer`（负责条件渲染）组合替代。Flux 不提供 `type:'service'` 组件（口径与 `docs/components/amis-baseline-matrix.md` 一致）。

**图数据（`flux-renderers-graph`）**

- `graph`

**企业调度（`flux-renderers-scheduling`）**

- `gantt`、`kanban`、`calendar`、`barcode-input`

**表单 owner / 核心字段（`flux-renderers-form`）**

- `form`、`fieldset`、`input-text`、`input-email`、`input-password`、`input-number`、`textarea`、`select`、`checkbox`、`switch`、`radio-group`、`checkbox-group`、`input-date`、`input-datetime`、`input-time`、`date-range`、`input-month`、`input-quarter`、`input-year`、`markdown-editor`、`button-group-select`、`slider`、`rating`、`input-color`、`user-select`、`department-select`、`input-city`、`input-signature`、`verification-code`

**复合 / 高级字段（`flux-renderers-form-advanced`）**

- `input-tree`、`tree-select`、`tag-list`、`key-value`、`array-editor`、`condition-builder`、`object-field`、`array-field`、`variant-field`、`detail-field`、`detail-view`、`editor`、`input-file`、`input-image`、`combo`、`input-table`、`transfer`、`picker`、`icon-picker`

**代码编辑器（`flux-code-editor`）**

- `code-editor`

**移动端原生交互（`flux-renderers-mobile`）**

- `pull-refresh`、`infinite-scroll`、`swipe-cell`、`countdown`、`notice-bar`

**AI 对话（`flux-renderers-ai`，P0 + P1 + P2 + P3 + P4 + P6 已落地）**

- `ai-chat`、`ai-message-list`、`ai-bubble`、`ai-sender`（P0 ✅）、`ai-conversations`、`ai-welcome`、`ai-prompts`、`ai-feedback`（P1 ✅ 已实现，含 ActionScope namespace `ai`（7 actions + `$ai` host scope projection）、流式 Markdown CJK/code-fence 缓冲、代码块复制、时间戳、错误态、`data-${string}` content part、`useConversation` host helper（双层模型）、a11y `role="log"` + `aria-live="polite"` + 焦点回输）、`ai-attachments`、`ai-tool-call`（P2 ✅ 已实现，含 engine agentic 工具循环（多轮 tool_calls→执行→requestNext）、Layer C ComponentHandle（`component:<method>` 跨组件命令式控制）、`ai-bubble` tools/reasoning/image content renderer、A-6 按工具名注册专用卡片、A-8 虚拟滚动（>200 消息）、A-9 useAutoScroll host-utility 契约、A-10 推理持续时间、A-11 流式光标、A-12 工具状态颜色、消息编辑（§4.7）、多模态 image_url 发送）、`ai-citations`（P3 ✅，A-13：`[N]`/`[N,M]` 解析为可悬停 `<sup>` 来源卡片、inline/list 模式、sanitize + 受控渲染防 XSS、来源优先级 sources>metadata>data-sources part）、`ai-tool-call` HITL 审批增强（P3 ✅，A-14：`approval` 字段 + approve/reject 按钮 + `data-requires-approval` + 焦点陷阱 + 已决策徽标，engine 只持状态不实现暂停/恢复）、`useConversation` 持久化同步（P3 ✅：mount 引导 + 切换 `engine.setMessages` 重水合 + turn 完成按 `autoSaveMessages` 落盘 + 三 Failure Path 非致命降级）、`ai-voice-input`（P4 ✅，A-15：Web Speech API 直呼非 IO、CSS 波形、unsupported/permission/no-result 三降级）、`ai-token-usage`（P4 ✅，A-17：读 `metadata.usage` + SVG 环形上下文占比 + 成本、`token-no-usage` 降级）、消息分支（P4 ✅，A-16：`engine.regenerate` 记 `metadata.branchId` + host 管 branches + `ai-bubble` prev/next 选择器 + `onBranchChange`）、`ai-suggestions`（P4 ✅：建议胶囊，expand/scroll/popover 溢出 + `onSelect`）、平台联动（P4 ✅：Decision-A host 经 `component:getMessages` 序列化进 form 字段保持 INV-17；Decision-B `onResponseComplete` 直驱 data-source 无需新增方法）、外部 engine 注入（✅：`ai-chat.engine?: SchemaValue` 绑定 host 注入的外部 `MessageEngine`（`useConversation.activeEngine`）统一 ai-chat 与会话管理/持久化；公共 `useEngineView` hook 收口订阅；`engine-prop-not-engine`/`engine-null-switch` 两 Failure Path）、**P6 Tiptap 富文本 sender（A6 ✅：`senderExtensions` schema 字段 + `./rich-text` 子路径导出 `createTiptapSender()` 工厂（StarterKit + Enter submit keymap + 内置 @提及 / 模板 / Slash 扩展 popup）；Tiptap 为可选 peerDep，host 未 import 子路径时 bundle 不含 Tiptap（`contract-honesty.test.ts` 守卫 `src/engine/`+`src/renderers/`+`src/adapters/` 不得 import `@tiptap/*`）；输出纯文本喂 `engine.sendMessage` 保持契约不变）**（详见 `docs/components/flux-renderers-ai/design.md`，引擎设计见 `engine.md`，开发路线见 `docs/components/roadmap-ai.md`）

### 当前仓库已注册的领域 renderer

这些 renderer 已在各自 package 中注册；是否在某个具体宿主或 playground 场景里可直接运行，还取决于该宿主是否装配了对应 registry。

- `designer-page`
- `designer-field`
- `designer-canvas`
- `designer-palette`
- `designer-node-card`
- `designer-edge-row`
- `report-inspector-shell`
- `report-inspector`
- `report-field-panel`
- `report-designer-page`
- `report-toolbar`
- `spreadsheet-page`
- `word-editor-page`
- `scada-canvas`（`flux-renderers-industrial`，plan 2026-08-04-1558-1 Phase 3 补登记；含 9 component handles + 5 events 静态元数据）

### 已文档化但 runtime 尚未注册的 retained renderer

完整 retained baseline 请以 `docs/components/amis-baseline-matrix.md` 为准。

当前无此项：原先列出的 `alert` / `audio` / `card` / `cards` / `carousel` / `collapse` / `combo` / `date-range` / `dropdown-button` / `editor` / `separator` / `grid` / `list` / `image` / `input-date` / `input-datetime` / `input-file` / `input-image` / `input-month` / `input-quarter` / `input-table` / `input-time` / `input-year` / `progress` / `link` / `mapping` / `markdown` / `html` / `json-view` / `pagination` / `picker` / `qrcode` / `spinner` / `empty` / `status` / `steps` / `timeline` / `transfer` / `video` / `wizard` / `button-group` 等均已 shipped，已移入上方“当前代码已注册的通用 renderer”清单。

### schema 已声明但尚未注册的领域 renderer

当前无此项：原先列出的 `designer-node-card` 与 `designer-edge-row` 均已在 `flowDesignerRendererDefinitions`（`packages/flow-designer-renderers/src/renderer-definitions.ts`）中注册，已移入上方“当前仓库已注册的领域 renderer”清单。

### 更长尾的候选 renderer

更长尾的候选项和优先级请以 `docs/components/roadmap.md` 为准，这里不再维护第二份优先级列表。

当前也包括 `tree/`：它应被理解为带 UI 的层级集合 renderer，而不是 `loop`/`recurse` 的视觉别名。

同理，`input-tree/` 与 `tree-select/` 属于 form field family，不应与通用 `tree/` 混同。

结构节点与视觉节点要分开理解：例如 `fragment` / `loop` 是无 UI 的结构节点，而 `container` / `list` / `table` 是带 UI 或容器语义的 renderer。

同样，容器语义与 owner 语义也要分开理解：`container` 是普通内容壳层，不应替代 `page`、`form`、`tabs`、`dialog`、`drawer` 这些拥有独立状态轴的容器家族。

### 不建议直接照搬 AMIS type 的场景

- 不建议保留 `tpl`
  - 多数场景已经可由 `text`、`markdown`、`html`、以及具名 slot/field 承接
- 不建议保留 `action`
  - 统一收敛到 `button`
- 不建议默认把 `submit`、`reset` 作为独立 renderer type
  - 优先仍用 `button`，通过 action 或 form 语义表达提交/重置
- 不建议把同一概念拆成多个历史别名 type
  - 例如优先选一个正式 type，而不是长期同时保留 `qrcode`/`qr-code`、`image`/`static-image`

### 坚持 Flux 收敛的高频规则

- `action` / `submit` / `reset` 统一收敛到 `button`
- `tpl` 不保留为正式 type，按语义拆分到 `text` / `markdown` / `html`
- `hbox` / `vbox` 不保留，统一到 `flex`
- `input-date-range` / `input-datetime-range` / `input-time-range` 不分别保留，统一到 `date-range`
- AMIS 顶层 `editor` 的代码编辑语义不保留为正式 `editor` type，而是收敛到 `code-editor`
- `tree` / `input-tree` / `tree-select` 分属 display renderer、embedded field、popup field 三个边界，不混成一个大组件
- `service` 不保留为正式 type（removed）：AMIS `service` 的"数据加载 + body/empty/error/loading 状态切换"能力由 `data-source`（非视觉 source owner，负责数据请求与状态发布）+ `container`/`dynamic-renderer`（负责条件渲染）组合替代
- 集合类字段和容器优先坚持单一正式字段，例如 `items`，避免默认引入 `itemsSource` 一类平行字段
- `dialog` / `drawer` 共享同一个 surface runtime family；`openDialog` / `openDrawer` / `closeSurface` 是 authoring 入口，不代表第二套 runtime

这些规则不是临时审计结论，而是当前 `docs/components/amis-baseline-matrix.md`、`docs/components/index.md` 与相关 owner doc 共同约束的正式文档基线。后续如果某个 retained family 要偏离这些规则，应在对应 `design.md` 里显式说明原因，而不是靠审计时重复推断。

### 从 AMIS 迁移时的简化原则

- 优先保留“用户能理解的领域概念”，不要保留“历史实现手段”型 type。
- 优先保留“一个组件一个 type”，不要把按钮行为拆成多个 type。
- 优先使用 slot/field 建模，而不是为了局部展示再保留一个通用 `tpl` escape hatch。
- 优先让 action、source、region 承担动态能力，不要把大量动态语义硬编码进 renderer type 名称。

## 当前组件目录

目前 `docs/components/` 已按组件类型补齐主入口文档，每个目录都应包含 `design.md` 和 `example.json`。

### 结构与布局组件

- `fragment/`
- `loop/`
- `recurse/`
- `page/`
- `container/`
- `flex/`
- `grid/`
- `separator/`
- `card/`
- `cards/`
- `tabs/`
- `collapse/`
- `steps/`
- `timeline/`
- `wizard/`
- `resizable/`（L4.6）
- `dialog/`
- `drawer/`

### 动作、内容与反馈组件

- `text/`
- `button/`
- `button-group/`
- `dropdown-button/`
- `icon/`
- `badge/`
- `markdown/`
- `html/`
- `link/`
- `image/`
- `progress/`
- `json-view/`
- `spinner/`
- `empty/`
- `alert/`
- `mapping/`
- `status/`
- `audio/`
- `video/`
- `carousel/`
- `qrcode/`
- `diff-view/`

### 数据与工作流组件

- `dynamic-renderer/`
- `reaction/`
- `scope-debug/`
- `data-source/`
- `table/`
- `crud/`
- `list/`
- `pagination/`
- `tree/`
- `chart/`
- `echarts/`
- `statistics/`
- `graph/`

### 表单基础组件

- `form/`
- `input-text/`
- `input-email/`
- `input-password/`
- `textarea/`
- `fieldset/`
- `input-number/`
- `select/`
- `checkbox/`
- `radio-group/`
- `checkbox-group/`
- `switch/`
- `slider/`
- `rating/`
- `input-color/`
- `button-group-select/`
- `input-date/`
- `input-datetime/`
- `input-time/`
- `date-range/`
- `input-month/`
- `input-quarter/`
- `input-year/`
- `input-tree/`
- `tree-select/`
- `user-select/`
- `department-select/`
- `input-city/`
- `input-signature/`
- `verification-code/`
- `tag-list/`
- `key-value/`
- `array-editor/`

### 表单高级与复合组件

- `condition-builder/`
- `code-editor/`
- `editor/`
- `input-file/`
- `input-image/`
- `combo/`
- `picker/`
- `icon-picker/`
- `transfer/`
- `input-table/`
- `object-field/`
- `array-field/`
- `detail-field/`
- `detail-view/`
- `variant-field/`
- `cron-editor/`

### 移动端原生组件

- `pull-refresh/`
- `infinite-scroll/`
- `swipe-cell/`
- `countdown/`
- `notice-bar/`
- `use-touch/`（Hook，非 renderer）

说明：

- `condition-builder/` 与 `code-editor/` 是组件 owner 文档目录。
- `docs/architecture/condition-builder.md` 与 `docs/architecture/code-editor.md` 仅保留迁移期 redirect note，不再是长期 owner。

### 领域宿主与设计器组件

- `designer-page/`
- `designer-field/`
- `designer-canvas/`
- `designer-palette/`
- `designer-node-card/`
- `designer-edge-row/`
- `report-inspector-shell/`
- `report-inspector/`
- `report-field-panel/`
- `report-designer-page/`
- `report-toolbar/`
- `spreadsheet-page/`
- `word-editor-page/`
- `page-designer/`（标准页面设计器，L6 产品线；`design-architecture.md` 为 S1 架构设计，非单 renderer 契约）

边界说明：

- 这些目录拥有单 renderer / 单组件设计契约。
- 对应平台 family 的架构分层、host abstraction、adapter contract 和跨组件协作规则仍由 `docs/architecture/flow-designer/` 与 `docs/architecture/report-designer/` 负责。
- `page-designer/` 是设计器产品线目录（对齐 flow-designer/report-designer 的架构族文档模式），当前承载 L6 S1 `design-architecture.md`（S0 输入见 `docs/analysis/standard-page-designer-research.md`，路线见 `docs/backlog/missing-components-and-designer-roadmap.md` §9）；design-first 约束下过 review gate 前不写实现代码。

建议后续新增组件时，先把目录加到这里，再补对应 `design.md` 与 `example.json`，保持组件索引与实际文档覆盖同步。

组件优先级和实现路线请统一维护在 `docs/components/roadmap.md`，不要再恢复历史组件总表。
