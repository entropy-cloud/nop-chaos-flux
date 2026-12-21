# 组件参考与配方（design-patterns/）

> 每个文件是一个组件或组件族的参考页，统一按 **一句话定位 → 源码 → 最小示例 → Props → 事件 → 插槽 → 组件方法 → 进阶** 组织。已知 `type` 要找文档，用顶层 [组件索引](../README.md#4-组件索引)；**不知道该用哪个组件时，按下面的用途浏览**。

## 页面与布局

- [layout.md](layout.md) — 布局选型决策树；`page` 页面根壳层：标题 / 面包屑 / 工具条 / 侧栏 / 底栏骨架，整页唯一根；弹层别用它。；`container` 三段式内容壳层（header / body / footer）；纯方向排列用 flex。；`flex` 单轴弹性布局原语（方向 / 对齐 / 间距 / 断点覆盖）。；`grid` 二维网格布局（columns + colSpan / rowSpan）；仪表盘卡片阵列。；`responsive` 按视口断点整树切换的结构级响应式；只调方向换行用 flex。；`fragment` 无 DOM 的分组节点，给一段子树统一挂 when 等条件字段。
- [page-dialog-drawer.md](page-dialog-drawer.md) — `page` 页面根壳层：标题 / 面包屑 / 工具条 / 侧栏 / 底栏骨架，整页唯一根；弹层别用它。；`dialog` 居中弹窗 surface：声明式句柄开合，或 openDialog 一次性弹窗。；`drawer` 侧边 / 上下抽屉 surface，移动端强制底部滑出；详情与长表单。；`command-palette` ⌘K 命令面板 surface：搜索过滤分组清单，执行后自动关闭。；含 page 的 Props 全量与带侧栏 / 弹窗表单配方
- [page-templates.md](page-templates.md) — `query-filter` 非 crud 场景的查询区：内建查询 / 重置按钮与展开收起；crud 用 queryForm。；`result` 操作终态页：status 四语义图标 + 标题 / 描述 / 动作按钮。；页头与面包屑
- [tabs.md](tabs.md) — `tabs` 标签页容器：激活指针与视图集合双轴所有权。；状态归属见 [08-tabs-state.md](../08-tabs-state.md)
- [wizard.md](wizard.md) — `wizard` 多步提交流程：线性导航 + 每步校验 / 提交生命周期；轻量进度展示用 steps。
- [steps-timeline.md](steps-timeline.md) — `steps` 轻量步骤进度条，点击切换当前步；不拥有提交流程。；`timeline` 事件时间线展示，可选受控高亮与点击定位。
- [collapse.md](collapse.md) — `collapse` 多开折叠面板组（手风琴）；互斥单面板用 tabs。
- [button-group.md](button-group.md) — `button` 最高频动作按钮：href / 倒计时 / tooltip / 图标变体。；`button-group` 数据驱动的动作 / 切换按钮组，selectionMode 提供本地选中态。；`dropdown-button` 主按钮 + 下拉菜单，支持 split 分裂按钮。
- [dynamic-renderer.md](dynamic-renderer.md) — `dynamic-renderer` 运行时拉取 Flux schema 就地渲染；整页加载用宿主 env.loadPage。
- [conditional.md](conditional.md) — 配方：条件显隐、条件必填、`loop` 集合展开
- [custom.md](custom.md) — 自定义渲染器 / 表单项 / 动作

## 表单

- [form.md](form.md) — `form` 表单容器：初始化、校验提交管线、valuesPath 分区；字段集合须包在 form 内。；`fieldset` form 内的分组容器，可折叠、网格布局；不是独立表单。；提交、初始化、布局、状态发布
- [form-basic-fields.md](form-basic-fields.md) — `input-text` 单行文本：前后缀 / 清除 / 字数 / 异步校验 / 建议；通用文本录入。；`input-email` 邮箱输入，内置 email 校验。；`input-password` 密码输入，明文切换与强度条。；`textarea` 多行文本，自动高度与字数统计；长文本用它而非 input-text。；`input-number` 数字输入：范围 / 精度 / 步进；数值字段首选。；`select` 下拉选择：单 / 多选、远程搜索、字典、分组；选项多于按钮组时用。；`checkbox` 单个布尔勾选；单条款同意 / 标记。；`switch` 布尔开关；即时开 / 关状态。；`radio-group` 单选组；选项少且需全部可见。；`checkbox-group` 复选组：全选 / 上下限；多选标签集合。
- [date-fields.md](date-fields.md) — `input-date` popover 月历单日选择；纯日期字段首选。；`input-datetime` 月历 + 时间编辑；需要精确到时分的时间点。；`input-time` 时间输入（原生或步进器）；只要时分。；`date-range` 起止区间，单字符串逗号拼接；筛选 / 报表区间。；`input-month` 月份输入；按月统计场景。；`input-quarter` 年份 + 季度下拉；财务季度。；`input-year` 4 位年份输入。
- [form-extra-fields.md](form-extra-fields.md) — `hidden` 不可见字段，随表单提交固定值或透传值。；`button-group-select` 按钮组单 / 多选；选项少时替代 radio / checkbox-group。；`slider` 数值滑块，范围 / 步进可配；精确录入用 input-number。；`rating` 星级评分，支持半星与点击清除。；`input-color` 颜色选择：色板 + 自由输入，提交 hex / rgba。；`user-select` 组织架构选人：层级浏览 + 搜索 + 已选回显。；`department-select` 组织架构选部门，默认仅部门节点可选。；`input-city` 省市区三级级联单选；非行政区划层级用 input-tree。；`input-signature` 手写签名画布，值为 PNG data URL。；`verification-code` OTP 分格验证码，凑满格才提交值。；`cron-editor` cron 定时计划编辑：分段 / 原文双模式 + 触发预览。
- [form-advanced-fields.md](form-advanced-fields.md) — `input-tree` 表单内嵌树形单 / 多选；弹层交互用 tree-select。；`tree-select` 树形下拉弹层选择，移动端自动切底部 Sheet。；`tag-list` 轻量字符串标签点击多选；需字典 / 远程选项用 select。；`key-value` 键值对列表编辑，支持唯一 key 与条数约束。；`array-editor` 一维字符串列表编辑；对象数组用 array-field / input-table。；`condition-builder` AND / OR 嵌套条件编辑，值为条件树对象。；`icon-picker` Lucide 图标弹层选择，值为 kebab-case 图标名。
- [composite-fields.md](composite-fields.md) — `object-field` 多个子字段组合成对象值写回父表单；地址等结构化子表单。；`array-field` 逐项子表单编辑对象或标量数组；结构化行集合用 combo。；`variant-field` 按值形态切换编辑界面；支付方式等多态字段。；`detail-field` 表单字段绑定的弹层草稿编辑：摘要 + 确认写回 / 取消丢弃。；`detail-view` 不绑字段名的独立详情弹层编辑，数据来自 scopePath 或 data。
- [combo-input-table.md](combo-input-table.md) — `combo` 卡片式可增删排序的对象数组编辑，行内用相对字段名写回。；`input-table` 表格化对象数组行编辑，支持 computed / aggregate 列与合计联动。
- [picker-transfer.md](picker-transfer.md) — `picker` 弹层任意内容（如 crud）选一条 / 多条记录回填字段；远程大集合用。；`transfer` 双栏穿梭多选；候选全量可见时的一次性挑选。
- [editors.md](editors.md) — `editor` TipTap 富文本字段，输出净化后的 HTML/JSON；需要结构化富文本内容时用。；`markdown-editor` Markdown 源码编辑 + 实时预览；纯展示用 `markdown`。；`code-editor` CodeMirror 代码编辑器（多语言、表达式/SQL 补全、diff）；录入代码或 SQL 时用。；`xlang-debug-editor` xlang 在线调试工作台（CodeMirror + 断点 + 调试面板，WebSocket 网关）；开发工具，不是表单字段。
- [file-upload.md](file-upload.md) — `input-file` 文件上传字段，上传经宿主 `uploadAction` 执行；值为文件 URL 或结果对象。；`input-image` 图片上传字段（缩略图 / 通栏预览）；上传头像、图片素材时用。
- [cascading-select.md](cascading-select.md) — 配方：远程选项、级联联动、远程搜索

## 数据

- [data-source.md](data-source.md) — `data-source` 用法与配方（完整契约见 [05-data-flow.md](../05-data-flow.md)）
- [crud.md](crud.md) — `crud` table + 查询表单 + 工具栏 + 分页 + 选择的组合容器；标准增删改查列表页首选，纯静态展示用 table。；`batch-bar` 选择集驱动的批量操作栏（计数 + 动作 + 清空）；嵌入 crud / table 工具栏。
- [table.md](table.md) — `table` 结构化多列数据表格：列定义 / 排序 / 筛选 / 行选择 / 树形 / 分组；只要自定义行模板用 list。
- [list.md](list.md) — `list` 自定义行模板的集合列表（卡片流 / 非结构化行）；结构化多列用 table。
- [cards.md](cards.md) — `cards` 响应式卡片网格集合，无自带分页 UI；常作 crud 的行渲染载体。
- [tree.md](tree.md) — `tree` 只读层级树展示（搜索 / 多选高亮，无事件回写）；表单树选择用 tree-select / input-tree。；`tree-select` / `input-tree` 的共享树数据契约
- [pagination-separator.md](pagination-separator.md) — `pagination` 独立自持状态的分页器，配 table / list 做服务端翻页。；`separator` 水平 / 垂直分隔线，可带标题。
- [chart.md](chart.md) — `chart` recharts 声明式图表：行数组 + chartType 出图；轻量柱 / 折 / 饼 / 散点 / 面积 / 热力。
- [echarts.md](echarts.md) — `echarts` ECharts option 透传；sankey / treemap / gauge 等全量类型用。
- [statistics.md](statistics.md) — `statistics` 「共 N 条」总条数文本；配 crud / table 的 footerToolbar。；`stat-tile` BI KPI 卡片：大数字 + 涨跌 + 迷你趋势。；`sparkline` 独立 SVG 迷你趋势图，纯展示。
- [dashboard.md](dashboard.md) — `dashboard` 布局 JSON → 网格看板运行态；需单独注册，勿与 grid 混用。；`dashboard-editor` 看板编辑器：面板 / 画布 / 检查器 + undo / save。
- [graph.md](graph.md) — `graph` 只读关系图 / 拓扑可视化（分层 + 缩放 + 搜索）；编辑画布用 Flow Designer。
- [map.md](map.md) — `map` OpenLayers 地图：点位 / 区域双模式；不做路线规划。
- [pivot-table.md](pivot-table.md) — `pivot-table` VTable 透视表：行列维度交叉 + 指标聚合；明细列表用 table。

## 内容展示

- [content-display.md](content-display.md) — `card` 通用卡片容器：标题 / 主体 / 底部 / 操作区 + 顶图；纯分栏用 container / flex。；`alert` 带级别色的提示条，可关闭、可挂按钮；流程终态页用 result。；`status` 业务状态值 → 语义色徽标；行内状态标记。；`mapping` 任意值 → 文本或自定义模板的查找表；不需要语义色时用。
- [content-display-components.md](content-display-components.md) — `text` 纯文本输出（模板 / 绑定 / 截断 / 复制）；HTML 用 html，Markdown 用 markdown。；`icon` 单个 Lucide 图标（兼容 antd 图标名）；按钮内图标用 button 的 icon 属性。；`badge` 单文本语义色徽标；值 → 徽标映射用 status。；`link` 原生导航链接，可并行绑动作。；`image` 单图展示（预览 / 懒加载 / 鉴权 fetcher）；前后对比用 image-compare。；`image-compare` 前后图叠加 + 可拖分隔线对比。；`html` 渲染 DOMPurify 净化后的 HTML 片段；仅限信任来源。；`json-view` 树形查看 JSON 数据，可折叠复制。；`markdown` 渲染 Markdown（GFM / 高亮 / 远程 src）。；`amount-in-words` 金额 → 人民币大写，只读展示。；`progress` 线性进度条（变体色 / 数值 / 前置标签）。；`spinner` 行内加载指示符，可带文案。；`empty` 无数据空态占位（图标 / 标题 / 描述 / CTA）。；`scope-debug` 当前作用域数据调试查看器（开发期排查绑定用）。
- [media.md](media.md) — `audio` 原生音频播放器；页面内嵌音频。；`video` 原生视频播放器（封面 / 字幕 / 静音）；页面内嵌视频。；`carousel` 图片轮播（自动播放 / 循环 / 指示点，可编程控制）；不做复杂交互卡片流。
- [qrcode.md](qrcode.md) — `qrcode` 值 → 二维码（尺寸 / 纠错级 / 颜色可控）。
- [diff-view.md](diff-view.md) — `diff-view` 单 / 多文件差异对比（split / unified / 三栏）。

## 专业领域

- [ai.md](ai.md) — AI 对话中枢、宿主接线与消息引擎；`ai-chat` 对话中枢容器：内嵌列表 / 气泡 / 发送器并持有引擎；要 AI 会话先用它。
- [ai-components.md](ai-components.md) — 配合中枢的 13 个卫星组件：`ai-message-list` 消息列表容器：自动滚动 + 空态插槽；配合 ai-chat 上下文使用。；`ai-bubble` 单条消息气泡；整屏会话用 ai-chat。；`ai-sender` 输入发送器：提交键 / 字数 / 富文本；ai-chat 子树内自动接引擎。；`ai-conversations` 会话侧栏：列表 / 搜索 / 增删改。；`ai-welcome` 空会话欢迎区：图标标题描述 + 底部推荐。；`ai-prompts` 静态提示词卡片列表：点击即发问。；`ai-feedback` 消息动作条：复制 / 重试 / 点赞点踩 / 来源；挂在助手消息下。；`ai-tool-call` 单次工具调用卡：状态 / 参数 / 结果 / 人工审批。；`ai-attachments` 附件选择与展示：拖拽粘贴 + 超限校验，图片经引擎多模态发送。；`ai-citations` 引用标注：[N] 角标悬停卡或底部来源列表。；`ai-voice-input` 语音输入按钮：Web Speech 转写。；`ai-token-usage` Token 用量展示（环形图 + 计数）。；`ai-suggestions` 动态建议胶囊条，溢出时折叠收纳。
- [gantt.md](gantt.md) — `gantt` 企业级甘特图：任务层级、依赖连线、基线 / 分段、关键路径与缩放；项目排期可视化。
- [kanban.md](kanban.md) — `kanban` 拖拽看板：列 / 卡片拖拽、键盘重排、过滤、WIP 限制；任务流管理。
- [calendar.md](calendar.md) — `calendar` 月 / 周 / 日历与资源排期矩阵：拖拽换位 / 创建、受控事件数据；排班与日程。
- [barcode-input.md](barcode-input.md) — `barcode-input` 表单条码字段：手输 + 摄像头扫码，支持连续与批量扫码。
- [scada.md](scada.md) — `scada-canvas` 运行态 SCADA 组态画布：点表绑定驱动图元 / 状态 / 告警联动。；概念见 [19-scada.md](../19-scada.md)
- [scada-editor.md](scada-editor.md) — `scada-editor-canvas` 工业组态编辑器画布：图元拖拽 / 属性面板 / undo-redo / 连线。
- [designer-pages.md](designer-pages.md) — 宿主内嵌的设计器 / 编辑器页面：`designer-page` 流程设计器整页工作台外壳：graph / tree 双模式，宿主注册后挂载。；`designer-canvas` 流程设计器画布表面（xyflow 渲染层），在 region 内装配。；`designer-palette` 流程设计器左侧节点面板（nodeTypes 驱动）。；`designer-node-card` 画布节点卡片，宿主 region 契约内使用。；`designer-edge-row` 连线属性行，宿主 region 契约内使用。；`designer-field` 属性面板字段行（text / number / select / textarea）。；`report-designer-page` 报表设计器整页工作台：画布 + 字段面板 + 检查器。；`report-field-panel` 报表字段源面板：拖拽 / 键盘插入单元格。；`report-inspector` 报表选中目标的检查器，由 body region 承载。；`report-inspector-shell` 检查器外壳：空态 / 错误态包装。；`report-toolbar` 报表工具栏：默认项 + itemsOverride 合并。；`spreadsheet-page` 电子表格整页工作台：工具栏 + 网格 + undo。；`word-editor-page` 文档编辑器整页工作台：工具栏 + 左右面板。

移动端组件见 [mobile/](../mobile/README.md)，3D 见 [20-three-canvas.md](../20-three-canvas.md)。
