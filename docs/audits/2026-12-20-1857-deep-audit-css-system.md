# CSS 体系终态深审计（样式系统 M1/M2 重构后的全面核查）

- 日期：2026-12-20 18:57
- 类型：deep-audit（独立多代理取证 + 主会话复核）
- 审计对象：M1/M2 style-system 重构（WI1–WI26，已终局验收）落成后的 **live 终态**，对照四条产品标准逐条裁决
- 证据来源：4 个只读探索代理（令牌/基础层、标记/DOM 结构、覆盖工效/残留、文档覆盖）+ 主会话关键声明复核（`table.css`、`styles.css --secondary`、`nop-widget` 全仓检索）
- 基线提交：`e1113d6e4`（HEAD，工作区仅含并行会话两个无关改动文件）
- 关联文档：`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/roadmaps/style-system-refactor-roadmap.md`、奠基分析 `docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`

---

## 1. 审计问题（用户标准 → 审计维度）

| #   | 用户标准                                                                             | 审计维度                                                       |
| --- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| S1  | 基础层提供合理缺省设置，设计系统具有明确设计文档，说清设计理念与动态配置如何简化编程 | theme-tokens 单源、`@layer base` 缺省、文档理念/配置叙事       |
| S2  | 模拟不同界面工作量小、设置 CSS 直观，不会"样式设置不上"，不需要 `!important` 等 hack | 层序胜负可预测性、覆盖死角、`!important` 残留、皮肤工作流      |
| S3  | 控件结构与 `nop-widget` 等标记直观可靠、可辅助动态 inspect 定位                      | 根标记/`data-renderer`/`data-cid`/`data-slot` 协议与覆盖一致性 |
| S4  | 无多余包装层（对比 antd），每层 div 是有语义的 slot，带 class 与 `data-slot`         | Structural Flatness Contract 落地度与 132 张审计卡             |

---

## 2. 总判定

| 标准                            | 判定                         | 一句话结论                                                                                                                                                      |
| ------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1 基础层缺省 + 设计系统文档    | **达标，有 1 处活缺陷**      | 令牌单源真实且测试钉死；但 `table.css` 一处未包裹的 `hsl` 通道消费是真实破损（A1），裸宿主 `--secondary` 缺省缺口（A3），"如何做主题/皮肤"没有权威教程（D1/D2） |
| S2 覆盖工效 / 无 important hack | **机制达标，2 处死角待根治** | 层序胜负完全可预测、登记簿与 ratchet 实测 100% 对账（C6）；但渲染器 inline style 死角（C1/C2）正是 4 处 inline-winner `!important` 的根因，可 token 化根治      |
| S3 标记直观可靠可 inspect       | **达标，2 处局部缺陷**       | 协议三层清晰、契约测试全部现行；带 tooltip 按钮丢 `data-renderer`（B2）、strength 无名包装（B1）                                                                |
| S4 无多余包装层                 | **达标（优于 antd）**        | 六个抽样组件全部持平或更扁；唯一无名包装违例即 B1                                                                                                               |

**总体结论：方案方向与终态裁决是正确的，登记制零容忍的执行是诚实的（可机械复现）；存在 1 个 High 活缺陷（A1）、约 5 个 Medium 缺陷和一批文档整合缺口，全部可在一个修复计划内收口。修复后 S1–S4 可全绿。**

---

## 3. 终态方案裁决（"最后的方案是不是最好的"）

对重构落成后的 6 个关键架构决策逐一裁决。结论：**全部方向正确，其中 1 个（inline-winner `!important` 保留）存在更优替代，应在本次修复中升级。**

### 3.1 登记制零容忍（register-relative zero）+ 冻结 ratchet —— ✅ 正确，执行诚实

- 实测复现：`node scripts/check-style-system-ratchet.mjs --json` 输出精确等于冻结值 `136/18/31/1841/2496/0/0`；31 处 `!important` 逐文件 grep 与登记簿 7/7 文件对账一致，分解 31 = 14 print + 4 reduced-motion + 9 vendor-win + 4 inline-winner 精确成立。
- 对账是机械强制的：`scripts/__tests__/check-style-system-ratchet.test.ts:489-534` 对 missing/unregistered live row 双向失败。
- 字面 `literalColorTokens 2496` / `arbitraryUtilityTokens 1841` 的永久类豁免（WI26 D3）有逐类证据（画布/语法高亮/复刻页/令牌定义位等），接受该裁决；无 successor 是合理的——继续压缩将进入"改视觉或造新全局令牌"的两难，与 M1-WI4 禁令冲突。

