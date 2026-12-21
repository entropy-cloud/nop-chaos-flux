# Flux 控件体系对比与演进计划

> 性质：对比分析 + 演进计划（提案）。不是已接受计划，不代表 flux 最终设计。
> 对比对象：本目录的 97 控件提案（下称“本提案”）与 flux 当前已注册的 169 个 `type`（下称“flux”）。
> flux 侧证据：`flux-guide/README.md` §4 组件索引与 §5 跨组件共性；2026-12-20 源码核对——169 个 `type` 经注册表 `registry.list()` 逐一验证（与本节引用清单集合相等）、契约结论对照 `flux-core`/`flux-runtime`/`flux-react`/`flux-renderers-*` 源码与 `docs/architecture/security-design-requirements.md`，权限模型对照 `~/app/nop-chaos-next`。本提案侧证据：同目录的 `00-catalog.md`、`01-foundations.md`、`02-property-conventions.md`、`03-patterns.md` 与 `controls/`。

## 0. 结论摘要

1. **flux 的设计需要完善吗？需要，但缺口比"缺统一契约"更具体。** 源码核对（2026-12-20）证实 flux 的横切实现层已经统一：表单值层（`FormStore` + 字段注册契约 + 六事件词表）、选项取数管线（source-prop 编译 + `optionsSourceState`）、数据层（`data-source` + `ajax` 动作，组件一律消费作用域数据）、弹层（`dialog`/`drawer` 共享 surface runtime + z-index 座位栈 + 焦点包裹）。真正的缺口是**声明式契约元数据**：值形状（`valueKind`/`emptyValue`/`normalize`）、选项形状映射（`fieldNames`/搜索/分页）、表格视图状态（`GridViewState`）、浮层关闭原因（`closeReason`）、逐控件 a11y 声明与平台支持等级；外加 `Decimal` 与领域安全套件。权限不是缺口而是有意前置（`security-design-requirements.md` R1）。
2. **哪个更好？分维度。** flux 更好的是覆盖广度、移动端滚轮家族、行业深度（SCADA/设计器/AI 组件族）、AMIS 兼容与成熟度，且横切实现层（表单值、选项取数、数据、弹层）已经统一。本提案更好的是概念一致性、属性组织与声明式契约元数据；安全/合规部分修正为领域适配器定位。两者不是同一量级的证据：flux 是已实现系统，本提案是设计文档。
3. **最佳路径是综合，不是二选一。** 保留 flux 的渲染器实现与运行时能力（表达式、`xui:imports`、reaction、设计器页面、SCADA），在其上 Adoption 本提案的契约层与合并策略。
4. **本提案自身也有缺口**：`QRCode`、`ImageCompare`、`JsonView/Html/Markdown` 的显式控件、`BarcodeScanner`、`SCADA`、`CronEditor`、`IconPicker`、wheel picker 原语。多数应作为模式/预置解决，SCADA 与 wheel picker 需要重新评估。

## 1. 对比方法与归一化

flux 的 169 个 `type` 不是同一抽象层级，直接与本提案的 97 个控件比较会失真。先归一化为五类：

| 归一化类别          | 定义                   | flux 例子                                                        | 本提案对应                                    |
| ------------------- | ---------------------- | ---------------------------------------------------------------- | --------------------------------------------- |
| **控件 Control**    | 有独立值模型与交互契约 | `input-text`、`table`、`dialog`                                  | 97 个控件                                     |
| **预置 Preset**     | 某控件的属性预设       | `input-email`、`stat-tile`、`sparkline`                          | `TextInput.type`、`Statistic`、`Chart.preset` |
| **模式 Pattern**    | 多控件组合的完整交互   | `crud`、`query-filter`、`ai-chat`                                | `03-patterns.md` 的 41 个模式                 |
| **能力 Capability** | 横切契约，不是控件     | `data-source`、`reaction`、`keyboard`                            | `DataSource`、`Gesture`、`Focus` 等           |
| **基础设施 Infra**  | 运行时结构或开发工具   | `fragment`、`loop`、`recurse`、`dynamic-renderer`、`scope-debug` | 不在控件清单内                                |

归一化后 flux 大约有 120 个真正的“控件”，其余是预置、模式、能力与页面级设计器。本提案的 97 个控件是“收敛后的控件面”。

## 2. 总量与分类对比

