# M1-WI13 设计器与编辑器界面样式归一审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi13-designer-editor-css-plan.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载。
> 相对 WI12 交付：`b0e621423`。
> Executor：`wi13-executor`；执行日期 2026-12-19。

## 1. 交付决策

- **8 个设计器/编辑器 CSS 文件整体包裹进 `@layer base`**（每文件恰一个块，块首登记 `/* M1-WI13: shipped defaults live in @layer base (WI3 contract). */`）：flow-designer `designer-theme.css`、page-designer `page-designer-tokens.css`、report-designer `report-field-panel.css`、spreadsheet `canvas-styles.css`、word-editor `styles.css`、code-editor `code-editor-styles.css`、print-designer `print-designer.css`、xlang-debug `xlang-debug.css`。selector/声明值/声明顺序/注释语义不变；最终经 prettier 格式化（仅空白）。
- **统一层序**：8 文件全部只写 `@layer base`；无 `@layer` order statement、无其它 layer 名、无整文件例外。
- **15 条规则级例外（`keep-unlayered-registered`）**：例外规则保留在各自文件的单个 base 块之后（unlayered），owner = `designer/editor shipped defaults`，逐条 reason/count 见 §3.5 与契约 helper。存在原因：unlayered vendor CSS（xyflow `style.css`、CodeMirror `style-mod`）或 important 级联反转会在 base 内赢过原规则；保留 unlayered 是零视觉变化的唯一路径。例外集合使 4 个文件仍计为 unlayered file。
- **`!important`**：7 处文本命中 / 6 处声明（`designer-theme.css` 4、`canvas-styles.css` 2；第 7 处是注释引用，策略扫描器屏蔽注释）。全部保留 unlayered（§3.5）；未增未删；WI3 文件 allowlist 身份（10 文件）不变。
- **无交付 TSX/JS 变更**：唯一代码类改动是临时探针（mount/route/dev-server config），已在交付前删除（§3.1）。
- **画布/像素绘制内核未改**：本 WI 纯 CSS；diff 只含 CSS + 契约测试 + 文档 + ratchet baseline + 3 张批准视觉基线。
- **HEAD 并发推进（WI6 先例，记录不改写历史）**：执行期间 commit `1b48c8b65`（另一会话的 flux-contract-alignment sweep）把本 WI 的 `packages/flux-code-editor/src/code-editor-styles.css`、`packages/word-editor-renderers/src/styles.css` 与 `packages/flux-code-editor/src/code-editor-styles.test.ts` 一并纳入（该提交声明排除 style-system 并发文件，但这三个被 sweep 进去）。worktree 与 HEAD 对这三个文件逐字节一致、无本地 diff；交付 payload 因此不含它们（由 `1b48c8b65` 交付），其余 6 个 CSS 与契约/文档/基线仍为本地改动。

## 2. 指标

WI2 ratchet：`1865/27/93/1862/2602/0/0` → **`1598/23/93/1862/2602/0/0`**。

- `unlayeredCssRules` 1865→1598（−267）、`unlayeredCssFiles` 27→23（−4）；`importantDeclarations` 93、`arbitraryUtilityTokens` 1862、`literalColorTokens` 2602、duplicate 0/0 不变。
- 计划预期为 285 条规则 / 8 文件 → 1580/19（“例外回补”）。实测：8 文件共 **282** 条 style rule（计划中的 285 = 文件内全部 `{` 块，含 `@keyframes xlang-debug-pulse` 的 3 个内部块；ratchet 的 `unlayeredCssRules` 只计非 opaque at-rule 内的 style rule）。15 条例外回补后净减 267 条；4 个文件因保留例外仍计为 unlayered file，故文件数只减 4。
- baseline 已按规程收紧：`node scripts/check-style-system-ratchet.mjs --update-baselines --note "M1-WI13: ..."`，note 只声明实际变化的 unlayered 两项（见 `scripts/baselines/style-system-ratchet-baseline.json` `_header.reRegistrationNotes` 末条）。

## 3. Computed probe

### 3.1 方法与临时资产

