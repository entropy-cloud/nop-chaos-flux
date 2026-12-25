---
audit-rounds: 0
---

# Flux 样式系统重构 Roadmap

> 目标：在不改变页面语义、交互和业务承载方式的前提下，把 Flux 现有样式资产收敛为一套可覆盖、可继承、可验证的设计系统，并逐步消除复杂页面中重复重建通用控件和绕过变量的 CSS。
> 约束：页面复刻只允许使用 JSON schema + CSS（含 `className`、`classAliases`、页面样式表）；不得为某个复刻页新增 React 控件。
> 依据：`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/container-spacing-design.md`、`docs/references/e2e-test-diagnostic-guide.md`。
> 计划命名空间：`docs/plans/style-system-refactor/`；一个 WI 对应一份 2–6 个 phase 的执行计划。
> 最后更新：2026-12-20（M1/M2 全部关闭；终态后独立消费者任务 `docs/plans/style-system-refactor/post-terminal-remediation-plan.md` 将冻结值收紧 `136/18/31/1841/2496/0/0` → `136/18/27/1841/2484/0/0`——4 处 replication inline-winner `!important` 经 floating-panel token 化 + 页面 schema gap 对齐退役，12 处 light 块 surface 令牌字节级重复删除；20 行 terminal register 行数不变、replication 行 important 4→0。终态裁决其余内容不变：登记制零容忍硬门禁、`terminal-adjudicated-keep`/`normative-approved` 两类别、arbitraryUtilityTokens 1841 永久类豁免无 successor）

## Work Item Status

### M1 — 冻结基线与安全网

- [x] WI1 样式面清单与重构前视觉基线（Owner: `docs/architecture/styling-system.md`, `docs/references/e2e-test-diagnostic-guide.md`; Deliverable: 全量样式面/覆盖矩阵、按重构前提交固定的视觉基线及对比操作说明; reuse: `flux-test --visual write/compare`、现有截图/录屏诊断通道、`tests/e2e/__snapshots__/visual/` 基线策略）
- [x] WI2 样式回退护栏与迁移度量（Owner: `docs/architecture/styling-system.md`; Deliverable: 未分层 CSS、`!important`、任意值/字面色、重复 token 来源的基线计数与 ratchet/检查入口; deps: WI1）

### M2 — 先固定契约

- [x] WI3 级联层与样式所有权契约（Owner: `docs/architecture/styling-system.md`, `docs/architecture/renderer-markers-and-selectors.md`; Deliverable: base/components/skin/utilities 的层职责、组件默认皮肤承载方式、覆盖与 `!important` 规则及契约测试; deps: WI1, WI2）
- [x] WI4 主题 token 单一来源与扩展契约（Owner: `docs/architecture/theme-compatibility.md`, `docs/architecture/styling-system.md`; Deliverable: token 分类/命名/颜色格式、圆角等唯一来源、host/page skin 扩展映射与 preset 合并约定; deps: WI3）
- [x] WI5 控件尺寸、密度与字段排版最小契约（Owner: `docs/architecture/styling-system.md`, `docs/architecture/container-spacing-design.md`; Deliverable: 现有控件尺寸/内边距/字号/行高/边框语义的兼容映射，不复制 Tailwind 基础标尺; deps: WI4）
- [x] WI6 局部主题作用域与 Portal 继承能力（Owner: `docs/architecture/theme-compatibility.md`, `docs/architecture/renderer-runtime.md`; Deliverable: 页面/皮肤 scope 的 token、字体和状态进入弹层 Portal，页面不再复制根节点与对话框两套声明; deps: WI3, WI4）

### M3 — 迁移公共 UI 控件

