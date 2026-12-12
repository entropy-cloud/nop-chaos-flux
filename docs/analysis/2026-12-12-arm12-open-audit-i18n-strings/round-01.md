# arm12 MA2.1 开放式对抗审计 · Round 01（i18n bypass 深挖 + ab8fb14e6 后用户可见字符串增量）

> 日期：2026-12-12 · 执行：fresh sub-agent（arm12 MA2.1 工作项）
> 方法论：`docs/skills/open-ended-adversarial-review-prompt.md`
> 去重锚点：arm11 `D1/D2/D3`（及 round-02 R2-1/R2-2/R2-3）、arm10 `P3-MA2.2-AR10-03`、`docs/audits/arm11-index.md` Deferred 区。本轮不重复 D3 已立案的三处 `${label} is required`、不重复 cron 动态 key 未注册、不重复 AR10-03 module-t portal 族。

## 本轮切入视角

契约考古学家（t()/defaultValue/locale 表三方之间谁承诺了什么）+ 死代码清道夫（locale 定义态 vs 使用态双向差集）+ 增量审查（ab8fb14e6..HEAD + WIP 工作树的用户可见字符串）。

## 已核对为一致/非问题的（防复报锚点）

- locale key 对称性复测（独立 eval 解析器，非 gate 同源代码）：zh-CN 1896 = en-US 1896，双向零差集。arm11 "1471=1471" 之后两表同步增长到 1896，对称纪律仍然成立。
- en-US locale 值混入中文：零命中（仅注释）。
- zh-CN 值意外为纯英文：扫描全部 ≥4 字符纯 ASCII 值，命中均为合法技术串（快捷键 Ctrl+Z、`x:{{x}} y:{{y}}`、`X (mm)`、URL 占位等），非复制粘贴事故。
- 动态 key 构造：除 cron 两处（R2-3 已立案）与 DYNAMIC_KEY_MAPS 已注册两文件外，全仓 `t(\`...\`)`/`t(var)` 前缀拼接无新命中。password/cron-error/conditionBuilder 等"疑似 orphan"经全键包含匹配复核均为动态 map 消费，非死键。
- ab8fb14e6..HEAD 增量 + WIP 工作树：唯一代码增量是 flux-test-server cli 超时参数与 performance-table 诊断页 WIP（dialog-edit-locality，dev-only 页面）；无新增用户可见硬编码字符串。i18n 增量面干净。
- `@nop-chaos/ui` 自带 `builtinMessages` 英文兜底表（`packages/ui/src/lib/i18n.ts:1-39`，35 键）——逐一核对 **35/35 全部已在 zh-CN 与 en-US locale 注册**，bridge 接入后中文用户正常取到译文。该双表残差见 F5（低severity观察，不立案为缺陷）。

## 发现条目

### [F1] flux-print-core 校验消息 15 处硬编码中文直入 print-designer 诊断面板，locale 已备好整套 `flux.print.diagnostic.*` 译文但从未接线（P2 / 确证）

- 生产侧：`packages/flux-print-core/src/validate.ts:44-109` — 15 条 `push('error'|'warning', CODE, <中文消息>)`（如 :58 `'elements 必须是数组'`、:67 `` `元素 id 重复：${element.id}` ``、:99 'pageNumber 元素仅允许位于 header/footer 区域'）。
- 消费侧：`packages/flux-print-renderers/src/print-designer.tsx:215` 把 `diagnostic.message` **原文**渲染进诊断列表（code 仅用于 `data-`/key，未做 code→key 翻译映射）；面板壳本身（title/error/warning/locate）走 `t('flux.print.diagnostics.*')`，形成同面板内"壳已 i18n、内容裸中文"的割裂。
- 死译文侧：`packages/flux-i18n/src/locales/en-US.ts:1248` 起的 `flux.print.diagnostic.{PRINT_ELEMENTS_INVALID,PRINT_ID_REQUIRED,PRINT_KIND_INVALID,...}` 全码族 zh/en 双语齐备，但全仓零消费（含动态前缀匹配复核）。
- 与 arm11 D3 的关系与增量：D3 是"key 在、调用点绕过 t 直拼"；本条根因更深一层——**绕过点在生产包（core），翻译层在渲染包（renderers）被跳过且译文表从未接线**，`check:i18n-keys` 门禁对两端都结构性失明（gate 只查字面 `t('flux.*')` 使用态；这批 key 连字面使用都没有，gate 连"缺 key"与"死 key"两个方向都不设防）。en-US 宿主打印设计器校验失败时看到的是成段中文诊断文案，量级 15 条 × 全部校验路径，不是单点残留。
- 信心：确证（生产、消费、死译文三侧行号均已核；code→key 映射缺失经全仓反查）。

