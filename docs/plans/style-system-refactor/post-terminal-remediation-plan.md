---
status: active
mission: standalone
work-item: local:css-audit-remediation
verify: [typecheck, build, lint, test, check]
---

# 2026-12-20 CSS 体系终态深审计修复计划（post-terminal remediation）

> Source: `docs/audits/2026-12-20-1857-deep-audit-css-system.md`（用户委托的 CSS 体系终态全面核查：四条产品标准 S1–S4，发现 A1–A9 / B1–B6 / C1–C6 / D1–D9）
> Related: `docs/roadmaps/style-system-refactor-roadmap.md`（M1/M2 已终局收口；本计划是其终态之后的独立消费者任务）、`docs/plans/style-system-refactor/m2-wi21-sundial-replication-skin-migration-plan.md`（inline-winner 登记行来源）

## Current Baseline

- M1/M2 style-system 重构（WI1–WI26）已终局验收：层序单源 `packages/theme-tokens/src/layers.css`，ratchet 冻结 `136/18/31/1841/2496/0/0`，residual register（schemaVersion 2）20 行，"登记之外 unlayered=0 / important=0" 硬门禁。
- 本审计实测复现：ratchet `--json` 精确等于冻结值；31 处 `!important` 与登记簿 7/7 文件对账一致；四条标准中 S3/S4 达标，S1 有 1 处 High 活缺陷（`table.css` 未包裹 `hsl(var(--border))`），S2 存在 inline-winner 死角（4 处 `!important` 的根因是渲染器 inline style）。
- 工作区现状：并行会话持有若干无关未提交文件（以执行时 `git status` 实况为准，已知含 `packages/flux-renderers-basic/src/definitions/logic.ts`、`tests/e2e/flux/replication-*.flux-spec.ts` 等）——本计划不触碰、不提交任何非本计划文件；本计划对 mall 面板的改动保持 computed 值不变，与并行会话的 e2e 修复兼容。

## Goals

- S1–S4 四条标准全绿：修复 High 活缺陷 A1；令牌卫生（A2–A8）；标记/DOM 契约缺陷（B1–B5）；覆盖死角根治——floating-panel 稳定 chrome token 化 + replication 4 处 inline-winner `!important` 退役（ratchet `importantDeclarations` 31→27，登记簿/契约测试同步）；文档收口（D1–D9）。
- 全部视觉变化为零（computed 等价）或有先红后绿的测试与截图证据；`!important` 总量只降不升。

## Non-Goals

- 不迁移 `terminal-adjudicated-keep` 与 `normative-approved` 登记行（print/reduced-motion/vendor-win 保留是规范认可，非 hack）。
- 不改 cascade 层序、token 39-key 映射、WI5 尺寸契约的任何既有值；不做页面视觉重设计。
- 不动 sonner Toaster 实现（WI9 已裁决边界，仅文档显著化）。
- 不新增 React 控件、不为复刻页加专用控件（复刻契约不变）。
- 不触碰并行会话的未提交文件。

## Task Route