| 维度          | flux                                                                                                                                                                                                                                                                               | 本提案                                                               | 差异                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------- |
| 已注册 `type` | 169                                                                                                                                                                                                                                                                                | 97 控件 + 41 模式                                                    | flux 更宽；本提案更收敛          |
| 主分类        | 按实现包与宿主注册面（basic 18 / layout 9 / form 31 / form-advanced 19 / data 13 / content 22 / mobile 16 / scheduling 4 / ai 14 / 专业单件包 10（code-editor·3d·graph·map·pivot·dashboard·industrial·xlang-debug）/ 设计器页面 13；默认 bundle 注册 134 + 宿主按需注册 35 = 169） | 按交互角色（操作/输入/展示/布局/导航/数据/反馈/表单/触控/智能/媒体） | flux 按实现包；本提案按用户心智  |
| 日期控件      | 7 个 `type`                                                                                                                                                                                                                                                                        | 1 个 `DatePicker`（`mode` × `selectionMode`）                        | 本提案合并                       |
| 文本控件      | `input-text`、`input-email`、`input-password`、`textarea`                                                                                                                                                                                                                          | `TextInput`（`type`/`format`）+ `TextArea` + `SecureInput`           | 本提案合并普通文本，另设安全输入 |
| 上传          | `input-file`、`input-image`                                                                                                                                                                                                                                                        | 1 个 `Upload`（`accept`/`listType`/`capture`）                       | 本提案合并                       |
| 弹层          | `dialog`、`drawer`、`action-sheet`、`command-palette`                                                                                                                                                                                                                              | `Overlay`（`variant`）+ `CommandPalette`                             | 本提案合并前三者                 |
| 选择          | `select`、`picker`、`tree-select`、`input-tree`、`transfer`                                                                                                                                                                                                                        | `Select`（`optionsMode`）+ `Transfer` + `Tree`                       | 部分合并                         |
| 表格          | `table`、`input-table`、`crud`                                                                                                                                                                                                                                                     | `Table`（`editMode`/`treeMode`）+ CRUD 模式                          | 本提案合并                       |
| AI            | 14 个 `ai-*` `type`                                                                                                                                                                                                                                                                | 4 个控件 + 模式                                                      | 本提案收敛                       |
| 专业/设计器   | 20+ `type`                                                                                                                                                                                                                                                                         | `FlowDesigner`、`ReportDesigner`、`Spreadsheet` 等                   | flux 更细                        |

## 3. 逐类控件对比

关系标记：`等价`、`合并`、`保留`、`模式`、`预置`、`本提案缺失`、`flux 缺失`、`不同契约`。

### 3.1 操作与基础结构

| flux `type`                                                                              | 本提案                      | 关系     | 说明                                                             |
| ---------------------------------------------------------------------------------------- | --------------------------- | -------- | ---------------------------------------------------------------- |
| `button`                                                                                 | `Button`                    | 等价     | 本提案增加 `shape`/`menu`/`confirm` 契约。                       |
| `link`                                                                                   | `Link`                      | 等价     | flux 在 content 包；本提案归操作。                               |
| `button-group`、`dropdown-button`                                                        | `Toolbar`、`Button.menu`    | 合并     | 按钮组本质是工具栏布局；下拉按钮是按钮的菜单模式。               |
| `icon`、`badge`、`text`                                                                  | `Icon`、`Badge`、`Text`     | 等价     | 本提案统一 `tone`/`variant`。                                    |
| `page`                                                                                   | `Page`                      | 等价     | flux 的 `page` 还兼做 dialog/drawer 容器；本提案拆给 `Overlay`。 |
| `container`、`flex`、`grid`、`responsive`                                                | `Container`、`Flex`、`Grid` | 合并     | `responsive` 是布局属性，不是控件。                              |
| `fragment`、`loop`、`recurse`、`dynamic-renderer`、`reaction`、`keyboard`、`scope-debug` | 非控件                      | 基础设施 | 属于运行时结构、能力或开发工具。                                 |

### 3.2 表单输入

| flux `type`                                                                                              | 本提案                                                            | 关系 | 说明                                   |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---- | -------------------------------------- |
| `input-text`                                                                                             | `TextInput`                                                       | 等价 | 加 `format` 标识符预置。               |
| `input-email`、`input-password`                                                                          | `TextInput.type`                                                  | 合并 | 密码若涉及敏感策略改用 `SecureInput`。 |
| `textarea`                                                                                               | `TextArea`                                                        | 等价 | —                                      |
| `hidden`                                                                                                 | `Field.hidden`                                                    | 合并 | 隐藏字段不需要独立控件。               |
| `input-number`                                                                                           | `NumberInput`                                                     | 等价 | 本提案强制 `Decimal`。                 |
| `select`                                                                                                 | `Select`                                                          | 等价 | 本提案加 `optionsMode`/异步。          |
| `checkbox`、`switch`、`radio-group`、`checkbox-group`                                                    | 同名控件                                                          | 等价 | 分段/按钮/标签是 `variant`。           |
| `button-group-select`                                                                                    | `RadioGroup.variant='button'` 或 `CheckboxGroup.variant='button'` | 合并 | 视单选/多选。                          |
| `input-date`、`input-datetime`、`input-time`、`date-range`、`input-month`、`input-quarter`、`input-year` | `DatePicker`（`mode` × `selectionMode`）                          | 合并 | 保留旧 `type` 作为 AMIS 兼容预置。     |
| `slider`、`rating`、`input-color`                                                                        | `Slider`、`Rating`、`ColorPicker`                                 | 等价 | —                                      |
| `user-select`、`department-select`                                                                       | `EntityPicker` 模式                                               | 模式 | 本提案不设行业控件。                   |
| `input-city`                                                                                             | `AddressField` 模式（`Select` cascade）                           | 模式 | —                                      |
| `input-signature`                                                                                        | `SignaturePad`                                                    | 等价 | —                                      |
| `verification-code`                                                                                      | `OTPInput`                                                        | 等价 | 支付密码用 `SecureInput`。             |
| `cron-editor`                                                                                            | `CodeEditor(language='cron')` + 校验器                            | 预置 | 不需要新控件。                         |
| `markdown-editor`                                                                                        | `CodeEditor` + `Text(format='markdown')` + `Splitter`             | 模式 | 编辑模型是代码/文本，不是富文本。      |