### [F2] `defaultValue` 携带运行时插值但 locale key 已注册且无占位符 → 插值永不生效，aria-label 静默丢失 item 名与序号（P2 / 确证）

- `packages/flux-renderers-form-advanced/src/array-item-shared.tsx:187,198,213`：
  ```tsx
  aria-label={t('flux.form.moveUp', { defaultValue: `Move up ${noun} ${index + 1}` })}
  ```
  `flux.form.moveUp/moveDown/remove` 在两语言 locale 均已注册（en `Move up`/zh `上移`，en-US.ts:366 族），i18next 仅在 key **缺失**时才用 defaultValue——因此注册值恒胜出，模板串是死代码；调用点又**没有**把 `noun`/`index` 作为插值参数传给 key。净效果：多行 array-field 的上移/下移/删除按钮读屏文案全部是裸 "Move up"/"上移"，无法区分第几项——作者明明写了带序号的意图，被注册 key 静默吃掉。
- 同族：`packages/flux-renderers-form-advanced/src/upload-field.tsx:646` — `t('flux.form.cancel', { defaultValue: \`Cancel ${entry.name}\` })`，`flux.form.cancel` 注册为 'Cancel'/'取消'，多文件上传队列中每个取消按钮 aria 相同，丢失文件名。
- 为什么值得关心：这是 D3 的镜像缺陷——D3 是绕过 t，本条是"走了 t 但 t 的语义被误解"。任何按此写法复制的新代码都会持续产生"看似 i18n 完备、实际信息退化"的 a11y 回归；且正确修法需要改 locale 模板（加 `{{noun}}`/`{{index}}`）+ 传参 + 删 defaultValue 三步联动，单看任何一步都像已经做完。
- 信心：确证（i18next defaultValue 语义 + 双 locale 注册值 + 调用点无插值参数，三方核对）。

### [F3] 全仓零复数后缀 key：`count` 参数已传但 en-US 模板无 `_one/_other`，英文单数语法破损（P3 / 很可能）

- i18next 在收到 `count` 时优先解析 `key_one`/`key_other` 后缀键，缺失时回退基础键。locale 两表 1896 键中 `_one`/`_other` 后缀**零存在**（grep 全查），而传 `{ count }` 的调用点有 10 处（`designer-inspector.tsx:429-430`、`sql-result-panel.tsx:62`、`diff-file-list.tsx:75-78`、`diff-hunk.tsx:113`、`crud-infinite-scroll-area.tsx:34`、`statistics-renderer.tsx:17`）。
- 现症实例：en-US `flux.codeEditor.resultRows = 'Result ({{count}} rows)'` → count=1 渲染 **"Result (1 rows)"**；`flux.flowDesigner.inspector.nodeCount = '{{count}} nodes'` → "1 nodes"；同族 edgeCount。zh-CN 因中文无复数形态不受影响，问题专属于 en 宿主。
- 为什么值得关心：这是"语言 parity 检查只对齐 key 集合"的盲区产物——arm11 的对称性验证（1471=1471、本轮复测 1896=1896）在 value 形态层面不设防；i18next 的复数回退让缺陷无症状存活到文案上线。若未来加第三语言（ru/ar 等强复数语言），缺后缀键的问题会从"语法瑕疵"升格为"渲染错误"。
- 信心：很可能（i18next 回退行为是标准语义，未跑浏览器逐条截图验证；键/调用点清单为全量 grep）。

### [F4] 死键族：~171 个 locale key 全仓零引用（含整族报废的 flux.toolbar._ / flux.markdown._ / flux.reportDesigner._），其中 flux.form 校验消息族与 live flux.validation._ 形成误导性双写（P3 / 很可能，抽样确证）

