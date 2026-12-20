# Flux 控件体系 · 总表

> 性质：控件体系的试验参考（提案，非最终设计）。接受后原地维护，不记录版本历史。
> 范围：Web、Mobile、Hybrid。
> 目标：覆盖管理后台、ERP、银行、电信等企业系统的常用交互；新需求优先由组合与模式解决，而不是新增控件。

## 0. 术语与三条硬约束

| 术语            | 定义                                                                                   |
| --------------- | -------------------------------------------------------------------------------------- |
| Control 控件    | 有独立值模型与交互契约的最小可渲染单元。                                               |
| Preset 预置     | 某个控件的属性预设，不是新控件（例：金额输入 = `NumberInput.format = money`）。        |
| Pattern 模式    | 多个控件按固定配方组合出的完整交互（例：对账面板 = `Splitter + Table + DiffViewer`）。 |
| Adapter 适配器  | 把外部能力接入控件协议的薄层（例：远程实体检索、设备摄像头、权限判定）。               |
| Capability 能力 | 横切契约，不是控件（例：手势仲裁、焦点管理、实时数据、脱敏）。                         |

三条硬约束：

1. **一控件一主契约**：只有值模型或交互契约不同才拆成新控件；纯视觉差异一律是属性。
2. **属性分层继承**：所有控件共享同一套基础属性层，专有属性只写增量。
3. **领域靠组合**：行业能力由“控件 + 预置 + 模式 + 适配器”表达，不设行业控件目录。

## 1. 设计公理

| 编号 | 公理                                     | 可检验的结论                                                                                                                                     |
| ---- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1   | 一个控件 = 一个主值模型 + 一个交互契约。 | 值模型可以是联合，但必须由 `valueKind` 判别，且在 schema 层静态可知；不允许“同名控件在不同 mode 下返回毫不相干的结构”。                          |
| A2   | 视觉变体是属性，不是控件。               | `variant` / `tone` / `size` / `shape` 覆盖外观差异。                                                                                             |
| A3   | 平台差异是能力与支持等级，不是复制。     | 同一控件用 `platforms`、`support`、`adapt` 表达 Web/Mobile 差异；只有触控手势本身不可替代时才单独成控件。                                        |
| A4   | 所有表单控件遵循同一值协议。             | `value`、`defaultValue`、`onChange(value, context)`、`normalize`、`emptyValue`、`serialize` 一致。                                               |
| A5   | 所有选项型控件共享同一选项源。           | `OptionsSource` 统一静态、异步、树形、分页、字段映射与加载状态。                                                                                 |
| A6   | 所有数据型控件共享同一数据源。           | `DataSource` 统一分页、排序、过滤、选择、刷新、错误、实时增量。                                                                                  |
| A7   | 所有浮层共享同一浮层协议。               | `Popup` 统一锚点、呈现形态、关闭原因、焦点捕获与归还。                                                                                           |
| A8   | 属性按层继承，不重复定义。               | 控件文档只写“继承 X”加专有属性表。                                                                                                               |
| A9   | 命名是语法，不是风格。                   | `type` 是值模型判别，`mode` 是交互模式，`variant` 是视觉，`status` 是语义状态；`onXxx`、`defaultXxx`、`xxxMode`、`slots.xxx`、`renderXxx` 固定。 |
| A10  | 可访问性与键盘交互属于契约。             | 每个控件文档必须声明 role、键盘、焦点、读屏与降级视图。                                                                                          |
| A11  | 组合优先于新增。                         | 判据顺序：属性 → 模式 → 预置 → 模式组合 → 适配器 → 新控件。                                                                                      |
| A12  | 移动端是一等公民。                       | 触控目标、手势、软键盘、安全区、横竖屏是契约的一部分；重型控件必须声明移动端支持等级。                                                           |
| A13  | 数值精确性是值模型问题。                 | 金额、利率、数量、税额、用量一律用 `Decimal`（scale + rounding），UI 不偷偷转 `double`。                                                         |
| A14  | 安全、权限与审计是横切契约。             | 脱敏、受控揭示、安全输入、字段级权限、变更原因、审计事件由共享能力承载，不散落到各控件。                                                         |

