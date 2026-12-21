# 控件体系第一轮审查裁定

> 性质：过程记录（时效性）。三份独立审查来自只读提示词、不读文件/代码的子代理。
> 裁定原则：以“值模型 + 交互契约”为判据，不以 reviewer 的语气强度为判据。

## 1. 三份审查的独立结论

| 审查视角      | 核心结论             | 最有价值的三点                                            |
| ------------- | -------------------- | --------------------------------------------------------- |
| 架构一致性    | 方向正确但未达成目标 | A1 被联合值模型破坏；分类是领域桶；弹层/数据/选项协议过窄 |
| 企业业务覆盖  | 分类够宽但契约不够厚 | Decimal；Table 企业契约；敏感值与安全输入                 |
| 移动端与 a11y | 不足以作为基线       | 手势仲裁；触控目标；Focus/Announce/Name/Landmark/Motion   |

## 2. 逐条裁定

### 2.1 接受

| 意见                                     | 来源      | 落地                                                                                  |
| ---------------------------------------- | --------- | ------------------------------------------------------------------------------------- |
| 精确十进制定点数值                       | 企业      | A13；`NumberInput` 的值为 `Decimal`；共享 `Decimal` 值类型与格式化/校验器             |
| Table 企业级数据契约                     | 架构/企业 | `DataSource<T>` + `GridViewState`；Table 是唯一数据网格，`treeMode`/`editMode` 是模式 |
| 选项源协议                               | 架构      | `OptionsSource`：static/async/tree、字段映射、搜索、分页、加载态                      |
| 浮层基类协议                             | 架构/移动 | `Popup` 基类：锚点、呈现形态、关闭原因、焦点捕获与归还                                |
| Toast 声明式队列                         | 架构      | `ToastHost(messages, onDismiss)` + `toast()` 门面；Notification 是 variant            |
| `Calendar` 不是顶层控件                  | 架构/企业 | 日期面板属于 `DatePicker`；`CalendarView` 是事件数据控件                              |
| Chart 声明式 spec                        | 架构      | `data + encoding + mark + transform + scale + axes + legend`，具名 preset 不是控件    |
| 属性/值/表单/可访问性契约                | 架构/移动 | `01-foundations.md` + `02-property-conventions.md`                                    |
| 手势仲裁                                 | 移动      | `Gesture` 能力契约：pan/pinch/long-press 优先级、嵌套滚动、阈值、取消                 |
| 触控目标 ≥ 44×44                         | 移动      | 设计 token + 交互契约；紧凑模式只缩视觉不缩命中区                                     |
| 软键盘/IME/避让                          | 移动      | 所有可编辑控件声明 `inputMode`、`enterKeyHint`、IME composing、`avoidKeyboard`        |
| 悬停信息的触摸等价物                     | 移动      | a11y 契约强制长按/常显/点击展开三选一                                                 |
| 重型控件的移动端支持等级                 | 移动/架构 | `support: full/adapted/readonly/unsupported`                                          |
| 安全区/横竖屏/字号放大                   | 移动      | 布局能力契约；Page/Container/Sticky 消费 safe-area                                    |
| 减少动效/触觉/高对比/RTL                 | 移动      | `Motion` 能力 + 全局偏好消费点                                                        |
| Focus/Announce/Name/Landmark/Motion 原语 | 移动      | 可访问性五能力；ErrorSummary、LiveRegion、VisuallyHidden、SkipLink                    |
| Canvas/图形控件的等价数据视图            | 移动      | Chart/Map/Topology/OrgChart/FlowDesigner 必须提供表格或文本摘要回退                   |
| 拖拽的键盘等价操作                       | 移动      | Kanban/Gantt/Transfer/Splitter/FlowDesigner                                           |
| DocumentViewer                           | 企业      | 新增 `DSP-09`                                                                         |
| SensitiveValue                           | 企业      | 新增 `DSP-18`，与脱敏策略对象共享                                                     |
| SecureInput                              | 企业      | 新增 `INP-11`                                                                         |
| MediaCapture                             | 企业      | 合并 CameraCapture/录音录像为 `MED-03`                                                |
| LiveDataSource                           | 企业      | `DataSource` 的实时增量子协议                                                         |
| 权限驱动渲染                             | 企业      | `Authorized` 能力 + `permission` 属性层                                               |
| 标识符输入                               | 企业      | `TextInput.format` + 校验器，不新增控件                                               |

### 2.2 部分接受（采纳问题，不采纳修法）

