# Flux 开发指南

> Flux 是 nop-chaos-flux 的 JSON → React 低代码框架：写 JSON Schema，引擎编译并渲染成 UI。
> 本指南面向 AI 与开发者：每个事实以源码为准，全部示例经真实编译器校验。

## 使用约定

- **读的顺序**：先看 §1 建立心智模型，再按 §2「任务路由」或 §4「组件索引」跳到具体页。组件属性以组件页的 Props 表为准，精确类型查 `flux-guide/flux-types/schema.d.ts`。
- **组件页结构**：一句话定位 → 源码 → 最小示例 → Props → 事件 → 插槽 → 组件方法 → 值模型 → 键盘与可访问性 → 平台适配 → 反例与边界 → 进阶（四主题可短段/链接，工程契约见 docs/components/<type>/design.md）。
- **权威层级**：源码 `packages/*/src` > 生成类型 `flux-types/` > 组件页 > 概念章节。文档与源码冲突时以源码为准。
- **示例**：JSONC（可含 `//` 注释与尾逗号），均过真实编译器的 strict 校验；故意写错的反例放在 text 代码块。
- **通用属性**：不在组件页重复，统一见 §5。
- **校验通过 ≠ 语义正确**：编译器只查结构与类型；属性接的是数据还是 URL、payload 有哪些字段、作用域里读得到什么，要看 Props 表的说明。
- **文档不够用**：打开组件页顶部的「源码」指针，或查 `flux-types/schema.d.ts` 的完整契约。
- **修改本指南后**：跑 §7 的校验命令。

---

## 1. 心智模型