## 2. 分类与元数据

每个控件只有**一个主分类**（按用户心智模型），其余信息用元数据标签表达，避免“同一控件属于多个目录”。

```ts
interface ControlMeta {
  kind:
    | 'primitive'
    | 'input'
    | 'display'
    | 'layout'
    | 'data'
    | 'feedback'
    | 'composite'
    | 'adapter'
    | 'service';
  valueKind:
    | 'none'
    | 'scalar'
    | 'array'
    | 'range'
    | 'record'
    | 'dataset'
    | 'tree'
    | 'entity'
    | 'file'
    | 'stream';
  platforms: ('web' | 'mobile')[];
  support: { web: SupportLevel; mobile: SupportLevel };
  domainTags?: ('admin' | 'erp' | 'banking' | 'telecom' | 'ai' | 'mobile')[];
  a11yPattern?: string;
}
type SupportLevel = 'full' | 'adapted' | 'readonly' | 'unsupported';
```

## 3. 分层模型

```
L0  Meta        控制协议、值协议、事件协议、校验协议、插槽协议
L1  Primitive   所有控件共享的最小行为：焦点、禁用、只读、加载、错误
L2  Input       接收用户值：文本、数字、选择、日期、上传、签名、安全输入
L3  Display     只读呈现：文本、徽标、图片、统计、时间线、敏感值
L4  Layout      空间组织：页面、容器、网格、标签页、折叠、分栏、滚动
L5  Navigation  位置与路径：菜单、面包屑、分页、步骤、命令面板、标签栏
L6  Data        结构化数据：表格、树、图表、日历、看板、甘特、设计器、拓扑
L7  Feedback    系统反馈：提示条、轻提示、弹层、气泡、确认、结果页
L8  Composite   表单与复合：表单、字段、数组、子表单、向导、条件构建
L9  Touch       触控专属：下拉刷新、无限滚动、滑动单元格、键盘
L10 AI          对话与智能：消息、输入、流式文本、工具调用
L11 Media       媒体与画布：地图、三维、采集
```

分层只表示职责，不表示依赖顺序。

## 4. 控件总表（97）

> `平台` 列：`W` Web，`M` Mobile。重型控件的移动端支持等级写在括号里。
> `值模型` 列是 `valueKind` 的人读形式。

### 4.1 操作 ACT

| ID     | 控件           | 平台 | 值模型 | 职责                                                                                                |
| ------ | -------------- | ---- | ------ | --------------------------------------------------------------------------------------------------- |
| ACT-01 | Button 按钮    | W/M  | none   | 触发一次性动作；`shape` 覆盖默认/图标/悬浮，`menu` 覆盖下拉动作，`variant`/`tone`/`size` 覆盖外观。 |
| ACT-02 | Link 链接      | W/M  | none   | 导航或轻量动作；语义是链接而非命令。                                                                |
| ACT-03 | Toolbar 工具栏 | W/M  | none   | 动作集合的布局、分组、溢出折叠与键盘漫游。                                                          |

### 4.2 输入 INP