- 方法：独立解析 locale（1896 键）后对 packages+apps 非测试源做全键字符串包含匹配（覆盖 ternary/动态 map 形态），再剔除 cron dow/seg 与 conditionBuilder.operators 已知动态前缀族。剩 **~171 键**零引用（约 9%）。
- 抽样确证（grep 零命中，非猜测）：`flux.toolbar.*` 整族 10 键（undo/redo/copy/cut/paste/bold/italic/underline…）、`flux.markdown.*` + `flux.editor.toolbarLabel` 族、`flux.reportDesigner.*` ~14 键（ready/running/saving/saved/saveFailed/…）、`flux.ai.streamingHint/voicePermissionDenied/insertTemplate`、`flux.common.submit/more/unselectAll`、`flux.table.sort/index`、`flux.pagination.goto`。
- 最高危子族：`flux.form.{required,invalidEmail,invalidUrl,minLength,maxLength,min,max}` — live 校验消息实际解析 `flux.validation.*`（`packages/flux-runtime/src/validation/message.ts:16-17` 走 `t('validation.minLength', …)`），flux.form 下的同义键是**死副本**。与 arm11 D3 直接联动：D3 的修复方向是"改用已有 locale key"，而 `required` 恰好存在 `flux.form.required`（死）与 `flux.validation.required`（live）两个候选——按文件行号最近或搜索第一次命中来修的执行者会修到死键上，错误看起来"修好了"（译文存在、门禁绿），实际与运行时校验通道仍不一致。
- 为什么值得关心：gate（`scripts/check-i18n-keys.mjs`）只有 used→defined 单向；defined→used 无检测，死键持续累积且在 D3 类修复中充当"假解药"。量级 9% 也说明 locale 表已进入"只增不删"状态。
- 信心：很可能（检测方法覆盖了已知动态消费形态，但无法排除极冷门的字符拼接构造；抽样 8 族已逐一人工确证为零引用）。

### [F5] 观察（低severity）：`@nop-chaos/ui` 双 t() 通道的长期漂移面（不立案缺陷）

`packages/ui/src/lib/i18n.ts` 维护第二张英文 `builtinMessages` 兜底表 + 自己的无参 `t(key)`；bridge（flux-i18n `bindUiI18n`）按 key 转发。本轮核对 35/35 键双语已注册，无现症。残差三点：(a) 同一 key 两处维护文案，locale 改词后 builtin 变陈旧，无 diff 门禁；(b) ui `t(key)` 签名无 options，参数化/复数 key 走 ui 通道必然降级；(c) ui 内 13 个文件以变量形态调 `t(key)`，`check:i18n-keys` 字面扫描对其不可见（R2-3 门禁盲区的第五个实例形态）。仅登记，不建议本轮处置。

## 总评（最值得关注的 1-3 个方向）

1. **"翻译层已备好但从未接线"是本仓 i18n 缺口的主导形态**（F1 死译文表、F2 死 defaultValue、F4 死键族 9% 同构）：资产在 locale 里、消费端断线，而门禁只在 used→defined 单向设防。下一轮修复立项应优先考虑"接线"类工作（print diagnostic code→key 映射是最完整的一个现成案例：译文、双语言、全部 code 一一对齐，只差一个映射函数）。
2. **校验/诊断消息是绕过重灾区**：arm11 D3（required ×3）+ 本轮 F1（print ×15）+ flux.form 死校验副本，集中在"core/runtime 产消息、renderer 消消息"的跨包链路上。值得立一条架构约定：跨包传递的用户可见消息必须传 key+params，不传成品字符串。
3. **语言质量维度（复数/插值）完全无治理**：F2/F3 都不是"缺 key"而是"key 语义被误用"，现有 check:i18n-keys 门禁对此类结构性失明。

## 盲区自评

- F3 未做浏览器实机渲染取证（i18next 回退行为依据版本语义推断）；若下一轮继续，应先落一枚单测钉住 `t('flux.codeEditor.resultRows', {count:1})` 的实际输出。
- 孤键检测依赖字符串包含匹配，理论上可能漏掉极冷门的字符拼接构造；171 这个数字应视为上限内的估计。
- 未深挖 word-editor/spreadsheet/designer 系大包的内部文案（本轮以 renderer 主链路 + 增量面为主），这些包可能存在 print-core 同款"core 产中文消息"模式。
- 未检查 host 侧（apps/playground replica 页）的 B.2 豁免面是否有超范围的用户可见英文/中文混排。
- e2e/console 面（flux-test-server console app）的字符串按 dev-only 自我豁免，未逐条裁决。