| 概念   | 一句话                                                                                                         | 详见                                               |
| ------ | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 节点   | `{ "type": "xxx", ...属性 }`；共 169 个已注册 `type`                                                           | [§4 组件索引](#4-组件索引)                         |
| 插槽   | `body` / `actions` / `columns` / `toolbar` 等属性放子节点；带参插槽里用 `$slot.record`、`$slot.index` 读上下文 | 各组件页「插槽」                                   |
| 表达式 | 任何字符串都可含 `${…}`；整串是表达式则保留结果类型，否则是模板                                                | [02-expression-syntax.md](02-expression-syntax.md) |
| 数据   | 作用域词法继承；异步数据由 `data-source` 取回并按 `name` 发布                                                  | [05-data-flow.md](05-data-flow.md)                 |
| 行为   | `onXxx` 事件接动作；动作可链式（`then` / `onError`）                                                           | [04-action-system.md](04-action-system.md)         |
| 校验   | 字段属性即规则（`required` / `pattern` / `validate`…）                                                         | [06-form-validation.md](06-form-validation.md)     |
| 请求   | 组件没有 `api` 字段；请求配置是 `ajax` 动作或 `data-source` 的 `args`                                          | [03-api-config.md](03-api-config.md)               |

**节点上的键如何被归类**（写错属性名时的判断依据，按顺序匹配）：

1. 该渲染器显式声明的插槽键 → 按声明分类（`prop` / `region` / `event` / `reaction` / `schema-def` / `raw` / `action` / `literal`）
2. `id` `className` `frameClassName` `when` `visible` `hidden` `disabled` `testid` `frameWrap` `contextMenu` → meta（节点元信息）
3. `onMount` / `onUnmount` → 生命周期动作
4. `onXxx` 且属于通用事件或该渲染器声明的事件 → event
5. `body` `actions` `header` `footer` `toolbar` → region（另有兜底：`columns` → schema-def、`dialog` → prop）
6. 其余 → prop

`unknownPropPolicy: closed` 的渲染器（113 个）对未声明的键报 `unknown-property`（strict 模式〔开发默认开启〕下是 error，非 strict 默认仅 warning；`policy: 'warn'` / `'ignore'` 可降级）。其余 56 个未声明该策略（如 `combo`、`loop`、`tree`、`editor`）：普通模式不报，strict 模式只报 warning——写错属性名不会被发现。所以**任何组件都只写 Props 表里的属性**；`combo`、`editor` 等开放类组件的专有属性不在注册表里，以组件页与源码为准。

## 2. 任务路由

已知 `type` 要找文档：直接查 [§4 组件索引](#4-组件索引)。

- 5 分钟写出第一个页面：[01-quickstart.md](01-quickstart.md)
- 写表达式 / 管道过滤器 / 日期处理：[02-expression-syntax.md](02-expression-syntax.md)
- 发 HTTP 请求、转换响应、重试：[03-api-config.md](03-api-config.md)
- 绑定事件、动作链、调用组件方法：[04-action-system.md](04-action-system.md)
- 组件间传值、取数、联动刷新：[05-data-flow.md](05-data-flow.md) · [data-source.md](design-patterns/data-source.md)
- 表单校验、异步校验、提交：[06-form-validation.md](06-form-validation.md) · [form.md](design-patterns/form.md)
- 循环 / 条件 / 递归 / 快捷键：[07-structural-nodes.md](07-structural-nodes.md)
- 数据变化触发副作用：[18-reactions.md](18-reactions.md)
- 增删改查列表页：[crud.md](design-patterns/crud.md)
- 表格列、排序、筛选、行选择：[table.md](design-patterns/table.md)
- 列表 / 卡片 / 树形展示：[list.md](design-patterns/list.md) · [tree.md](design-patterns/tree.md)
- 弹窗 / 抽屉 / 命令面板：[page-dialog-drawer.md](design-patterns/page-dialog-drawer.md)
- 页面骨架、查询区、结果页：[page-templates.md](design-patterns/page-templates.md)
- 选择布局容器：[layout.md](design-patterns/layout.md)
- Tabs 状态归属与用法：[08-tabs-state.md](08-tabs-state.md) · [tabs.md](design-patterns/tabs.md)
- 折叠面板 / 分步向导 / 步骤条 / 时间线：[collapse.md](design-patterns/collapse.md) · [wizard.md](design-patterns/wizard.md)
- 按钮、按钮组、下拉按钮：[button-group.md](design-patterns/button-group.md)
- 基础字段（文本、数字、选择、开关）：[form-basic-fields.md](design-patterns/form-basic-fields.md)
- 日期 / 时间字段：[date-fields.md](design-patterns/date-fields.md)
- 滑块、评分、颜色、城市、签名等字段：[form-extra-fields.md](design-patterns/form-extra-fields.md)
- 树选择、标签、键值、数组、条件构建：[form-advanced-fields.md](design-patterns/form-advanced-fields.md)
- 对象 / 数组 / 变体 / 详情字段：[composite-fields.md](design-patterns/composite-fields.md)
- Combo、可编辑表格：[combo-input-table.md](design-patterns/combo-input-table.md)
- 选择器弹层、穿梭框：[picker-transfer.md](design-patterns/picker-transfer.md)
- 富文本 / Markdown / 代码编辑器：[editors.md](design-patterns/editors.md)
- 文件 / 图片上传：[file-upload.md](design-patterns/file-upload.md)
- 文本、卡片、状态、值映射：[content-display.md](design-patterns/content-display.md)
- 图标、图片、JSON、Markdown、进度、空状态：[content-display-components.md](design-patterns/content-display-components.md)
- 音视频、轮播：[media.md](design-patterns/media.md)
- 二维码 / 差异对比：[qrcode.md](design-patterns/qrcode.md) · [diff-view.md](design-patterns/diff-view.md)
- 图表 / ECharts / 统计数值：[chart.md](design-patterns/chart.md) · [statistics.md](design-patterns/statistics.md)
- 仪表盘 / 关系图 / 地图 / 透视表：[dashboard.md](design-patterns/dashboard.md) · [graph.md](design-patterns/graph.md)
- 甘特 / 看板 / 日历 / 条码输入：[gantt.md](design-patterns/gantt.md) · [calendar.md](design-patterns/calendar.md)
- AI 对话界面：[ai.md](design-patterns/ai.md)（中枢）· [ai-components.md](design-patterns/ai-components.md)（卫星组件）
- 工业组态 / 3D：[19-scada.md](19-scada.md) · [20-three-canvas.md](20-three-canvas.md)
- 移动端页面：[README.md](mobile/README.md)
- 动态加载 schema / 自定义渲染器：[dynamic-renderer.md](design-patterns/dynamic-renderer.md) · [custom.md](design-patterns/custom.md)
- 条件显隐、级联等配方：[conditional.md](design-patterns/conditional.md) · [cascading-select.md](design-patterns/cascading-select.md)
- 看组合了多种技术的完整页面：[README.md](examples/README.md)
- 在 React 应用里接入 Flux：[11-host-integration.md](11-host-integration.md)
- 写自定义渲染器（Hooks 与类型）：[10-react-integration.md](10-react-integration.md)
- 国际化：[12-i18n.md](12-i18n.md)
- 主题与样式：[14-theming.md](14-theming.md)
- 错误处理与监控：[15-error-handling.md](15-error-handling.md) · [16-monitor.md](16-monitor.md)
- 调试 schema：[17-debugging.md](17-debugging.md)
- 写测试：[13-testing.md](13-testing.md)
- 从 AMIS 迁移：[09-amis-migration.md](09-amis-migration.md)

---

## 3. 概念章节

- [01-quickstart.md](01-quickstart.md) — 20 个可直接粘贴的骨架
- [02-expression-syntax.md](02-expression-syntax.md) — 表达式与模板、管道过滤器、33 个内置函数、`$Math` / `$JSON` / `$Date`、条件属性
- [03-api-config.md](03-api-config.md) — API 配置、响应信封、适配器、请求控制、宿主 fetcher
- [04-action-system.md](04-action-system.md) — 20 个内置动作、链式控制、目标定位
- [05-data-flow.md](05-data-flow.md) — 作用域模型、状态发布、`data-source` 完整契约
- [06-form-validation.md](06-form-validation.md) — 字段属性 → 规则、异步校验、触发与显示、提交流程
- [07-structural-nodes.md](07-structural-nodes.md) — fragment / loop / recurse / keyboard / resizable、组件方法
- [08-tabs-state.md](08-tabs-state.md) — Tabs 状态归属（local / controlled / scope）
- [09-amis-migration.md](09-amis-migration.md) — 与 AMIS 的写法差异对照
- [10-react-integration.md](10-react-integration.md) — 自定义渲染器的 Hooks 与类型
- [11-host-integration.md](11-host-integration.md) — 宿主接入、`RendererEnv`、`xui:imports`、插件
- [12-i18n.md](12-i18n.md) — 国际化
- [13-testing.md](13-testing.md) — 单测与 e2e（flux-test）
- [14-theming.md](14-theming.md) — 主题与样式契约
- [15-error-handling.md](15-error-handling.md) — 三层错误处理
- [16-monitor.md](16-monitor.md) — 运行时错误监控通道
- [17-debugging.md](17-debugging.md) — 调试方法与工具
- [18-reactions.md](18-reactions.md) — 联动与依赖追踪
- [19-scada.md](19-scada.md) — SCADA 工业组态
- [20-three-canvas.md](20-three-canvas.md) — 3D 渲染

---

## 4. 组件索引

全部 169 个已注册 `type` → 所属文档（含默认注册的 `xlang-debug-editor` 与宿主按需注册的 `scada-editor-canvas`）。组件页统一按「一句话定位 → 源码 → 最小示例 → Props → 事件 → 插槽 → 组件方法 → 值模型 → 键盘与可访问性 → 平台适配 → 反例与边界 → 进阶」组织。

### 基础与结构（flux-renderers-basic）

| type               | 名称                 | 文档                                                                           |
| ------------------ | -------------------- | ------------------------------------------------------------------------------ |
| `page`             | 页面容器             | [page-dialog-drawer.md](design-patterns/page-dialog-drawer.md)                 |
| `container`        | 容器（继承父作用域） | [layout.md](design-patterns/layout.md)                                         |
| `flex`             | 弹性布局             | [layout.md](design-patterns/layout.md)                                         |
| `fragment`         | 无 DOM 分组          | [07-structural-nodes.md](07-structural-nodes.md)                               |
| `loop`             | 循环渲染             | [07-structural-nodes.md](07-structural-nodes.md)                               |
| `recurse`          | 递归渲染             | [07-structural-nodes.md](07-structural-nodes.md)                               |
| `text`             | 文本 / 模板          | [content-display-components.md](design-patterns/content-display-components.md) |
| `button`           | 按钮                 | [button-group.md](design-patterns/button-group.md)                             |
| `icon`             | 图标                 | [content-display-components.md](design-patterns/content-display-components.md) |
| `badge`            | 徽标                 | [content-display-components.md](design-patterns/content-display-components.md) |
| `dialog`           | 对话框               | [page-dialog-drawer.md](design-patterns/page-dialog-drawer.md)                 |
| `drawer`           | 抽屉                 | [page-dialog-drawer.md](design-patterns/page-dialog-drawer.md)                 |
| `command-palette`  | 命令面板             | [page-dialog-drawer.md](design-patterns/page-dialog-drawer.md)                 |
| `tabs`             | 标签页               | [tabs.md](design-patterns/tabs.md)                                             |
| `dynamic-renderer` | 动态加载 schema      | [dynamic-renderer.md](design-patterns/dynamic-renderer.md)                     |
| `reaction`         | 响应式联动           | [18-reactions.md](18-reactions.md)                                             |
| `keyboard`         | 键盘快捷键           | [07-structural-nodes.md](07-structural-nodes.md)                               |
| `scope-debug`      | 作用域调试           | [17-debugging.md](17-debugging.md)                                             |

### 布局（flux-renderers-layout）

| type              | 名称       | 文档                                                   |
| ----------------- | ---------- | ------------------------------------------------------ |
| `grid`            | 网格布局   | [layout.md](design-patterns/layout.md)                 |
| `responsive`      | 响应式容器 | [layout.md](design-patterns/layout.md)                 |
| `resizable`       | 可调分栏   | [07-structural-nodes.md](07-structural-nodes.md)       |
| `collapse`        | 折叠面板   | [collapse.md](design-patterns/collapse.md)             |
| `wizard`          | 分步向导   | [wizard.md](design-patterns/wizard.md)                 |
| `steps`           | 步骤条     | [steps-timeline.md](design-patterns/steps-timeline.md) |
| `timeline`        | 时间线     | [steps-timeline.md](design-patterns/steps-timeline.md) |
| `button-group`    | 按钮组     | [button-group.md](design-patterns/button-group.md)     |
| `dropdown-button` | 下拉按钮   | [button-group.md](design-patterns/button-group.md)     |

### 表单字段（flux-renderers-form）

| type                  | 名称            | 文档                                                         |
| --------------------- | --------------- | ------------------------------------------------------------ |
| `form`                | 表单            | [form.md](design-patterns/form.md)                           |
| `fieldset`            | 字段分组        | [form.md](design-patterns/form.md)                           |
| `hidden`              | 隐藏字段        | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `input-text`          | 单行文本        | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `input-email`         | 邮箱            | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `input-password`      | 密码            | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `textarea`            | 多行文本        | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `input-number`        | 数字输入        | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `select`              | 下拉选择        | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `checkbox`            | 复选框          | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `switch`              | 开关            | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `radio-group`         | 单选组          | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `checkbox-group`      | 复选组          | [form-basic-fields.md](design-patterns/form-basic-fields.md) |
| `button-group-select` | 按钮组选择      | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `input-date`          | 日期            | [date-fields.md](design-patterns/date-fields.md)             |
| `input-datetime`      | 日期时间        | [date-fields.md](design-patterns/date-fields.md)             |
| `input-time`          | 时间            | [date-fields.md](design-patterns/date-fields.md)             |
| `date-range`          | 日期范围        | [date-fields.md](design-patterns/date-fields.md)             |
| `input-month`         | 月              | [date-fields.md](design-patterns/date-fields.md)             |
| `input-quarter`       | 季度            | [date-fields.md](design-patterns/date-fields.md)             |
| `input-year`          | 年              | [date-fields.md](design-patterns/date-fields.md)             |
| `slider`              | 滑块            | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `rating`              | 评分            | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `input-color`         | 颜色选择        | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `user-select`         | 人员选择        | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `department-select`   | 部门选择        | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `input-city`          | 城市选择        | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `input-signature`     | 手写签名        | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `verification-code`   | 验证码输入      | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `cron-editor`         | Cron 表达式     | [form-extra-fields.md](design-patterns/form-extra-fields.md) |
| `markdown-editor`     | Markdown 编辑器 | [editors.md](design-patterns/editors.md)                     |

### 高级字段（flux-renderers-form-advanced）

| type                | 名称           | 文档                                                               |
| ------------------- | -------------- | ------------------------------------------------------------------ |
| `combo`             | 组合明细       | [combo-input-table.md](design-patterns/combo-input-table.md)       |
| `input-table`       | 可编辑表格     | [combo-input-table.md](design-patterns/combo-input-table.md)       |
| `object-field`      | 对象字段       | [composite-fields.md](design-patterns/composite-fields.md)         |
| `array-field`       | 数组字段       | [composite-fields.md](design-patterns/composite-fields.md)         |
| `variant-field`     | 变体字段       | [composite-fields.md](design-patterns/composite-fields.md)         |
| `detail-field`      | 只读详情字段   | [composite-fields.md](design-patterns/composite-fields.md)         |
| `detail-view`       | 只读详情视图   | [composite-fields.md](design-patterns/composite-fields.md)         |
| `input-tree`        | 树选择（表单） | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `tree-select`       | 树下拉选择     | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `tag-list`          | 标签列表       | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `key-value`         | 键值对编辑     | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `array-editor`      | 数组编辑器     | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `condition-builder` | 条件构建器     | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `icon-picker`       | 图标选择       | [form-advanced-fields.md](design-patterns/form-advanced-fields.md) |
| `transfer`          | 穿梭框         | [picker-transfer.md](design-patterns/picker-transfer.md)           |
| `picker`            | 选择器弹层     | [picker-transfer.md](design-patterns/picker-transfer.md)           |
| `editor`            | 富文本编辑器   | [editors.md](design-patterns/editors.md)                           |
| `input-file`        | 文件上传       | [file-upload.md](design-patterns/file-upload.md)                   |
| `input-image`       | 图片上传       | [file-upload.md](design-patterns/file-upload.md)                   |

### 数据（flux-renderers-data）

| type           | 名称         | 文档                                                               |
| -------------- | ------------ | ------------------------------------------------------------------ |
| `crud`         | 增删改查列表 | [crud.md](design-patterns/crud.md)                                 |
| `table`        | 数据表格     | [table.md](design-patterns/table.md)                               |
| `list`         | 列表         | [list.md](design-patterns/list.md)                                 |
| `cards`        | 卡片列表     | [cards.md](design-patterns/cards.md)                               |
| `pagination`   | 分页         | [pagination-separator.md](design-patterns/pagination-separator.md) |
| `batch-bar`    | 批量操作条   | [crud.md](design-patterns/crud.md)                                 |
| `query-filter` | 查询区       | [page-templates.md](design-patterns/page-templates.md)             |
| `tree`         | 树形展示     | [tree.md](design-patterns/tree.md)                                 |
| `chart`        | 声明式图表   | [chart.md](design-patterns/chart.md)                               |
| `echarts`      | ECharts 透传 | [echarts.md](design-patterns/echarts.md)                           |
| `statistics`   | 统计数值     | [statistics.md](design-patterns/statistics.md)                     |
| `stat-tile`    | 统计卡片     | [statistics.md](design-patterns/statistics.md)                     |
| `sparkline`    | 迷你图       | [statistics.md](design-patterns/statistics.md)                     |
| `data-source`  | 命名数据源   | [05-data-flow.md](05-data-flow.md)                                 |

### 内容展示（flux-renderers-content）

| type              | 名称          | 文档                                                                           |
| ----------------- | ------------- | ------------------------------------------------------------------------------ |
| `card`            | 卡片          | [content-display.md](design-patterns/content-display.md)                       |
| `alert`           | 警告提示      | [content-display.md](design-patterns/content-display.md)                       |
| `status`          | 状态标记      | [content-display.md](design-patterns/content-display.md)                       |
| `mapping`         | 值映射        | [content-display.md](design-patterns/content-display.md)                       |
| `result`          | 结果页        | [page-templates.md](design-patterns/page-templates.md)                         |
| `empty`           | 空状态        | [content-display-components.md](design-patterns/content-display-components.md) |
| `spinner`         | 加载指示      | [content-display-components.md](design-patterns/content-display-components.md) |
| `progress`        | 进度条        | [content-display-components.md](design-patterns/content-display-components.md) |
| `separator`       | 分隔线        | [pagination-separator.md](design-patterns/pagination-separator.md)             |
| `link`            | 链接          | [content-display-components.md](design-patterns/content-display-components.md) |
| `image`           | 图片          | [content-display-components.md](design-patterns/content-display-components.md) |
| `image-compare`   | 图片对比      | [content-display-components.md](design-patterns/content-display-components.md) |
| `html`            | HTML 内容     | [content-display-components.md](design-patterns/content-display-components.md) |
| `json-view`       | JSON 查看     | [content-display-components.md](design-patterns/content-display-components.md) |
| `markdown`        | Markdown 渲染 | [content-display-components.md](design-patterns/content-display-components.md) |
| `amount-in-words` | 金额大写      | [content-display-components.md](design-patterns/content-display-components.md) |
| `audio`           | 音频          | [media.md](design-patterns/media.md)                                           |
| `video`           | 视频          | [media.md](design-patterns/media.md)                                           |
| `carousel`        | 轮播          | [media.md](design-patterns/media.md)                                           |
| `qrcode`          | 二维码        | [qrcode.md](design-patterns/qrcode.md)                                         |
| `diff-view`       | 差异对比      | [diff-view.md](design-patterns/diff-view.md)                                   |

### 移动端（flux-renderers-mobile）

| type                | 名称         | 文档                                                   |
| ------------------- | ------------ | ------------------------------------------------------ |
| `pull-refresh`      | 下拉刷新     | [mobile/pull-refresh.md](mobile/pull-refresh.md)       |
| `infinite-scroll`   | 触底加载     | [mobile/infinite-scroll.md](mobile/infinite-scroll.md) |
| `swipe-cell`        | 滑动单元格   | [mobile/swipe-cell.md](mobile/swipe-cell.md)           |
| `countdown`         | 倒计时       | [mobile/countdown.md](mobile/countdown.md)             |
| `notice-bar`        | 通知栏       | [mobile/notice-bar.md](mobile/notice-bar.md)           |
| `floating-panel`    | 浮动面板     | [mobile/floating-panel.md](mobile/floating-panel.md)   |
| `floating-bubble`   | 悬浮球       | [mobile/floating-panel.md](mobile/floating-panel.md)   |
| `action-sheet`      | 动作面板     | [mobile/action-sheet.md](mobile/action-sheet.md)       |
| `number-keyboard`   | 数字键盘     | [mobile/action-sheet.md](mobile/action-sheet.md)       |
| `index-bar`         | 索引栏       | [mobile/index-bar.md](mobile/index-bar.md)             |
| `image-viewer`      | 图片预览     | [mobile/image-viewer.md](mobile/image-viewer.md)       |
| `picker-view`       | 滚轮选择视图 | [mobile/wheel-picker.md](mobile/wheel-picker.md)       |
| `wheel-picker`      | 滚轮选择器   | [mobile/wheel-picker.md](mobile/wheel-picker.md)       |
| `wheel-date-picker` | 滚轮日期     | [mobile/wheel-picker.md](mobile/wheel-picker.md)       |
| `wheel-time-picker` | 滚轮时间     | [mobile/wheel-picker.md](mobile/wheel-picker.md)       |
| `wheel-cascader`    | 滚轮级联     | [mobile/wheel-picker.md](mobile/wheel-picker.md)       |

### 专业组件

| type                  | 名称           | 文档                                                 |
| --------------------- | -------------- | ---------------------------------------------------- |
| `code-editor`         | 代码编辑器     | [editors.md](design-patterns/editors.md)             |
| `xlang-debug-editor`  | xlang 在线调试 | [editors.md](design-patterns/editors.md)             |
| `gantt`               | 甘特图         | [gantt.md](design-patterns/gantt.md)                 |
| `kanban`              | 看板           | [kanban.md](design-patterns/kanban.md)               |
| `calendar`            | 日历           | [calendar.md](design-patterns/calendar.md)           |
| `barcode-input`       | 条码输入       | [barcode-input.md](design-patterns/barcode-input.md) |
| `three-canvas`        | 3D 场景        | [20-three-canvas.md](20-three-canvas.md)             |
| `scada-canvas`        | SCADA 组态画布 | [scada.md](design-patterns/scada.md)                 |
| `scada-editor-canvas` | 组态编辑器画布 | [scada-editor.md](design-patterns/scada-editor.md)   |
| `dashboard`           | 仪表盘         | [dashboard.md](design-patterns/dashboard.md)         |
| `dashboard-editor`    | 仪表盘编辑器   | [dashboard.md](design-patterns/dashboard.md)         |
| `graph`               | 关系图         | [graph.md](design-patterns/graph.md)                 |
| `map`                 | 地图           | [map.md](design-patterns/map.md)                     |
| `pivot-table`         | 透视表         | [pivot-table.md](design-patterns/pivot-table.md)     |

### AI 对话（flux-renderers-ai）

| type               | 名称       | 文档                                                 |
| ------------------ | ---------- | ---------------------------------------------------- |
| `ai-chat`          | AI 对话    | [ai.md](design-patterns/ai.md)                       |
| `ai-message-list`  | 消息列表   | [ai-components.md](design-patterns/ai-components.md) |
| `ai-bubble`        | 消息气泡   | [ai-components.md](design-patterns/ai-components.md) |
| `ai-sender`        | 输入区     | [ai-components.md](design-patterns/ai-components.md) |
| `ai-conversations` | 会话列表   | [ai-components.md](design-patterns/ai-components.md) |
| `ai-welcome`       | 欢迎区     | [ai-components.md](design-patterns/ai-components.md) |
| `ai-prompts`       | 提示词     | [ai-components.md](design-patterns/ai-components.md) |
| `ai-feedback`      | 反馈       | [ai-components.md](design-patterns/ai-components.md) |
| `ai-tool-call`     | 工具调用   | [ai-components.md](design-patterns/ai-components.md) |
| `ai-attachments`   | 附件       | [ai-components.md](design-patterns/ai-components.md) |
| `ai-citations`     | 引用       | [ai-components.md](design-patterns/ai-components.md) |
| `ai-voice-input`   | 语音输入   | [ai-components.md](design-patterns/ai-components.md) |
| `ai-token-usage`   | Token 用量 | [ai-components.md](design-patterns/ai-components.md) |
| `ai-suggestions`   | 建议       | [ai-components.md](design-patterns/ai-components.md) |

### 宿主内嵌设计器页面

| type                     | 名称             | 文档                                                   |
| ------------------------ | ---------------- | ------------------------------------------------------ |
| `designer-page`          | 流程设计器页面   | [designer-pages.md](design-patterns/designer-pages.md) |
| `designer-canvas`        | 流程设计器画布   | [designer-pages.md](design-patterns/designer-pages.md) |
| `designer-palette`       | 流程设计器面板   | [designer-pages.md](design-patterns/designer-pages.md) |
| `designer-node-card`     | 流程设计器节点卡 | [designer-pages.md](design-patterns/designer-pages.md) |
| `designer-edge-row`      | 流程设计器连线行 | [designer-pages.md](design-patterns/designer-pages.md) |
| `designer-field`         | 流程设计器字段   | [designer-pages.md](design-patterns/designer-pages.md) |
| `report-designer-page`   | 报表设计器页面   | [designer-pages.md](design-patterns/designer-pages.md) |
| `report-field-panel`     | 报表字段面板     | [designer-pages.md](design-patterns/designer-pages.md) |
| `report-inspector`       | 报表检查器       | [designer-pages.md](design-patterns/designer-pages.md) |
| `report-inspector-shell` | 报表检查器外壳   | [designer-pages.md](design-patterns/designer-pages.md) |
| `report-toolbar`         | 报表工具栏       | [designer-pages.md](design-patterns/designer-pages.md) |
| `spreadsheet-page`       | 电子表格页面     | [designer-pages.md](design-patterns/designer-pages.md) |
| `word-editor-page`       | 文档编辑器页面   | [designer-pages.md](design-patterns/designer-pages.md) |

---

## 5. 跨组件共性

### 通用属性（所有节点）

| 属性                          | 类型                                            | 说明                                                                    |
| ----------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| `type`                        | `string`（必填）                                | 渲染器类型                                                              |
| `id`                          | `string`                                        | 节点标识：`component:<方法>` 的定位目标、`data-source` 缺省发布路径     |
| `name`                        | `string`                                        | 绑定名：表单项写入的作用域键；`data-source` 的发布路径                  |
| `label` / `title`             | `string` 或表达式                               | 标签 / 标题（`page`、`dialog` 等的 `title` 可放子节点）                 |
| `className`                   | `string`                                        | 作用于组件本身；可引用 `classAliases` 里的别名                          |
| `frameClassName`              | `string`                                        | 作用于字段外框（标签 + 控件）                                           |
| `classAliases`                | `Record<string, string>`                        | 类名别名表（别名 → Tailwind 类串），供后代节点的 `className` 展开       |
| `when` / `visible` / `hidden` | `boolean` 或 `"${…}"`（结果须为布尔）           | 不渲染节点。区别见 [02 §8](02-expression-syntax.md#8-条件属性)          |
| `disabled`                    | `boolean` 或 `"${…}"`                           | 禁用                                                                    |
| `testid`                      | `string`                                        | 输出为 `data-testid`                                                    |
| `frameWrap`                   | `boolean` \| `'label'` \| `'group'` \| `'none'` | 字段外框形态：`label` 用 `<label>` 包裹，`group` 用 fieldset/legend     |
| `validateOn` / `showErrorOn`  | 触发时机，单个或数组                            | 校验触发 / 错误显示时机，见 [06 §4](06-form-validation.md#4-触发与显示) |
| `onMount` / `onUnmount`       | 动作                                            | 挂载 / 卸载时执行                                                       |
| `xui:imports`                 | `[{ from, as, options? }]`                      | 引入库并注册命名空间，见 [11](11-host-integration.md)                   |

### 表单项通用属性（`BoundFieldSchemaBase`）

| 属性                                                                                                    | 说明                                                            |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `readOnly` / `required`                                                                                 | 只读 / 必填，可用 `"${…}"` 表达式                               |
| `mode`                                                                                                  | `'normal'` \| `'horizontal'`                                    |
| `labelAlign` / `labelWidth`                                                                             | 标签对齐（`top` / `left` / `right` / `inherit`）/ 标签宽度      |
| `hint` / `description` / `remark` / `labelRemark`                                                       | 提示文案；`remark` 为 `{ icon, content, placement?, trigger? }` |
| `labelClassName` / `inputClassName` / `descriptionClassName`                                            | 作用于标签 / 控件 / 描述                                        |
| `format`                                                                                                | `'email'` \| `'url'` \| `'integer'` 格式校验                    |
| `equalsField` / `notEqualsField` / `requiredWhen` / `requiredUnless` / `validate` / `hiddenFieldPolicy` | 校验规则，见 [06-form-validation.md](06-form-validation.md)     |

### 值控件通用事件

所有表单值控件都支持：`onChange`、`onBlur`。其他事件（如 `onClick`、`onFocus`）由具体 renderer 显式声明并见其组件页；`onChange` 是表单值唯一提交入口，`onInput` 不是通用值事件（若某 renderer 显式提供，仅作原始输入中间态，不承担最终值）。

## 6. 目录

| 路径                                               | 内容                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------- |
| `NN-*.md`                                          | 概念章节（语言、动作、数据、宿主接入）                                      |
| [design-patterns/](design-patterns/README.md)      | 组件参考页 + 常用配方                                                       |
| [mobile/](mobile/README.md)                        | 移动端组件                                                                  |
| [examples/](examples/README.md)                    | 组合多种技术的端到端页面范例                                                |
| [flux-types/`common.d.ts`](flux-types/common.d.ts) | 基础类型：`BaseSchema`、`BoundFieldSchemaBase`、`ActionSchema`、`ApiSchema` |
| [flux-types/`schema.d.ts`](flux-types/schema.d.ts) | **自动生成**：每个渲染器的 Schema 接口（属性名 → JSON 键，类型 → 值类型）   |
| [flux-types/`index.ts`](flux-types/index.ts)       | `FluxSchema` 联合类型与 `FluxSchemaByType` 映射                             |

`schema.d.ts` 由 `pnpm --dir flux-guide generate-types` 从已构建的注册表（各包的 `dist` 目录）生成，先 `pnpm build`。接口只含各渲染器显式声明的插槽键；开放类渲染器的专有属性不在其中，查组件页或该包的 `schemas.ts`。

Schema 属性词汇规范：[docs/references/widget-vocabulary.md](../docs/references/widget-vocabulary.md)。

---

## 7. 接入与工程约定

- **接入**：宿主用 `@nop-chaos/flux` 一行完成注册与渲染，须提供真实的 `env.fetcher`；另需初始化 i18n 与引入主题样式。完整步骤见 [11-host-integration.md](11-host-integration.md)。
- **源码指针**：每个组件节顶部有一行 `> 源码：…`，指向实现文件与契约声明文件（均为仓库根相对路径）。

### 写 schema 检查清单

写完或修改 schema 后逐项核对：

- [ ] 每个节点都有 `type`，且是 [§4 组件索引](#4-组件索引)里的已注册类型。
- [ ] 只用组件页 Props 表列出的属性；`closed` 渲染器写错属性名会报 `unknown-property`。
- [ ] 字面量值匹配属性类型：`"visible": "true"` 是编译错误；条件属性写 `"${…}"` 且结果须为布尔（[02 §8](02-expression-syntax.md#8-条件属性)）。
- [ ] URL 是请求配置，写在 `ajax` 动作或 `data-source` 的 `args` 里；组件的数据属性（如 `table.source`）接的是表达式求值结果。
- [ ] 动作参数放在 `args` 里，不平铺到动作对象上（[04-action-system.md](04-action-system.md)）。
- [ ] 表单字段都有 `name`；跨字段校验用 [06-form-validation.md](06-form-validation.md) 的属性。
- [ ] 带参插槽用 `$slot.xxx` 读上下文，用到的参数在组件页「插槽」表里声明过。
- [ ] 事件处理里用到的 `event.xxx` 在组件页「事件」表的 payload 里。

### 机器校验（修改 flux-guide 后必跑）

```bash
pnpm build                                            # 校验依赖各包 dist/
pnpm --dir flux-guide validate --guide-only --strict  # 所有 json/jsonc 示例过真实编译器
pnpm --dir flux-guide run audit                       # 索引与注册表一致、注册表属性全覆盖、源码路径可解析、无坏链接
pnpm --dir flux-guide generate-types                  # 渲染器契约变更后重生成类型
```

`audit` 必须带 `run`：`pnpm audit` 是 pnpm 内置的安全审计命令，不会执行本指南的脚本。