### 3.2 `@layer skin` 作为页面皮肤唯一标准路径 —— ✅ 正确

WI19–WI23 用真实 Chrome computed probe（0 diff）证明了每条保留规则在分层后必输。层序 `properties < theme < base < components < skin < utilities` 单源于 `packages/theme-tokens/src/layers.css:3`，胜负完全由层决定而非选择器特异性——这正是"可预测覆盖路径"的正确实现。

### 3.3 inline-winner `!important` 保留（4 处）—— ⚠️ 方向正确但存在更优解，**本次修复升级**

根因是渲染器代码写 inline style（`floating-panel.tsx:211-229` 的 `position/bottom:0/borderRadius:16` 等、`resolve-gap.ts:22,25` 数值 gap 的 inline 化），样式表只能用 `!important` 赢。其中：

- `bottom` 与 `borderRadius` 属于**稳定 chrome**（后者明确违反 `theme-compatibility.md` Migration Rule 2 "runtime-data 几何才允许 inline"）——应改为 `var(--nop-floating-panel-*, fallback)` 形态（plan-475 已确立的 tokenized slot 路径），皮肤通过变量作用域覆盖，两行 `!important` 可退役；
- 3 处 gap 行（`replication.css:1012/1028/1056`）对应的 gap 本来就是页面自己的 schema 写的——在页面 schema 侧改为正确值即可退役，无需任何 `!important`。

这是全仓唯一一处"用户标准 S2（不需要 important hack）"未彻底满足的点，且可以根治。修复后 `importantDeclarations` 31 → 27（4 处 inline-winner 全部退出，print/reduced-motion/vendor-win 保留是规范认可、非 hack）。

### 3.4 密度 = CSS 变量作用域 only（无宿主级 data-density API）—— ✅ 合理，需文档补强

`--control-*`/`--field-*` 家族仅在裸 `:root` 声明、由 `control-size-contract.test.ts` 钉死 scope；表渲染器内部的 `data-density` 属性（`table.css:46-58`）是组件内层级档而非宿主 API，文档措辞"无 data-density"需精确化。CSS 变量作用域是正确的机制选择（零运行时、可组合、可页面局部化），缺口在于"如何调密度"的操作指引分散在三份文档（D6）。

### 3.5 `data-renderer`/`data-cid` 通用锚点 vs 通用 `nop-widget`/`nop-renderer` 类 —— ✅ 正确

全仓检索确认 `nop-widget` 字面量从未存在（0 命中）；`nop-renderer` 只存在于拒绝记录中。机器定位走 `[data-renderer]`（避免第三套词表），人类/样式定位走 `nop-<type>` + `data-slot`——三层职责划分（用户语义 `role` / 结构身份 `data-slot` / 渲染器身份 `nop-*`+`data-renderer`）是自洽的。用户提到的"nop-widget 等标记"应理解为 `nop-<type>` 家族，该家族真实存在且被 52 条契约测试冻结。

### 3.6 Portal 主题继承（WI6 ThemeScope）+ Sonner 边界 —— ✅ 机制正确，边界已知

`ThemeScope` 通过固定零尺寸 portal host 实现变量继承，12 个 Base UI portal 全部接入；Sonner Toaster 因 `ToasterProps` 无 container 而退出契约是记录在案的边界（WI9），不是缺陷——但需要在作者文档中显著化（C3/D7），否则宿主会在 toast 上踩坑。

---

## 4. 发现清单（统一编号与处置去向）

严重度：High = 活缺陷/契约违约且影响用户可见行为；Med = 契约违约或显著工效陷阱；Low = 一致性/漂移；Info = 澄清或确认。

### A. 令牌与基础层

