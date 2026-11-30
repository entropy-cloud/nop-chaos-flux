# arm3 MA3 复杂页面 UI/UX 审计报告（MA3.1–MA3.4 合并报告）

> Status: final
> Date: 2026-12-01
> Method: `docs/skills/ui-ux-audit-prompt.md`（2026-11-30 合并版，维度 A-O）· playground dev server (localhost:5173) + IAB 浏览器实测；视觉判断走截图 + 程序化取证（`evaluate` 读 computedStyle/DOM 状态、真实 CUA 键盘事件）；pass/fail 全部程序化取证，截图仅作视觉走查输入。
> Scope: MA3.1 designer（flow-designer + taskflow-designer）· MA3.2 scheduling（gantt/kanban/calendar）· MA3.3 complex-pages（standard-crud + Sundial 工作台 + 侧栏 64 页清单）· MA3.4 office（spreadsheet + report-designer，light/dark 双态）
> 覆盖口径：本轮为 R1 广扫 + 定点深挖；美学盲评协议（P-4）未触发（无"哪个更美观"类结论）；复核阶段由独立 closure audit 抽查。
> 执行者注：MA1/MA2 由并行子代理执行（另有报告）；本报告由主会话执行。

## 发现汇总

| ID           | 级别 | 维度  | 面                            | 一句话                                                                                                    |
| ------------ | ---- | ----- | ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| P0-MA3.1-001 | P0   | O/A/J | flow-designer playground host | 节点库点击添加后 undo/redo/restore/save 永久 disabled、Ctrl+Z 无效、脏标不翻转——编辑回路断链              |
| P1-MA3.3-001 | P1   | H/L   | complex-pages 弹窗            | 新增弹窗打开后焦点不进入 dialog（activeElement=BODY），关闭后亦无焦点归还                                 |
| P2-MA3.2-001 | P2   | B/C   | gantt 表头                    | 列头字符级换行（START→"STAR T"、DAYS→"D AY S"、DEPENDENCIES→"DEPE NDENCIE S"）+ 日期列全部截断为 "2026-…" |
| P2-MA3.2-002 | P2   | F     | kanban 筛选条                 | 标签筛选 chips 重复（前端 ×2、P1 ×2、联调 ×2；程序化计数证实）                                            |
| P2-MA3.2-003 | P2   | C/O   | calendar 月网格               | 窄格事件 chip 截断为不可读单字符（"系…"/"设…"），赵六行多处 chip 相互叠压                                 |
| P3-MA3.1-002 | P3   | F     | designer 跨页一致性           | flow-designer 全中文工具栏 vs taskflow-designer 全英文（Back/Save/Undo/Redo），同族双设计器语言不一致     |
| P3-MA3.4-001 | P3   | B     | spreadsheet dark              | dark 态行列表头与网格区色阶条带轻微不连续；可读性尚可                                                     |

## 发现明细

### [MA3.1-001] flow-designer host 编辑回路断链（P0）

- **现象**：`#/flow-designer`（工作流 tab，schema `workflow-designer-schema.json` 驱动）节点库点击「添加任务节点」后：画布 6→7 节点（属性面板 "7 个节点 6 条连线" 证实 mutation 生效），但工具栏 撤销/重做/恢复/保存 四按钮 **保持 disabled**（`disabled: true` 逐按钮实测）；真实 CUA 键盘 Ctrl+Z 无效（节点数不回落）；状态徽标恒「已保存」（脏标不翻转）。
- **对照**：`#/taskflow-designer`（Graph tab）同操作后 Undo/Save 均 ON——同族 host 正常，缺陷锁定 flow-designer playground host 路径。
- **代码定位（执行者读码）**：core 路径正确——`addNodeCommand`（`packages/flow-designer-core/src/core-node-commands.ts:76-80`）无事务时 `pushHistory()` + `historyChanged` 事件；snapshot 缓存快路径正确比较 canUndo（`core/snapshot.ts:92`）；`flow-designer-renderers` 包级测试全绿（exit 0）。schema 驱动工具栏按钮 disabled 表达式 `"disabled": "${!canUndo}"`（`workflow-designer-schema.json:734`），而 DesignerToolbarContent 的 `canUndoOverride` 修复（r2 R3.1，`designer-page-body.tsx:406`）只覆盖内置工具栏组件——schema host 的 `canUndo` 作用域数据链路（`buildDesignerScopeData` → status publication → 表达式求值）未随 `historyChanged` 反应。精确断链环节待修复 plan 以失败测试定位。
- **严重性**：P0（核心编辑回路：用户做出的修改既不能撤销也不能保存/感知脏态）。
- **处置**：即时通道——MR0/MR 修复 plan（含先红后绿判别测试）。

### [MA3.3-001] 新增弹窗焦点不迁移（P1）

- **现象**：standard-crud「新增」打开 dialog 后 `document.activeElement === BODY`（程序化读取）；维度 H「焦点落点正确」不过。Esc 可关闭（关闭后焦点仍 BODY）。空表单提交校验完整（"姓名/邮箱/性别不能为空" 三条齐现）。
- **证据**：evaluate 读取 role=dialog 与 activeElement；CUA Escape。
- **建议**：Dialog 打开时 focus 落首个可交互元素、关闭归还触发元素（radix Dialog 默认行为，疑自研弹窗桥未接 focus 管理）。

### [MA3.2-001] gantt 表头字符换行（P2）

截图证实 START/END/DAYS/DEPENDENCIES 列头逐字符断行；日期列统一截断 "2026-…"。建议 `whitespace-nowrap` + 最小列宽或 title 提示。

### [MA3.2-002] kanban 筛选 chips 重复（P2）

程序化计数：前端/P1/联调 各 ×2。去重即可。

### [MA3.2-003] calendar chip 截断与叠压（P2）

窄格 chip 显示单字符 + 省略号（"系…"）；赵六行年假族 chip 相互叠压（截图坐标佐证）。建议同格多事件堆叠布局或 min-width + overflow 提示。

## 已核干净（负面清单）

- standard-crud：批量删除未选态正确 disabled（opacity 0.5）；弹窗按钮齐备（取消/保存/关闭 + 关闭钮）；必填校验三字段齐现且不关弹窗。
- kanban：空列有明确拖拽引导（"拖拽卡片到此处" 虚线区）；列头计数与卡片数一致。
- sundial 工作台：压力 rail、五分组折叠、圆形 checkbox、彩色标题渲染完好（复刻保真度高）。
- spreadsheet：公式列（Total/Average）计算正确（405/295/425/320/1445/112.5）；light/dark 双态可读。
- report-designer：字段源 4 字段 + 检查器空态引导文案明确；主题全局持久（跨页 dark 保持）——主题一致性 F 维度过。
- calendar：图例四色齐备；今日导航/月周切换控件可见。

## Deferred（P3，不立项）

- P3-MA3.1-002 双设计器语言一致性。
- P3-MA3.4-001 spreadsheet dark 色阶条带。
- 未覆盖面披露：MA3.3 的 64 页复刻 corpus 仅走查 2 页代表面（standard-crud + sundial）；MA3.4 word-editor 未走查（时间盒）；维度 N（视觉原创性）与 G（设计器 overlay 深查）未完整执行——留待下一轮或人审抽样。