| ID     | 控件                    | 平台 | 值模型             | 职责                                                                                                                   |
| ------ | ----------------------- | ---- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| INP-01 | TextInput 文本输入      | W/M  | scalar             | 单行文本；`inputMode` 覆盖 password/search/email/url/tel/number，`format` 覆盖银行卡/IBAN/手机号/身份证/税号等标识符。 |
| INP-02 | TextArea 多行文本       | W/M  | scalar             | 多行文本；自动增高、计数、软键盘避让。                                                                                 |
| INP-03 | NumberInput 数字输入    | W/M  | scalar             | `Decimal` 数值；`format` 覆盖普通/金额/百分比/汇率/利率，`unit`、`currency`、`precision`、`rounding` 统一。            |
| INP-04 | OTPInput 验证码输入     | W/M  | scalar             | 分格一次性验证码；粘贴、自动跳格、自动提交。                                                                           |
| INP-05 | TagInput 标签输入       | W/M  | array              | 多值自由输入；分隔符成标签，支持异步建议。                                                                             |
| INP-06 | Slider 滑块             | W/M  | scalar/range       | 连续或区间数值；刻度、吸附、输入框联动。                                                                               |
| INP-07 | Rating 评分             | W/M  | scalar             | 离散等级；半星、只读、图标自定义。                                                                                     |
| INP-08 | ColorPicker 颜色选择    | W/M  | scalar             | 颜色值；取色器、预设、透明度、格式切换。                                                                               |
| INP-09 | Upload 上传             | W/M  | file               | 文件、图片、头像、凭证；拖拽、拍照、裁剪、进度、失败重试。                                                             |
| INP-10 | SignaturePad 签名板     | W/M  | scalar             | 手写签名；笔迹、撤销、清除、裁剪。                                                                                     |
| INP-11 | SecureInput 安全输入    | W/M  | scalar             | PIN、支付密码、密钥、MFA；安全键盘、防截屏、禁日志、随机化、设备绑定。                                                 |
| INP-12 | Checkbox 复选框         | W/M  | scalar             | 布尔选择；`indeterminate` 是 UI 状态，不是第三个值。                                                                   |
| INP-13 | CheckboxGroup 复选框组  | W/M  | array              | 多选集合；`variant` 覆盖默认/按钮/标签。                                                                               |
| INP-14 | RadioGroup 单选组       | W/M  | scalar             | 互斥选择；`variant` 覆盖默认/分段/按钮/卡片。                                                                          |
| INP-15 | Switch 开关             | W/M  | scalar             | 立即生效的二元状态；与 Checkbox 的差别是即时语义。                                                                     |
| INP-16 | Select 选择器           | W/M  | scalar/array       | 统一选择契约；`multiple`、`optionsMode: flat/tree/cascade`、`searchable`、异步选项、标签模式。                         |
| INP-17 | Transfer 穿梭框         | W    | array              | 两栏集合迁移；排序、搜索、分组、虚拟化。                                                                               |
| INP-18 | DatePicker 日期时间选择 | W/M  | scalar/range/array | 日期、时间、日期时间、月、年、区间、多选；移动端自动切换滚轮呈现。                                                     |
| INP-19 | RichTextEditor 富文本   | W/M  | scalar             | 所见即所得；格式、链接、图片、表格、粘贴清洗。                                                                         |
| INP-20 | CodeEditor 代码编辑器   | W    | scalar             | 代码、JSON、公式、SQL、YAML；高亮、补全、诊断、格式化。                                                                |

### 4.3 展示 DSP