- 临时 mount：`apps/playground/src/wi13-probe-mount.tsx`（8 CSS 直接 import + 真实 xyflow 画布 + 两个真实 CodeMirror 编辑器 + `#wi13-fixture-host`）；standalone 入口 `apps/playground/wi13-probe.html` + `apps/playground/src/wi13-probe-main.tsx`；隔离 dev-server 配置 `apps/playground/vite.wi13-probe.config.ts`（`cacheDir` 隔离、`optimizeDeps.exclude` CodeMirror 以免 Vite 拆分出两个 `@codemirror/state` 实例）。全部在交付前删除；`domain-route-entries.ts` / `domain-route-pages.tsx` 的临时路由注册已还原（备份与还原命令见执行记录）。
- 驱动：`_tmp/wi13-computed-probe.mjs`（Node，复用 `@nop-chaos/flux-test-server` 的 `launchBrowser` 真实 Chrome + CDP）。**偏差记录**：共享 worktree 的 app shell 在执行期间被其它会话并发编辑（Vite pre-transform 错误），因此探针通过同一 mount 模块的独立 Vite HTML 入口加载，而不经 `#/wi13-probe` 路由；规则矩阵与采集内容不受影响。
- 规则矩阵：`_tmp/wi13-probe-lib.mjs` 递归遍历 at-rule。**282 条 style rule / 346 个 selector alternative / 8 文件**；`@media` 分支 0（逐文件 `checked-none`，不套用 boilerplate）；`@keyframes` 内部块按 opaque 处理（非 style rule）。
- 状态从实际 selector 推导并逐 fixture 断言结构匹配：default、dark 属性轨（`[data-mode='dark']` 只在 dark 阶段应用）、desktop 1440×900 / mobile 375×667、`:hover`/`:active`/`:focus`/`:focus-visible`/`:focus-within`（CDP `CSS.forcePseudoState`，44 个 state subject × 3 阶段，state 前后 computed 对比证明生效）、`:disabled`、`.selected`/`.active`/`[data-*]` 属性态、`::before`/`::after`/`::-webkit-scrollbar*` 伪元素、`:has()`、`:not()`、`:nth-child()`、`:is()`/`:where()`。**0 subject miss**。
- 阶段（`_tmp/wi13-computed-{before,after}.json`）：`desktop-light`、`desktop-dark`、`mobile-light` 各 390 captures（346 default + 44 state-base），`utility` 342（每条有可映射属性的规则一个真实 `@layer utilities` 竞争声明，其中 6 个 important-bearing 变体），`vendor` 27。共 **1,539 captures**。
- 稳定性：fixture 容器 `contain: layout paint` 固定 600×300；文档几何固定（`html, body { height: 100vh; overflow: hidden }`）；无限动画经 Web Animations API 暂停在 t=0；state 强制后等待 300ms 让 transition 收敛。
- 显式 custom-property 清单：8 文件声明与消费的并集 **187 个**（声明 137、消费 151），每个 subject 逐名查询；另含完整 enumerable `getComputedStyle`。显式 token allowlist（探针内唯一注入的宿主 token）：`--ring: 217 89% 53%`（否则 code-editor focus outline 的 `hsl(var(--ring))` 无效，会把 CodeMirror focused outline 误归因于分层）。
- sourceHash recipe（Node 侧）：repo-relative 路径排序后，每文件 `path + "\0" + content`，片段以 `"\n"` 连接，UTF-8 sha256。

| 项         | before                                                             | after                                                              |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| runId      | `wi13-probe-before-2026-12-19T00-23-43Z`                           | `wi13-probe-after-2026-12-19T00-27-54Z`                            |
| sourceHash | `d818e0f07e96b8631dbafa9e27d4640ff7a68905c2b7317f425d09dd0b527c75` | `ef2da7aed9b2e5f06ac05abca506706e06d3c40eae4293b0b7d99261ebae5a8d` |
| dataHash   | `0fa398a23ee28bf2511ba7135088220bfe4c45b702dda69a37c8704bf6418453` | `35734ce31ac8b3d771b7b9bf676e6fc796353f22b99c6fe6b5a9151edf37d54d` |
| matrix     | 282 rules / 346 alternatives                                       | 同左（capture key 集合完全一致）                                   |