### 3.3 高级字段与复合

| flux `type`                   | 本提案                                | 关系 | 说明                                  |
| ----------------------------- | ------------------------------------- | ---- | ------------------------------------- |
| `form`、`fieldset`            | `Form`、`Fieldset`                    | 等价 | 本提案补错误汇总与服务端错误映射。    |
| `object-field`                | `SubForm`                             | 等价 | —                                     |
| `array-field`、`array-editor` | `ArrayField`                          | 合并 | `array-editor` 是同一契约的呈现变体。 |
| `combo`                       | `ArrayField` 预置                     | 预置 | 组合明细由条目渲染决定。              |
| `input-table`                 | `Table.editMode='form'`               | 合并 | 本提案不让可编辑表另立门户。          |
| `variant-field`               | `Field` 的 union 模式                 | 合并 | 变体是字段的判别属性。                |
| `detail-field`、`detail-view` | `Descriptions`                        | 合并 | 只读详情不是输入。                    |
| `input-tree`、`tree-select`   | `Select.optionsMode='tree'` 或 `Tree` | 合并 | 表单值用 Select，纯导航用 Tree。      |
| `tag-list`                    | `TagInput`                            | 合并 | 值都是标签集合。                      |
| `key-value`                   | `ArrayField` 预置                     | 预置 | 键值对是数组的特例。                  |
| `condition-builder`           | `ConditionBuilder`                    | 等价 | 本提案规定 AST 值模型。               |
| `icon-picker`                 | `Select` 预置                         | 预置 | 图标选项源。                          |
| `transfer`                    | `Transfer`                            | 等价 | —                                     |
| `picker`                      | `Select` 的移动端呈现                 | 合并 | 呈现形态不是新控件。                  |
| `editor`                      | `RichTextEditor`                      | 等价 | —                                     |
| `input-file`、`input-image`   | `Upload`                              | 合并 | `accept`/`listType`/`capture` 区分。  |

### 3.4 数据与展示

| flux `type`                                                                      | 本提案                                                                 | 关系       | 说明                                                            |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------- | --------------------------------------------------------------- |
| `table`                                                                          | `Table`                                                                | 等价       | 本提案把 `tree`/`edit`/`virtual`/聚合收进同一网格。             |
| `crud`                                                                           | CRUD 模式                                                              | 模式       | `SearchForm + Table + Overlay + Form`。                         |
| `query-filter`                                                                   | `SearchForm` 模式                                                      | 模式       | —                                                               |
| `batch-bar`                                                                      | `Toolbar` 模式                                                         | 模式       | 批量操作条。                                                    |
| `list`、`cards`                                                                  | `List`、`Card`                                                         | 等价/预置  | 卡片列表是列表的条目渲染。                                      |
| `pagination`                                                                     | `Pagination`                                                           | 等价       | 本提案加 `loadMore`/`cursor` 模式。                             |
| `tree`                                                                           | `Tree`                                                                 | 等价       | —                                                               |
| `chart`、`echarts`、`sparkline`                                                  | `Chart`（声明式 spec + preset）                                        | 合并/预置  | `echarts` 作为底层适配器，不暴露为第二套图表 API。              |
| `statistics`、`stat-tile`                                                        | `Statistic`                                                            | 合并/预置  | 统计卡片是预置。                                                |
| `data-source`                                                                    | `DataSource` 能力                                                      | 能力       | 不是控件。                                                      |
| `card`、`alert`、`status`、`result`、`empty`、`spinner`、`progress`、`separator` | `Card`、`Alert`、`Badge`、`Result`、`StateView`、`Progress`、`Divider` | 合并       | `empty`/`spinner` 统一为 `StateView`。                          |
| `mapping`                                                                        | `Text` 格式化预置                                                      | 预置       | 值映射不是独立交互。                                            |
| `image`、`audio`、`video`、`carousel`                                            | `Image`、`MediaPlayer`、`Carousel`                                     | 合并       | 音视频共用媒体契约。                                            |
| `image-compare`                                                                  | 本提案缺失                                                             | 本提案缺失 | 建议作为 `Image` 的 `compare` 模式，而不是新控件。              |
| `html`、`json-view`、`markdown`                                                  | `Text.format` 或 `CodeEditor(readOnly)`                                | 合并       | 安全渲染/只读查看。                                             |
| `amount-in-words`                                                                | 格式化函数/模式                                                        | 预置       | 不是交互控件。                                                  |
| `qrcode`                                                                         | 本提案缺失                                                             | 本提案缺失 | 建议作为 `Image` 的生成模式或独立展示控件；flux 有独立 `type`。 |
| `diff-view`                                                                      | `DiffViewer`                                                           | 等价       | —                                                               |

### 3.5 布局与导航