| ID     | 控件                    | 平台 | 值模型  | 职责                                                                                                 |
| ------ | ----------------------- | ---- | ------- | ---------------------------------------------------------------------------------------------------- |
| DSP-01 | Text 文本               | W/M  | none    | 排版原语；`variant` 覆盖标题、正文、说明、代码、数字，`format` 覆盖纯文本/Markdown/HTML 的安全渲染。 |
| DSP-02 | Badge 徽标              | W/M  | none    | 状态点、计数、短状态；`tone` 表达语义。                                                              |
| DSP-03 | Tag 标签                | W/M  | none    | 分类、状态、可关闭标记。                                                                             |
| DSP-04 | Avatar 头像             | W/M  | none    | 用户/实体头像；图片、文字、图标回退，`maxCount` 表达头像组。                                         |
| DSP-05 | Icon 图标               | W/M  | none    | 图标渲染与语义标签；大小、颜色、旋转。                                                               |
| DSP-06 | Image 图片              | W/M  | none    | 图片展示；比例、懒加载、占位、错误回退、预览入口。                                                   |
| DSP-07 | ImageViewer 图片预览    | W/M  | none    | 全屏查看；缩放、旋转、切换、手势关闭。                                                               |
| DSP-08 | MediaPlayer 媒体播放    | W/M  | none    | 视频/音频/字幕/倍速/全屏；`mediaType` 区分。                                                         |
| DSP-09 | DocumentViewer 文档查看 | W/M  | none    | PDF/OFD/Office 预览；分页、缩放、检索、批注、水印、脱敏、打印、下载权限。                            |
| DSP-10 | Statistic 统计数值      | W/M  | none    | KPI、趋势、前后缀、倒计时；`trend` 表达变化。                                                        |
| DSP-11 | Progress 进度           | W/M  | none    | 线形/环形/仪表；确定与不确定，`tone` 表达状态。                                                      |
| DSP-12 | StateView 状态视图      | W/M  | none    | 空、加载、骨架、错误、离线、无权限的统一占位；`state` 切换。                                         |
| DSP-13 | Divider 分割线          | W/M  | none    | 水平/垂直分隔；带文字。                                                                              |
| DSP-14 | Timeline 时间线         | W/M  | dataset | 按时间排列的事件；状态、图标、自定义节点。                                                           |
| DSP-15 | List 列表               | W/M  | dataset | 通用条目列表；选择、分组、虚拟化、加载更多。                                                         |
| DSP-16 | Carousel 轮播           | W/M  | none    | 内容轮播；自动播放、手势、指示器、多屏。                                                             |
| DSP-17 | Descriptions 描述列表   | W/M  | record  | 键值详情；列数、跨列、响应式折叠。                                                                   |
| DSP-18 | SensitiveValue 敏感值   | W/M  | scalar  | 分级脱敏、受控揭示、原因记录、复制/导出策略、水印与审计事件。                                        |

### 4.4 布局 LAY

| ID     | 控件                | 平台 | 值模型 | 职责                                                               |
| ------ | ------------------- | ---- | ------ | ------------------------------------------------------------------ |
| LAY-01 | Page 页面           | W/M  | none   | 页面骨架；标题、面包屑、操作区、内容区、页脚、移动端导航与安全区。 |
| LAY-02 | Container 容器      | W/M  | none   | 通用块级容器；内边距、最大宽度、居中、语义元素、水印。             |
| LAY-03 | Flex 弹性布局       | W/M  | none   | 一维布局；方向、换行、对齐、间距、响应式。                         |
| LAY-04 | Grid 网格           | W/M  | none   | 二维布局；列数、跨度、偏移、断点。                                 |
| LAY-05 | Card 卡片           | W/M  | none   | 带边界的内容分组；标题、操作、内容、页脚、可折叠。                 |
| LAY-06 | Tabs 标签页         | W/M  | scalar | 同级内容切换；懒加载、可关闭、可拖拽、移动端滑动。                 |
| LAY-07 | Collapsible 折叠    | W/M  | scalar | 单一区域的展开/收起；受控与非受控。                                |
| LAY-08 | Splitter 分隔面板   | W/M  | array  | 可拖拽分栏；水平/垂直、嵌套、最小尺寸、持久化、移动端降级。        |
| LAY-09 | ScrollArea 滚动区域 | W/M  | none   | 自定义滚动条与滚动容器；虚拟化基座、下拉刷新/无限滚动的宿主。      |
| LAY-10 | Sticky 吸顶         | W/M  | none   | 滚动时固定；偏移、边界容器、移动端安全区。                         |

### 4.5 导航 NAV