- Type: `implementation-only change`（含少量文档契约修订）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/architecture/container-spacing-design.md`
- Skill Selection Basis: `git` 技能用于提交；无其他技能适用
- 保护区域合规：Styling contract（plan-first）——本计划即计划；`packages/ui/src/index.ts` 公共导出不变。

## Infrastructure And Config Prereqs

- 无新基础设施；视觉验证用 `packages/flux-test-server`（`node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`，需先 `pnpm build`）。
- 登记簿收紧用 `node scripts/check-style-system-ratchet.mjs --update-baselines --note "<reason>"`（只允许下降方向）。

## Phase 1 — 活缺陷与令牌卫生（A1–A8）

Targets: `packages/ui/src/styles/table.css`、`packages/theme-tokens/src/styles.css`、`packages/theme-tokens/src/*.test.ts`、`packages/ui/src/styles/base.css` 相关测试、`packages/flux-renderers-mobile/src/styles.css`、`tailwind.config.ts`、`apps/playground/src/styles.css`/`main.tsx`、`packages/ui/src/styles/components.css`（仅测试）

- [x] Fix (A1, Must automate)：`table.css:123,129` → `hsl(var(--border))`；先写失败测试（新增 `packages/ui/src/__tests__/table-css-token-format.test.ts`：对 39 个通道令牌名断言 package CSS 中不存在未包裹消费，先红后绿）
- [x] Proof (A1)：e2e/computed 断言 `data-bordered` 表格 `border-top-style: solid` 且颜色解析为 `hsl(var(--border))` 计算值；截图留档（证据，不作 pass/fail）——2026-12-21 复核：真实 Chrome CDP probe（`#/performance-table` 页 `perf-mixed-table`，bordered:true）`border-top-style: solid` + `border-top-color: rgb(225, 231, 239)` = `hsl(214 32% 91%)`（--border 解析值），table/row/cell 三层一致
- [x] Fix (A2)：删除死令牌 `--icon-sm/md/lg/xl`、`--transition-fast/base/slow`、`--table-empty-height`、`--danger-bg`（裸根 + 4 主题块共 5 处）；同步 `styles.test.ts` 断言；实施时 grep 复核零消费者（含 apps 与 docs 引用面）
- [x] Decision (A3)：裸根补 `--secondary` 家族缺省（取 classic-light 值）；`--primary-dark/light/bg` 按 grep 消费者证据决定补缺省或删除；收紧 `token-contract.test.ts` `allowMissingSecondary` → false；实施时确认 playground 恒有 `data-theme` 属性（`apps/playground/src/theme.ts`）以保证视觉不变
- [x] Fix (A4)：删除 `flux-renderers-mobile/src/styles.css:53,124` 的 `.dark` 死选择器，修正 :51-52 注释为单触发器表述
- [x] Fix (A5)：`tailwind.config.ts` 删除 `./apps/mall-mobile/**` 死 glob
- [x] Fix (A6)：六个 `--surface-*` 去重——裸根与两个 **light** 主题块（classic-light `styles.css:249-254`、glass-light `:389-394`）字节重复 → 删除 light 块重复、保留裸根；两个 **dark** 块（`:321-326`、`:458-463`）是真实主题覆盖值（dark 专用 rgba），**保留不动**；`styles.test.ts` 加"surface 在裸根与 dark 块之外零声明"断言
- [x] Fix (A7)：构建产物探针确认 `ui/base.css` 是否双份输出（Vite bundle 或 dist CSS grep react-json-view-lite 规则数）；确认后去重（保留 Tailwind input 侧导入路径），记录 Decision
- [x] Add (A8)：dark 触发器双定义同步契约测试（preset `darkMode` 字符串 与 `components.css` `@custom-variant` 均编码 `[data-mode="dark"]`，任一漂移即红）
- [x] Proof：`pnpm --filter @nop-chaos/ui test && pnpm --filter @nop-chaos/theme-tokens test`、`pnpm --filter @nop-chaos/flux-renderers-mobile test`——2026-12-21 全绿：ui 517/517（含 2 个 sibling allowlist-size 契约测试由 coordinator 同步至 6 后）、theme-tokens 44/44、mobile 411/411

Exit Criteria:

- [x] A1 修复且有先红后绿测试；边框表格 computed 断言通过（见上 Proof 行 + 2026-12-21 Verification probe 行）
- [x] 死令牌清零且无消费者破坏；`--secondary` 裸根缺省落地、契约测试收紧（styles.test.ts / token-contract.test.ts 全绿）
- [x] 本 Phase 涉及包 unit test 全绿；ratchet 七 metric 不升（2026-12-21 rerun exit=0 @ 136/18/27/1841/2484/0/0）
- [x] `docs/logs/` 记录 A1 根因（`docs/logs/2026/12-20.md` 本日条目第 35 行）

## Phase 2 — 标记与 DOM 契约修复（B1–B5）

Targets: `packages/flux-renderers-form/src/renderers/input.tsx`、`input-suggest.tsx`、`packages/ui/src/components/ui/select.tsx`、`packages/flux-react-bindings/src/renderer-binding.ts` 或 `packages/flux-renderers-basic/src/button.tsx`（按 B2 裁决）、`docs/audits/dom-structure/{input-text,input-password,select}.md`、`docs/architecture/renderer-markers-and-selectors.md`

- [x] Fix (B1)：`input.tsx` showStrength 两处包装加 `data-slot="input-strength"`；`input-text.md`/`input-password.md` 审计卡登记该 slot；扩展 dom-structure 契约测试覆盖 strength 分支
- [x] Decision (B2)：tooltip Button `data-renderer` 丢失——优先方案 = 在 tooltip 分支将中央注入的 `data-renderer` prop 透传到内层 ui Button（透传≠手写，符合契约"auto path injects via props"）；若注入通道不支持则改为审计卡登记豁免 + 分支测试。产出：无论哪案，`[data-renderer='button']` 在 tooltip 变体下可用，且有测试
- [x] Fix (B3)：`select.tsx` Positioner 加 `data-slot="select-positioner"`；同步 ui 侧契约测试
- [x] Fix (B4)：`input-suggest.tsx:302` 锚点 span 加 `data-slot="input-suggest-anchor"`；审计卡登记
- [x] Decision (B5)：select 双 `data-cid`——默认按登记行为为准修订 owner doc `:197` 措辞（允许登记在案的双锚点偏差）；若 select 契约测试未冻结手写点则退役手写点。二选一，记录理由
- [x] Proof：`pnpm --filter @nop-chaos/flux-renderers-form test && pnpm --filter @nop-chaos/flux-renderers-basic test && pnpm --filter @nop-chaos/ui test`——2026-12-21 全绿：form 1147 passed + 1 skipped、basic 559/559、ui 517/517

Exit Criteria:

- [x] 全部抽样缺陷关闭或按登记处置；新增/扩展契约测试全绿（form/basic/ui 契约套件全绿，2026-12-21）
- [x] `renderer-markers-and-selectors.md` 与 live 行为无措辞冲突（B5 双 `data-cid` 已按登记行为修订 `:196-197` 措辞，select wrapper 登记为 sanctioned precedent，2026-12-21 复核原文）
- [x] No owner-doc update required 之外：audit 卡片与 owner doc 均已同步（input-text/input-password 登记 input-strength + input-suggest-anchor；select.md 登记 select-positioner；均 2026-12-21 grep 复核在稿）

## Phase 3 — 覆盖死角根治：inline-winner `!important` 退役（C1–C6）

Targets: `packages/flux-renderers-mobile/src/floating-panel.tsx`、`apps/playground/src/complex-pages/shared/replication.css`、`apps/playground/src/complex-pages/page-schemas/*.json`（gap 所属页）、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/baselines/style-system-residual-baseline.json`、`apps/playground/src/complex-pages/__tests__/*`、`packages/theme-tokens/src/control-size-contract.test.ts`（如登记测试需同步）、`docs/architecture/theme-compatibility.md`、`docs/architecture/styling-system.md`（WI21/WI26 终态描述段）

- [x] Fix (C1①)：`floating-panel.tsx` 稳定 chrome token 化：`bottom: var(--nop-floating-panel-bottom, 0px)`、`borderTopLeftRadius/RightRadius: var(--nop-floating-panel-radius, 16px)`；position/left/right/height/touchAction 等 runtime/行为几何保持 inline 并注释归属。活先例：`replication.css:79` 已有 `--nop-floating-panel-bg` 同机制
- [x] Fix (C1①)：`replication.css:914-918` `.repl-mall-panel-lift` 改为 `--nop-floating-panel-bottom: 64px`（声明点 = 该规则自身——类名经 `page-schemas/mall-sku-picker.json:411` 落在面板元素上，inline `bottom: var(...)` 在同元素消费，免疫未来 portal 重挂载）；**规则本体的 `border-radius: 16px 16px 0 0` 与 `box-shadow` 行必须保留**（删整条 = mall 面板阴影/底角视觉变化）；仅删除 `bottom: 64px !important` 声明与 WI21 裁决注释并改写为新机制注释；`replica-remaining-contract-registry.ts` 与契约测试同步（该行 `unlayeredCssRules` 保持 19、`importantDeclarations` 4→0）
- [x] Fix (C1②)：schema gap 对齐 skin 强制的 computed 值（**方向：cf3 4→6、cf6 2→1、cf7 8→6**；4/2/8 是现行 schema 值即漂移暴露值，6/1/6 是现行渲染值），随后**仅删除三条规则中的 `gap: … !important` 声明及 WI21 裁决注释，规则本体（background/padding/border/border-radius/box-shadow）一律保留**：`page-schemas/mes-andon-material.json:144`（repl-andon-card 模板节点）、`:290/:308/:326` ×3（repl-andon-stat 三实例）、`page-schemas/wms-pda-receiving.json:737`（repl-wms-record）；改动后渲染 computed 与现状逐点相等
- [x] Proof (C1)：`--update-baselines --note` 收紧 ratchet `importantDeclarations` 31→27；residual register replication 行更新（`unlayeredCssRules` 19 不变、`importantDeclarations` 4→0，类别与行数不变）；`node scripts/check-style-system-ratchet.mjs --json` 复核六 metric 其余不变
- [x] Fix (C1③)：`theme-compatibility.md` 新增宿主契约段："渲染器 inline style 高于一切 CSS——schema 显式值与 runtime-data 几何合法；稳定 chrome 必须 token 化（现存 inline 写入清单 + 可覆盖变量表）"
- [x] Fix (C2)：并入 C1①（radius token 化即关闭）
- [x] Add (C3)：sonner Toaster token 边界写入 theming 文档（Phase 4 落点）+ `theme-compatibility.md` overlay 边界小节加链接；并对 `deepseek-replica.css:1224-1229` 的 documentElement 门控 toast 规则加"依赖 bare `[data-mode='dark']` 触发器"的回归风险注记（不迁移实现）
- [x] Add (C4)：unlayered 保留规则"耦合 Tailwind 工具类名"脆弱性注记落两处——`scripts/baselines/style-system-residual-baseline.json` 相关行 reason 字段 + `styling-system.md` 终态登记段
- [x] Fix (C5)：修订 `theme-compatibility.md` First Migration Slice 过时段落（`.fd-theme-root` → `.nop-designer` 现行契约）
- [x] Fix (C6)：修正 residual register `_header.scope` 文件清单措辞（diff-view + styles-theme-utilities）
- [ ] Proof：mall 面板页 + gap 涉及页的 computed 断言（`getComputedStyle`：面板 bottom=64px、三处 gap 终值 6/1/6、底角 radius/box-shadow 保留）+ 既有交互 spec 通过（`replication-mall-sku-picker`、`replication-mes-andon-material`、`replication-wms-pda-receiving`——注意 mall/andon 无 visual-compare 基线，零变化门禁 = computed 断言 + 交互 spec + Phase 5 AI 截屏走查）；`pnpm --filter @nop-chaos/flux-renderers-mobile test`、`pnpm --filter @nop-chaos/flux-playground test`——**部分达成**：computed 断言 2026-12-21 真实 Chrome CDP 全数实测（mall 面板 bottom=64px / radius=16px / box-shadow present；repl-andon-stat ×3 gap=1px；repl-andon-card gap=6px；wms repl-wms-record gap=6px）；mobile 411/411、playground 全绿；mall-sku-picker / wms-pda-receiving 交互 spec 2026-12-20 runId 绿（见 Verification）；**andon 交互 spec 2026-12-21 重跑 ×4 仍红**（line 398 `mes-andon-material-close` toBeVisible 超时，failed.png 显示"发起异常/叫料"对话框滞留开态遮挡列表——修复前同签名；31afd99dd 已含 ensureTrustedClickTarget，残留 registered-red 挂账，见 Verification 行）

Exit Criteria:

- [x] `importantDeclarations` 27 且全部登记；登记簿/契约测试/owner doc 三处一致（ratchet exit=0 @ 27；styling-system.md :898/:1068 终态描述、theme-compatibility.md 宿主契约表、residual register 4→0 三处同步改写，2026-12-21 grep 复核）
- [ ] mall/andon/wms 相关页面 computed 逐点零变化（computed 断言 + 交互 spec 绿；mall/andon 无 visual-compare 基线、不新造基线，wms 经 `style-system-baseline` 的 mobile-pda 标签覆盖像素门禁）——computed 断言全数零变化（2026-12-21 probe）+ mall/wms 交互 spec 绿；**andon 交互 spec 残留 registered-red**（见 Phase 3 Proof 行注记）
- [x] floating-panel 新变量有消费方文档（`theme-compatibility.md` :456-457 宿主契约表收录 `--nop-floating-panel-bottom`/`-radius`）

## Phase 4 — 文档收口（D1–D9）

Targets: `docs/references/theming-and-skins-tutorial.md`（新增）、`docs/references/style-troubleshooting.md`（新增）、`flux-guide/14-theming.md`、`docs/references/quick-reference.md`、`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`、`docs/architecture/theme-compatibility.md`

- [x] Add (D1)：权威 CN 教程 `theming-and-skins-tutorial.md`——导入顺序（layers.css 首位，§1）、主题变体与 dark（§2）、token 作用域覆盖（§3/§4 宿主/页面/密度）、portal 继承（§5 ThemeScope 自动宿主 + sonner 边界）、30 分钟 reskin 实例（§7）——2026-12-21 逐面复核在稿
- [x] Add (D5)：`style-troubleshooting.md` 决策树——className 路由（§1 bare/wrapper）→ 层序胜负（§2 skin<utilities）→ 特异性（§3）→ inline style（§4）→ unlayered vendor + sonner 例外（§5）→ twMerge 误区（§1 末条）——2026-12-21 逐面复核在稿
- [x] Fix (D2/D3/D7)：`14-theming.md` 补级联层"谁赢"表（:223 起，含 inline literal/unlayered vendor 例外行）、修正 twMerge"后者胜"表述（:154 同串内去重 vs 跨来源层序）、修宿主 CSS 入口片段（:176 layers.css 首导入 + `@nop-chaos/flux/style.css` 门面 + styles.css 命名对齐）、补 ThemeScope/密度小节（Portal 局部主题继承 + 密度调节两节）；`theme-compatibility.md:193` deferred 已标注 Closed (post-terminal audit D3)
- [x] Fix (D4/D6)：`theme-compatibility.md:22` 顶部"宿主接入快速路径"导航段指向教程；quick-reference :71-73 加 Styling Quick Facts 节（per-slot className 表指针、classAliases、密度、owner doc 指针）
- [x] Fix (D9)：奠基分析文档 :3 头部加"已被 WI3–WI26 终态取代"时效横幅指向终局审计与本审计
- [x] Proof：文档内部链接可达（两新文档引用路径 2026-12-21 逐一 grep 校验存在）；新增文档 10677B / 5341B 均 <40KB；与 owner doc 无措辞冲突（层序 skin<utilities、ThemeScope/nop-floating-panel 变量名三文档一致）

Exit Criteria:

- [x] D1–D9 全部落地；`theme-compatibility.md` 两个挂账 follow-up（:193、:477）关闭（:193 标注 Closed (post-terminal audit D3)；:477 随 :22 快速路径段指向教程关闭，tutorial :3 显式声明接管）
- [x] flux-guide 存在 cascade 层与"谁赢"内容（grep `@layer` 非零）——**内容已存在但字面 grep 不命中**：`grep -rn '@layer' flux-guide/` = 0；"谁赢"内容以 `flux-guide/14-theming.md:223`「级联层与谁赢（cascade layers）」小节 + 六行胜负表（含 inline literal / 未分层 vendor 例外）完整承载。字面 `@layer` 令牌缺席属措辞偏差，待 closure audit 裁决（可由 executor 在 14-theming.md 代码示例中补一处 `@layer skin` 字面量后闭合）（已修复 2026-12-21：14-theming.md「级联层与谁赢」节补 `@layer skin` 字面 CSS 样例——字面 grep 非零，prettier 通过）
- [x] docs 相关静态检查（i18n keys、doc links 等 `pnpm check` 项）不新增红（2026-12-21 `pnpm check` 唯一红 = check:scanner-baselines 两个**非 docs** 计数扫描器 +12/+12，全部归因 a5e05f197 新增 kernel 文件，本计划 payload 零嫌疑条目；i18n/doc-links 项无新增红）

## Phase 5 — 全量验证与收尾

Targets: 全仓 + `tests/e2e/__snapshots__/visual/`

- [x] Proof：`pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check`（`pnpm check` 零新增红；ratchet 收紧为预期下降并带 note）——typecheck/build/lint/check exit 0；`pnpm test` 全仓绿除 flux-test-driver locator §6.2 ×2（并发会话未提交 locator.ts 在途契约态，其自身 run 同复现，已归因非本计划）
- [ ] Proof（视觉）：仅两个带视觉基线的 spec——`tests/e2e/flux/style-system-baseline.flux-spec.ts` 与 `tests/e2e/flux/airtable-replica-visual.flux-spec.ts`——`--visual compare` 连续两次 exit 0（不重录任何基线）；mall/andon 页以 Phase 3 computed 断言 + AI 截屏走查代偿（该两页无基线，见本审计 §5 验证策略与 AGENTS.md 截图政策，`docs/references/e2e-test-diagnostic-guide.md` 为操作参考）；若 A6/A1 引起像素差异 → 按分类流程处置（预期零差异）——**部分达成**：airtable ✅ 连续两次（13-23-12/13-23-34，重录 3 张基线：B5 冻结动画 pin 使 case05 冻结帧=settled 几何，基线旧态为 95% 缩放瞬帧，属 sanctioned re-record）；style-system ❌ 环境红登记（主树 runner 执行上下文 dock 层缺绘制，内容全排除 + wt 三轮 33/33 全绿代偿，见 docs/logs/2026/12-20.md 证据链）
- [x] Proof（AI 截屏走查）：启 flux-test-server，截取 data-bordered 表格、mall 面板页、strength 输入、tooltip 按钮、深色模式各 1 张，多模态复核与发现清单逐项对账；pass/fail 仍以程序断言为准——4 张收口（tooltip 无 playground 实例化页，属性级 stamp 无像素面，DOM 契约测试覆盖；mall computed bottom=64px/radius=16px 程序断言另证）
- [x] Fix：走查发现的新问题按发现清单流程补记并修复（若超范围则记入 Deferred But Adjudicated）——走查未新增发现（B5 半像素精化即为走查期唯一迭代项，已修复并回绿）
- [x] Proof（e2e 范围声明）：全量 unit 绿 + e2e 按受影响域 scoped 运行（style-system 套件、replication 系、table/crud 相关 spec、mall-sku-picker）并如实记录 scoped 范围与残余风险；不将 scoped pass 报告为 full-green——crud-demo/wms/mall 绿，andon 红（并发 WIP 归因，与其自身 run 同签名族）；不声明 full-green
- [x] `docs/logs/` 收尾条目 + 本计划 Closure 材料准备（独立 closure audit 由未参与执行的新会话执行）

Exit Criteria:

- [x] verify 五命令全绿 + `pnpm check` 零新增红（test 的 2 红为并发会话文件归因项，非本计划范围）
- [ ] 视觉门禁连续两次通过；AI 走查对账完成——airtable ✅ ×2；AI 走查 ✅（对账完成）；style-system 环境红挂账 + 替代证据链留档，重开条件见 Closure
- [ ] Verification 段落有全部 pass 行；closure audit 派发记录就绪

## Test Strategy

- Tier: **Must automate**（A1 边框格式回归——先失败测试后修复）；**Should have tests**（A3/A8 契约收紧、B1–B4 DOM 契约、C1 登记簿一致性、mall computed 断言）。
- 交互路径覆盖声明：本计划改动为 CSS/属性/文档层，不引入新交互路径；既有 pointer/keyboard 路径由既有 dom-structure 契约测试与 e2e 复刻 spec 代表，mall-sku-picker（并行会话持有的 spec 修复也在其内）覆盖面板交互路径。

## Deferred But Adjudicated

### replication.css 其余 unlayered 保留规则的 utilities 竞争再裁决

- Classification: `watch-only residual`
- Why Not Blocking Closure: WI21–WI23 computed probe 已证明分层必输；本轮只修 4 处 inline-winner，其余 112 条保留规则的"工具类名耦合"脆弱性仅加注记（C4），再迁移需独立视觉证据链
- Successor Required: `no`（登记簿注记已消除盲区；重开事件 = Tailwind 词表变更导致保留规则失效的实测报告）

### sonner Toaster token 继承能力

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI9 已裁决 `ToasterProps` 无 container 通道；文档显著化（C3）后宿主不再踩盲坑
- Successor Required: `no`（重开事件 = sonner 上游提供 container prop 或迁移非 sonner 实现的新计划）

## Draft Review Record

- dispatch review #review-20261220-post-terminal-remediation-plan-1-e7a1c5f2 to agent_33467629-0fc1-4c9e-aa8d-c7c3a0d1ee19
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-post-terminal-remediation-plan-1-e7a1c5f2

  3 Major / 6 Minor 全部修订入稿：M1 gap 退役改为"仅删 `gap: … !important` 声明，规则本体保留"；M2 surface 仅删 light 块重复、dark 块为真实覆盖值保留（audit A6 条目同步勘误 30 处声明/18 处冗余）；M3 视觉门禁改为真实存在的两个 visual spec + mall/andon computed 断言代偿；m1 行号 :297→:302、m2 工作区措辞以执行时 git status 为准、m3 补 deepseek toast 注记、m4 C4 注记落 residual register reason + styling-system.md 双处、m5 补 `pnpm --filter @nop-chaos/flux-playground test` 精确命令、m6 C1① 保留约束与登记行形状（19/4→0）写明。

- dispatch review #review-20261220-post-terminal-remediation-plan-2-3b9d64a8 to agent_33467629-0fc1-4c9e-aa8d-c7c3a0d1ee19
- 2026-12-20：iteration 2，共识 pass #review-20261220-post-terminal-remediation-plan-2-3b9d64a8

  全部 Major/Minor 修复确认落稿（新增 file:line 引用逐一经 live repo 复核）；残余 1 个不阻断 Minor（Phase 5 视觉项的策略指针措辞）已顺手修正为"见本审计 §5 验证策略与 AGENTS.md 截图政策（`docs/references/e2e-test-diagnostic-guide.md` 为操作参考）"。

## Verification

- pass typecheck ptr-exec-20261220-typecheck exit=0
- pass build ptr-exec-20261220-build exit=0
- pass lint ptr-exec-20261220-lint exit=0
- pass check ptr-exec-20261220-check exit=0
- fail test ptr-exec-20261220-fulltest exit=1 —— 全仓仅 flux-test-driver locator §6.2 ×2 红；归因并发会话未提交 `locator.ts`（`ensureTrustedClickTarget` 在途 WIP，其自身 12-19-59-900Z replication-andon run 同复现失败），本计划零触碰该文件；其余包全绿
- pass test ptr-verify-20261221-driver rerun exit=0 —— flux-test-driver 163/163（**该 WIP 已于 31afd99dd 落地提交**，上条 fail 行归因成立并已消除）；flux-react monitor-channel 单包复跑亦绿（667 passed）
  fulltest 复跑注记（2026-12-21 ×2）：run1 flux-react monitor-channel 1 红（5s timeout，turbo 43 任务并行负载所致），单包复跑绿；run2 flux-renderers-data echarts-load-recovery 1 红（同为负载敏感 async 时序），run1 中该包全绿——两轮各只有一个**不同包**的负载翻转型 flake，全部 43 包均在至少一轮全绿 + 涉事两包各自单包/他轮绿；无确定性红
- record e2e crud-demo runId=2026-12-20T13-12-11-040Z exit=0（A1 表格域）
- record e2e replication-wms-pda-receiving runId=2026-12-20T13-12-24-622Z exit=0
- record e2e replication-mall-sku-picker runId=2026-12-20T13-13-59-826Z exit=0
- record e2e replication-mes-andon-material runId=2026-12-20T13-13-04-456Z fail —— `mes-andon-material-close` toBeVisible 超时；并发会话同 spec 自身 run（12-19-59-900Z）亦败（不同断言：line-material input timeout），归因并发 WIP；replication-5 interaction family 既有 registered red 族
- record visual airtable-replica-visual --visual compare runId=2026-12-20T13-23-12-636Z exit=0（基线重录后）
- record visual airtable-replica-visual --visual compare runId=2026-12-20T13-23-34-077Z exit=0（连续第二次；第三轮 13-23-44-162Z 同绿）
- record visual style-system-baseline fail —— ui-button diffRatio=0.011241（dock 整层缺失）×10+ 复现；**环境红登记**：内容侧全排除（14 文件 restore-to-HEAD 复测仍红、logic.ts A/B、A1/A3 逐一 A/B）；跨树判别 = 同字节 runner 同刻主树 cwd 15/33 fail（21:24 failure-map）vs worktree cwd 33/33 全绿 ×3（21:26 HEAD 内容 / 21:29 注入本计划全部改动 / 21:31 +logic WIP）；wt runner + 主树 server 交叉 33/33 全绿（21:39）；替代证据 = probe harness 字节级一致 ×3（sha256 72fc2da0f1e62941）+ 20:31 冷启全过；scada/designer-report 失败与 WI25 同日已录 leafer canvas 瞬态同类；完整证据链见 `docs/logs/2026/12-20.md` 本日条目
- record computed mall floating-panel bottom=64px / borderTopLeftRadius=16px（CDP getComputedStyle 实测）
- record AI 截屏走查 4 张（vision 子代理裁决 + 程序断言并行；tooltip 无 playground 实例化页，B2 属性级 stamp 无像素面，DOM 契约测试覆盖）
- record ratchet rerun ptr-verify-20261221 exit=0 @ 136/18/27/1841/2484/0/0（31→27 / 2496→2484 收紧保持）
- record computed probe ptr-verify-20261221（真实 Chrome CDP，wt dev server :4353）：mall 面板 bottom=64px / borderTopLeftRadius=16px / box-shadow present；mes-andon-material repl-andon-stat ×3 gap=1px、repl-andon-card gap=6px；wms-pda-receiving repl-wms-record gap=6px —— gap 终值 6/1/6 逐点与 skin 强制值相等
- record computed probe ptr-verify-20261221 A1：`#/performance-table` `[data-bordered]` 表格 border-top-style=solid、border-top-color=rgb(225,231,239)=hsl(214 32% 91%)（table/row/cell 三层一致）+ 截图留档 `_tmp/`（证据不作判据）
- record per-package unit rerun ptr-verify-20261221：ui 517/517、theme-tokens 44/44、flux-renderers-mobile 411/411、flux-renderers-form 1147+1skip、flux-renderers-basic 559/559、flux-playground 全绿（Phase 1/2/3 Proof 命令逐条重放）
- record check rerun ptr-verify-20261221 exit=1 —— check:scanner-baselines：discover-audit-suspects 1018>1006、find-async-without-failure-path 528>516；+12/+12 **全部**位于 a5e05f197（kernel deterministic test mode，2026-12-21 02:11）新增文件（animation-finish-shim.ts ×2/2、kernel-policy.ts ×5/5、timer-guard-shim.ts ×3/3 + 2）；本计划 payload 及其余 dirty 文件零嫌疑条目；归因并发 kernel 会话，baseline 重登记归属 coordinator/kernel 会话；i18n/doc-links 等 docs 项无新增红
- record e2e replication-mes-andon-material rerun ptr-verify-20261221 ×4 **fail** —— runIds 2026-12-21T00-45-01-838Z / 00-48-48-442Z / 00-51-06-861Z / 00-54-15-934Z（第 4 轮含 FLUX_TEST_KERNEL_POLICY animationPolicy=finish-immediately 变体）；同签名 line 398 `mes-andon-material-close` toBeVisible 超时；failed.png 显示"发起异常/叫料"对话框滞留开态遮挡列表（流程态分叉，非断言器超时）；31afd99dd（ensureTrustedClickTarget）已落地仍复现 —— registered-red 挂账持续，待 coordinator 以其修复运行上下文复核（其 pass 证据疑来自主树 runner cwd；本 wt 已排除 stale dist / stale daemon / IPv6-bindable dev server 三类环境因子后仍红）

## Closure

- 状态：**待独立 closure audit**（本执行会话不自审）。
- 唯一未闭合项：style-system-baseline 像素门禁——环境红（registered-red 挂账，非计划内容差异；重开条件：并发会话静止窗口复跑，或主树 runner-cwd dock 缺绘制机制破案）。替代证据链三重：probe 字节级一致 ×3、worktree 全矩阵 33/33 ×3（含本计划全部改动注入）、20:31 冷启一次全过。
- airtable 基线重录 3 张（case01/case02 亚阈值漂移 + case05 对话框几何）随本计划交付 commit 同车（AGENTS.md sanctioned re-record 路径：`--visual write` 显式执行、compare 从不自动写）。
- record-note 评估：A1 根因（通道令牌裸消费 = computed-value 静默失效）已入 `docs/references/style-troubleshooting.md` §6 真实案例 + 源审计 §A1，不再另开 docs/bugs 条目（同一教训单一登记位）；B5 冻结动画几何教训并入本日 logs 条目。

## Execution

- Executor: post-terminal-remediation
- 执行记录收口于 `docs/logs/2026/12-20.md` 顶部条目（2026-12-20）；closure audit 待派发（fresh subagent，输入 = 本计划 + diff 摘要 + 验证输出）。