| flux `type`         | 本提案                          | 关系 | 说明                             |
| ------------------- | ------------------------------- | ---- | -------------------------------- |
| `collapse`          | `Collapsible`                   | 等价 | 手风琴是同组模式。               |
| `tabs`              | `Tabs`                          | 等价 | —                                |
| `resizable`         | `Splitter`                      | 等价 | —                                |
| `wizard`            | `Wizard`                        | 等价 | 本提案强调共享一个 FormStore。   |
| `steps`、`timeline` | `Steps`、`Timeline`             | 等价 | 不同职责，不合并。               |
| `dialog`、`drawer`  | `Overlay`（`variant`）          | 合并 | 焦点陷阱、滚动锁、关闭协议统一。 |
| `command-palette`   | `CommandPalette`                | 保留 | 搜索驱动的命令入口，独立契约。   |
| `action-sheet`      | `Overlay.variant='actionSheet'` | 合并 | 移动端呈现形态。                 |
| `pagination`        | `Pagination`                    | 等价 | —                                |

### 3.6 移动端

| flux `type`                                                                               | 本提案                                          | 关系 | 说明                                                                                           |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------- |
| `pull-refresh`、`infinite-scroll`、`swipe-cell`                                           | 同名 `TCH` 控件                                 | 等价 | flux 的移动端实现更成熟。                                                                      |
| `action-sheet`                                                                            | `Overlay.actionSheet`                           | 合并 | —                                                                                              |
| `number-keyboard`                                                                         | `Keypad`                                        | 等价 | 本提案明确它不是系统键盘替代。                                                                 |
| `picker-view`、`wheel-picker`、`wheel-date-picker`、`wheel-time-picker`、`wheel-cascader` | `Select`/`DatePicker` 的 `presentation='wheel'` | 合并 | **flux 更好**：显式滚轮原语对移动端 DX 更清晰；本提案应重新评估是否补一个 `WheelPicker` 原语。 |
| `index-bar`                                                                               | `IndexList` 模式                                | 模式 | `List + Sticky + ScrollArea`。                                                                 |
| `image-viewer`                                                                            | `ImageViewer`                                   | 等价 | —                                                                                              |
| `countdown`                                                                               | `Statistic.countdown`                           | 合并 | —                                                                                              |
| `notice-bar`                                                                              | `Alert` 移动端变体                              | 合并 | 滚动公告是呈现方式。                                                                           |
| `floating-panel`、`floating-bubble`                                                       | `Sticky`/`Portal` 组合                          | 模式 | 不是独立控件。                                                                                 |

### 3.7 专业、行业与 AI

| flux `type`                                                                                                                   | 本提案                                                              | 关系       | 说明                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| `code-editor`、`xlang-debug-editor`                                                                                           | `CodeEditor`                                                        | 合并/预置  | 调试器是语言模式 + 诊断面板。                                                                          |
| `gantt`、`kanban`、`calendar`                                                                                                 | `Gantt`、`Kanban`、`CalendarView`                                   | 等价       | flux 的移动端支持需对比。                                                                              |
| `barcode-input`                                                                                                               | `MediaCapture.modality='barcode'` 或 `TextInput` 扫码枪模式         | 合并       | 本提案应显式补这个模式。                                                                               |
| `three-canvas`                                                                                                                | `ThreeCanvas`                                                       | 等价       | —                                                                                                      |
| `scada-canvas`、`scada-editor-canvas`                                                                                         | 本提案缺失                                                          | 本提案缺失 | 工业 HMI 超出四类目标系统，但电信 NOC 可能用到；建议保留 flux 的独立渲染器，不强行并入 `ThreeCanvas`。 |
| `dashboard`、`dashboard-editor`                                                                                               | `Dashboard` 模式                                                    | 模式       | 设计器页是 `ReportDesigner`/`FlowDesigner` 级别的工具。                                                |
| `graph`                                                                                                                       | `TopologyGraph`                                                     | 等价       | —                                                                                                      |
| `map`                                                                                                                         | `Map`                                                               | 等价       | —                                                                                                      |
| `pivot-table`                                                                                                                 | `PivotTable`                                                        | 等价       | —                                                                                                      |
| `ai-chat`、`ai-message-list`、`ai-welcome`、`ai-prompts`、`ai-conversations`、`ai-suggestions`                                | AI 模式                                                             | 模式       | 组合 `ChatMessage + PromptInput + StreamingText + List`。                                              |
| `ai-bubble`、`ai-sender`、`ai-tool-call`、`ai-feedback`、`ai-attachments`、`ai-citations`、`ai-voice-input`、`ai-token-usage` | `ChatMessage`、`PromptInput`、`ToolCallCard`、`Upload`、`Statistic` | 合并/预置  | 本提案的四个 AI 控件是原语；flux 的十四个是产品化组合。                                                |
| `designer-page`、`designer-canvas`、`designer-palette`、`designer-node-card`、`designer-edge-row`、`designer-field`           | `FlowDesigner`                                                      | 等价       | 设计器的子面板是内部结构。                                                                             |
| `report-designer-page`、`report-field-panel`、`report-inspector`、`report-inspector-shell`、`report-toolbar`                  | `ReportDesigner`                                                    | 等价       | —                                                                                                      |
| `spreadsheet-page`                                                                                                            | `Spreadsheet`                                                       | 等价       | —                                                                                                      |
| `word-editor-page`                                                                                                            | `RichTextEditor`                                                    | 等价       | 页面壳是应用层。                                                                                       |

## 4. 属性组织对比

### 4.1 公共属性