| #   | 严重度   | 发现                                                                                                                                                                                                                                                                                                                              | 证据                                                                                                    | 处置                                                                                        |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A1  | **High** | `border: 1px solid var(--border)` 直接消费 HSL 通道三元组（`--border: 214 32% 91%`），computed-value 无效 → **`data-bordered` 表格边框不渲染**。违反 M1-WI4 格式规则（通道令牌只能 `hsl(var(--token))` 消费）。M1-WI11 重构引入（`git log -L` 定位），同包 `base.css:6`、`default-spacing.css:58` 均为正确写法，无测试覆盖该值    | `packages/ui/src/styles/table.css:123,129`；主会话已复核原文                                            | 修复 + 补契约测试 + 截图确认                                                                |
| A2  | Med      | 死令牌：`--icon-sm/md/lg/xl`、`--transition-fast/base/slow`、`--table-empty-height` 全仓 0 消费者；`--danger-bg` 在裸根 + 4 主题块声明共 5 处却 0 消费者、且不在 39-key `@theme` 映射，而姊妹 `--warning-bg`/`--success-bg` 已映射且有消费者——主题作者按对称性预期会踩空                                                          | `theme-tokens/src/styles.css:17-20,21-23,120,158` + 4 主题块                                            | 删除死令牌（含 `styles.test.ts` 对 `--table-empty-height` 的断言同步）                      |
| A3  | Med      | 裸宿主缺省缺口：`--secondary`/`--secondary-foreground`/`--secondary-surface(-hover)` 与 `--primary-dark/light/bg` 无裸 `:root` 缺省（首个声明在 classic-light 块 `styles.css:197`），裸宿主 `bg-secondary` 解析为空。契约测试以 `allowMissingSecondary: true` 容忍，与 styles.css:467-473 "39-key 映射覆盖 raw CSS host" 宣言矛盾 | `packages/theme-tokens/src/styles.css`（裸根 3–187 无 secondary）；`token-contract.test.ts:168-179`     | 补裸根缺省（对齐 status 色家族 plan-471 模式），收紧契约测试                                |
| A4  | Low      | 死 `.dark` 选择器：`flux-renderers-mobile/src/styles.css:53,124` 的 `.dark [data-slot=…]` 与 `[data-mode='dark']` 并列，注释仍描述"宿主双策略"；`.dark` 类触发器从未被任何宿主激活（preset `index.ts:173-175` 记录了单一触发器决策）                                                                                              | 同左                                                                                                    | 删除死选择器 + 修正注释                                                                     |
| A5  | Low      | `tailwind.config.ts` content glob 含 `./apps/mall-mobile/**`，`apps/` 下只有 playground                                                                                                                                                                                                                                           | `tailwind.config.ts`                                                                                    | 清理                                                                                        |
| A6  | Low      | 六个 `--surface-*` 令牌共 30 处声明（裸根 + 4 主题块），其中裸根与两个 light 块字节级重复（18 处冗余）；两个 dark 块是**真实主题覆盖值**（dark 专用 rgba，如 `--surface-primary: rgba(15,23,42,0.55)`），与 `--sidebar*` 家族"裸根一次 + var 派生"的模式不一致处仅在 light 侧，且无测试钉住                                       | `styles.css:131-136,249-254,321-326,389-394,458-463`（初稿"24 处全等"说法有误，draft review M2 已勘正） | 删除两个 light 块的重复声明、保留裸根与 dark 块（值不变）；测试断言"裸根+dark 块之外零声明" |
| A7  | Low      | `ui/base.css` 疑似双导入：playground `styles.css:7` 直接导入 + `main.tsx:10` → `ui/styles.css` → `index.css:2` 也导入；未分层的 `react-json-view-lite` CSS 可能双份输出（未分层层不叠但规则重复提升特异性风险）                                                                                                                   | `apps/playground/src/styles.css:7`、`src/main.tsx:10`、`packages/ui/src/styles/index.css:2`             | 构建产物探针确认后去重                                                                      |
| A8  | Low      | dark 触发器双定义无同步测试：preset `darkMode: ['selector','[data-mode="dark"]']`（JS 配置）与 `components.css:3` `@custom-variant dark`（`@reference` 不带 JS 配置所致，必要之恶）各自手写                                                                                                                                       | `tailwind-preset/src/index.ts:175`、`ui/styles/components.css:3`                                        | 补跨文件同步契约测试                                                                        |
| A9  | Info     | 已登记合法字面量（`--switch-height-md: 18.4px`、`#b53b2c` error fallback、legend 4px 等）与登记文档一致                                                                                                                                                                                                                           | `container-spacing-design.md:77`                                                                        | 无动作（确认项）                                                                            |

**A 组优势确认（防误伤）**：单源纪律真实（全仓扫描拒绝重复声明、`RESERVED_SEMANTIC_COLOR_KEYS` 从 preset AST 派生、preset→tokens 变量闭包有 closure 测试）；dark 覆盖完备（channel 令牌全部在 dark 块重声明或为 var/color-mix 派生，popover 显式 dark 覆盖 + WCAG 门禁）；WI5 注册表含负例夹具。