- [x] WI7 输入与动作控件样式迁移（Owner: `docs/architecture/styling-system.md`; scope: Button、Input、Textarea、Select/NativeSelect、Toggle/ButtonGroup 等现有控件; Deliverable: 采用 WI3–WI5 契约且无未批准视觉变化; deps: WI3, WI4, WI5）
- [x] WI8 选择与内容 chrome 控件样式迁移（Owner: `docs/architecture/styling-system.md`; scope: Checkbox、RadioGroup、Switch、Tabs、Badge、Card、Menu 类现有控件; Deliverable: 采用统一尺寸/颜色/层契约，保留既有外观; deps: WI3, WI4, WI5）
- [x] WI9 弹层家族样式收敛（Owner: `docs/architecture/theme-compatibility.md`, `docs/architecture/styling-system.md`; scope: Dialog、Sheet、Drawer、AlertDialog 及现有浮动层; Deliverable: 统一 anatomy token、层和 portal 主题继承，删去无需重复的页面覆盖点; deps: WI3, WI4, WI5, WI6）

### M4 — 收敛 Flux 渲染器与设计器样式

- [x] WI10 布局、表单默认值与字段排版迁移（Owner: `docs/architecture/container-spacing-design.md`, `docs/architecture/styling-system.md`; scope: `default-spacing.css`、布局/表单渲染器、field label/hint/error/remark; Deliverable: 变量驱动的默认节奏与排版，保留现有间距语义; deps: WI3, WI4, WI5）
- [x] WI11 基础控件、数据与内容渲染器样式归一（Owner: `docs/architecture/styling-system.md`, `docs/architecture/renderer-runtime.md`; scope: UI table/mobile CSS、basic/form/content/data 等渲染器私有 CSS 与公共默认; Deliverable: 一致分层、可覆盖默认值、无页面级补丁才能工作的规则; deps: WI3, WI4, WI5）
- [x] WI12 领域渲染器样式归一（Owner: `docs/architecture/styling-system.md`, `docs/architecture/theme-compatibility.md`; scope: AI、mobile、scheduling、industrial、map/graph/3D、pivot/dashboard 等渲染器; Deliverable: 层/主题/skin 契约落地，画布与像素绘制逻辑不改; deps: WI3, WI4, WI5）
- [x] WI13 设计器与编辑器界面样式归一（Owner: `docs/architecture/flow-designer/design.md`, `docs/architecture/report-designer/design.md`, `docs/architecture/styling-system.md`; scope: flow/page/report/spreadsheet/word editor 的 CSS chrome，不含画布绘制内核; Deliverable: 使用统一主题、控件与覆盖层，保留专用设计器布局; deps: WI3, WI4, WI5）

### M5 — 简化页面复刻与收口

- [x] WI14 复刻页试点迁移（Owner: `docs/architecture/theme-compatibility.md`, `docs/architecture/styling-system.md`; scope: Airtable、Notion、Sundial 等代表性复刻页; Deliverable: 只用 JSON + CSS 复用公共控件，删除重造的通用按钮/输入/tabs/对话框皮肤、重复 token 和 `!important`，视觉差异逐项批准; deps: WI6, WI7, WI8, WI9, WI10, WI11）
- [x] WI15 其余页面、应用壳层与历史补丁清理（Owner: `docs/architecture/styling-system.md`, `docs/architecture/theme-compatibility.md`; scope: 剩余 complex/replica 页面、playground/mall-mobile 壳层、历史 F-token/旧基准覆盖; Deliverable: 局部 token 归入 page scope，残留覆盖有明确原因，不新增 React 控件; deps: WI12, WI13, WI14）
- [x] WI16 全项目视觉验收与受控重基线（Owner: `docs/references/e2e-test-diagnostic-guide.md`, `docs/testing/e2e-baseline-ledger.md`; Deliverable: 全矩阵对比结论、逐项“无变化/已批准提升/回退修复”清单、仅对批准项更新版本化基线; deps: WI7, WI8, WI9, WI10, WI11, WI12, WI13, WI14, WI15）
- [x] WI17 护栏清零与契约收口（Owner: `docs/architecture/styling-system.md`, `docs/references/e2e-test-diagnostic-guide.md`; Deliverable: 临时 ratchet 转为常规门禁或降至批准基线，旧绕过入口退役，所有者文档与示例同步; deps: WI2, WI16）

### M2 — 残余清零与全指标收敛（horizon goal：彻底规范化）

目标终态（**M2-WI26 终局裁决 D1：登记制零容忍（register-relative zero）**——字面 `unlayered=0` 与 M2 裁剪签字 1 的 "非规范认可 = 0" 措辞偏差由本段文字对齐收口，偏差 trail 保留：登记 20 行 + 冻结六 metric）：