| 概念         | flux                                          | 本提案                                    | 裁定                                                                                                      |
| ------------ | --------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 节点标识     | `type`、`id`、`name`                          | `id`、`name`（`type` 由注册表决定）       | 等价；本提案不需要在 props 里重复 `type`。                                                                |
| 标签/标题    | `label` / `title` 混用                        | `Field.label`、`Page.title`、`Card.title` | 本提案更清晰；flux 的 `label`/`title` 双轨应收敛。                                                        |
| 条件渲染     | `when` / `visible` / `hidden` 三件套          | `hidden` + `visibleOn`                    | **本提案更好**：两个概念足够；三件套容易互相矛盾。flux 保留 `when` 作为表达式别名，但内部归一到同一判定。 |
| 条件禁用     | `disabled`（可表达式）                        | `disabled` + `disabledOn`                 | 等价；本提案把静态与表达式分开。                                                                          |
| 测试标识     | `testid`                                      | `testId`                                  | 命名冲突；统一为 `testId`，`testid` 作为兼容别名。                                                        |
| 类名         | `className`、`frameClassName`、`classAliases` | `className` + `slots` + `variant`         | flux 的 `classAliases` 对 AMIS 迁移有用，建议保留；`frameClassName` 建议用 `Field` 布局属性替代。         |
| 字段外框     | `frameWrap: label/group/none`                 | `Field` 决定标签与 group 语义             | 本提案更结构化；flux 的 `frameWrap` 可作为过渡属性。                                                      |
| 生命周期     | `onMount` / `onUnmount`                       | reaction / effect 能力                    | flux 的声明式生命周期更直接；本提案不把它算作控件属性。                                                   |
| 扩展命名空间 | `xui:imports`                                 | 无对应                                    | **flux 更好**：运行时导入是 flux 的强项；本提案不涉及运行时。                                             |

### 4.2 表单字段

| 概念          | flux（`BoundFieldSchemaBase`）                                                    | 本提案（`FieldProps`）                      | 裁定                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 只读/必填     | `readOnly` / `required`（可表达式）                                               | `readOnly` / `required` + `requiredMessage` | 等价；本提案补错误文案。                                                                                                |
| 布局          | `mode: normal/horizontal`                                                         | `labelPosition` / `layout`                  | **本提案更好**：`mode` 太泛，且与值模型的 `mode` 冲突。                                                                 |
| 标签对齐/宽度 | `labelAlign` / `labelWidth`                                                       | `labelPosition` / `labelWidth`              | 等价。                                                                                                                  |
| 提示          | `hint` / `description` / `remark` / `labelRemark`                                 | `description` / `hint` / `tooltip`          | **本提案更好**：`remark` 对象与 `labelRemark` 重复；统一为文本 + tooltip。                                              |
| 类名          | `labelClassName` / `inputClassName` / `descriptionClassName`                      | `slots` + `className`                       | 本提案更系统；flux 的细粒度类名可作为逃生舱保留。                                                                       |
| 格式校验      | `format: email/url/integer`                                                       | `rules` + `TextInput.format`                | **冲突**：flux 的 `format` 是校验，本提案的 `format` 是展示/标识符。建议 flux 把校验迁到 `rules`，`format` 只保留展示。 |
| 跨字段校验    | `equalsField` / `notEqualsField` / `requiredWhen` / `requiredUnless` / `validate` | `deps` + `Rule.validator`                   | flux 的声明式规则对低代码更友好；建议作为本提案 `Rule` 的标准预置保留。                                                 |
| 隐藏字段策略  | `hiddenFieldPolicy`                                                               | `Form.preserve` / `Field.preserve`          | 等价。                                                                                                                  |
| 校验时机      | `validateOn` / `showErrorOn`                                                      | `validateOn` + `status`                     | 本提案更少属性；`showErrorOn` 可作为兼容别名。                                                                          |

### 4.3 事件

| flux                                                                                                 | 本提案                                                                | 裁定                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `onChange`、`onBlur`、`onFocus`、`onInput`、`onKeyDown`、`onKeyUp`（`COMMON_EVENT_FIELDS` 统一词表） | `onChange`、`onBlur`、`onFocus`、`onInput`（仅原始输入）、`onKeyDown` | **本提案更严格**：`onInput` 不得承担最终值；`onChange` 是唯一值入口。词表两边一致；建议 flux 在组件页明确 `onInput` 与 `onChange` 的值语义分工。 |

### 4.4 值、选项、数据、浮层协议