### B. 标记与 DOM 结构

| #   | 严重度 | 发现                                                                                                                                                                                                                                                                           | 证据                                                                       | 处置                                                                                      |
| --- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| B1  | Med    | `showStrength` 分支的无名包装 div：`<div>{control}{strengthSlot}</div>` 无 `data-slot` 无 marker，且 `input-text.md`/`input-password.md` 审计卡未登记（卡片日期早于该分支）——直接违反"无名包装 div 即缺陷"                                                                     | `packages/flux-renderers-form/src/renderers/input.tsx:406-410,431-435`     | 加 `data-slot="input-strength"` + 审计卡登记 + 契约测试                                   |
| B2  | Med    | 带 tooltip 的 Button 丢失 `data-renderer`：tooltip 分支返回 `<Tooltip>`（Base UI Root = provider，零 DOM），中央 stamp 在非透传组件上静默丢弃（`renderer-binding.ts:58-64` 注释自认"harmless"）——`[data-renderer='button']` 机器定位在该变体失效，审计卡未登记豁免、无分支测试 | `renderer-binding.ts:58-64`、`flux-renderers-basic/src/button.tsx:317-324` | stamp 穿透 `render=` 链或在审计卡登记豁免 + 补 tooltip 分支测试（择一，实施时按改动面定） |
| B3  | Low    | ui Select Positioner 是租约边界（rent type 4）却无 `data-slot`（同族兄弟层全部有名）                                                                                                                                                                                           | `packages/ui/src/components/ui/select.tsx:75-83`                           | 加 `data-slot="select-positioner"`                                                        |
| B4  | Low    | input-suggest 的 PopoverTrigger 锚点 `<span className="block">`（租约 type 4）无名                                                                                                                                                                                             | `input-suggest.tsx:297`                                                    | 加 `data-slot` + 审计卡登记                                                               |
| B5  | Info   | select 控件根双 `data-cid`（手写 + FieldFrame 各一），审计卡登记为既有冻结行为，但与 owner doc "stays single-point per node"（`renderer-markers-and-selectors.md:197`）措辞冲突                                                                                                | `input-choice-renderers.tsx:317-318`、`select.md`                          | 对齐：修订 owner doc 措辞或退役手写点（实施时裁决，倾向文档对齐 + 保留行为稳定）          |
| B6  | Info   | `nop-widget` 从未存在（全仓 0 命中）；`nop-renderer` 拒绝记录一致；132 张 dom-structure 审计卡 + 52 条契约测试全部现行（最近触达 2026-10~12）                                                                                                                                  | 主会话检索 + `docs/audits/dom-structure/dom-structure-index.md`            | 无动作；报告中已向用户澄清协议                                                            |

**B 组优势确认**：Button 1 元素 = antd 持平；Dialog popup 合并 antd `.ant-modal`+`.ant-modal-content` 少一层；Select 触发器为真实 `<button>`（antd 为 3–4 层 div 包 ghost input）；Tabs/Card/Checkbox 均无 antd 的 `.ant-card-head-wrapper`/`.ant-tabs-nav-wrap` 式纯样式无名层。抽样范围内 antd 无任何位置比 flux 更扁。强制包装仅登记 2 处（carousel vendor 双 div、resizable 覆写 testid），均按契约命名了外部约束。

### C. 覆盖工效与残留