### 3.2 采集与对比

before/after 逐 capture key 对比 **1,111,595** 个属性值：

- **1,144 `accept-utility-win`**：342 个 utility 变体（真实 `@layer utilities` 竞争声明）按 WI3 契约首次胜过 base 默认。
- **1,926 formatting-equivalent**：prettier 重新缩进多行 custom-property / var() 值造成的空白序列差异（token 规范化后相等，WI12 同款先例）。
- **0 unapproved**。vendor 与 important 类差异见 §3.4/§3.5 的裁决（最终源码中已由例外规则消除）。

### 3.3 静态归一化证明（规则身份）

逐文件比较迁移前（`_tmp/wi13-css-originals`）与最终源码的 rule identity（selector + 声明 token 序列，空白与 `(),;{}` 邻接空白归一）：**8/8 tokenEqual**。批注/头注释与 wrapper 不参与比较。多行 custom-property 值：computed 对比中的 1,926 条差异全部为空白等价（§3.2）。

### 3.4 Important 反转（先于迁移的裁决）

对每条 in-scope 声明注入真实 `@layer utilities` 的 `!important` 竞争变体（sentinel `rgb(1, 2, 3)`）：

| 规则                                                         | 声明                                      | 包裹进 base 后 winner                |
| ------------------------------------------------------------ | ----------------------------------------- | ------------------------------------ |
| `.nop-designer .react-flow__handle.connectingto.valid`       | `background`, `border-color` (!important) | 规则胜出（`#22a06b`）                |
| `.nop-designer .react-flow__handle.connectingto:not(.valid)` | `background`, `border-color` (!important) | 规则胜出（`#e5484d`）                |
| `.ss-cell[data-cell-drop-target]`                            | `background-color` (!important)           | 规则胜出（`var(--ss-drop-bg)`）      |
| `.ss-cell[data-cell-fill-preview]`                           | `background-color` (!important)           | 规则胜出（`var(--ss-fill-preview)`） |

共 20 条属性差异。根因：important 声明的层顺序反转，unlayered important（隐式最后一层）输给 utilities important，进入 base 后反而胜出。真实 designer handle 携带 `!bg-primary !border-white` important utilities，故 designer-theme 两例不是纯合成。**裁决：4 条规则保持 unlayered 并登记**（`keep-unlayered-registered`）；未请求视觉变化批准（`important-winner-flip-approved` = 0）。最终源码对比确认 winner 未变。

### 3.5 Vendor 覆盖（unlayered vendor CSS）

真实 mount：ReactFlow 画布（node/handle/minimap/controls）、带 search panel 的真实 CodeMirror 编辑器、`.xlang-debug-editor-main` 内的第二个真实 CodeMirror。vendor 源：`@xyflow/react/dist/style.css`（unlayered）、CodeMirror `style-mod` 运行时注入（unlayered）。

包裹进 base 后 vendor 胜出的规则（模拟 after 状态实测，206 条属性差异；已全部登记为例外）：

| 文件           | 规则                                                         | 丢失属性               | vendor winner                             |
| -------------- | ------------------------------------------------------------ | ---------------------- | ----------------------------------------- |
| designer-theme | `.fd-xyflow-minimap.react-flow__minimap`                     | `background-color`     | `.react-flow__minimap`                    |
| designer-theme | `.nop-designer .react-flow__handle.connectingto:not(.valid)` | `cursor`               | `.react-flow__handle.connectionindicator` |
| code-editor    | `.nop-code-editor:focus-within .cm-editor`                   | `outline-*`            | CM baseTheme `.cm-focused`                |
| code-editor    | `.nop-code-editor .cm-panels`                                | `background-color`     | CM baseTheme `.cm-panels`                 |
| code-editor    | `.nop-code-editor .cm-panel.cm-search`                       | search panel padding   | CM baseTheme                              |
| code-editor    | `.nop-code-editor .cm-panel.cm-search label`                 | `font-size`            | CM baseTheme                              |
| code-editor    | `.nop-code-editor .cm-panel.cm-search input.cm-textfield`    | border/background/font | CM baseTheme                              |
| code-editor    | `.nop-code-editor .cm-panel.cm-search button`                | border/background/font | CM baseTheme                              |
| code-editor    | `.nop-code-editor .cm-panel.cm-search button:hover`          | `background-image`     | CM baseTheme                              |
| code-editor    | `.nop-code-editor .cm-searchMatch`                           | `background-color`     | CM baseTheme                              |
| code-editor    | `.nop-code-editor .cm-searchMatch-selected`                  | `background-color`     | CM baseTheme                              |
| xlang-debug    | `.xlang-debug-editor-main:focus-within .cm-editor`           | `outline-*`            | CM baseTheme `.cm-focused`                |