| 意见                                  | 裁定                                                       | 理由                                                                                                                                                                                                                                                          |
| ------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 值模型改为统一 `{ kind, value }` 包装 | 采纳 `valueKind` 元数据与规范化规则，不采纳运行时包装      | 包装会污染所有表单值和序列化；在 schema 层静态判别即可达到同样目的。`Checkbox` 已拆为 boolean 与 group。                                                                                                                                                      |
| 删除“移动端”一级分类                  | 采纳“平台不是分类”，保留真正不可替代的触控契约             | `PullToRefresh`、`InfiniteScroll`、`SwipeCell`、`Keypad`、`TabBar` 的交互契约无法由桌面控件等价表达；其余移动能力归入能力层。`WheelPicker` 不再独立，改为 Select/DatePicker 的呈现模式。                                                                      |
| 按值模型族分类                        | 采纳“一个主分类 + 元数据标签”，不采纳纯值模型分类          | 控件目录首先是给人浏览的；纯值模型分类会让 Button 与 Upload 无处安放。用一个主分类、其余信息做 `kind/valueKind/domainTags`，既直观又可机器校验。                                                                                                              |
| 领域控件全部降为组合                  | 保留设备/媒体与专用渲染引擎，其余降为模式                  | BarcodeScanner、FaceCapture、MediaCapture、Map、ThreeCanvas、TopologyGraph、FlowDesigner、Spreadsheet、Gantt、Chart、RichTextEditor、CodeEditor 有独立生命周期或渲染引擎；UserPicker、PermissionTree、ApprovalFlow、EditableTable、InvoiceViewer 等改为模式。 |
| AI 控件全部是组合                     | 保留 ChatMessage、PromptInput、StreamingText、ToolCallCard | 四者有独立记录模型或流式状态；ReasoningPanel、ConversationList、HumanInTheLoop 降为模式。                                                                                                                                                                     |
| Overlay 拆成独立导出名                | 保留一个控件，文档给别名与变体矩阵                         | dialog/drawer/sheet/actionSheet 共享 role、焦点陷阱、滚动锁与关闭协议，差异是呈现形态；拆开会让焦点逻辑复制四份。DX 别名在文档层解决。                                                                                                                        |
| 删除 MobileKeyboard                   | 保留 `Keypad`，删除“替代系统键盘”的定位                    | POS、柜面、密码键盘是真实渲染的 UI，不是环境能力；同时所有输入控件仍声明系统键盘协议。                                                                                                                                                                        |

### 2.3 不采纳

| 意见                                                                   | 理由                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 把 Page/Container/Flex/Grid/Card/Sticky/ScrollArea 收敛成 Box + Layout | 这些控件职责不重叠（路由骨架 vs 宽度 vs 一维 vs 二维 vs 表面 vs 定位 vs 滚动容器），收敛会让属性面变成巨型联合，违反 A1。 |
| 把 Tooltip/Popconfirm/Overlay/Toast 合并成七个并列控件中的一个         | 它们的触发语义、生命周期与锚定方式不同；共享的是 `Popup` 基类，不是身份。                                                 |
| 把 `StreamingText` 视为 Message 的状态                                 | 流式文本也被日志、代码输出、AI 之外的实时数据使用；保留独立原语。                                                         |

## 3. 裁定后的结构变化

- 控件数：108 → 97。
- 删除的控件：Calendar、SegmentedControl、Chips、WheelPicker、MobileKeyboard、Navbar、IndexList、EditableTable、SearchForm、UserPicker、PermissionTree、ApprovalFlow、EntityPicker、ReasoningPanel、ConversationList、HumanInTheLoop、CameraCapture、SplitButton。
- 新增的控件：Popover、ContextMenu、SecureInput、DocumentViewer、SensitiveValue、MediaCapture。
- 新增的模式：EditableTable、SearchForm、UserPicker、PermissionTree、ApprovalFlow、EntityPicker、ReasoningPanel、ConversationList、HumanInTheLoop、IndexList、NotificationCenter、PrintPreview、审计追踪等。
- 新增的能力契约：Gesture、Focus、Announce、Name、Landmark、Motion、LiveDataSource、Authorized、Redaction。

## 4. 第二轮与最终共识

第二轮三份审查的结果：架构 `DISAGREE`（认为浮层、Toast、options/data、Chart、valueKind 仍无契约），企业覆盖 `AGREE_WITH_MINOR`，移动端/a11y `AGREE_WITH_MINOR`。

分歧的处理方式：架构审查的反对意见针对的是“控件清单里没有契约条文”，而不是契约本身不可行。随后 `01-foundations.md` 与 `02-property-conventions.md` 补齐了这些条文，并把摘要回传给审查者做最终确认：

| 审查视角      | 最终结论           | 剩余 Minor                                                             |
| ------------- | ------------------ | ---------------------------------------------------------------------- |
| 架构一致性    | `AGREE_WITH_MINOR` | Popup 栈序分配 zIndex；OptionsSource 依赖失效；normalize 措辞          |
| 企业业务覆盖  | `AGREE_WITH_MINOR` | 行/列/单元格权限；审计哈希链；实时连接状态机；统一安全策略；标识符校验 |
| 移动端与 a11y | `AGREE_WITH_MINOR` | 系统边缘手势保留区；呈现形态断点滞回                                   |

所有 Minor 已在 `01-foundations.md` 中修补：layer stack 分配 zIndex、`dependsOn` 缓存失效与在途取消、normalize 的“显式可回读”措辞、左右各 20px 系统手势保留区、600/640px 滞回与 150ms 防抖。

**结论：控件清单冻结为 97 个控件；三份独立审查均无剩余 Blocker/Major；控件体系的分类、粒度与共享契约达成共识。** 后续实现层面的分歧按 `00-catalog.md` 的待决问题记录，不阻塞文档。

