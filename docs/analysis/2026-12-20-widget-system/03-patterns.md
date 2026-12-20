# 控件体系 · 组合模式

> 性质：试验参考。模式不是控件，不参与控件计数；它们是“不新增控件”的证明与实现配方。
> 每个模式由 `00-catalog.md` 中的控件、预置与能力契约组合而成。

## 0. 模式的判定

一个组合只有同时满足以下条件才是“模式”：

1. 有稳定的业务语义与名字（例如“对账面板”，不是“两个表格并排”）。
2. 由已有控件组合而成，不引入新的值模型。
3. 有可复用的配置契约（不是一次性页面）。
4. 可以独立测试其交互结果。

如果组合需要新的值模型或新的交互契约，它就不是模式，应回到 `00-catalog.md` 的“组合优先判据”。

## 1. 表单与数据模式

| ID   | 模式                       | 组合                                                | 要点                                                                              |
| ---- | -------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------- |
| P-01 | SearchForm 查询表单        | `Form + Field + Grid + Toolbar`                     | 展开/收起；条件持久化到 URL；重置；常用条件；提交只触发一次查询；移动端改为抽屉。 |
| P-02 | EditableTable 可编辑表格   | `Table.editMode + Form`                             | 行级校验；批量粘贴；合计；新增/删除确认；错误定位到单元格；服务端保存与乐观更新。 |
| P-03 | EntityPicker 实体选择      | `Select + OptionsSource.adapter`                    | 远程搜索；最近使用；已选回显；权限过滤；分页；空态；单选/多选同一契约。           |
| P-04 | UserPicker 人员选择        | `EntityPicker(user) + Tree(org)`                    | 组织树；角色过滤；排除人员；在线状态可选；最近联系人。                            |
| P-05 | PermissionTree 权限树      | `Tree(checkable) + Field`                           | 父子联动与半选；资源-操作两级；搜索；全选；权限元数据。                           |
| P-06 | AddressField 地址字段      | `Select(cascade) + TextInput + Checkbox`            | 国家/省市区；邮政编码；默认地址；手动输入；时区。                                 |
| P-07 | IdentifierInput 标识符输入 | `TextInput(format) + validator registry`            | IBAN、SWIFT/BIC、税号、VIN、IMEI、E.164、车牌；校验位；分段显示；粘贴清洗。       |
| P-08 | AmountInWords 金额大写     | 格式化函数，不是控件                                | `Decimal` 输入；币种；小数；多语言；只读展示。                                    |
| P-09 | DataImportWizard 导入向导  | `Wizard + Upload + Table + StateView`               | 模板下载；字段映射；校验预览；错误行导出；分批提交；失败回滚。                    |
| P-10 | StepForm 分步表单          | `Wizard + Form + Fieldset`                          | 步骤校验；草稿；返回保留值；完成汇总；移动端单列。                                |
| P-11 | SettingsPage 设置页        | `Page + Tabs + Form + Fieldset`                     | 分区；保存/重置；脏检查；权限；危险区二次确认。                                   |
| P-12 | LoginFlow 登录             | `Form + TextInput + SecureInput + OTPInput + Alert` | 多因子；错误与锁定；记住设备；SSO；无障碍与自动填充策略。                         |

## 2. 企业与行业模式

| ID   | 模式                           | 组合                                                           | 要点                                                                |
| ---- | ------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| P-13 | ApprovalFlow 审批流            | `Steps + Timeline + FlowDesigner.readonly`                     | 节点状态；意见与附件；加签/转办；双人复核；与流程设计器共享图模型。 |
| P-14 | AuditTrail 审计追踪            | `Timeline + DiffViewer + Descriptions + Overlay(changeReason)` | 字段级前后值；原因码；哈希链；不可篡改；权限与脱敏。                |
| P-15 | InvoiceViewer 发票/回单        | `Card + Descriptions + Table + Statistic + DocumentViewer`     | 打印；脱敏；下载权限；水印；二维码验真。                            |
| P-16 | KYCForm 实名认证               | `Wizard + Upload + MediaCapture + SecureInput + EntityPicker`  | 分步；证件识别；活体；制裁名单；草稿；合规留存。                    |
| P-17 | TransferForm 转账              | `Form + EntityPicker + NumberInput + Popconfirm + OTPInput`    | 付款/收款账户；金额大写；手续费；限额；二次确认；回单。             |
| P-18 | TransactionTimeline 交易时间线 | `Timeline + SensitiveValue + Statistic`                        | 按日分组；借贷方向；余额；脱敏；导出。                              |
| P-19 | RiskRating 风险评级            | `Rating + Progress + Badge`                                    | 分级色 + 文本；解释因子；只读；历史对比。                           |
| P-20 | ReconciliationPanel 对账       | `Splitter + Table + DiffViewer + Toolbar`                      | 左右对账；差异高亮；批量匹配；导出；审计。                          |
| P-21 | NetworkAlarmPanel 网络告警     | `TopologyGraph + Chart + Table + Badge`                        | 告警聚合；实时补丁；暂停；过期标记；下钻；确认。                    |
| P-22 | Customer360 客户视图           | `Page + Tabs + Descriptions + Timeline + Table`                | 概览/交易/工单/关系；权限；敏感值；时间线。                         |
| P-23 | PlanSelector 套餐选择          | `Grid + Card + RadioGroup + Statistic`                         | 套餐对比；价格精度；促销；可用性；移动端横滑。                      |
| P-24 | UsageMeter 用量                | `Progress + Statistic + Chart`                                 | 用量/配额；超额；周期；单位；趋势。                                 |
| P-25 | PipelineBoard 销售漏斗         | `Kanban + Statistic`                                           | 阶段；金额合计；拖拽更新；WIP；权限。                               |
| P-26 | BOMEditor BOM 维护             | `Tree + Table.editMode`                                        | 层级；版本；用量 `Decimal`；替代料；展开；成本汇总。                |
| P-27 | OrderLinesEditor 订单明细      | `Table.editMode + NumberInput + EntityPicker`                  | 主子表；行金额 `Decimal`；税额；折扣；库存校验；删除确认。          |
| P-28 | POSCheckout 收银               | `Keypad + NumberInput + Table + OTPInput`                      | 大字号；离线；扫码；支付确认；打印小票；柜员权限。                  |
| P-29 | Dashboard 仪表盘               | `Grid + Statistic + Chart + Table`                             | 卡片布局；响应式；时间范围；刷新；权限；图表回退。                  |
| P-30 | SensitiveReveal 敏感值揭示     | `SensitiveValue + Overlay(reason) + AuditTrail`                | 揭示原因；权限；超时；复制/导出审计；水印。                         |
| P-31 | FilePreview 文件预览           | `Overlay + DocumentViewer/ImageViewer/MediaPlayer`             | 类型分派；下载权限；水印；打印。                                    |