- 台账即终态：`scripts/baselines/style-system-residual-baseline.json`（schemaVersion 2）20 行冻结为终局登记（12 行 `terminal-adjudicated-keep` + 8 行 `normative-approved`），**登记之外 unlayered = 0、登记之外 important = 0**（registered important 终态分解 27 = 14 print + 4 reduced-motion + 9 branch (b)；4 replication inline-winner 已由 post-terminal remediation 退役）。机械表达 = WI2 ratchet 六 metric 冻结值 `136/18/27/1841/2484/0/0` 精确相等（post-terminal remediation 收紧后） + residual 对账测试逐行全集合相等 + 下降须显式 `--update-baselines --note`。
- `literalColorTokens` 2496 / `arbitraryUtilityTokens` 1841 为永久类 (a)–(h) / A–E 的**终态豁免值**（WI26 D3 裁决：≤2361 志向按选项 (1) 接受永久类，无 successor token work item；dynamic-scale 判据线不放宽不扩档）。
- `page-skin-approved-waiver` 类别自 M2-WI26 **退役**：`@layer skin` 是页面 skin 唯一标准路径；`terminal-adjudicated-keep` 行为终局裁决保留，迁移需独立批准的新计划。no new page-skin waiver will ever be accepted; out-of-register = hard fail; any keep requires a new approved plan。

- [x] WI18 非页面残余基线裁决与清零（Owner: `docs/architecture/styling-system.md`, `docs/architecture/renderer-markers-and-selectors.md`; scope: `style-system-residual-baseline.json` 中全部非 page-skin 行——test-viewer-theme 95 条、renderer-framework-exception（code-editor 9、theme-tokens 5、flow-designer 3+4imp、spreadsheet 2+2imp、flux-bundle 2、xlang-debug 1）、legacy-utilities 2+2imp、vendor-important 1；print-media 与 reduced-motion 两行改为"规范认可"类别永久退出债务台账; Deliverable: 台账仅剩规范认可行，waiver 类别只含页面 skin; deps: WI17）
- [x] WI19 小型页面批次迁移（Owner: `docs/architecture/styling-system.md`, `docs/architecture/theme-compatibility.md`; scope: stripe 78、bisheng 61、cal 59、antdpro 50、playground `styles.css` 31，共 ~279 条（styles-theme-utilities 2+2imp 已由 WI18 清理，移出本项 scope） → `@layer skin` + page-scope token; Deliverable: 对应 waiver 行删除，视觉对比等价或批准; deps: WI18）
- [x] WI20 中型页面批次迁移（Owner: 同 WI19; scope: notion 98、landing 120、airtable 119，共 ~337 条; Deliverable: 同 WI19; deps: WI19）
- [x] WI21 sundial 与 complex-pages 共享 skin 迁移（Owner: 同 WI19; scope: sundial 121、`complex-pages/replication.css` 145+7imp; Deliverable: 同 WI19，7 条 important 一并清除或给出逐条非它不可证据并转 vendor-important 复核; deps: WI19）
- [x] WI22 linear 与 deepseek 页面迁移（Owner: 同 WI19; scope: linear 154、deepseek 168（含未门控 `@media` 段补门控），共 ~322 条; Deliverable: 同 WI19; deps: WI20, WI21）
- [x] WI23 pih 页面迁移（Owner: 同 WI19; scope: pih 226（最大单页）（styles-theme-utilities 已由 WI18 清零，本项 scope 文字已对齐）; Deliverable: 同 WI19; deps: WI20, WI21）
- [x] WI24 字面色 token 单一来源收敛（Owner: `docs/architecture/theme-compatibility.md`, `docs/architecture/styling-system.md`; scope: `literalColorTokens` 2561（WI19 壳层词汇删除后现值）逐家族收敛至 theme-tokens / page-scope token，页面迁移后残余的字面色优先; Deliverable: 诚实可迁移全集收敛（−65，2561→2496 冻结）+ 永久类 (a)–(h) 登记移交 WI26（起草期 ≤2361 锚点被 Phase-1 ground truth 证伪，台账见 plan/audit；阈值志向移交 WI26 二选一裁决）; deps: WI20, WI21, WI22, WI23）
- [x] WI25 任意值 utility 收敛（Owner: `docs/architecture/styling-system.md`; scope: `arbitraryUtilityTokens` 1862 → 语义 token / named utilities（Phase-1 ground truth 分类 A–E 后诚实可迁移全集）；Deliverable: 21 处迁移（1862→1841 冻结于授权下界）+ 永久类 A–E 登记移交 WI26；deps: WI20, WI21, WI22, WI23）
- [x] WI26 终局验收与护栏终态改写（Owner: `docs/architecture/styling-system.md`, `docs/references/e2e-test-diagnostic-guide.md`, `docs/testing/e2e-baseline-ledger.md`; Deliverable: 全页面视觉对比走查（含录制关键帧抽查交互态）；ratchet 阈值改写为终态硬门禁 `unlayered=0 / 非规范认可 important=0`；`page-skin-approved-waiver` 类别从契约与基线 schema 中退役；styling-system.md § Cascade Layer Contract 与 renderer-markers-and-selectors.md waiver 文本同步; deps: WI18, WI19, WI20, WI21, WI22, WI23, WI24, WI25）

