# arm12 MA2.1 开放式对抗审计 · Round 03（i18n bypass 第三轮深挖）

> 日期：2026-12-12 · 执行：fresh sub-agent（arm12 MA2.1 工作项，round 3）
> 方法论：`docs/skills/open-ended-adversarial-review-prompt.md`
> 去重背景：round-01（F1-F5）、round-02（R2-F1-R2-F5）、arm11（D1-D4 / R2-1-R2-3）、arm10 AR10-03。本轮只报前两轮未覆盖的新实例、新根因、新影响面。

## 本轮切入视角（按任务指令逐角度）

flux-print-core 剩余文件；spreadsheet-core / word-editor-core / flow-designer-core 成品字符串；flux-core / flux-formula / flux-compiler 校验错误消息进表单 UI 的链路；flux-renderers-data / basic / content 的 column / tooltip / empty-state 字面量；ui 包 pagination 与日期选择器 i18n；confirm-dialog 按钮文案；孤键修复陷阱（活键/死键兄弟对）；locale 值级结构分叉（占位符对称性 + 全角/CJK 混入）。

## 已核对为非问题/已覆盖的（防复报锚点）

- **flux-print-core 剩余文件**（print.ts / render-html.ts / export-pdf.ts / unit.ts / barcode.ts）：CJK 命中全部为注释；无用户可见字符串。print-core 的 bypass 面确已收敛于 validate.ts/bind.ts/layout.ts/schemas.ts（F1 + R2-F1 已立案）。
- **spreadsheet-core / word-editor-core / flow-designer-core**：CJK 命中均为注释（formula-engine.ts 的 `#ERROR!` 系返回值是电子表格行业约定标记串，非自然语言文案）。R2-F2 已备案的 dispatcher `Error.message` 通道是这些英文 Error 串的唯一用户出口，根因已立案，不另立。
- **locale 值级结构分叉（比任务要求的 30 键抽查更强：全表扫描）**：独立 eval 解析器逐键比对 zh-CN 与 en-US 全部 1896 键的 `{{占位符}}` 集合——**零分叉**；en-US 值中 CJK 字符与全角标点（\u3000/\uFF01-\uFF5E/\u3001/\u3002/「」）**零命中**。key 集合对称（round-01）+ 值占位符对称（本轮）+ 值语言纯度（本轮）三个维度全部干净。
- **confirm-dialog 按钮文案**：`packages/flux-react/src/dialog-host.tsx:97-111` `resolveConfirmButtons` 的 confirmLabel/cancelLabel 走 `t('flux.common.confirm'/'flux.common.cancel')`，双 locale 均注册。已接线，非问题。
- **ui 包 pagination**：`packages/ui/src/components/ui/pagination.tsx:76-161` 全部默认文案（first/last/previous/next/morePages）走 `t('flux.pagination.*')`，aria-label 亦随 text 参数。已接线。
- **ui 包日期选择器**：`packages/flux-renderers-form/src/renderers/date/date-field-control.tsx:24-26`、`date-range-renderer.tsx:37` 均按 `i18n.language` 前缀切换 react-day-picker 的 zhCN/enUS locale——跟随应用语言，非问题（仅支持 zh/en 双语是全仓 locale 表的既有边界，非本轮缺陷）。
- **ui 包组件可见文本**：全组件扫描，唯一硬编码是 json-viewer 的 "JSON"/"YAML" tab 标签（技术串，豁免）。F5 登记的 ui 双 t() 通道残差不重复。
- **flux-renderers-data / basic / content / scheduling / dashboard / graph / map / 3d / ai 的 CJK 字面量**：生产串零命中（仅注释 + industrial 已立案的 description 混排）。pagination/selection/empty-state（`flux.common.noData`、`flux.batchBar.*`、`flux.pagination.*`）全部走 t 且 key 活跃。
- **flux-form / form-advanced / layout / mobile 生产串**：唯一命中是 input-table 注释，非问题。

## 发现条目

### [R3-F1] print-renderers 侧的默认数据值硬编码中文：画布表格兜底列头 '列' + 新建文本元素默认内容 '文本'——R2-F1 '未命名模板' 类在 renderers 包的两个新实例（P3 / 确证）

- `packages/flux-print-renderers/src/renderer-definitions.tsx:30` — 画布表格元素在 `columns` 为空时兜底 `[{ label: '列' }]`，en 宿主画布上空表格渲染中文表头"列"。
- `packages/flux-print-renderers/src/schemas.ts:65` — `createElement('text')` 默认 `text: '文本'`：设计器每次插入文本元素的初始画布内容就是中文"文本"，en 宿主同样裸露。
- 与 R2-F1 `schemas.ts:238` '未命名模板' 同根因（默认数据值，code→key 映射修不了，需走 t 或宿主传入），但位于**另一个包**（print-renderers 而非 print-core）、消费点是画布直接渲染而非诊断面板——R2-F1 的修复立项若只扫 core 包会漏掉这两处。
- 信心：确证（两处生产串 + 画布渲染链路直读）。

