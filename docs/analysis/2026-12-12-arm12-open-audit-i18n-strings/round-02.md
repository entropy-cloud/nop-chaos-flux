# arm12 MA2.1 开放式对抗审计 · Round 02（i18n bypass 第二轮深挖）

> 日期：2026-12-12 · 执行：fresh sub-agent（arm12 MA2.1 工作项，round 2）
> 方法论：`docs/skills/open-ended-adversarial-review-prompt.md`
> 去重背景：round-01（F1-F5）、arm11（D1-D4 / R2-1-R2-3）、arm10 AR10-03。本轮只报 round-01 未覆盖的新实例、新根因、新影响面。

## 本轮切入视角

- 「core 产消息 → renderer 消费」跨包链路扫描（F1 同族在 print-core 其他文件 + 其他 core/designer 包的扩散面）——用注释剥离后的字符串字面量扫描器（`_tmp/cjk-scan.mjs`，区分块注释/行注释与字符串）扫全部未覆盖包。
- toast/alert/confirm 通道（env.notify 的 message 从哪来、是否过 t）。
- `authoring.description` / field `description` 元数据的 UI 消费链（page-designer inspector）。
- 日期/数字格式化的 locale 来源一致性。
- aria-label 硬编码扫描（非 t() 形态）。
- flux-i18n 语言检测/fallback 复核。
- count 传参调用点 × 模板占位符交叉核对（F3 的互补面）。

## 已核对为非问题/已覆盖的（防复报锚点）

- **flux-renderers-mobile**：pull-refresh/infinite-scroll/notice-bar/number-keyboard/action-sheet/wheel-picker-popup 的全部中文串均为 `t(key, { defaultValue: '中文' })` 形态且 key 已注册——defaultValue 惰性，不构成 bypass（arm11 round-01 结论复测成立；defaultValue 死代码形态已由 round-01 F2 记录，不另立案）。
- count 传参 28 个 key 的模板全部含 `{{count}}` 占位符（逐条核对 en-US locale），无"F3 互补型"（传 count 但模板无占位符）现症；复数后缀缺失已由 F3 立案。
- flux-core / flux-runtime / flux-action-core / flux-compiler / flux-formula 非测试源：中文字符串仅 `amount-in-words.ts`（zh-CN 专属业务功能，locale 不符时返回空串，设计使然）。
- word-editor-core / flow-designer-core / page-designer-core / report-designer-core / editor-core / flux-code-editor / nop-debugger / flux-xlang-debug：中文命中为注释、dev-warn/console 面（pivot-option/pivot-events/pivot-renderer 的 console.warn、nop-debugger why-report、xlang-debug 连接状态标签）——按 dev-only/debug 面自我豁免，不立案。
- playground（apps/playground）showToast 示例文案：dev-only，豁免。
- flux-i18n 语言检测：无自动 navigator.language 检测，host 显式 init + 惰性默认 zh-CN + [WA-i18n-001] 重复 init 护栏（arm11 R2-2 已覆盖），fallbackLng=zh-CN 在双表对称前提下无症状。不另立案。

## 发现条目

### [R2-F1] flux-print-core 中文消息不止 validate.ts：bind.ts（10 处）+ layout.ts（1 处）+ schemas.ts 默认模板名同走 diagnostics/设计器通道——F1 的影响范围实为 ~26 处而非 15 处（P2 / 确证，F1 的新实例 + 影响面扩张）

- `packages/flux-print-core/src/bind.ts:201,212,220,265,279,287,309` — 7 处诊断消息硬编码中文（'单元格求值失败：…'、'表达式语法错误：…'、'table source 表达式非法：…' 等），连同 :231-232 的表达式警告共 10 处，`diagnostics.push({ level, code, message })` 与 validate.ts 同构。
- `packages/flux-print-core/src/layout.ts:143` — 排版上限警告 `PRINT_LAYOUT_PAGE_LIMIT`（'分页达到上限 N 页，剩余内容未输出'），同一 diagnostics 通道。
- `packages/flux-print-core/src/schemas.ts:238` — `createEmptyPrintTemplate(name = '未命名模板')`：新建打印模板的默认名称是数据字段（template.name），en 宿主画布/标题栏直接显示中文模板名。与 F1 不同根因：这不是校验消息，是**默认数据值**，code→key 映射方案修不了它，需要默认名走 t() 或由宿主传入。
- 消费侧同 F1：`print-designer.tsx:189-215` 诊断面板原文渲染 `diagnostic.message`。
- **对 round-01 F4 的修正（重要）**：F4 称 `flux.reportDesigner.*` ~14 键全死——复核后 `undo/redo/preview/stop/save` 5 键经 `report-designer-toolbar.tsx:154,162` 的动态 `t(item.label)` **是活键**（F4 的全键包含匹配为何未命中待查——toolbar-defaults.ts:15-51 明文含这些 key 字符串）；`ready/running/saving/saveFailed/saved` 等仍为零引用死键。F4 的 171 总量应下调，且其"flux.reportDesigner.\* 整族报废"表述需更正为部分报废。
- 信心：确证（逐文件行号核对；diagnostics 通道与 F1 消费点相同）。

