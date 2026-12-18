# M1-WI12 领域渲染器 CSS 分层归一审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi12-domain-renderer-css-plan.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载。
> 相对 WI11 交付：`af49f8454`。
> Executor：`wi12-executor`；执行日期 2026-12-19。

## 1. 交付决策

- **11 个领域 renderer CSS 文件整体包裹进 `@layer base`**（每文件恰一个块，块前登记 `/* M1-WI12: shipped defaults live in @layer base (WI3 contract). */`）：ai、mobile、scheduling 的 calendar/gantt/kanban/barcode-input、industrial 的 styles 与 editor/styles、map、pivot、dashboard。
- **graph**：`flux-renderers-graph/src/styles.css` 原已有一个 `@layer base` 块；本 WI 把 10 条顶层 unlayered 规则按原顺序并入该块（不新增第二块），11 条 style rule 全部位于 base。
- **scheduling manifest**：`flux-renderers-scheduling/src/styles.css` 只有 4 条 `@import`、0 条规则，保持 import-only（`@import` 在 layer 内会被浏览器丢弃）；被 import 的四个文件各自分层。
- **calendar-print**：`flux-renderers-scheduling/src/calendar/utils/calendar-print.css` 保持 unlayered，登记 `keep-unlayered-registered`：owner = scheduling print；理由 = 迁入 base 会把 14 个 print `!important` 变成 base important（压过 utilities/skin important），print 上下文 runner 无法探针证明，也没有宿主覆盖路径；count = 14（`@media print` 内，含一个 `@page` 块）。
- **3D**：`flux-renderers-3d` 无 `*.css`（canvas 绘制）→ `checked-none`；8 个包的 discovery 集合恰为 14 文件。
- **无交付 TSX/JS 变更**：唯一代码改成临时探针 mount/route（`apps/playground/src/wi12-probe-mount.tsx` + `domain-route-entries.ts`/`domain-route-pages.tsx` 注册），已在交付前删除并还原；页面补偿样式只 inventory/交接（WI14/WI15），print-designer 属 WI13。
- selector/声明值/声明顺序/注释语义不变；最终文件经 prettier 格式化（仅缩进/换行空白）。`calendar-print.css` 与 `scheduling/styles.css` 未改（逐字节相同）。

## 2. 指标

- WI2 ratchet：`2221/39/93/1862/2602/0/0` → **`1865/27/93/1862/2602/0/0`**（`unlayeredCssRules` 2221→1865 = −356；`unlayeredCssFiles` 39→27 = −12；`importantDeclarations` 93、`arbitraryUtilityTokens` 1862、`literalColorTokens` 2602、duplicate 0/0 不变）。
- −356 规则构成：11 个包裹文件 + graph 的 10 条规则移入 layer；`calendar-print.css` 的 12 条 unlayered 规则与 scheduling import manifest（0 规则）保持 unlayered。
- baseline 已按规程收紧：`node scripts/check-style-system-ratchet.mjs --update-baselines --note "..."`，note 见 `scripts/baselines/style-system-ratchet-baseline.json` `_header.reRegistrationNotes` 末条（明确 calendar-print 与 import manifest 仍 unlayered）。

## 3. Computed probe

### 3.1 方法与临时资产