| #   | 严重度                        | 发现                                                                                                                                                                                                                                                                                                                                                                        | 证据                                                                | 处置                                                                                                                                                                                      |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **Med（本审计升级为修复项）** | 渲染器 inline style 死角未作为宿主契约声明：`floating-panel.tsx:211-229`（position/bottom/height/radius/touchAction 全 inline）、`resolve-gap.ts:22,25` 数值 gap inline、`page.tsx:227-235` aside width、`dialog-host.tsx:59-73` 尺寸等——任何样式表都赢不了，4 处 inline-winner `!important` 即其产物；`theme-compatibility.md` 未把"inline style 高于一切 CSS"写进宿主须知 | 代理 3 §2a 表（10 类 decisive + ~40 处 runtime-data 合法写）        | ① floating-panel 稳定 chrome token 化（`--nop-floating-panel-bottom/-radius`）；② 3 处 gap 行在页面 schema 侧退役；③ owner doc 补宿主契约段；④ `importantDeclarations` 31→27 收紧 ratchet |
| C2  | Med                           | `floating-panel.tsx:223-224` inline `borderTopLeftRadius/RightRadius: 16` 属稳定 chrome，违反 `theme-compatibility.md` Migration Rule 2（仅 runtime-data 几何可 inline）                                                                                                                                                                                                    | 同左                                                                | 并入 C1 ①                                                                                                                                                                                 |
| C3  | Low                           | Sonner Toaster 不继承页面/局部 token（portal 到 body，主题只跟 `documentElement[data-mode]`）——deepseek 复刻被迫用 documentElement 门控 + 硬编码 rgb 的 toast 规则                                                                                                                                                                                                          | `ui/src/components/ui/sonner.tsx`、`deepseek-replica.css:1224-1229` | 已录 WI9 边界；在 theming 文档中显著化 + 修 deepseek toast 门控回归风险注记（不迁移实现）                                                                                                 |
| C4  | Low                           | unlayered 保留规则耦合工具类名：`.repl-banner .text-rose-600`、`.repl-mall-titlecard .text-\[15px\]` 等——Tailwind 词表一变即静默失效，而登记簿仍计这些行                                                                                                                                                                                                                    | `replication.css:920-922,968-974`                                   | 登记簿行加脆弱性注记（不迁移；迁移需新计划）                                                                                                                                              |
| C5  | Low                           | `theme-compatibility.md` 内部漂移："First Migration Slice"（:448-458）仍指向 `.fd-theme-root` 挂载，被同文件 plan-475 `.nop-designer` 契约（:99-107）取代                                                                                                                                                                                                                   | 同左                                                                | 修订过时段落                                                                                                                                                                              |
| C6  | Info                          | `style-system-residual-baseline.json` `_header.scope` 措辞 nit：称 2 个 important-only 文件为 "diff-view.css, ui base.css, calendar-print.css"，实际 zero-rule 行是 diff-view.css 与 styles-theme-utilities.css（总数不受影响）                                                                                                                                             | 登记簿 header                                                       | 顺手修 header 措辞                                                                                                                                                                        |

**C 组优势确认**：31 处 `!important` 全部登记且对账 100%；ratchet 精确复现冻结值；页面皮肤工作流完整可走通（页面 schema `className: '<xx>-root'` → `PageRenderer` 自动 `ThemeScope portalScopeRoot` → 一个 `@layer skin` 块 + 页面作用域令牌 → 必须赢工具类的规则留在层外且登记 → computed probe 门禁）。

### D. 文档覆盖

| #   | 严重度 | 发现                                                                                                                                                                                              | 处置                                                                                                            |
| --- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| D1  | High   | 无权威 theming/skin 教程：做出一个新主题/皮肤需综合 2 份 owner 文档 6 个小节 + WI4/WI5/WI6/WI14/WI19 审计快照；`theme-compatibility.md:477` 官方 follow-up（宿主接入示例）至今未完成              | 新增 `docs/handbook/theming-and-skins-tutorial.md`（权威 CN 教程，含 30 分钟 reskin 实例，关闭 :477 follow-up） |
| D2  | High   | cascade 层模型对 schema 作者不可见：flux-guide 全树 0 处 `@layer`/`layers.css`；全 docs 无"谁赢"速查表；`14-theming.md:156` 把 twMerge 合并序说成"后者胜"与级联层胜负混淆（误导）                 | `flux-guide/14-theming.md` 补层序与"谁赢"表、修正 twMerge 表述                                                  |
| D3  | Med    | `14-theming.md` 宿主接入片段过时：CSS 入口漏 `layers.css` 首导入、漏 `@nop-chaos/flux/style.css` 门面、`ui/base.css` vs `styles.css` 与 owner 文档不一致（`theme-compatibility.md:193` 自录此债） | 修 `14-theming.md` 并关闭 :193 deferred                                                                         |
| D4  | Med    | `theme-compatibility.md` 配方埋没：导入顺序藏在 Dark Mode Contract 小节、密度在 WI4 小节；Host Integration Model（:297）缺管线要求                                                                | 并入 D1 教程 + 该文档加导航段                                                                                   |
| D5  | Med    | 无样式排查路径："我设置了 className 但样式没生效"只有 container bare/wrapper 一例有文档；`17-debugging.md` 零样式内容；inline style、unlayered vendor、层序全部无排查入口                         | 新增 `docs/references/style-troubleshooting.md`（决策树：className 路由 → 层序 → 特异性 → inline → vendor）     |
| D6  | Low    | 密度调优知识分散三处（`theme-compatibility.md:191`、`container-spacing-design.md:75`、`styling-system.md` WI5 表）                                                                                | 并入 D1 教程一节 + quick-reference 链接                                                                         |
| D7  | Low    | Portal token 继承未面向作者文档化（`ThemeScope`/`PageRenderer` 自动宿主只存在于 owner 文档）                                                                                                      | 并入 D1/D2                                                                                                      |
| D8  | Low    | `quick-reference.md`（2026-11-28，最旧）无样式节；`stack-*`/`hstack-*` 阶梯宿主如何获得无说明                                                                                                     | quick-reference 加 Styling 节                                                                                   |
| D9  | Info   | 奠基分析 `2026-12-17-*.md` 三个"不稳契约"结论已被 WI3–WI26 证伪，单独阅读会误导                                                                                                                   | 文件头加"部分结论已被终态取代"横幅                                                                              |