| ID     | 控件                    | 平台 | 值模型 | 职责                                                     |
| ------ | ----------------------- | ---- | ------ | -------------------------------------------------------- |
| NAV-01 | Menu 菜单               | W/M  | scalar | 层级导航；展开、选中、分组、图标、徽标、移动端抽屉模式。 |
| NAV-02 | DropdownMenu 下拉菜单   | W/M  | scalar | 临时动作/选项菜单；分组、快捷键、子菜单、锚点定位。      |
| NAV-03 | ContextMenu 上下文菜单  | W/M  | scalar | 右键/长按菜单；与 DropdownMenu 共享菜单项模型。          |
| NAV-04 | Breadcrumb 面包屑       | W/M  | none   | 层级路径；折叠、当前项、返回上一步。                     |
| NAV-05 | Pagination 分页         | W/M  | scalar | 页码、每页条数、跳转、总数；移动端简化为“加载更多”。     |
| NAV-06 | Steps 步骤条            | W/M  | scalar | 流程进度；水平/垂直、可点击、错误态、移动端紧凑模式。    |
| NAV-07 | CommandPalette 命令面板 | W/M  | scalar | 全局命令搜索；分组、快捷键、最近使用、动作执行。         |
| NAV-08 | TabBar 标签栏           | M    | scalar | 底部主导航；图标、徽标、安全区、凸起按钮。               |

### 4.6 数据 DAT

| ID     | 控件                      | 平台            | 值模型  | 职责                                                                                                                                                                |
| ------ | ------------------------- | --------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DAT-01 | Table 表格                | W/M             | dataset | 唯一数据网格；列配置、排序、筛选、选择、展开、`treeMode`、`editMode`、虚拟化、固定列、聚合、行分组、导出。                                                          |
| DAT-02 | Tree 树                   | W/M             | tree    | 层级数据；展开、选择、复选、异步加载、拖拽、虚拟化。                                                                                                                |
| DAT-03 | PivotTable 透视表         | W               | dataset | 多维聚合；行/列/值/筛选维度，合计与下钻。                                                                                                                           |
| DAT-04 | Chart 图表                | W/M             | dataset | 声明式图表：`data + encoding + mark + transform + scale + axes + legend`；`preset` 覆盖折线、柱、饼、面积、散点、雷达、仪表、漏斗、热力、桑基、K 线、地图、迷你图。 |
| DAT-05 | CalendarView 日程日历     | W/M             | dataset | 月/周/日/议程视图；事件拖拽、资源、时区。                                                                                                                           |
| DAT-06 | Kanban 看板               | W/M             | dataset | 分栏卡片；拖拽、泳道、WIP 限制、虚拟化。                                                                                                                            |
| DAT-07 | Gantt 甘特图              | W (M: readonly) | dataset | 时间轴任务；依赖、里程碑、资源、缩放、关键路径。                                                                                                                    |
| DAT-08 | Spreadsheet 电子表格      | W (M: adapted)  | dataset | 单元格网格；公式、选区、复制粘贴、冻结、合并、导入导出。                                                                                                            |
| DAT-09 | OrgChart 组织架构图       | W/M             | tree    | 层级节点图；展开、缩放、平移、节点卡片。                                                                                                                            |
| DAT-10 | FlowDesigner 流程设计器   | W (M: readonly) | record  | 节点/连线画布；拖拽、连接、校验、小地图、缩放。                                                                                                                     |
| DAT-11 | ReportDesigner 报表设计器 | W (M: readonly) | record  | 设计器外壳；画布、属性面板、组件树、预览。                                                                                                                          |
| DAT-12 | DiffViewer 差异查看       | W/M             | scalar  | 文本/代码差异；并排、内联、折叠、语法高亮。                                                                                                                         |
| DAT-13 | TopologyGraph 拓扑图      | W (M: adapted)  | dataset | 大规模关系图；自动布局、节点状态、边路由、缩放、聚焦。                                                                                                              |

### 4.7 反馈 FBK