- 临时 mount/route：`apps/playground/src/wi12-probe-mount.tsx` + domain route `#/wi12-probe`（`homeVisible: false`），交付前删除/还原。
- 驱动：`_tmp/wi12-computed-probe.mjs`（Node，复用 `@nop-chaos/flux-test-server` 的 `launchBrowser` 真实 Chrome + CDP）。**偏离计划文件名**：计划 Targets 写 `_tmp/wi12-computed-probe.flux-spec.ts`；flux spec 以 browser platform 打包（不能 `node:fs`）、runner 丢弃 spec 返回值、browser-console artifact 上限 500 条，都无法承载完整 computed 矩阵，故用同仓库 launcher 的 Node 驱动完成同一采集目标（fixture 仍由临时 mount route 承载）。
- 规则矩阵：`_tmp/wi12-rule-matrix.json`（`_tmp/wi12-build-matrix.mjs` + `_tmp/wi12-probe-lib.mjs` 递归遍历 at-rule）。**357 条 style rule**（396 个 selector alternative），逐文件：ai 136、mobile 26、calendar 67、gantt 30、kanban 28、barcode-input 8、industrial 6、industrial editor 29、map 13、graph 11（含既有 base 块内 1 条）、pivot 2、dashboard 1。
- 覆盖闭合：每条 rule 的每个 selector alternative 生成一个 fixture（含祖先链/属性/类/`:not`/`:is`/`:has`/`:nth-child`/`:first-child` 的 DOM 描述），100% rule 有 subject；23 条 rule（27 alternative）登记 not-probe-covered（见 3.2）。334 条 rule / 369 个 alternative 可探针；309 个 utility 竞争变体；挂载 fixture 705 个。
- 状态从 selector 推导并逐 fixture 断言：default、`[data-mode='dark']`/`.dark` 属性轨（20 rule）、`:root:not([data-mode=…])`（18）、`:hover`（26）、`:active`（2）、`:disabled`（1）、`::before`（2）、`::marker`（2）、`:has()`（1）、`:nth-child()`（6）、`:is()/:where()`（4）、`:not()`（23）。**checked-none**：`:focus`/`:focus-visible` 0 条、open/closed 0 条、宽度 media 0 条（仍采集 desktop 1440×900 与 mobile 375×667 两个视口）。
- utility 竞争：对每条规则的首个可映射属性注入真实 `@layer utilities` 规则（`wi12-u-*`，映射表在驱动内；不使用 `!important`），保证 before/after 能暴露“utility 现在胜出”。
- 阶段：`desktop-light`、`desktop-dark`、`mobile-light`（各 369 captures）、`state-hover`（26）、`state-active`（2）、`utility-default`（309）。
- 显式 custom property 清单：12 文件声明与消费的并集 **98 个**（声明 34、消费 88），每个 subject 逐名查询；另含完整 enumerable `getComputedStyle` 属性。
- 稳定性：动画经 Web Animations API 暂停在 t=0，transition duration/delay 置 0；每个 fixture 容器 `contain: layout paint` 隔离（fixed/absolute 覆盖物不跨 fixture 拦截指针）；`html { overflow-y: scroll }` 固定滚动条。两次 after 采集 `dataHash` 完全一致（确定性证据）。
- sourceHash recipe：`sha256(UTF-8 of concat(`${path}\n${fileContent}\n`) for the lexicographically sorted file list)`，Node 侧计算写入 meta。

### 3.2 not probe-covered（登记 + 静态归一化证明）

| 类别                         | rule 数 | media 块 | 证明                                                                                                          |
| ---------------------------- | ------: | -------: | ------------------------------------------------------------------------------------------------------------- |
| `prefers-color-scheme`（AI） |      18 |       12 | 静态归一化：剥离新增 wrapper 后与迁移前 token 等价（见 3.3）；**只证明规则身份，不证明 media 条件下级联等价** |
| `prefers-reduced-motion`     |       5 |        4 | 同上                                                                                                          |
| print（calendar-print）      |      12 |        1 | 文件逐字节未改（`byteEqual=true`），14 个 `!important` 全在 `@media print`                                    |

runner 不支持 `setEmulatedMedia`/CDP escape，这是登记的覆盖限制。

### 3.3 静态归一化证明（规则身份）

- 11 个包裹文件：剥离 `M1-WI12` 头注释与 `@layer base { … }` wrapper 后，迁移前（快照）vs 最终源码：prettier 前 `byteEqual=true`（全部 11 个）；prettier 后 `byteEqual=false` 但 `tokenEqual=true`（注释剥离、空白折叠、结构标点 `(),;{}` 周围空白归一；selector/声明 token 序列一致）。
- graph：按文档顺序的 rule identity（selector + token 归一化 body）前后相等，11 条 rule。
- `scheduling/styles.css` 与 `calendar-print.css`：最终源码与迁移前逐字节相同。
- 多行 custom property：`--ai-sender-mono`/`--ai-md-mono` 的声明值在空白折叠后前后相同；computed 值差异仅为 prettier 重排续行缩进（`\n    monospace` → `\n      monospace`，token 序列相同，470 个 capture 全为空白级），属 CSS 序列化空白，不影响 font-family 语义。

### 3.4 before/after 采集与对比

| 项         | before                                                             | after                                                              |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| runId      | `wi12-probe-before-2026-12-18T20-31-15-050Z`                       | `wi12-probe-after-2026-12-18T20-57-39-048Z`                        |
| sourceHash | `913aac61a46b51f83b7df0b510bf54147c8c311cc62173b2b01d4fc0b3ce766a` | `5cf45988b239d8993e553011b557d82c7f29d8892de7eb9d65710cd201b0d5a0` |
| dataHash   | `2801bc78974aa3f50314b9857b9c088159e5ec217621cf0e98253d20a07ebfcd` | `83643165aae7e7e4480c37839face49af4f285959868ed1375e4ec61bc1b33b7` |
| matrix sha | `73a3eacc4ed2543928f7b1f7998d3389dbbd5c9fbefb5a5792381cf94620e7d1` | 同左（复用同一矩阵，fixture 不变）                                 |
| Chrome     | `HeadlessChrome/159.0.0.0`                                         | 同左                                                               |