## 3. 移动与导航模式

| ID   | 模式                          | 组合                                           | 要点                                                  |
| ---- | ----------------------------- | ---------------------------------------------- | ----------------------------------------------------- |
| P-32 | MobileListDetail 移动列表详情 | `Page + List + PullToRefresh + InfiniteScroll` | 列表-详情；返回保留滚动；缓存；空/错/加载；触控目标。 |
| P-33 | IndexList 索引列表            | `List + Sticky + ScrollArea`                   | 字母索引；吸顶分组；快速定位；联系人模式。            |
| P-34 | TabBarNavigation 底部导航     | `TabBar + Page`                                | 主导航；徽标；安全区；凸起按钮；状态保留。            |
| P-35 | OnboardingTour 新手引导       | `Popover + Steps`                              | 目标高亮；跳过；键盘；读屏；只显示一次。              |

## 4. AI 与反馈模式

| ID   | 模式                        | 组合                                      | 要点                                          |
| ---- | --------------------------- | ----------------------------------------- | --------------------------------------------- |
| P-36 | ConversationList 会话列表   | `List + TextInput(search) + DropdownMenu` | 分组；未读；置顶；重命名；删除；搜索。        |
| P-37 | ReasoningPanel 推理面板     | `Collapsible + StreamingText`             | 默认收起；耗时；流式；可停止播报。            |
| P-38 | HumanInTheLoop 人机确认     | `Overlay + Form + Toolbar`                | approve/deny/edit；超时默认；队列；焦点陷阱。 |
| P-39 | NotificationCenter 通知中心 | `Overlay + List + Badge`                  | 已读/未读；分组；批量；实时；深链接。         |
| P-40 | GlobalSearch 全局搜索       | `CommandPalette + EntityPicker`           | 全局命令；最近；分组；键盘；空态。            |
| P-41 | PrintPreview 打印预览       | `Overlay + DocumentViewer + Toolbar`      | 分页；纸张；缩放；水印；脱敏；打印权限。      |

## 5. 模式的写法

每个模式在实现时必须有：

1. **名字与语义**：它解决什么业务问题，什么时候不该用它。
2. **组合清单**：用了哪些控件、预置、能力契约。
3. **值协议**：整体输入/输出是什么（如 `OrderLine[]`），而不是内部控件的值。
4. **状态**：加载、空、错误、脏、提交中、成功、部分成功。
5. **权限与脱敏**：哪些字段可见、可读、可编辑、可导出。
6. **可访问性**：整体 role、焦点顺序、错误汇总、键盘路径。
7. **平台适配**：桌面与移动端的布局差异、降级等级。
8. **测试**：至少覆盖主路径、错误路径、权限路径、移动路径。

模式是文档与配置的单位，不是运行时的控件。实现上它可以是：

- 一段 JSON schema 预置（低代码场景）。
- 一个 React 组合组件（应用场景）。
- 一个 `presets` 注册项（不新增控件名）。

## 6. 反模式

| 反模式                | 问题                 | 正确做法                                   |
| --------------------- | -------------------- | ------------------------------------------ |
| 把模式注册成新控件    | 清单膨胀，属性面重复 | 用 `presets` 或组合 schema。               |
| 模式内部私藏表单状态  | 双事实源             | 复用 `FormStore` 与 `FieldContext`。       |
| 模式自己实现弹层/焦点 | 与 `Popup` 分叉      | 复用 `Overlay`/`Popover`。                 |
| 模式自己实现脱敏      | 合规不一致           | 复用 `SecurityPolicy` + `SensitiveValue`。 |
| 模式自己实现分页/选择 | 与 `DataSource` 分叉 | 复用 `DataSource`。                        |
| 每个行业复制一套模式  | 维护爆炸             | 参数化 + 适配器 + 权限策略。               |