裁决：全部 `keep-unlayered-registered`（`vendor-layer-import` = 0：把 vendor 表包进 layer 需改 TSX/构建，超出本计划；`renderer-tsx-change` = 0）。附带记录：`.cm-editor`、`.cm-panels` 等 subject 的尺寸/origin 差异是 search panel 高度变化的布局派生（无匹配规则的 subject 出现同样 delta），非额外规则差异。

### 3.6 登记例外集合（15 条规则）

| 文件                   | 规则 selector                                                | Owner                            | Reason                              | Count | !important |
| ---------------------- | ------------------------------------------------------------ | -------------------------------- | ----------------------------------- | ----: | ---------: |
| designer-theme.css     | `.fd-xyflow-minimap.react-flow__minimap`                     | designer/editor shipped defaults | unlayered xyflow minimap background |     1 |          0 |
| designer-theme.css     | `.nop-designer .react-flow__handle.connectingto.valid`       | 同上                             | important winner flip               |     1 |          2 |
| designer-theme.css     | `.nop-designer .react-flow__handle.connectingto:not(.valid)` | 同上                             | important flip + vendor cursor      |     1 |          2 |
| canvas-styles.css      | `.ss-cell[data-cell-drop-target]`                            | 同上                             | important winner flip               |     1 |          1 |
| canvas-styles.css      | `.ss-cell[data-cell-fill-preview]`                           | 同上                             | important winner flip               |     1 |          1 |
| code-editor-styles.css | `.nop-code-editor:focus-within .cm-editor`                   | 同上                             | vendor focused outline              |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-panels`                                | 同上                             | vendor panel background             |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-panel.cm-search`                       | 同上                             | vendor search panel                 |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-panel.cm-search label`                 | 同上                             | vendor label font                   |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-panel.cm-search input.cm-textfield`    | 同上                             | vendor textfield                    |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-panel.cm-search button`                | 同上                             | vendor button                       |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-panel.cm-search button:hover`          | 同上                             | vendor button hover                 |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-searchMatch`                           | 同上                             | vendor match highlight              |     1 |          0 |
| code-editor-styles.css | `.nop-code-editor .cm-searchMatch-selected`                  | 同上                             | vendor selected highlight           |     1 |          0 |
| xlang-debug.css        | `.xlang-debug-editor-main:focus-within .cm-editor`           | 同上                             | vendor focused outline              |     1 |          0 |

顺序后果：每条例外在其文件内保持原相对顺序，整体位于该文件唯一 base 块之后；剩余 base 规则中没有同 subject、同属性且更高 specificity 的声明，最终 after 探针确认无额外 winner 变化（0 unapproved）。

### 3.7 not probe-covered

**无**。8 文件递归扫描 0 个 `@media`/`@supports`/`@container` 条件组；所有状态经强制伪类或真实属性覆盖；`::-webkit-scrollbar*` 伪元素的 UA 内部样式在 computed 上可能返回空值，但规则本身有 subject 且 before/after 同法采集（记录为覆盖限制而非省略）。

### 3.8 局限（如实记录）

- 探针以合成 selector-subject fixture 证明规则/层级 computed 结果；真实集成由 vendor mount 与视觉 compare 覆盖（§4）。
- 独立探针页只注入 `--ring` 一个宿主 token；其它主题 token 缺失处的声明可能无效，但 before/after 同环境，差异仍归因于分层。
- 探针 Chrome 版本与 dev server base-url 记录在 JSON meta；`dataHash` 是可复现的稳定性指纹，不是语义摘要。

## 4. Visual baselines

fresh app dev server `http://127.0.0.1:4327`；两 spec 全矩阵 `--visual write` 到 `_tmp/wi13-visual-after` 后逐 tag 用 runner 同款 YIQ diff（threshold 0.1）与已提交基线对比：**36 tag，3 个变化**，全部在 WI13 范围。