- before 采集于任何 CSS 迁移**之前**；after 采集于最终源码（fresh dev server `http://127.0.0.1:4317`；当前源码重算 sourceHash = after 记录值）。
- 对比：**1,553,980** 个属性值；**1,449** 条差异，分类：**979 `accept-utility-win`**、**470 formatting-equivalent**（`--ai-*-mono` 空白序列）、**0 未批准**。
- `accept-utility-win` 均由 309 个 utility 变体产生（309/309 找到 competing declaration；如 `display`、`margin`、`color`、`border-radius`、`font-size`、`z-index` 等），属 WI3 契约预期：分层后 utilities 首次胜过 renderer 默认。
- 另 1 条非 utility 的批准差异：`[data-slot='ai-bubble-markdown'] .katex-display` 的 margin `10.5px → 14px`（3 个阶段 × 4 个 margin 属性）。根因：宿主 import 的 `katex/dist/katex.min.css` 是 unlayered，分层后按 WI3 级联契约胜过 `@layer base`（与 utility 同一“unlayered caller wins”位置）；AI 规则自身的 `overflow-x/y`、`text-align` 仍生效。分类记 `accept-utility-win`（附注竞争者不是 utility 而是 unlayered katex 样式表）。
- 局限（如实记录）：探针是合成 selector-subject fixture（不是完整 renderer 挂载），证明的是规则/层级的 computed 结果；真实集成由视觉 compare 覆盖。`prefers-color-scheme`/`prefers-reduced-motion`/print 无 computed 证明。

## 4. 视觉基线

fresh dev server `http://127.0.0.1:4317`；`--visual write --visual-baseline-dir _tmp/wi12-visual-after` 全矩阵采集后逐 tag 与已提交基线像素对比（runner 自带 YIQ diff）。阈值未改（`maxDiffRatio 0.0001` / visual threshold 0.1）。

- `style-system-baseline`：33 tag 中 **2 个变化**（`ai-bubble` diffRatio 0.014841、`scheduling-kanban` 0.015483），其余 31 个逐字节未变。
- `airtable-replica-visual`：3/3 tag 逐字节未变。
- **分类：2 项“已批准提升”**（approval source：roadmap M1-WI12 deliverable + WI3 层契约，同 WI11 先例；无 AA 等价项）。无“回退修复”项。

| suite                 | tag                   | before sha256(16)  | after sha256(16)   | 分类       | 根因/证据                                                                                                                                          |
| --------------------- | --------------------- | ------------------ | ------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| style-system-baseline | ai-bubble.png         | `49f83b5fe87064c8` | `5417f0e68c6bb261` | 已批准提升 | AI 动作按钮 28px/8px 圆角/0 边框被共享 UI Button 默认 skin（components 层）与调用方 utility 覆盖为 24px/10px/1px transparent，气泡内容整体上移 4px |
| style-system-baseline | scheduling-kanban.png | `36dc040de41ad959` | `da91d92bc19a73e9` | 已批准提升 | `rounded-xl`/`text-xs` 等调用方 utility 首次胜过 kanban 默认：圆角 8→12px、卡片正文 14→12px、行高 20→16px                                          |

- 2 张 PNG 已受控重基线；重基线后 `style-system-baseline` compare **连续两次 exit 0**（run `2026-12-18T21-10-34-973Z`、`2026-12-18T21-11-28-115Z`），`airtable-replica-visual` compare exit 0（run `2026-12-18T21-12-19-659Z`）。
- 根因证据：page-level computed dump（`_tmp/wi12-page-{ai-bubble,kanban}-{before,after}.json`；before 由临时还原原始 CSS 采集后恢复）。详见 `docs/testing/e2e-baseline-ledger.md` 2026-12-19 增补。
- DOM gate：本 WI 未改 `tests/e2e/flux/*.flux-spec.ts`，baseline 未增。

## 5. 契约与测试

- `packages/ui/src/__tests__/cascade-layer-contract.test.ts`：WI3 live `@layer` block 精确列表 **+11 个 base owner 块**（graph 块已存在、不新增）；owner/important 断言未弱化；`!important` allowlist 不增（10 文件身份不变）。
- 新增 `packages/ui/src/__tests__/domain-renderer-css-layering-contract.test.ts`（11 tests）+ `domain-renderer-css-layering-contract-helpers.ts`（递归扫描条件组）：
  - 8 个包 discovery 与**硬编码 14 文件期望集**完全一致；
  - 11 包裹文件各恰一个 `@layer base` 块、无顶层或 `@media` 内 unlayered 规则、有头注释；
  - graph 恰一个 base 块、11 条规则全在块内、原 10 selector 全在；
  - manifest import-only；
  - calendar-print 无 layer 块、unlayered、`!important` 恰 14 且全在 print、为 14 文件中唯一非零；
  - WI3 allowlist 身份不变（硬编码 10 文件）；
  - 无多名单 `@layer` 语句；
  - 负例：unlayered fixture、media 内 unlayered、第二个 base 块、多名单语句、越权 `@layer skin`、graph 漂移（新增 unlayered / 第二块 / 缺 selector）、`!important` 增量（15 / print 外）；
  - owner-doc sync（`styling-system.md` WI12 节关键词 + 审计文件存在）。