| 协议    | flux（源码核对）                                                                                                                                                                                                                                                   | 本提案                                                                 | 裁定                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 值      | 表单值层统一：`FormStore` 持有值、`RuntimeFieldRegistration`（getValue/syncValue/validate）注册、六事件词表 `COMMON_EVENT_FIELDS`；但值形状只有校验级分类（scalar/array/object）                                                                                   | `ValueContract` + `valueKind` + `emptyValue` + `normalize`/`serialize` | **互补**：flux 统一了存储与事件；本提案补值形状的声明式契约（valueKind/emptyValue/normalize）。               |
| Decimal | 无 decimal 库；`input-number` 手写 `applyPrecision`，表格合计普通 JS 求和                                                                                                                                                                                          | `Decimal`                                                              | **本提案更好**；银行/ERP/电信必须。                                                                           |
| 选项    | source-prop 管线统一：编译收集 `sourcePropKeys` → `node-source-prop-controller` → `options` + `optionsSourceState`（含 DFS 兜底），字典走 `useDictOptions`；但选项形状固定 `{label,value,disabled}`，`labelField/valueField` 只在 tree/picker，无统一搜索/分页契约 | `OptionsSource` + `Option` + `fieldNames`                              | **互补**：取数管线已统一；本提案补选项形状映射（fieldNames）与搜索/分页契约。                                 |
| 数据    | 取数层统一：异步数据一律经 `data-source`（轮询/重试/去重/缓存/状态发布）或 `ajax` 动作，`table.source`/`crud.source` 消费作用域数据（"组件没有 api 字段"）；缺类型化表格查询/视图状态                                                                              | `DataSource` + `LiveDataSource` + `GridViewState`                      | **互补**：`data-source` 是统一数据层，不是"第二套协议"；本提案补的是网格查询与视图状态契约（GridViewState）。 |
| 浮层    | `dialog`/`drawer` 共享 `useSurfaceRenderer` + surface-runtime 关闭协议 + ui 层 `@base-ui` 弹层（`useGlobalZIndex` 座位栈、`useSurfaceFocusWrap`）；`action-sheet` 复用 z-index 栈但自实现滚动锁；无统一 closeReason                                                | `Popup` 基类 + `Overlay` 模态特化                                      | **部分成立**：共享面已存在；本提案补统一 closeReason 协议与单一滚动锁实现。                                   |
| 空值    | 各控件自行处理；表单注册契约无 `emptyValue` 规范                                                                                                                                                                                                                   | `emptyValue` 规范                                                      | 本提案更好。                                                                                                  |

### 4.5 权限、安全与脱敏

> 修正（2026-12-20 源码核对）：原稿判"flux 缺权限层"，不成立。flux 是**有意不做**：`docs/architecture/security-design-requirements.md` R1 规定渲染器不得引入运行时权限语义、输入 schema 必须由上游平台预剪枝，并把"以 UI 隐藏充当安全（render-and-hide）"列为禁止模式；`docs/low-code-dsl-runtime-requirements.md` 同样要求权限裁剪在 schema 进入运行时之前完成。宿主侧参照 nop-chaos-next：判定模型是角色交集（`evaluatePermission`——空 `requiredRoles` 即允许、平台管理员旁路、`some` 交集），客户端只做菜单过滤 + 路由守卫两层"UX 镜像"（enforcement 权威在服务端），扩展注入点是 `pageTransformers`（渲染前 JSON 变换）。

| 概念          | flux / nop-chaos-next 现状                                               | 本提案（修正后）                                                                                                         | 裁定                                           |
| ------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| 字段级权限    | 平台层预剪枝（R1）；next 为角色交集 + 菜单/路由两层 + `pageTransformers` | 撤销运行时 `permission` 属性层；改为宿主编译前剪枝 + 注入展示态（`visible`/`disabled`/掩码），渲染器 schema 不含权限字段 | **flux/next 定位正确**；本提案改为前置剪枝契约 |
| 敏感值        | 无掩码控件；明文是否下发由服务端决定                                     | `SensitiveValue` + `RedactionPolicy` 保留为展示策略；掩码是 UX 不是安全边界，未授权明文不由服务端下发                    | 本提案补领域适配器，服从 R1/R5                 |
| 安全输入      | `input-password`（含 `revealPassword`），无防截屏/随机键盘               | `SecureInput` 定位领域适配器（银行/柜面）                                                                                | 本提案补领域适配器                             |
| 文档查看      | 无；`flux-print-core` 已有打印/PDF 导出与装饰性水印                      | `DocumentViewer` 领域适配器；打印/下载权限由宿主与平台执行                                                               | 本提案补领域适配器                             |
| 媒体采集/证据 | `input-file`/`input-image`；无采集证据链                                 | `MediaCapture` 领域适配器                                                                                                | 本提案补领域适配器                             |
| 导出/打印审计 | 打印/PDF 导出已有，无审计                                                | `AuditRecord`；权威是服务端不可变日志                                                                                    | 本提案补领域适配器                             |

### 4.6 可访问性与平台

| 概念             | flux                                                                                                     | 本提案                                          | 裁定                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| 逐控件 a11y 契约 | 有实现与专项测试（ui focus-contract 系列，form/content/layout/mobile/data 的 a11y 测试），无统一契约字段 | 每个控件文档声明 role/键盘/焦点/播报/等价视图   | **本提案更系统**；flux 的实现更可信。                                                 |
| 焦点管理         | dialog/drawer 已共享 `useSurfaceFocusWrap` 与 `useGlobalZIndex` 座位栈；移动端滚动锁自实现               | `Focus` 能力 + `Popup.initialFocus/returnFocus` | 互补：共享实现已存在，本提案提升为显式契约。                                          |
| 触控目标         | 无统一数值                                                                                               | 44×44 / 48×48dp / 44×44pt                       | 本提案更好。                                                                          |
| 手势仲裁         | 各控件自建（滚动锁已出现 `use-lock-scroll` 重复谱系）                                                    | `GestureRegistration` 仲裁树                    | 本提案更好。                                                                          |
| 平台支持等级     | 无统一声明                                                                                               | `support: full/adapted/readonly/unsupported`    | 本提案更好。                                                                          |
| 移动端滚轮       | 显式 `wheel-*` 家族                                                                                      | `Select`/`DatePicker` 呈现模式                  | **flux 更好**（DX 与实现成熟度）；本提案应补 `WheelPicker` 原语或保留 flux 的组件名。 |