### [R2-F2] showToast/confirm/alert 通道无 i18n 约定：message 是成品字符串直入 env.notify，中英双向裸奔，且与同文件已接线的 t() 形成自相矛盾（P2 / 确证，新根因）

round-01 覆盖了"校验/诊断消息"通道，本轮确证**用户级 toast/confirm 通道**是同构但独立根因的缺口：

- **生产侧硬编码中文**：`packages/report-designer-renderers/src/report-designer-toolbar-defaults.ts:51` — 保存按钮的 `then: [{ action: 'showToast', args: { message: '已保存', level: 'success' } }]`。en 宿主点保存会弹中文 toast。而 `flux.reportDesigner.saved = 'Saved'/'已保存'` 在双 locale 均已注册（en-US.ts:1096 / zh-CN.ts:1087）且**零消费**——又是"译文备好从未接线"，且恰是 round-01 F4 说的假解药键：修复者搜到 `saved` 键最容易，但 `showToast` 管道根本不解析 message-key。
- **管道侧硬编码英文**：`packages/flux-runtime/src/action-adapter.ts:345`（showToast 缺省 `: 'Action completed'`）、`:355`（confirm 缺省 `: 'Are you sure?'`）——zh 宿主缺 message 参数时看到英文。**同文件** :394,398,422,425-431,439 的 download/copy/print 失败通知已经走 `t('flux.action.*')`——同一 switch 内两套约定并存，证明 i18n 通道在管道侧可用、只是 showToast/confirm 分支没接。
- **dispatcher 侧**：`packages/flux-action-core/src/action-diagnostics.ts:58-66,116` 与 `action-execution.ts:226` — `describeActionFailure` 把未处理 action 错误的 `Error.message`（flux-runtime/action-core 产的全英文串，如 'Source not found: X'）原文 `env.notify('error', …)` 弹给最终用户；数组聚合还硬编码全角 `join('；')`（:65）——英文消息里夹中文分号。错误文案是否应 locale 化可以争论，但"用户可见 toast 通道存在双语双向裸奔 + 同文件两套约定"是结构性事实。
- 为什么值得关心：这是 AGENTS.md「跨包传递的用户可见消息必须传 key+params」约定（round-01 总评建议）的第二个证据面；`showToast` 是 schema 作者高频动作，任何 schema 里写的 message 都会绕过 locale——除非给管道加"message 若匹配 `flux.*` key 则走 t"的约定并写进 flux-guide。
- 信心：确证（管道/生产/locale 三侧行号核对）。

### [R2-F3] renderer 定义元数据（authoring.description / field description）硬编码中文/中英混排，page-designer inspector 原文渲染——第三个 bypass 面，F1 同构但通道不同（P2 / 确证）

- 消费侧：`packages/page-designer-renderers/src/inspector-panel.tsx:392-394` 原文渲染 `field.description`；`inspector-field-model.ts:85` 从 propContracts/定义记录直读 description。即 renderer 包定义里的 description 元数据是**设计器 UI 的用户可见文案**（inspector 说明文字），不走任何 t()。
- 中文实例簇：`packages/flux-renderers-pivot/src/pivot-renderer-definitions.ts:154,163,190,218,256,266,285,303,334` — ~9 条纯中文 description（'直接数据入口（对象数组）。与 source 互斥…'、'行维度：字符串或 { dimensionKey, … } 对象。'等），同对象的 `displayName` 却是英文（'Records'/'Row Dimensions'）——en 宿主 inspector 同一面板里英文字段名 + 中文说明；zh 宿主英文字段名 + 中文说明（displayName 无中文）。双语各缺一半。
- 中英混排实例：`packages/word-editor-renderers/src/renderers.tsx:36`（'Serialized document JSON (primary, P3.2 裁决③).'——工程裁决编号泄漏进用户可见 description）、`packages/flux-renderers-industrial/src/editor/renderer-definitions.ts:371-372`（同款 '…(scada-editor:sessionChange)' 倒是纯英文，可豁免；word-editor 的 'P3.2 裁决③' 是混排实锤）。
- 为什么值得关心：这是 F1 的"定义态文案"变体——locale 表里根本没有这批 description 的 key（连死译文都不存在），门禁从两个方向都看不见。量级目前 ~10 条，但 page-designer inspector 是 NEW 包主打面，后续每加一个带 description 的 renderer 都在扩大裸奔面。修复方向：description 约定为 message-key（t(description)），或约定纯英文 + 文档化。
- 信心：确证（消费链两侧行号核对；pivot 簇逐条目视）。范围注：本轮扫描器覆盖了全部 renderer 包，纯中文 description 簇集中在 pivot；混排/工程编号泄漏散见 word-editor。

### [R2-F4] 数字格式化 locale 来源三种约定并存：FORMATNUMBER 公式硬编码 'en-US'、stat-tile 跟随 i18n.language、chart/ai-token 跟随浏览器（P3 / 确证）