### M2 裁剪签字（horizon goal 强制记录，2026-12-19 人类批准）

1. **print / reduced-motion 保留**：`@media print`（scheduling 打印表 12 unlayered + 14 important）与 `prefers-reduced-motion` reset（1 unlayered + 4 important）为规范认可保留项，不迁移、不退出台账但改记"规范认可"类别；"彻底"判定为"非规范认可 = 0"而非字面全部为零。
2. **token 指标纳入**：`literalColorTokens` 与 `arbitraryUtilityTokens` 纳入本 roadmap（WI24/WI25），不降级为后续项目。
3. **waiver 全部撤销**：页面 skin 永久例外在本 roadmap 内全部迁空，waiver 默认拒绝（WI17 的"永久例外"裁决由本 M2 显式推翻并收口）。
4. **早期人类验收**：WI20 关闭前须完成一次真实渲染走查（截图 + 交互态对比）作为起草期之外的过程性人类验收输入，不得推迟到 WI26。

## Framework / Platform Reuse

- 复用 `@nop-chaos/theme-tokens`、`@nop-chaos/tailwind-preset` 与现有主题切换属性；不建立平行的样式系统。
- 复用 `nop-chaos-next` 已验证的 `HostTokenExtension` / preset 合并 / 主题注册模式作为契约参考；不搬运其未分层宿主补丁和 `!important`。
- 复用 Tailwind v4 的 `--spacing`、字号和圆角标尺作为基础标尺，不复制一套 `--padding-4` 类重复 token。
- 复用现有 `@nop-chaos/ui` 控件和 Flux renderer 的 `data-slot`、`data-size`、`data-variant`、ARIA 状态挂点；不增加页面专用 React 控件。
- 复用 `flux-test` 的真实合成器截图、`--visual write/compare`、`--video` 关键帧采集、computed-style/contrast/对齐断言与 trace viewer；不新建另一套浏览器录制框架。
- 复用 `node tools/plan-status.mjs` 校验 roadmap/plan 结构，按独立计划—审查—执行—关闭审计流程推进。

## Current Baseline

- 已有设计系统骨架：颜色、表面、圆角、阴影、布局节奏、表格尺寸/密度、弹层尺寸与部分 anatomy 已变量化。
- 控件层仍不平衡：Button、Input、Select、Tabs、Card 等的高度、padding、字号主要写在组件 class 表；字段标签/hint/error 字号与行高另有硬编码来源；控件没有完整密度/排版变量契约。
- 覆盖层不统一：默认间距在 `@layer base`，组件默认多为 Tailwind utilities，页面皮肤和部分包 CSS 为未分层规则；结果是工具类覆盖可能失效，页面倾向用深层选择器和 `!important`。
- Portal 不继承页面局部主题：复刻页在页面根与 Dialog 选择器上重复声明 token/字体。
- 复杂复刻页有大量必要领域 CSS，也有重复实现按钮、输入框、徽标、tabs、菜单项和对话框皮肤的偶发 CSS。已有分析报告给出逐页证据。
- 视觉保护存在但覆盖有限：`--visual` 已有真实像素对比能力，`--video` 提供 opt-in 关键帧诊断（默认关，尽力采集，不是完整视频）。当前已提交的视觉基线只覆盖少量页面，不足以支撑全项目样式重构。