## 5. 裁定：哪个更好

不做总分，因为两者证据等级不同（已实现系统 vs 设计提案）。按维度：

| 维度                  | 更好的一方                    | 理由                                                                                                                                                                              |
| --------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 控件覆盖广度          | **flux**                      | 169 个已注册 `type`，包含设计器页面、SCADA、AI 组件族、移动滚轮族。                                                                                                               |
| 移动端体验            | **flux**                      | `wheel-*`、`index-bar`、`floating-*`、`notice-bar` 等已产品化。                                                                                                                   |
| 行业深度              | **flux**                      | SCADA、dashboard、report designer、spreadsheet、word editor 都是实际页面级能力。                                                                                                  |
| 概念一致性            | **本提案**                    | 一控件一契约，变体/模式/预置分层。                                                                                                                                                |
| 属性组织              | **互补**                      | flux 已有统一共性层（BaseSchema meta 键、`BoundFieldSchemaBase`、通用事件词表）与逐渲染器插槽声明；本提案用分层继承表达同一意图，并补词汇治理（`testId`、`mode`/`format` 消歧）。 |
| 值/选项/数据/浮层契约 | **互补**                      | flux 的实现管线已统一（表单值层、source-prop、data-source、surface runtime）；本提案在其上补声明式契约（valueKind、fieldNames、GridViewState、closeReason）。                     |
| 安全/合规/脱敏        | **本提案（领域适配器）**      | flux 有意不做运行时权限（R1），next 把 enforcement 放服务端；领域安全控件（SensitiveValue/SecureInput/DocumentViewer/MediaCapture）作为宿主适配器补齐，掩码只是展示策略。         |
| 可访问性              | **本提案更系统，flux 更可信** | 本提案有契约但无实现证据；flux 有测试但契约分散。                                                                                                                                 |
| AMIS 兼容与可发现性   | **flux**                      | 细粒度 `type` 更贴近 AMIS schema 与用户搜索习惯。                                                                                                                                 |
| 成熟度/证据           | **flux**                      | 已实现、已测试；本提案是文档。                                                                                                                                                    |

一句话：**今天能用的是 flux；长期能扩展的是本提案的体系。最好的结果是把本提案的“契约层”装进 flux 的“实现层”。**

## 6. flux 需要完善什么

按“问题 → 证据 → 建议”，只列结构性问题，不列新增控件：

1. **值形状契约缺失（值层并不缺失）**：表单值层已统一（FormStore + 字段注册契约 + 六事件），但值形状只有校验级分类（scalar/array/object），`input-date` 与 `date-range` 等形状只写在组件页。→ 在现有值层上补 `ValueContract` 声明式元数据 + `Decimal`，先覆盖日期、数字、上传、选择。
2. **选项形状契约缺失（取数管线并不缺失）**：source-prop 管线已统一，但选项形状固定 `{label,value,disabled}`，`labelField/valueField` 只在 tree/picker，无搜索/分页契约。→ 形式化为 `OptionsSource`，保留旧属性作为适配层。
3. **表格视图状态缺失（数据层并不分裂）**：取数统一于 `data-source` + 作用域消费（`table`/`crud` 均消费 `source`）；缺类型化分页/排序/过滤/列状态。→ 定义 `GridViewState`，`crud` 变成模式。
4. **浮层协议缺口（并非各自实现）**：`dialog`/`drawer` 已共享 surface runtime、z-index 座位栈与焦点包裹；缺统一关闭原因（closeReason）与单一滚动锁（`action-sheet` 自实现）。→ `Popup` 基类收口 + `Overlay` 模态特化。
5. **控件粒度失控**：7 个日期类型、3 个文本类型、2 个上传类型、14 个 AI 类型。→ 合并为模式/预置，保留旧 `type` 作为别名一个发布周期。
6. **属性词汇不统一**：`when/visible/hidden`、`mode`、`format`、`labelRemark`、`testid`、`onInput`。→ 发布受控词汇表与迁移映射。
7. **安全与合规缺位是有意架构**：R1 禁止运行时权限语义与 render-and-hide；领域能力（脱敏、安全输入、文档查看、采集证据）应由宿主适配器承载。→ 以宿主注入适配器补 `SensitiveValue`、`SecureInput`、`DocumentViewer`、`MediaCapture`，enforcement 留在服务端。
8. **权限是有意前置，不是缺失**：R1 要求裁剪发生在 schema 进入运行时之前；nop-chaos-next 的角色交集 + `pageTransformers` 是参考实现。→ 定义渲染前剪枝契约与展示态注入通道，渲染器不新增权限字段。
9. **a11y 契约不显式**：测试有，但没有逐控件声明。→ 控件元数据加 `a11yPattern`，文档模板加一节。
10. **平台策略不显式**：同一控件在移动端的支持等级不清。→ `support` 等级 + `adapt` 键。

## 7. 演进计划

### P0：契约层（不改变现有 `type` 行为）