| ID     | 控件                | 平台 | 值模型 | 职责                                                                                                                 |
| ------ | ------------------- | ---- | ------ | -------------------------------------------------------------------------------------------------------------------- |
| FBK-01 | Alert 提示条        | W/M  | none   | 内联、持久的系统提示；`tone` 表达语义，可关闭、可带动作。                                                            |
| FBK-02 | Toast 轻提示        | W/M  | array  | 短暂、非阻塞的全局反馈；`ToastHost` 声明式队列 + `toast()` 命令式门面，`variant` 覆盖 toast/notification。           |
| FBK-03 | Overlay 弹层        | W/M  | none   | 模态浮层；`variant` 覆盖 dialog/drawer/sheet/actionSheet，`placement` 覆盖 center/right/left/bottom/top/fullscreen。 |
| FBK-04 | Popover 气泡卡片    | W/M  | none   | 非模态锚定浮层；可交互内容，点击/悬停触发。                                                                          |
| FBK-05 | Popconfirm 气泡确认 | W/M  | none   | 锚点旁的轻量确认；危险动作的前置拦截。                                                                               |
| FBK-06 | Tooltip 文字提示    | W/M  | none   | 悬停/长按的短说明；不可交互，移动端降级为可点气泡。                                                                  |
| FBK-07 | Result 结果页       | W/M  | none   | 流程终态；成功/失败/无权限/404/500/维护中，带后续动作。                                                              |

### 4.8 表单 FRM

| ID     | 控件                        | 平台 | 值模型 | 职责                                                               |
| ------ | --------------------------- | ---- | ------ | ------------------------------------------------------------------ |
| FRM-01 | Form 表单                   | W/M  | record | 值收集、校验、提交、重置、布局、错误汇总、脏检查、服务端错误映射。 |
| FRM-02 | Field 字段                  | W/M  | none   | 标签、说明、错误、必填、提示、布局的统一外壳；所有表单控件的容器。 |
| FRM-03 | Fieldset 字段组             | W/M  | none   | 分组标题、说明、折叠、栅格布局；不是新的一层值模型。               |
| FRM-04 | ArrayField 数组字段         | W/M  | array  | 动态增删、排序、嵌套、最小/最大条数、错误定位。                    |
| FRM-05 | SubForm 子表单              | W/M  | record | 嵌套对象；复用 Form 的校验与布局，支持弹层编辑。                   |
| FRM-06 | Wizard 向导                 | W/M  | record | 分步表单；步骤校验、前进/后退、草稿、完成汇总。                    |
| FRM-07 | ConditionBuilder 条件构建器 | W    | record | 规则树；字段、运算符、值、与/或、分组、字段类型驱动、表达式 AST。  |

### 4.9 触控 TCH

| ID     | 控件                    | 平台 | 值模型 | 职责                                                                                  |
| ------ | ----------------------- | ---- | ------ | ------------------------------------------------------------------------------------- |
| TCH-01 | PullToRefresh 下拉刷新  | M    | none   | 下拉手势、阈值、加载态、失败态；与滚动区域协作。                                      |
| TCH-02 | InfiniteScroll 无限滚动 | M    | none   | 触底加载、加载更多、到底提示、错误重试、反向列表。                                    |
| TCH-03 | SwipeCell 滑动单元格    | M    | none   | 左滑/右滑操作；按钮组、吸附、删除确认；与横向滚动的手势仲裁。                         |
| TCH-04 | Keypad 键盘             | W/M  | scalar | 数字、金额、密码、自定义按键的屏幕键盘；POS/柜面/移动端共用，补充而非替代系统软键盘。 |

### 4.10 智能 AI

| ID    | 控件                    | 平台 | 值模型 | 职责                                                       |
| ----- | ----------------------- | ---- | ------ | ---------------------------------------------------------- |
| AI-01 | ChatMessage 消息气泡    | W/M  | record | 角色、内容、时间、状态、重试、复制、反馈；富内容插槽。     |
| AI-02 | PromptInput 提示输入    | W/M  | scalar | 多行输入、附件、快捷指令、停止生成、语音；移动端键盘避让。 |
| AI-03 | StreamingText 流式文本  | W/M  | stream | 增量渲染、光标、自动滚动、增量 Markdown、中断恢复、背压。  |
| AI-04 | ToolCallCard 工具调用卡 | W/M  | record | 工具名、参数、状态、耗时、结果折叠、错误重试、授权分支。   |

### 4.11 媒体 MED