### [R3-F2] print-inspector 聚合选项标签 'Sum/Count/Avg/Min/Max' 硬编码英文且无 key 可接——"同文件两套约定"的 inspector 选项列表新形态（P3 / 确证）

- `packages/flux-print-renderers/src/print-inspector.tsx:416-420` — 表格列聚合下拉的 5 个选项 `label: 'Sum'|'Count'|'Avg'|'Min'|'Max'` 为字面量。该文件其余 85 处均走 `t('flux.print.*')`；locale 已注册 `flux.print.table.columnAggregate`（下拉框标题）、`aggregateNone`，但**这 5 个选项值没有对应 key**——与 round-01 F1 "译文备好未接线" 相反，这里是"壳已接线、叶子选项无 key 可用"，zh 宿主 inspector 显示英文选项词。
- 同族小实例：`packages/word-editor-renderers/src/dialogs/chart-dialog.tsx:46` — chartConfig `label: 'Value'`，recharts 图例在 zh 宿主对话框预览里显示英文。
- 为什么值得关心：选项列表（`{ value, label }[]`）是 R2-F2（showToast 分支）之外的第三个"同文件混合"通道；`check:i18n-keys` 对 label 字面量不设防。修复需同时加 key（en 'Sum' / zh '求和' 等 5 键）+ 改调用点，比普通接线多一步。
- 信心：确证（locale 双表 grep 无对应 key；调用点无 t 包裹）。

### [R3-F3] 观察（低severity，登记不立案）：两处"作者内容 vs UI chrome"边界模糊的英文标签面

- `packages/page-designer-renderers/src/designer-registry.ts:30-42` — 新建字段模板默认 label（'Input'/'Number'/'Select'/'Checkbox'/'Checkboxes'/'Radio'/'Textarea'/'Switch' 等 ~10 条）：插入后即出现在画布与表单 UI 上，zh 宿主初始为英文。可辩解为"作者可编辑的初始内容"（与 AMIS 惯例一致），与 R3-F1 '文本' 同构但语义上更接近脚手架内容——建议修复 R3-F1 时一并裁决这一类的归属约定。
- `packages/spreadsheet-renderers/src/spreadsheet-grid/use-context-menu-actions.ts:81,129` — `beginTransaction({ label: 'Delete rows'/'Delete columns' })` 为事务标签，当前仅入 undo 栈、未见直接渲染为用户可见文本；若未来 undo 历史面板可视为潜伏面。
- 信心：很可能（registry 默认值的消费链确证；事务标签的用户可见性未找到渲染点，按潜伏登记）。

## 总评

1. print 设计器的 i18n 缺口在前三轮后仍能以"新包 + 新通道"持续溢出（本轮 R3-F1/R3-F2 都是 print-renderers，此前 rounds 只扫了 print-core 与 print-designer 壳）。**修复立项必须以"print 全家族文件清单"为 scope 输入，不能以"已立案文件清单"为 scope**——这是本目录三轮审计反复验证的模式。
2. "同文件两套约定"（R2-F2 showToast 分支、本轮 R3-F2 inspector 选项列表）提示约定缺失比单点 bug 更根本：凡是 `{ value, label }` 选项数组与 action args 里的成品字符串，管道层与门禁层均无 i18n 语义。
3. 值得正面记录的进展：locale 表在 key 对称、值占位符对称、值语言纯度三个维度全绿（本轮全表验证），核心运行时（flux-core/formula/compiler/runtime）与 ui 基础组件（pagination/confirm/日期选择器）已全面接线——残余缺口集中在 designer/print 系的"默认值与选项列表"长尾。

## 盲区自评

- R3-F1 的 '列' 兜底只在 columns 为空时触发（新建表格元素的默认 columns 恰为空数组，故插入即现症，但未做实机画布截图取证）。
- 事务标签（R3-F3）的用户可见性只做了正向 grep（未找到渲染点），若有 devtools/undo 面板间接消费则升级。
- description 元数据（R2-F3 已立案）本轮只复核了 content/ai 新包仍为纯英文（属该案登记的约定空白），未重扫 pivot 簇是否增长。
- 未复查 e2e/console/dev 面（延续前轮豁免）；未验证 `check:i18n-keys` 对 `{ value, label }` 数组形态的实际扫描行为（推断为不可见，依据是 gate 只匹配字面 `t('flux.*')` 使用态）。