- [ ] 在 `flux-guide`/`docs/references` 发布属性词汇表：`type`（值模型）、`mode`（交互）、`variant`（视觉）、`status`（语义）、`size`、`shape`；`onChange` 唯一值入口；`testId` 统一。
- [ ] 引入 `Decimal` 值类型，先用于 `input-number`、表格合计、图表轴、导出。
- [ ] 定义 `ValueContract`、`emptyValue`、`normalize`/`serialize`（挂现有表单值层的声明式元数据），先覆盖日期、数字、上传、多选。
- [ ] 形式化现有 source-prop 管线为 `OptionsSource`（补 fieldNames 映射、搜索、分页），先覆盖 `select`、`tree-select`、`transfer`。
- [ ] 定义 `GridViewState`（分页/排序/过滤/列状态），复用 `data-source` 取数层与 `table`/`crud` 的 `source` 语义；实时子协议用 `LiveDataSource`。
- [ ] 抽取 `Popup` 基类，统一关闭原因（closeReason）协议与滚动锁实现，复用 surface runtime 与 z-index 座位栈。
- [ ] 定义渲染前权限剪枝契约（平台层剪枝器 / 扩展 `pageTransformers`，角色交集判定对齐 nop-chaos-next），渲染器 schema 不新增权限字段（R1）；`RedactionPolicy`/`AuditRecord` 作为宿主注入适配器，先接入表格、详情、导出。

验收：每个契约有一份 owner 文档、一张属性表、一个跨 `type` 的回归用例；旧属性保留别名。

### P1：合并与别名（保留 AMIS 兼容）

- [ ] 日期族：`input-date`、`input-datetime`、`input-time`、`date-range`、`input-month`、`input-quarter`、`input-year` → `DatePicker` 的 `mode` × `selectionMode`，旧 `type` 作为预置别名。
- [ ] 文本族：`input-email`、`input-password` → `TextInput.type`；敏感场景迁 `SecureInput`。
- [ ] 上传族：`input-file`、`input-image` → `Upload`。
- [ ] 浮层族：`dialog`、`drawer`、`action-sheet` → `Overlay` 变体，旧 `type` 保留。
- [ ] 选择族：`picker`、`input-tree`、`tree-select` → `Select.optionsMode`；`transfer` 保留。
- [ ] 状态族：`empty`、`spinner` → `StateView`。
- [ ] 展示族：`stat-tile`、`sparkline` → 预置；`audio`/`video` → `MediaPlayer`。
- [ ] 表格族：`input-table` → `Table.editMode`；`crud` → 模式。

验收：旧 `type` 仍可渲染，schema 检查提示“deprecated，使用 X”；迁移 codemod 覆盖文档示例。

### P2：能力补齐

- [ ] `DocumentViewer`：PDF/OFD、分页、检索、批注、水印、脱敏、打印/下载权限。
- [ ] `MediaCapture`：拍照/录像/录音/活体/条码，权限、分段、水印、时间戳、证据留存。
- [ ] `SensitiveValue`：分级脱敏、受控揭示、审计。
- [ ] `SecureInput`：PIN/支付密码/密钥，防日志、防截屏、随机键盘。
- [ ] `Table` 企业契约：服务端游标、列虚拟化/冻结、分组、聚合下推、跨页选择、编辑草稿、导出。
- [ ] `Chart` 声明式 spec：`encoding`/`mark`/`transform`/`scale`/`axes`/`legend` + 数据表回退。
- [ ] `LiveDataSource`：快照+增量、序号/版本、去重、断线重连、背压、暂停、过期。
- [ ] `WheelPicker` 原语：移动端滚轮列，供 `Select`/`DatePicker` 复用（吸收 flux 的 `wheel-*` 优势）。

验收：每个能力有移动端支持等级、a11y 等价路径、性能上限与降级策略。

### P3：治理与兼容

- [ ] 控件元数据注册表：`id`、`name`、`kind`、`valueKind`、`platforms`、`support`、`a11yPattern`、`inherits`。
- [ ] 每个控件一份文档，统一模板（见本提案 `01-foundations.md` §16）。
- [ ] 废弃策略：一个主名字，一个发布周期的别名，codemod，然后删除。
- [ ] AMIS 兼容矩阵：哪些 `type`/属性是兼容层，哪些是 flux 扩展。
- [ ] 每个合并决策记录“为什么合并/为什么不合并”，防止反复。

验收：新增控件必须先过“组合优先判据”六问；注册表可机器校验。

## 8. 开放问题

1. `WheelPicker` 是否应成为独立原语？flux 的 `wheel-*` 家族说明移动端需要显式组件；本提案的呈现模式论是否过于抽象？
2. `SCADA` 是否属于目标系统？若电信 NOC 需要，应保留 flux 的独立渲染器，不并入 `ThreeCanvas`。
3. `AI` 是四个原语还是十四个产品化组件？flux 的 `ai-welcome`、`ai-prompts`、`ai-suggestions`、`ai-token-usage` 可能更适合作为模式注册。
4. `Table` 是否应该吸收 `PivotTable`？两者聚合引擎不同，倾向不吸收。
5. `Chart` 的 `echarts` 透传是否保留为逃生舱？倾向保留为 adapter，不暴露第二套 API。
6. `DatePicker` 合并后，AMIS 的 7 个日期类型是否全部保留为别名？倾向是，一个发布周期后评估。
7. `QRCode`、`ImageCompare` 应作为 `Image` 的模式，还是独立展示控件？倾向模式，但 flux 已有独立 `type`，迁移成本需评估。