| ID     | 控件                  | 平台 | 值模型 | 职责                                                         |
| ------ | --------------------- | ---- | ------ | ------------------------------------------------------------ |
| MED-01 | Map 地图              | W/M  | record | 点位、区域、热力、轨迹；底图可插拔。                         |
| MED-02 | ThreeCanvas 三维画布  | W    | record | 三维场景容器；相机、光照、交互、性能分级。                   |
| MED-03 | MediaCapture 媒体采集 | W/M  | file   | 拍照、录像、录音、活体；权限、分段、水印、时间戳、证据留存。 |

## 5. 组合模式总表

> 模式不是控件，不参与控件计数；它们是“不新增控件”的证明。完整配方写在 `03-patterns.md`。

| 模式                           | 组合                                                           |
| ------------------------------ | -------------------------------------------------------------- |
| SearchForm 查询表单            | `Form + Field + Grid + Toolbar`                                |
| EditableTable 可编辑表格       | `Table.editMode + Form`                                        |
| EntityPicker 实体选择          | `Select + OptionsSource.adapter`                               |
| UserPicker 人员选择            | `EntityPicker(user) + Tree(org)`                               |
| PermissionTree 权限树          | `Tree(checkable) + Field`                                      |
| ApprovalFlow 审批流            | `Steps + Timeline + FlowDesigner.readonly`                     |
| AuditTrail 审计追踪            | `Timeline + DiffViewer + Descriptions + Overlay(changeReason)` |
| InvoiceViewer 发票/回单查看    | `Card + Descriptions + Table + Statistic + DocumentViewer`     |
| KYCForm 实名认证               | `Wizard + Upload + MediaCapture + SecureInput`                 |
| TransactionTimeline 交易时间线 | `Timeline + SensitiveValue + Statistic`                        |
| RiskRating 风险评级            | `Rating + Progress + Badge`                                    |
| ReconciliationPanel 对账       | `Splitter + Table + DiffViewer + Toolbar`                      |
| NetworkAlarmPanel 网络告警     | `TopologyGraph + Chart + Table + Badge`                        |
| Customer360 客户视图           | `Page + Tabs + Descriptions + Timeline + Table`                |
| PlanSelector 套餐选择          | `Grid + Card + RadioGroup + Statistic`                         |
| UsageMeter 用量                | `Progress + Statistic + Chart`                                 |
| PipelineBoard 销售漏斗         | `Kanban + Statistic`                                           |
| BOMEditor BOM 维护             | `Tree + Table.editMode`                                        |
| OrderLinesEditor 订单明细      | `Table.editMode + NumberInput + EntityPicker`                  |
| POSCheckout 收银               | `Keypad + NumberInput + Table + OTPInput`                      |
| IndexList 索引列表             | `List + Sticky + ScrollArea`                                   |
| ConversationList 会话列表      | `List + SearchInput + DropdownMenu`                            |
| ReasoningPanel 推理面板        | `Collapsible + StreamingText`                                  |
| HumanInTheLoop 人机确认        | `Overlay + Form + Toolbar`                                     |
| NotificationCenter 通知中心    | `Overlay + List + Badge`                                       |
| GlobalSearch 全局搜索          | `CommandPalette + EntityPicker`                                |
| DataImportWizard 导入向导      | `Wizard + Upload + Table + StateView`                          |
| PrintPreview 打印预览          | `Overlay + DocumentViewer + Toolbar`                           |
| SettingsPage 设置页            | `Page + Tabs + Form + Fieldset`                                |
| LoginFlow 登录                 | `Form + TextInput + SecureInput + OTPInput + Alert`            |
| MobileListDetail 移动列表详情  | `Page + List + PullToRefresh + InfiniteScroll`                 |
| Dashboard 仪表盘               | `Grid + Statistic + Chart + Table`                             |
| StepForm 分步表单              | `Wizard + Form + Fieldset`                                     |

## 6. 覆盖矩阵（摘要）

