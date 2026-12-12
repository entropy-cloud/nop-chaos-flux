# arm11 MA2.2 开放式对抗审计 · Round 01（i18n 覆盖 + 文档契约漂移）

> 日期：2026-12-10 · 执行：fresh sub-agent（arm11 MA2.2 工作项）
> 方法论：`docs/skills/open-ended-adversarial-review-prompt.md`；校准：`docs/references/deep-audit-calibration-patterns.md`；去重锚点：`docs/references/reopened-design-decisions-and-audit-adjudications.md`、arm10 `P3-MA2.2-AR10-03`、`check:i18n-keys` 门禁覆盖面。
> WIP 避让：未取证 `docs/architecture/debugger-runtime.md`、`docs/architecture/performance-diagnostics-and-e2e-design.md`。

## 本轮扫描面

- i18n 面：`flux-i18n`（i18n.ts/hooks.ts/locales）、全部 renderer 包 + surface/print/code-editor 的模块级 `t` 消费清单（280 文件）、`useFluxTranslation` 消费清单（28 文件）、zh-CN vs en-US key 集合 diff（各 1471，零差集）、动态 key 构造点、硬编码中/英字符串（JSX 与字符串字面量两轮 grep，注释/测试剔除）。
- 文档契约面：`quick-reference.md`（hooks 表 31 项、helpers 接口、RendererDefinition、lazy-loading、async lifecycle、Package Directory Map、SurfaceRuntime/PageRuntime）、`renderer-env.md` §2 字段全集 vs `flux-core/src/types/renderer-api.ts:220` live 接口、`renderer-runtime.md`（registerRendererReaction / reaction proxy 描述 / retained-channel 表行号锚点）、`form-validation.md`（ValidationScopeRuntime 8 个 API 全部对上 live `runtime.ts:502-533`）。

## 已核对为一致的（防复报锚点）

- quick-reference 全部 31 个 hook 名与 flux-react 导出面一致（含 index.tsx 二级导出的 useRenderFragment/useDebouncedValue/useDebouncedCallback）。
- RendererHelpers 接口块、RendererDefinition、createLazyRendererComponent/createLazyLibLoader、五个 async lifecycle primitive、installBindings/bindComponent/toRendererBindings、SurfaceRuntime/PageRuntime 形状 —— 全部与 live 一致。
- form-validation.md 声明的 validateAt/validateSubtree/validateAll/getFieldState/getScopeState/registerField/notifyFieldHidden/setFieldState 全部在 live（`runtime.ts:142,502,507,512,517,523,528,533`）。
- zh-CN 与 en-US locale key 完全对称（1471 = 1471，双向零差）；`check:i18n-keys` 门禁绿；cron 动态 key（`flux.cron.dow*`/`flux.cron.seg*`）在 locale 已注册。
- renderer 包 JSX 内无未走 t() 的硬编码中文文案（此前疑似命中均为注释）；mobile 包 pull-refresh/infinite-scroll 等全部走 `t(key, { defaultValue })` 且 key 已注册。

## 发现条目

### [D1] 文档契约漂移：frontend-programming-model.md 宣称 renderer message-key 路径"reactive 于 locale 切换 ✅已锁"，live 仅 28/300+ 文件走响应式通道（P2 / 确证）

- 文档侧：`docs/architecture/frontend-programming-model.md:132` —「renderer 层 message-key 查找：`t('flux.*')` / `useFluxTranslation` 解析，**reactive 于组件渲染与 locale 切换（locale 变化触发已挂载组件重算）**……✅ 已锁（已实现 + 已测）」。
- 代码侧：`packages/flux-i18n/src/hooks.ts:17`（响应式 `useFluxTranslation`）消费者仅 28 个文件（print 设计器 4、industrial 16、scheduling barcode-input、data/stat-tile、dashboard editor 4、form 3）；而模块级非响应式 `t`（`packages/flux-i18n/src/i18n.ts:129`，调用时读值但不订阅 locale 变更）消费者约 **280 个文件**，覆盖几乎所有 renderer 包的组件渲染路径（清单见 `packages/*/src` 内 `import { t } from '@nop-chaos/flux-i18n'`）。
- 为什么值得关心：这是 lesson 05 家族（文档声称的行为契约 vs live 形态漂移）的直接实例，且它把 arm10 AR10-03 从"DialogHost 单点观察项"升格为**系统性声明缺口**——文档说"已锁"的契约实际上只对 9% 的调用点成立。任何按此 owner doc 写新 renderer 的贡献者会放心用模块级 `t`，继续放大 AR10-03 族。
- 处置建议方向：要么把 :132 的契约改写为分层表述（hook=响应式、module t=调用时快照、portal 面需用 hook），要么立项把用户可见高频面迁到 `useFluxTranslation`。本审计不改文档本体。
- 信心：确证（双向行号已核）。严重度：P2。