## Visual Invariant And E2E Recording Decision

这是所有 WI 的共同验收前提，不替代各 WI 自己的计划验证。

### 视觉不变原则

- 默认要求是**重构前后显示等价**：布局、尺寸、颜色、字体、层级、换行、滚动、hover/focus/disabled/selected、弹层位置与动画结果均不得产生未解释变化。
- 只有明确更优的变化才允许，例如修复文字裁切、错误重叠、焦点不可见、对比度不足、响应式溢出或跨控件同名尺寸不一致；必须在计划/提交中写明问题、前后证据和批准来源，再更新对应视觉基线。
- “看起来更现代”“顺手统一”不是自动授权。未登记的风格调整不做。
- 页面复刻的所有迁移仍以 JSON + CSS 为限；基础层只能改进现有控件/token 接口，不能以新增每页专用 React 控件作为捷径。

### 是否启用 e2e 录屏

**结论：启用录制能力作为基线与验收走查工具，但不全局默认开启，也不作为 pass/fail 判定。**

1. **权威门禁是版本化像素基线。** 在样式重构开始前，从确定的基线提交用 `--visual write` 记录真实合成器 PNG；改造后用 `--visual compare` 对比。基线放在现有的 `tests/e2e/__snapshots__/visual/` 约定中，并与对应测试/提交版本绑定。
2. **录屏用于解释动态过程。** 现有 `--video` 通过 CDP screencast 保存 JPEG 关键帧 JSON（按帧抽样，有帧数/大小上限，默认关闭且 best-effort）。它是诊断材料，不是完整视频，也不保证时间/帧一致，因此不能拿关键帧哈希做自动回归门禁。
3. **使用方式。** 在“重构前基线采集”和“重大切片/最终验收”运行中，对选定的代表性页面/交互开启 `--video`：固定 viewport、主题、模式、时钟与数据，执行同一脚本，保存前后关键帧供人工或视觉模型逐帧核对 hover、focus、展开、滚动、过渡和溢出。自动比较仍用同一脚本中的命名截图断言。
4. **不作为默认原因。** 全局开启会增加每个 e2e 的截图编码、I/O 和存储成本并引入时序噪声；只对需要动态走查的 spec/运行 profile 开启。失败时保留现有诊断产物策略，不将关键帧或截图提交到仓库。
5. **像素门禁的确定性。** 固定浏览器/viewport/像素比；固定主题与 mode；mock 网络数据；冻结时钟；禁用/完成动画与 caret；等待 stability；确需忽略的区域必须写明原因与坐标，不能以放宽阈值掩盖变化。
6. **非像素的补充断言。** 对 token 解析、computed style、颜色格式、对比度（WCAG）、对齐、焦点可见性、可访问性和 DOM 标记继续用程序断言；视觉相似不能替代语义与无障碍验证。

## Dependency Graph