| 行业       | 关键需求                                   | 落地                                                                                                                                                              |
| ---------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 管理后台   | 登录、列表、详情、编辑、权限、设置、仪表盘 | `LoginFlow`、`SearchForm + Table`、`Descriptions`、`Overlay + Form`、`PermissionTree`、`SettingsPage`、`Dashboard`                                                |
| ERP        | 订单主子表、库存、BOM、凭证、审批、报表    | `OrderLinesEditor`、`Table + EntityPicker`、`BOMEditor`、`Form + Table.editMode`、`ApprovalFlow`、`PivotTable + Chart`                                            |
| 银行       | KYC、转账、流水、风控、对账、柜面          | `KYCForm`、`NumberInput(money) + EntityPicker + OTPInput + Popconfirm`、`Table + DatePicker + SensitiveValue`、`RiskRating`、`ReconciliationPanel`、`POSCheckout` |
| 电信       | 号码/套餐、账单、CDR、拓扑告警、工单       | `EntityPicker + Table`、`PlanSelector`、`UsageMeter`、`Table(virtual) + SearchForm`、`NetworkAlarmPanel`、`ApprovalFlow`                                          |
| 通用移动端 | 列表详情、表单、扫码、消息、底部导航       | `MobileListDetail`、`Form + DatePicker + Keypad`、`BarcodeScanner`、`ChatMessage`、`TabBar`                                                                       |

## 7. 组合优先判据

新增控件之前必须按顺序回答：

1. **能不能用现有控件的属性表达？** 例：金额是 `NumberInput.format = money`。
2. **能不能用现有控件的模式表达？** 例：树选择是 `Select.optionsMode = tree`。
3. **能不能用预置表达？** 例：分段控件是 `RadioGroup.variant = segmented`。
4. **能不能用模式组合表达？** 例：发票查看是 `Card + Descriptions + Table + Statistic`。
5. **能不能用适配器表达？** 例：远程实体检索是 `Select + OptionsSource.adapter`。
6. **只有前五问都答不出来，且值模型或交互契约确实不同，才新增控件。**

## 8. 编号与命名

- 控件 ID：`<分类前缀>-<两位序号>`，分类前缀见各节标题。
- 文件路径：`controls/<分类目录>/<EnglishName>.md`，与控件英文名一一对应。
- 属性命名：
  - 事件：`onXxx`
  - 非受控默认值：`defaultXxx`
  - 模式枚举：`xxxMode`
  - 插槽：`slots.xxx` 或 `renderXxx`
  - 布尔属性用肯定式形容词：`disabled`、`readOnly`、`loading`、`clearable`
  - 带单位的数值：`duration` 固定毫秒，`width`/`height` 允许数字（px）或 CSS 字符串
- 受控词汇：
  - `type`：值模型判别（如 `Select.type = 'single' | 'multiple'`）
  - `mode`：交互模式（如 `DatePicker.mode = 'date' | 'time' | 'datetime'`）
  - `variant`：视觉变体（如 `Overlay.variant = 'dialog' | 'drawer' | 'sheet'`）
  - `status`：语义状态（`idle | loading | success | warning | error | disabled | readonly`）
  - `size`：`xs | sm | md | lg | xl`
  - `shape`：`default | square | round | circle | icon`

## 9. 待决问题

1. `Table` 是否应同时承载 `PivotTable` 的聚合视图？（当前：否，渲染引擎不同。）
2. `Chart` 的声明式 spec 是否需要单独的 `ChartPreset` 注册表？（当前：是，preset 是配置不是控件。）
3. `Overlay` 的 dialog/drawer/sheet 是否应导出为独立名字以改善 DX？（当前：同一控件，文档给别名。）
4. `MediaCapture` 是否应吸收 `Upload.capture`？（当前：否，采集生命周期与证据留存不同。）
5. `SensitiveValue` 是展示控件还是横切能力？（当前：展示控件 + 能力契约，二者共享同一策略对象。）
6. `TabBar` 是否只是 `Menu` 的移动端变体？（当前：否，底部导航的交互与布局契约不同。）
7. AI 控件是否应继续收敛为 `PromptInput + StreamingText` 两个原语，其余全部做模式？（当前：保留四个，ChatMessage/ToolCallCard 有独立记录模型。）