### [D2] 文档契约漂移：renderer-env.md "env 字段全集" 漏掉已实施并已接线的 `resolveImportRevision`（P2 / 确证）

- 文档侧：`docs/architecture/renderer-env.md:16` 状态声明列举"已实施字段为：fetcher / notify / navigate / confirm / alert / functions / filters / importLoader / resolveImportUrl / loadPage / loadDict / hasRole / locale / reportSchemaDiagnostics"——无 `resolveImportRevision`；§2 的接口全文块同样没有该字段。`grep -rn resolveImportRevision docs/ --include="*.md"` **零命中**。
- 代码侧：`packages/flux-core/src/types/renderer-api.ts:259`（`resolveImportRevision?: (...)`，RendererEnv 成员）；接线点 `packages/flux-compiler/src/schema-compiler-helpers.ts:122,129`（import 解析链在运行时真实消费）；类型面另有 `renderer-core.ts:238`、`renderer-compiler.ts:44`。
- 为什么值得关心：renderer-env.md 自我定位为扩 env 的强制前置 owner doc（AGENTS.md 路由），且声称"live 锚点随字段追加下移"——字段追加时文档没有随动，恰好违反它自己声明的维护纪律。INV-2 扩充流程要求新字段过评审留档；此字段在 docs 侧无任何痕迹，无法判断是走了 INV-2 还是绕过了流程。
- 校准对照：不属于 calibration pattern 7（draft doc）——owner doc 声称"目标态全集"且 live 已接线，属现行契约漂移。
- 信心：确证。严重度：P2。

### [D3] i18n 缺口族：validation required 消息绕过 locale key `required: '{{label}} is required'`，三处手拼英文字符串（P2 / 确证）

- locale 侧：`packages/flux-i18n/src/locales/en-US.ts:1583`（zh-CN 对称位同族）已定义模板 key `required: '{{label}} is required'`。
- 绕过点（三处，`message:` 直拼英文，不经 `t()`）：
  1. `packages/flux-renderers-form-advanced/src/composite-field/array-field-scalar-validation.ts:73` — `` `${input.childLabel} is required` ``，其中 childLabel 兜底值来自 `array-field.tsx:444,485` 的硬编码 `'Item'`；
  2. `packages/flux-renderers-form-advanced/src/transfer-renderer.tsx:446` — `` `${schema.label ?? schema.name ?? 'Field'} is required` ``；
  3. `packages/flux-renderers-form-advanced/src/picker-renderer-definition.ts:134` — 同款 `'Field'` 兜底。
- 为什么值得关心：locale key 已存在却有三条渲染路径绕开——中文用户在三个稳定 form 组件（array-field 标量项 / transfer / picker）上会看到英文 "Item is required / Field is required"；且这不是漏注册，是**写死后绕过**，`check:i18n-keys` 门禁结构性看不见（门禁只查 `t('flux.*')` 使用态 key，不查未走 t 的文案）。
- 同族扩散检查：grep `} is required`/`is required'` 全 renderer 面，仅此三处命中（其余为测试/核心包内部错误）。范围封闭。
- 信心：确证（双向行号已核，zh/en key 均在）。严重度：P2。

### [D4] AR10-03 同族新实例清单：portal/浮层渲染面继续使用模块级 `t`（P3 / 观察，引用 arm10 锚点）

arm10 `P3-MA2.2-AR10-03` 只立案了 DialogHost。本轮盘点出同族（module t + portal/独立浮层 + locale 热切换不重渲染）新实例：