## 5. 第三轮：源码核对与修正（2026-12-20）

> 触发：用户指出"flux 的设计应该也是非常一致和完善的，不要搞错了；权限之类的要去 ~/app/nop-chaos-next 中考虑"。三个独立只读核查代理执行：①注册表逐一比对（执行 `registry.list()`）；②横切契约源码核对（`flux-core`/`flux-runtime`/`flux-react`/`flux-renderers-*` + owner docs）；③nop-chaos-next 权限模型调研。

### 5.1 核查结论

| 原稿断言                                                      | 核查结果                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 169 个已注册 `type`；日期 7、AI 14、文本/上传/弹层/滚轮族清单 | **属实**——`registry.list()` 与对比文档引用清单集合相等，零缺漏；日期族 7、`ai-*` 14、专业组件 14 + 设计器页面 13。注：`cards` 实际注册于 flux-renderers-content（guide §4 归入数据节展示），计数不受影响                                                                          |
| 值：各渲染器自行 `value`/`onChange`，没有统一契约             | **失实**——表单值层统一：`FormStore` 持有值、`RuntimeFieldRegistration`（getValue/syncValue/validate）注册契约、六事件词表 `COMMON_EVENT_FIELDS`；缺的只是 `valueKind`/`emptyValue`/`normalize` 声明式元数据（现仅校验级 scalar/array/object 分类）                                |
| 选项：各控件自有 `options` 形状                               | **部分失实**——source-prop 编译管线统一（收集 `sourcePropKeys` → `node-source-prop-controller` → `options` + `optionsSourceState`，含 DFS 兜底），字典走 `useDictOptions`；缺统一 Option 形状映射（`SelectOptionSchema` 固定 `{label,value,disabled}`）与搜索/分页契约             |
| 数据：`table.source`、`crud` 各自查询                         | **部分失实**——`crud` 同样消费 `source`（其上才是自己的查询分页模型）；取数统一于 `data-source`（轮询/重试/去重/缓存/状态发布）+ 作用域消费，"组件没有 api 字段"；缺类型化表格视图状态                                                                                             |
| 浮层：`dialog`/`drawer`/`action-sheet` 各自实现               | **部分失实**——`dialog`/`drawer` 共享 `useSurfaceRenderer` + surface-runtime 关闭协议 + ui 层 `@base-ui` 弹层（`useGlobalZIndex` 座位栈、`useSurfaceFocusWrap`）；`action-sheet` 复用 z-index 栈但自实现滚动锁；统一 closeReason 确实不存在                                        |
| a11y：有测试与部分实现，无统一契约字段                        | **属实**（ui focus-contract 系列测试 + 各渲染器包 a11y 测试；`BaseSchema` 无 a11y 字段）                                                                                                                                                                                          |
| Decimal：`number` 为主                                        | **属实**（无 decimal 库；`input-number` 手写 `applyPrecision`；表格合计普通 JS 求和）                                                                                                                                                                                             |
| 权限：无统一属性（靠表达式/`hidden`）                         | **定性需修正**——不是缺位而是有意前置：`docs/architecture/security-design-requirements.md` R1 禁止运行时权限语义与 render-and-hide，裁剪必须在 schema 进入运行时前完成；`docs/low-code-dsl-runtime-requirements.md` 同旨                                                           |
| （原稿未考察宿主侧）                                          | **已补**——nop-chaos-next 权限 = 角色交集 `evaluatePermission`（空 `requiredRoles` 即允许、管理员旁路）+ 菜单过滤/路由守卫两层"UX 镜像"，enforcement 权威在服务端，注入点为扩展 `pageTransformers`；无字段/行/单元格权限、脱敏、审计、SecureInput/DocumentViewer/MediaCapture/水印 |

### 5.2 修正落地

- `flux-comparison-plan.md`：头部证据行；§0 结论 1/2；§2 主分类计数（含默认 bundle 134 + 宿主注册 35）；§4.3 事件行；§4.4 协议表（值/选项/数据/浮层改判"互补/部分成立"）；§4.5 权限整节重写（R1 + next 模型 + 领域适配器定位）；§4.6（a11y 证据、焦点/手势行）；§5 维度表（属性组织/横切契约改"互补"、安全改"领域适配器"）；§6 完善清单 1–4/7/8 重写；§7 P0 计划改写。
- `01-foundations.md`：§9 重写（定位引言 + `PermissionDecision` 改展示态 + 裁剪前置规则 + 前端非安全边界）；§5 `FieldContext.permission` 注释；§7 `GridPermissions`（渲染期判定函数）→ `GridDisplayStates`（宿主按 rowKey/列预计算）；§15 适配器定位句。
- `02-property-conventions.md`：BaseProps `permission` 与 §14 PermissionProps 重定域为"宿主注入展示态；页面 schema 不声明权限（R1）"。
- `03-patterns.md`：P-14"哈希链；不可篡改"→"哈希链（服务端校验）"，与 `01-foundations.md` §9.2"前端不宣称不可篡改"对齐。
- 控件文档中对 `permission`/`permissions` 的引用随契约重定域自动成立，未逐文件改动。
- 未修改任何代码。