- `style-system-baseline`：`designer-flow` diffRatio 0.018038、`designer-report` 0.073127、`spreadsheet` 0.100040；其余 30 个逐字节未变。
- `airtable-replica-visual`：3/3 逐字节未变。

**分类：3 项“已批准提升”**（approval source：roadmap M1-WI13 + WI3 层契约；协调者 2026-12-19 带条件批准）。阈值未改（`maxDiffRatio 0.0001` / visual threshold 0.1）；无 AA 等价项；无“回退修复”项。

| suite                 | tag                 | before sha256                                                      | after sha256                                                       | diffRatio | 分类       |
| --------------------- | ------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | --------- | ---------- |
| style-system-baseline | designer-flow.png   | `1f6fbe05510d6ba3665e3fb698060e20d890c7509797dfae4fb7f977c36b440a` | `edc7e4b39517fbe35461ebc73687da7022d17bc58402ed4c0f5fb79b5bb837df` | 0.018038  | 已批准提升 |
| style-system-baseline | designer-report.png | `f2bf3280eda0e93e976f0d09beb9072ab86a1d5990322802bedd78398fc89d10` | `0d0dd1601ef6501747198aba3ee48ce2d846ea6bd70f60a350f4dace7946f044` | 0.073127  | 已批准提升 |
| style-system-baseline | spreadsheet.png     | `2ef8d8585f71e5e0cf5729e86329b0b2fcb1b2693f490f0e6d2437a5b5ff9943` | `de3ed2d0fe51397fab3c235f2f9fa1f0944ae0ca36e099bc2d4ddba4610069ae` | 0.100040  | 已批准提升 |

根因证据（page-level computed A/B：同一真实路由内切换 8 文件的 migrated↔original，逐元素 diff）：

- **designer-flow**：`.fd-edge-label .nop-text` 的排版令牌被调用方 `text-sm` 等 utility 覆盖（font-size/line-height/color/font-weight），边标签宽度随之变化；另有 `--fd-canvas-bg`/`--fd-page-bg` 多行值的 prettier 空白等价差异（非视觉）。
- **designer-report / spreadsheet**：共享 UI 组件 carrier（`@layer components`：`.nop-button`、`.nop-button-size-icon-sm`）胜过设计器 base 默认——表头/行头按钮回到标准 28px 控件高度，传播为表头与行高增加（spreadsheet 行高 24→29px，行数可见度下降但网格仍可滚动）。

批准条件 1（回归守卫，真实路由 A/B）全部通过：无新增水平滚动条（页面 `scrollWidth` 未超视口，toolbar/grid `scrollWidth` 不变）、sticky 表头未丢失（column/row header `position: sticky`，滚动后仍贴边）、无新增 hidden-overflow 裁剪容器（0→0）、控件可达（行头首/中/末按钮 `scrollIntoView` 后命中自身，工具栏末按钮命中自身）。唯一差异是行高增加导致的可见行数减少。

重基线方式：仅对 `style-system-baseline` 执行受控 `--visual write`，仅保留 3 张变化 PNG（同次 write 的 `scheduling-gantt.png` 字节抖动已还原，像素差在阈值内）。重基线后 compare 连续两次 exit 0：`2026-12-19T00-52-44-775Z-style-system-baseline`、`2026-12-19T00-53-40-796Z-style-system-baseline`；airtable `2026-12-19T00-54-29-341Z-airtable-replica-visual`、`2026-12-19T00-54-56-048Z-airtable-replica-visual`。3 项均标记 **WI16 复核签核**。