- `pnpm --filter @nop-chaos/ui test`：85 files / 489 tests 全绿；full `pnpm test` 结果见 §6 验证。

## 6. 验证

最终源码全链（`pnpm` 命令输出存于执行会话日志；无失败项）：

| 命令                                          | exit | 证据/计数                                                                                                                                                                                                                                                                                    |
| --------------------------------------------- | ---: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                              |    0 | turbo 49/49 tasks successful                                                                                                                                                                                                                                                                 |
| `pnpm build`                                  |    0 | turbo 49/49 tasks；built CSS first-occurrence 层序 canonical（playground `index-*.css` / `ui-*.css`：properties→theme→base→components→skin→utilities；chunk 中段的 `@layer components,skin;` / `@layer skin,utilities;` order statement 是 Vite CSS 拆分产物，非源码，首现顺序仍 canonical） |
| `pnpm lint`                                   |    0 | turbo 49/49 tasks successful                                                                                                                                                                                                                                                                 |
| `pnpm test`                                   |    0 | turbo 93/93 tasks successful；19,167 tests passed，无 failed（少量 skipped 为既有）                                                                                                                                                                                                          |
| `pnpm check`                                  |    0 | turbo 93/93 tasks successful（含 focus-ledger、duplicates、scanner baselines、knip、ui-family-nesting、e2e DOM gate、style ratchet、oversized、test-barrels、`test:scripts`）                                                                                                                |
| `node scripts/check-style-system-ratchet.mjs` |    0 | `1865/27/93/1862/2602/0/0`（baseline 已按 §2 收紧）                                                                                                                                                                                                                                          |
| visual compare                                |    0 | style `2026-12-18T21-10-34-973Z-style-system-baseline`、`2026-12-18T21-11-28-115Z-style-system-baseline`；airtable `2026-12-18T21-12-19-659Z-airtable-replica-visual`                                                                                                                        |
| `node tools/plan-status.mjs --check`          |    0 | 执行期结构检查无结构错误（pending 项为交付前预期）                                                                                                                                                                                                                                           |

补充：`check:scanner-baselines` 曾因 prettier 换行触发 bare-data-slot 扫描器 2 条假阳性而红；已按 §5 修复扫描器并重登记（248→246 / 1062→1060，无实际新增 suspect），最终 `pnpm check` exit 0。

## 7. 残余与交接

- 页面补偿样式（本轮只 inventory、未删除）：递归扫描 `apps/playground/src/**/*.css` 中含领域 renderer marker（`ai-`/`nop-ai`/`notice-bar`/`wheel-picker`/`picker-view`/`floating-panel`/`floating-bubble`/`image-viewer`/`index-bar`/`number-keyboard`/`calendar`/`gantt`/`kanban`/`barcode`/`scada`/`map-`/`graph`/`pivot`/`dashboard` 等）的 selector 行，共 **122 条候选规则 / 8 个文件**：`pih-replica.css` 54、`complex-pages/deepseek-replica.css` 24、`complex-pages/shared/replication.css` 15、`linear-replica.css` 13、`notion-replica.css` 7、`cal-replica.css` 5、`antdpro-replica.css` 3、`airtable-replica.css` 1。启发式按 selector 行匹配，逐条 file/selector/补偿对象/处置裁定属 **WI14/WI15**（页面 skin 所有权）；本 WI 未改任何页面 CSS。
- print-designer CSS → **WI13**；剩余页面/壳层迁移 → **WI14/WI15**。
- `calendar-print.css` 保持 unlayered（keep-unlayered-registered，owner scheduling print，count=14）；scheduling manifest 保持 import-only；`flux-renderers-3d` 无 CSS（checked-none）。`theme-compatibility.md` 无需更新：该文件未迁层，无宿主覆盖路径变化。
- `prefers-color-scheme` / `prefers-reduced-motion` / print 分支 not probe-covered（runner 限制），仅规则身份静态证明。
- 后续全项目视觉验收与最终重基线：**WI16**；ratchet 转硬门禁：**WI17**。

## 8. record-note 评估

- 无新增 `docs/bugs/`：迁移为等值包裹；computed 差异均已按契约分类（utility/katex 竞争者胜出、mono 空白）。
- 无新增 `docs/lessons/`：层优先级与重基线流程已在 WI3/WI7–WI11 owner doc 覆盖。
- 页面级 katex 竞争者现象已写入 `styling-system.md` WI12 节与本审计 §3.4。