**D 组优势确认**：设计理念叙事达标（styling-system.md Design Principles + theme-compatibility.md Main Rule）；动态配置叙事达标（三种创作模式、classAliases 作用域继承、语义 prop 糖、per-slot className、`stack-*` 阶梯）；`container-spacing-design.md` 是全套最干净的结构范式。

---

## 5. 修复处置汇总（映射到计划）

| 修复包              | 内容                                                                                                                                                       | 消化的发现 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| P1 活缺陷与令牌卫生 | A1 修复+测试+截图；A2 死令牌删除；A3 裸根 secondary 缺省；A4/A5 清理；A6 surface 去重（probe 验证）；A7 双导入探针+去重；A8 同步测试                       | A1–A8      |
| P2 标记与 DOM       | B1 strength slot；B2 tooltip stamp（穿透或登记豁免+测试）；B3/B4 slot 补齐；B5 文档对齐                                                                    | B1–B5      |
| P3 覆盖死角根治     | C1① floating-panel token 化；C1② replication gap 行 schema 侧退役（4 行 `!important` 退出登记，ratchet 31→27）；C1③ 宿主契约段；C3/C4 注记；C5/C6 文档修订 | C1–C6      |
| P4 文档收口         | D1 教程；D2/D3/D7 14-theming 改造；D5 排查决策树；D4/D6 归并；D8 quick-reference；D9 横幅                                                                  | D1–D9      |
| P5 全量验证         | 像素门禁（style-system-baseline + 相关 replica visual compare ×2 连续）+ AI 截屏走查 + 全 gate + closure audit                                             | —          |

验证策略：A1/B/C 类属"Should have tests"以上（A1 必须 Must automate：先红后绿）；视觉结果以程序断言（像素 compare + computed style）为准，AI 截屏走查用于确认与发现清单复核（截图不作 pass/fail 依据，遵循 AGENTS.md 既有政策）。

---

## 6. 对用户四条标准的最终回答

1. **基础层缺省与设计系统文档**：缺省体系（11 `--space-*` + 45 `--control-*/--field-*` + 39 色 `@theme` 映射 + overlay 阶梯/anatomy + 表格/选择/开关家族）真实、单源、测试钉死；设计理念与动态配置叙事在 owner 文档中完整。**扣分项**：A1 活缺陷、A3 裸宿主缺口、权威教程缺失（D1）。
2. **模拟不同界面的工作量与直观性**：机制上已做到"改令牌作用域即可换肤、层序胜负可预测、新 important 被硬门禁禁止"；11 个复刻页 + 4 主题变体是能力证明。**扣分项**：inline style 死角（C1/C2，唯一"必须 important 才能赢"的现存场景，本次根治）；教程缺失使"工作量小"打折扣（D1/D5）。
3. **标记直观可靠可 inspect**：`nop-<type>` + `data-renderer`/`data-cid` + `data-slot` + `data-field` 四层协议可靠、契约冻结、132 卡审计现行；`nop-widget` 字面量不存在（协议澄清见 §3.5）。**扣分项**：B2（tooltip 变体机器定位失效）、B1（一处无名包装）。
4. **无多余包装层**：抽样六组件全部持平或优于 antd，无名包装仅 B1 一处违例，强制包装全部登记。

**结论：终态方案成立且执行诚实；按上述 4 个修复包收口后，四条标准可全部达标。修复计划见 `docs/plans/style-system-refactor/post-terminal-remediation-plan.md`（拟制后由独立 draft review 把关）。**