DOM gate：本 WI 未改 `tests/e2e/flux/*.flux-spec.ts`，baseline 未增（`{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）。

## 5. 契约与测试

- `packages/ui/src/__tests__/cascade-layer-contract.test.ts`：WI3 live `@layer` block 精确列表 **+8 个 base owner 块**；owner/important 断言未弱化；`!important` allowlist 身份不变（10 文件）。
- 新增 `packages/ui/src/__tests__/designer-editor-css-layering-contract.test.ts`（10 tests，含独立 `it('owner docs …')`）+ `designer-editor-css-layering-contract-helpers.ts`：
  - discovery 闭包：14 个 designer/editor 包（5 个设计面族的 core+renderers、code editor、xlang debug、print designer）中实际持有 CSS 的集合与硬编码 8 文件完全一致；
  - 8 文件各恰一个 `@layer base` 块、有头注释、无未登记顶层或 media 内 unlayered 规则（exception-aware）；
  - 15 条例外 allowlist 的 {file,selector,owner,reason,count} 精确匹配 live unlayered 规则多重集（无 stale、无增长）；
  - 无多名单 `@layer` 语句、无越权 layer；
  - `!important` 身份：designer-theme 4 / canvas 2，逐规则登记，合计 6；
  - 负例：unlayered fixture、media 内 unlayered、第二个 base 块、stale 例外、越权 `@layer skin/components`、多名单 statement、`!important` 增量、discovery 漂移。
- 既有 CSS 读取测试等义更新：`designer-theme.test.ts`、`canvas-styles.test.ts`、`code-editor-styles.test.ts`、`word-editor-renderers/styles.test.ts`、`report-field-panel-css.test.ts`。其中 code-editor 原先 `not.toContain("\n[data-slot=…")` 在 prettier 缩进后变为 vacuous，已强化为解析 selector 并断言所有命中槽位的规则都以 `.nop-code-editor` 开头。
- 定向契约：`pnpm --filter @nop-chaos/ui exec vitest run src/__tests__/designer-editor-css-layering-contract.test.ts src/__tests__/cascade-layer-contract.test.ts -t "^(?!.*owner docs).*$"` → 21 passed / 3 skipped；owner-docs 项在文档落盘后以 `-t "owner docs"` 单独通过。
- 附带扫描器修复：prettier 重排使 `bare-data-slot-selector` 把多行 selector list 的续行误报为 bare 选择器（+6，`canvas-styles.css`）。`scripts/audit/rules.mjs` 改为识别续行（前一显著字符不是 `{`/`}`/`;`/`,` 时不视为新 alternative 起点），新增两条单测；scanner baseline 手改 `find-styling-suspects` 246→191、`discover-audit-suspects` 1060→1005（同一启发式同时清掉 55 条既有续行假阳性；无产品代码新增/减少），note 见 `scripts/baselines/scanner-baselines.json`。

## 6. 验证

最终源码全链（命令输出存于执行会话日志）：

| 命令                                          |  exit | 证据/计数                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                              |     0 | turbo 49/49 tasks successful（首轮因并发会话新增的未跟踪 `flux-runtime` 测试文件 TS2322 失败；该文件随后由其 owner 修复，复跑全绿）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm build`                                  |     0 | turbo 49/49 tasks；`apps/playground/dist` 各 CSS chunk 首现层序：`index` = properties→theme→base→components→utilities（CANONICAL）、`ui` = properties→theme→base→components→skin（CANONICAL）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `pnpm lint`                                   |     0 | turbo 49/49 tasks（首轮 `check-finite-prop-contracts` 因并发会话的 `flux-renderers-basic/src/schemas.ts` 未完成改动而红；修复后复跑绿）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm test`                                   |     0 | turbo 93/93 tasks；缓存重放日志合计 2,197 test files / 18,830 passed / 4 skipped / 0 failed（49 个包带计数摘要；UI 87 files 510 tests，industrial 154 files 1,732 tests）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `pnpm check`                                  | **1** | 阻塞于 `check:duplicates-baseline`：574 clones > registered 572。**并发外因**：用原始 WI13 CSS 做 A/B，clone 数同为 574（仅 duplicated lines 364123 vs 364176，差值为 wrapper 行），证明 +2 与本 WI 无关；其余已运行的 gate（react19、react-compiler ledger、src-artifacts、oversized、active-doc anchors、package-css-exports、bundle-size、i18n、workspace-manifest、page-designer boundary、schema-prop、scada keys、scanner baselines、reporting、renderer-browser-io、event-dispatch-ctx、ai-engine、ui-consistency、ui-family-nesting、console、docs-garbled、jsdom-pragma、knip、runtime-raw-schema-reads、renderer-metamodel-residue、designer-conformance、devtools-tree-shake、windows-safe-filenames、wiring-coverage、owner-doc-semantics、baseline-line-keys、deps-baseline、e2e-flake-ledger、focus-ledger、test-barrels、api-envelope、e2e-dom gate、overlay-mask、style-ratchet）均通过 |
| `node scripts/check-style-system-ratchet.mjs` |     0 | `1598/23/93/1862/2602/0/0`（baseline 已收紧）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| visual compare                                |     0 | style 连续两次 `2026-12-19T00-52-44-775Z` / `2026-12-19T00-53-40-796Z`；airtable 两次 `2026-12-19T00-54-29-341Z` / `2026-12-19T00-54-56-048Z`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `node tools/plan-status.mjs --check`          |     0 | receipt integrity PASS；仅剩 check 未 pass 与独立 closure audit（真实状态）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

补充：`check:duplicates-baseline` 是唯一未绿 gate；未登记并发会话的 clone（worktree 纪律：不吸收他人 WIP），也未改动并发文件。

### 6.1 构建层序偏差（记录）

全 chunk 按 HTML link 顺序的首现层序实测为 `base`（code-editor chunk 先于 entry chunk）→ `properties` → `theme` → `components` → `skin` → `utilities`，非严格 canonical。原因：code-editor CSS 现在声明 `@layer base`，而它的 chunk 在 link 顺序上先于入口 chunk；随后 ui chunk 的 order statement 把新名字 properties/theme 追加在既有 base 之后。**对 WI3 契约无影响**：`base < components < skin < utilities` 的相对顺序仍然成立（真实 computed 证据：components carrier 的 Button skin 胜过 base 的 `.ss-style-swatch`），且 8 文件声明的 `--fd-*`/`--ss-*`/`--rp-*`/`--pd-*`/`--nop-code-editor-*` 与 theme-tokens/UI 零同名（theme 在 base 之后不会覆盖它们）。残差风险已登记给 WI17。

## 7. 残余与交接

- **无像素 tag 的面（computed-only + WI16 handoff）**：code editor 454 行、print designer 216、report field panel 99、page tokens 9、xlang debug 310，合计 **1,088 行**。DOM gate 禁止新增 visual site，故只由 §3 computed probe 证明；最终视觉验收归 WI16。
- **页面补偿样式 inventory（只记录，未删除）**：递归扫描 `apps/playground/src/**/*.css` 中含设计器/编辑器 marker 的规则，共 **41 条 / 3 文件**：

| 文件                         | 规则数 | layer     | 建议处置                                                                                       |
| ---------------------------- | -----: | --------- | ---------------------------------------------------------------------------------------------- |
| `flow-designer-nodes.css`    |     21 | utilities | WI15（app shell；WI1 曾路由到 WI13，本计划 Non-Goals 将其归 app 层 → 裁决 WI15，仅 inventory） |
| `styles-theme-utilities.css` |      6 | utilities | WI14/WI15 page-skin review；WI13 未改                                                          |
| `styles.css`                 |     14 | unlayered | WI14/WI15 page-skin review；WI13 未改                                                          |

逐条清单：

| file                         | selector                                                                                                   | compensated object           | disposition                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------- |
| `flow-designer-nodes.css`    | `[data-slot='dt-node']`                                                                                    | flow designer dt-node chrome | WI15 (app shell; WI1 routed to WI13, adjudicated app-level) |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='initiator'] [data-slot='dt-node-header']`                        | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='approval'] [data-slot='dt-node-header']`                         | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='cc'] [data-slot='dt-node-header']`                               | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='condition']`                                                     | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='condition'] [data-slot='dt-node-header']`                        | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='condition'] [data-slot='dt-node-title']`                         | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='condition'] [data-slot='dt-node-badge']`                         | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='condition'] [data-slot='dt-node-description']`                   | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='parallel'] [data-slot='dt-node-header']`                         | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='subprocess'] [data-slot='dt-node-header']`                       | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='end']`                                                           | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='end']::before`                                                   | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node'][data-node-variant='end'] [data-slot='dt-node-title']`                               | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node-header']`                                                                             | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node-icon']`                                                                               | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node-title']`                                                                              | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-slot='dt-node-subtitle']`                                                                           | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-mode='dark'] [data-slot='dt-node']:not([data-node-variant='end'])`                                  | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-mode='dark'] [data-slot='dt-node'] [data-slot='dt-node-title'], … [data-slot='af-node']`            | flow designer dt-node chrome | WI15                                                        |
| `flow-designer-nodes.css`    | `[data-mode='dark'] [data-slot='dt-node-header'], [data-mode='dark'] [data-slot='af-node-header']`         | flow designer dt-node chrome | WI15                                                        |
| `styles-theme-utilities.css` | `.nop-glass-card`                                                                                          | flow designer glass card     | WI14/WI15 page-skin review                                  |
| `styles-theme-utilities.css` | `.nop-glass-card-glow`                                                                                     | flow designer glass card     | WI14/WI15 page-skin review                                  |
| `styles-theme-utilities.css` | `.nop-designer-node[data-selected] [data-slot='designer-node-body'] > :where(.nop-glass-card)`             | designer node body           | WI14/WI15 page-skin review                                  |
| `styles-theme-utilities.css` | `.nop-designer-node:not([data-selected]):hover [data-slot='designer-node-body'] > :where(.nop-glass-card)` | designer node body           | WI14/WI15 page-skin review                                  |
| `styles-theme-utilities.css` | `[data-mode='dark'] .nop-glass-card`                                                                       | flow designer glass card     | WI14/WI15 page-skin review                                  |
| `styles-theme-utilities.css` | `.react-flow__controls`                                                                                    | xyflow controls              | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `.report-designer-demo`                                                                                    | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-header']`                                                                         | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-header'] [data-slot='spreadsheet-toolbar-separator']`                             | spreadsheet toolbar chrome   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-header'] [data-slot='spreadsheet-toolbar-group']`                                 | spreadsheet toolbar chrome   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-body']`                                                                           | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-field-panel-shell']`                                                              | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-field-panel-shell'][data-collapsed]`                                              | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-panel-toolbar']`                                                                  | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-panel-toggle']`                                                                   | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-field-panel']`                                                                    | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-canvas']`                                                                         | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-inspector']`                                                                      | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `[data-slot='report-demo-log']`                                                                            | report designer demo shell   | WI14/WI15 page-skin review                                  |
| `styles.css`                 | `.nop-code-editor:not([data-has-toolbar]) > [data-slot='code-editor-toolbar']`                             | code editor toolbar          | WI14/WI15 page-skin review                                  |

- **WI1 路由裁决**：WI1 matrix 把 `flow-designer-nodes.css` 路由到 WI13（designer/editor 面），但本计划 Non-Goals 明确 app-level playground 设计器页面 CSS 属 app 层。裁决：该文件是 `apps/playground` 的 `@layer utilities` 壳层补丁，WI13 只 inventory，处置归 **WI15**（页面/壳层清理）；未删除任何页面规则。
- print-designer CSS 已在 §1 处理；剩余页面/壳层迁移 → WI14/WI15。最终全项目视觉验收 → **WI16**；ratchet 转硬门禁 → **WI17**。

## 8. record-note 评估

- 无新增 `docs/bugs/`：迁移为等值包裹；computed 差异已分类（utility 契约胜出、prettier 空白、vendor/important 例外）。
- 无新增 `docs/lessons/`：层优先级与重基线流程已在 WI3/WI7–WI12 owner doc 覆盖。