```mermaid
flowchart LR
  WI1 --> WI2
  WI1 --> WI3
  WI2 --> WI3
  WI3 --> WI4
  WI4 --> WI5
  WI3 --> WI6
  WI4 --> WI6
  WI3 --> WI7
  WI4 --> WI7
  WI5 --> WI7
  WI3 --> WI8
  WI4 --> WI8
  WI5 --> WI8
  WI3 --> WI9
  WI4 --> WI9
  WI5 --> WI9
  WI6 --> WI9
  WI3 --> WI10
  WI4 --> WI10
  WI5 --> WI10
  WI3 --> WI11
  WI4 --> WI11
  WI5 --> WI11
  WI3 --> WI12
  WI4 --> WI12
  WI5 --> WI12
  WI3 --> WI13
  WI4 --> WI13
  WI5 --> WI13
  WI6 --> WI14
  WI7 --> WI14
  WI8 --> WI14
  WI9 --> WI14
  WI10 --> WI14
  WI11 --> WI14
  WI12 --> WI15
  WI13 --> WI15
  WI14 --> WI15
  WI7 --> WI16
  WI8 --> WI16
  WI9 --> WI16
  WI10 --> WI16
  WI11 --> WI16
  WI12 --> WI16
  WI13 --> WI16
  WI14 --> WI16
  WI15 --> WI16
  WI2 --> WI17
  WI16 --> WI17
  WI17 --> WI18
  WI18 --> WI19
  WI19 --> WI20
  WI19 --> WI21
  WI20 --> WI22
  WI21 --> WI22
  WI20 --> WI23
  WI21 --> WI23
  WI20 --> WI24
  WI21 --> WI24
  WI22 --> WI24
  WI23 --> WI24
  WI20 --> WI25
  WI21 --> WI25
  WI22 --> WI25
  WI23 --> WI25
  WI18 --> WI26
  WI19 --> WI26
  WI20 --> WI26
  WI21 --> WI26
  WI22 --> WI26
  WI23 --> WI26
  WI24 --> WI26
  WI25 --> WI26
```

## Cross-Cutting

- **先基线、后改造**：WI1/WI2 完成前不改变生产样式；每个后续 WI 必须在推进前基于最新已接受基线复核。
- **小切片、可回滚**：每个 WI 是独立计划与独立验证单元；优先按层契约 → 公共控件 → 渲染器 → 领域界面 → 复刻页顺序推进，避免一次性全局重写。
- **兼容映射优先**：新 token 契约先与旧值一一映射，保持默认视觉；旧 token/旧类名保留到所有消费方迁移并通过 grep/测试证明无引用后再删除。
- **统一范围**：共享 UI、theme-tokens、Tailwind preset、Flux renderer CSS、设计器界面 chrome、playground/mall-mobile 壳层和复刻页面都在范围内；画布内部绘制算法、业务文案/布局重设计与新组件功能不在本次纯样式重构范围内。
- **无第二来源**：颜色 token 采用明确格式（HSL 通道值或完整 CSS 颜色），同一个语义值不得同时在 theme-tokens、应用 `@theme`、页面 CSS 中各自定义。
- **只向下沉稳定模式**：两个以上页面稳定重复且语义一致的控件模式才进入公共层；品牌特定的网格、图标、动画和视觉主题保留在页面 scope。
- **可视化证据优先于口头声明**：每个 WI 的关闭审计必须能看到视觉对比结果（未受影响、同等、批准变化或明确回退记录），不能仅以 typecheck/build 代替视觉证明。
- **变更晋级**：WI2 建立的指标作为 ratchet；WI17 才将阈值转成硬门禁或清零，避免在迁移过程中因历史债务阻塞所有工作。
- **M2 horizon 自检（每 WI 关闭时）**：本轮是否把"彻底/全部"目标词降级为 ratchet 可通过的代理指标？任何降级（如新登记 waiver、把某行转"规范认可"、放宽阈值）必须在计划与 dev log 中显式记录并回到人类批准，不得由执行侧自行认定。
- **迁移方法复用**：页面迁移按 WI14/WI15 已验证的"computed probe 证明值不变 → 转普通声明/入层 → waiver 行删除"流程执行；同一批次共享一个结果面时不拆细 WI。

## Rules

- 每个 WI 对应一份位于 `docs/plans/style-system-refactor/` 的计划，计划遵循 `docs/age-guides/plan-authoring-and-execution.md`，由独立执行者实施、不同独立审计者关闭。
- 只有计划通过独立关闭审计后，才能把对应 WI 的复选框改为 `[x]`；本文件不添加状态列、日期或完成标记。
- 每个计划必须写明受影响路径、owner docs、具体验证命令和视觉基线对比证据；只计划不修改的范围必须在 Non-Goals 中明确。
- 视觉差异分类只有三种：等价（可对比通过）、已批准提升（记录原因与前后基线）、回退（阻止合并并修复）。
- 如后续需要拆分 WI，保持本文件的编号稳定，先明确新 WI 的 owner、依赖和验收交付物再加入。