- `packages/flux-renderers-mobile/src/wheel-picker-popup.tsx:2,23`（`useGlobalZIndex` 浮层，confirm/cancel 用 module t，:55,63）；
- `packages/flux-renderers-mobile/src/action-sheet.tsx:6,100,181`（同款浮层 + cancel 文案）；
- `packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx:3,405`（`createPortal(overlay, document.body)` 整树 portal；注：宿主 `barcode-input.tsx:19` 已用响应式 `useFluxTranslation`，但 overlay 内部文案通道需逐一核对——overlay 接收的是已求值字符串还是自己调 t 决定其是否入族）；
- `packages/flux-renderers-basic/src/command-palette.tsx:15`（shadcn Command/Radix 内部 portal 面，module t）。

为什么值得关心：arm10 已建议"先盘点 module-t 在 portal 化组件中的分布再决定是否统一"，本清单即该盘点的第一切片；mobile 包 6 个文件全部 module t 是重灾区（其宿主场景恰是 locale 热切换常见移动端）。不重复立案 AR10-03 本体，仅登记新实例分布。
信心：很可能（各文件重渲染触发面未逐一验证，模式与 AR10-03 同构）。严重度：P3。

### [D5] quick-reference Package Directory Map 漏登 15 个 live 包（P3 / 确证）

- 文档侧：`docs/references/quick-reference.md:14-48` "Package Directory Map" 表（32 行）。
- 代码侧：`ls packages/` 共 47 项；不在表中的 15 个：`editor-core`、`flux-print-core`、`flux-print-renderers`、`flux-renderers-3d`、`flux-renderers-dashboard`、`flux-renderers-map`、`flux-renderers-pivot`、`flux-test-driver`、`flux-test-server`、`flux-xlang-debug`、`flux-xlang-lang`、`nop-debugger-ai`、`page-designer-core`、`page-designer-renderers`、`report-designer-nop-report`。
- 为什么值得关心：quick-reference 是 AGENTS.md 指定的"查 API 先读"文件，包图是新人定位代码的第一跳；`page-designer-*` / `report-designer-nop-report` 是 AGENTS.md By-Code-Location 路由里实际会摸到的目录（`report-designer-nop-report` 在 AGENTS.md 表中缺席但会在 live 命中）。至少应补一行"另有 N 个长尾包未列入，见 pnpm-workspace"。
- 信心：确证。严重度：P3。

### [D6] flux-print-renderers 渲染路径硬编码中文兜底 `'列'`，该文件无任何 t() 通道（P3 / 确证）

- 代码侧：`packages/flux-print-renderers/src/renderer-definitions.tsx:30` — `element.columns.length > 0 ? element.columns : [{ label: '列' }]`，兜底列头直接进 `<thead>` 用户可见。同文件无 `t` 导入（包内 palette/inspector/preview/designer 四文件已用响应式 hook，唯 definitions 裸奔）。
- 为什么值得关心：同一包内两种 i18n 纪律并存；en-US 宿主打印空表骨架会显示中文列头。量级小（单点），但属"包内残留"而非"包级未接"。
- 信心：确证。严重度：P3。

### [D7] flux-react workbench-shell 公开组件默认 aria-label 硬编码英文、无 t() 兜底（P3 / 确证）

- 代码侧：`packages/flux-react/src/workbench/workbench-shell.tsx:142,153` — `leftLabel = 'Expand left panel'`、`rightLabel = 'Expand right panel'` 作为公开 props 默认值。
- 为什么值得关心：flux-react 是框架层包，这是宿主直接消费的工作台壳；默认值不接 i18n，宿主不显式传 label 时英文读屏文案进入任何语言环境。与 renderer 包内 aria-label 全线走 `t('flux.*')` 的既有纪律（如 `notice-bar.tsx:298`）不一致。属 widget 自有 UI 默认值问题（calibration pattern 8 不适用——这里没有 schema/宿主受控兜底以外的第三选项，且跨包一致性已破）。
- 信心：确证（可辩护点：宿主可覆盖 props；故仅 P3）。严重度：P3。

## Round 01 小结

7 条：P2×3（D1 文档假契约、D2 owner doc 漏字段、D3 required 消息绕过 locale key）、P3×4。无 P0/P1。文档契约面抽查的其余高频声明（hooks 表、helpers、validation runtime、SurfaceRuntime、lazy-loading、async lifecycle）全部与 live 一致，说明漂移是**点状**而非面状——这正是值得报的形状：漂移集中在"新增字段/新增模式未回写文档"的增量路径上（resolveImportRevision、reactive-t 声明），而非存量契约腐烂。