- `packages/flux-formula/src/builtins.ts:203-210` — `FORMATNUMBER` 内置公式 `value.toLocaleString('en-US', …)` 硬编码：任何 locale 下千分位/小数点都是 en-US 形态（fr/de 宿主公式输出 '1,234.50' 而非 '1 234,50'）。
- `packages/flux-renderers-data/src/stat-tile-renderer.tsx:56,186` — `new Intl.NumberFormat(i18n.language, …)`：正确跟随 flux-i18n locale（正面样板）。
- `packages/flux-renderers-data/src/chart-pie.tsx:35`、`packages/flux-renderers-ai/src/renderers/ai-token-usage.tsx:49` — 无参 `toLocaleString()`：跟随**浏览器** locale，与 flux-i18n 的 locale 脱钩（宿主切 en-US、浏览器 zh 时数字格式不随语言切换）。
- 为什么值得关心：同一用户界面上数字格式三种来源（硬编码 en / 应用语言 / 浏览器语言），语言切换时部分组件变部分不变。FORMATNUMBER 还有语义问题：它是公式内置函数，作者无法覆写 locale 参数。修复方向：统一 `getMessageFormatter`/`i18n.language` 通道（stat-tile 已示范）。
- 信心：确证（三处代码形态核对；未做实机渲染取证）。

### [R2-F5] 生产 renderer 面硬编码英文 aria-label 绕过 t()：flow-designer canvas ×2、ding 加节点菜单、sql-result-panel 关闭钮 ×2、print-designer zoom 输入框（P3 / 确证）

- `packages/flow-designer-renderers/src/designer-canvas.tsx:530`（'Flow designer canvas'）、`designer-xyflow-canvas/designer-xyflow-canvas.tsx:440`（同串）、`dingflow/ding-flow-add-node-menu.tsx:85`（'Add node'）；
- `packages/flux-code-editor/src/sql-result-panel.tsx:46,64`（'Close' ×2）；
- `packages/flux-print-renderers/src/print-designer.tsx:152`（'zoom'）。
- 均为字面量 aria-label，不经 t()，读屏用户在 zh 宿主听到英文。量级小但 zero-cost 可修（对应 locale key 大多已有同义键）。另：`packages/ui/src/components/toolbar/undo-redo-controls.tsx:29,38`（'Undo'/'Redo'）目前**无生产消费者**（仅 ui 包自导出），登记为潜伏面。
- 信心：确证（grep 排除 `aria-label={t(` 与表达式形态后全量复核）。

## 总评（最值得关注的 1-3 个方向）

1. **round-01 的"翻译层备好但未接线"形态在本轮扩展到三个新通道**：toast/confirm 管道（R2-F2）、renderer 定义元数据→inspector（R2-F3）、默认数据值（R2-F1 的 '未命名模板'）。共同根因是**"用户可见字符串"的边界从未被定义**：校验消息、toast 文案、字段说明、默认名称各自为政，有的走 t、有的硬编码、有的管道根本无解析能力。建议的落点不是逐处修补，而是立一条可检查的架构约定（跨包消息传 key+params；`showToast.message` 匹配 `flux.*` 时走 t）并给 `check:i18n-keys` 补 description/aria-label 维度的启发式扫描。
2. **F1 的真实量级是 ~26 处而非 15 处**（R2-F1），且修复方案需要拆两种：诊断消息走 code→key 映射（译文已备），默认模板名需单独处理（无译文可接）。print-core 立项时应按此拆分。
3. **round-01 F4 存在需要回修的误报**：flux.reportDesigner.undo/redo/preview/stop/save 是经动态 `t(item.label)` 消费的活键。这同时说明"动态 t(var)"消费形态是死键检测的持续盲区（与 R2-3 门禁盲区同源）——F4 的 ~171 总量建议在修复立项前用 AST 级分析重测。

## 盲区自评

- 字符串扫描器是自写的手写 tokenizer，未处理 JSX text 节点中的中文（arm11 已扫过 JSX 面，风险低）；模板字符串内嵌表达式边界按引号配对，极端嵌套可能漏计。
- inspector-field-model 对 description 的消费只核到 page-designer 一条链；dashboard/flow-designer 的 inspector 是否也渲染 description 未逐面板验证（若有则 R2-F3 影响面更大，方向不变）。
- confirm/alert 的**宿主实现侧**（env.confirm/env.alert 的按钮文案）属 host 责任，本轮未扫 apps/playground 之外的宿主实现。
- 日期格式化只查了 locale 来源一致性，未审 date-utils 的格式模板本身是否 locale 敏感（如 'YYYY-MM-DD' 约定是否对 zh/en 都合理）——判定为设计约定，未立案。
- e2e 实机取证仍然缺失：R2-F2 的 toast、R2-F4 的 FORMATNUMBER 输出都是代码级确证，建议下一轮（或修复立项的 Proof 步骤）落单测钉住 `FORMATNUMBER(1234.5)` 与 showToast 缺省分支的实际输出。
