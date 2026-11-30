# WT10 Report Viewer — UI/UX 页面级走查审计（2026-11-30 · R2 独立复测）

> **审计对象**: Flux Test Report Viewer（WT10-polished），`http://127.0.0.1:8981/index.html`，fixture 含 6 specs（3 passed / 2 failed / 1 timeout，含 1 个 flaky 标记）。
> **审计方法**: 三份 skill 叠加执行 —
> `docs/skills/visual-page-quality-inspection-prompt.md`（维度 A/B/**B2**/C/D/E/F + 状态矩阵 + 目视发现→程序化取证强制转换 + 严重度判级）、
> `docs/skills/ux-design-pattern-audit-prompt.md`（视角 1–12，重点 7 颜色 / 8 间距 / 11 产品完成度 / 12 视觉原创性）、
> `docs/skills/interaction-state-audit-prompt.md`（A–G 交互过程态缺陷类 + V1–V7 状态不变量）。
> **取证方式**: 仓库 CDP launcher（`packages/flux-test-server/dist/launcher.js` → `launchBrowser({}).newPage(url,{width,height})` + `browser.client.send()`），
> `Runtime.evaluate` 探针 + `Page.captureScreenshot`。**每条发现的 pass/fail 判据均为 computed style / `getBoundingClientRect` / WCAG 对比度数值；截图仅作定位佐证。**
> **探针脚本**: `_tmp/wt10-audit/probe1..probe18*.mjs`（`.gitignore` 内，不入库）。
> **截图**: `_tmp/wt10-audit/A1..A6-*.png`、`01..17-*.png`。
> **审计日期**: 2026-11-30 · **执行**: 自动化 agent（fresh session，**未修改任何产品代码**）
> **与同名前置报告的关系**: 本文件为本轮独立复测。同日 earlier 报告（`2026-11-30-wt10-report-ui-ux-audit-earlier.md`）中若干条已被本轮取证**证伪或状态变化**，差异见 §10。
> **复核状态**: 全部发现为同一 session 内程序化取证，**尚未经独立复核 agent 复核**——按 `00-audit-execution-guide.md`，本审计在独立复核前不得视为"已验收"。

---

## 0. 执行摘要

| 项                 | 结论                                                                                                                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 总体判定           | **有风险**：功能完整、空态/焦点/深色模式/间距栅格均达标，但存在 2 个系统性 P1——「全部按钮圆角为 0」与「卡片描边为纯黑/纯白（21:1）」——它们共同构成"配色/线条/边框不对"的直接观感来源                                                                                   |
| 最严重单项         | `[WT10-B2-01]` 全部 10 个 `<button>` computed `borderTopLeftRadius: 0px`。按钮 class 确实带 `rounded-[min(var(--radius-md),12px)]`，但该 arbitrary 工具类**在生成的 CSS 中不存在**（枚举 40 条 `rounded*` 规则，0 条匹配），被 base 层 `button{…border-radius:0}` 兜底 |
| 最刺眼的视觉项     | `[WT10-B2-02]` summary-card / list-card / spec-detail / 3 张 stat-card 的 `border` 解析为 `rgb(0,0,0)`（dark 下 `rgb(255,255,255)`），对比度 **21.0:1 / 18.46:1**；而真实分隔线仅 1.24:1——卡片边比分隔线重 **17 倍**                                                   |
| 最影响"读报告"的项 | `[WT10-B-01]` `passed` 徽标 **2.55:1**（需 4.5）、`timeout` **3.00:1**、stat 卡 passed 大数字 **2.87:1**；`[WT10-B-02]` 活跃 chip 计数 **1.88:1**                                                                                                                      |
| 视觉原创性         | **仍是"安全默认组件堆叠"**：整页仅 **2 个 SVG**（1 个 chevron-down + 1 个隐藏 input 关联），表格行/表头/选项卡/统计卡 **0 个图标**；状态符号是 CSS `::before` 文本 `✓ `/`✕ `                                                                                           |
| 发现总数           | **发现 25 条**（P0: 0 · P1: 4 · P2: 11 · P3: 10）+ 2 条通过项 + 1 条误报排除                                                                                                                                                                                           |
| 建议修复顺序       | 见 §9 修复优先级清单；批次建议见 §10                                                                                                                                                                                                                                   |

---

## 1. 审计范围与状态矩阵覆盖

### 1.1 被审计表面

| 表面                                 | 入口                                                                             | 覆盖                                         |
| ------------------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------- |
| 汇总屏（用例 tab）                   | `index.html` 默认                                                                | ✅ light/dark × 1280/800/375                 |
| 用例列表 + 筛选条                    | `[data-testid="list-card"]`                                                      | ✅ 6 种状态过滤 chip、搜索空态               |
| spec 详情面板                        | 点行展开；9 个 tab（错误/断言/回放/console/network/screenshot/命令树/trace/dom） | ✅ 9 tab 全量几何取证 + 错误/断言/命令树截图 |
| 历史 tab（趋势/失败 Top/flake 统计） | `[data-testid="tab-history"]`                                                    | ✅ light/dark × 1280/800                     |
| 主题切换                             | `[data-testid="theme-toggle"]`                                                   | ✅ light↔dark 双份取证                       |

### 1.2 状态矩阵执行情况

| 维度          | 执行                                                   | 证据                                                        |
| ------------- | ------------------------------------------------------ | ----------------------------------------------------------- |
| 主题          | light + dark（全维度双份）                             | `A1`/`A2`（汇总）、`A3`/`A4`（详情）                        |
| 视口          | 1280×900 / 800×900 / 375×720                           | `A5`（800）、`A6`（375 溢出）                               |
| 默认 → hover  | 行、chip、主题按钮、detail tab                         | `probe7` hover diff（真实 CDP 鼠标事件）                    |
| focus-visible | 6 类元素 × 双主题，含真实键盘 Tab                      | `probe12`（`transition-all` 落定后 400ms 复测）             |
| selected      | 行展开（`aria-expanded`）、active tab/chip             | `probe10`、`probe8`                                         |
| disabled      | 全页扫描                                               | `probe10`（`flaky` 分支有 `disabled`，当前 fixture 未命中） |
| empty         | 真实键入 "zzzz" 无匹配                                 | `14-empty-search-light.png` ✅ 空态文案非空                 |
| loading       | 静态 prerender 报告，无异步路径                        | 记 `—`（不适用，**非缺陷**）                                |
| 弹层          | 无 Dialog/Sheet/Drawer 触发面；`Select` content 未展开 | 维度 H 标 `—`                                               |
| 拖拽          | 无拖拽面                                               | 维度 G 标 `—`                                               |

### 1.3 维度计分卡

| 表面                | A 交互    | B 颜色               | B2 边框线条                  | C 布局          | D 间隔               | E 排布           | F 一致性         | 总评       |
| ------------------- | --------- | -------------------- | ---------------------------- | --------------- | -------------------- | ---------------- | ---------------- | ---------- |
| 汇总屏 light 1280   | warn (P3) | **fail** (B-01/B-02) | **fail** (B2-01/B2-02/B2-03) | pass            | warn (D-01/D-02)     | **fail** (E-01)  | —                | 有风险     |
| 汇总屏 dark 1280    | warn (P3) | **fail** (B-03)      | **fail** (B2-01/B2-04)       | pass            | warn                 | warn             | —                | 有风险     |
| spec 详情 light     | warn      | warn (B-04/B-05)     | **fail** (B2-01/B2-05)       | pass            | warn (D-04)          | warn (E-03/E-04) | fail (F-01/F-03) | 有风险     |
| 历史 tab light/dark | pass      | fail (B-02 迁移)     | **fail**                     | pass            | **pass**（24/24 ✅） | warn (E-05)      | warn (F-02)      | 有风险     |
| 375 窄视口          | —         | —                    | —                            | **fail** (C-01) | —                    | —                | —                | **不达标** |

> 计分口径（visual-skill）：pass = 无 P0–P2；warn = 仅 P3；fail = 存在 P0–P2；不适用标 `—`。

---

## 2. 系统性根因表（一次修复收多条）

| RC       | 根因                                                                                                                                 | 波及发现            | 元素规模           | 修复层级                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------ | -------------------------------------------------------------- |
| **RC-1** | Tailwind 未生成按钮的 arbitrary 圆角类 `rounded-[min(var(--radius-md),12px)]`，base 层 `button,input,select,…{border-radius:0}` 生效 | B2-01, E-02, F-01   | 10 按钮            | `packages/ui/src/components/ui/button.tsx` / 构建期 class 扫描 |
| **RC-2** | 容器写 `border` 未写 `border-border`，`border-color` 回退 `currentColor` → 纯黑/纯白                                                 | B2-02, B2-04, B2-05 | 6 容器 × 2 主题    | `viewer/app.tsx`、`viewer/spec-panels.tsx`                     |
| **RC-3** | status token 亮度直接做前景压在 12% 同色底上，light 下不足                                                                           | B-01, B-03, B-04    | 10 徽标 + 1 大数字 | `theme/tokens.css: --status-*`                                 |
| **RC-4** | `.flux-chip-count { color: inherit }` —— active chip 继承 `--primary-foreground`(白)，底色仍是 `--muted/0.6`                         | B-02                | 7 chip × 1 active  | `theme/tokens.css: .flux-chip-count`                           |
| **RC-5** | 摘要区信息未去重：统计卡 / counts 行 / chip 计数 / 表内断言列四处重复同一批数字，且 4 卡视觉权重全等                                 | E-01, E-03          | 4 区               | `viewer/app.tsx`                                               |
| **RC-6** | 全站无图标体系（2 个 SVG / 整页），状态仅靠色块 + CSS 伪元素文本                                                                     | E-02, E-06          | 整页               | 新增图标层（`lucide-react` 已在依赖）                          |

---

## 3. 发现条目（每条 ≥10 行：现象/证据(数字)/判据/影响/建议/severity）

### [WT10-B2-01] 全部按钮圆角为 0px —— Tailwind 未生成按钮圆角工具类，被 base reset 兜底

- **页面/路由**: `index.html` 全部表面（汇总 / 详情 / 历史 / 双主题）
- **主题/视口/状态**: light + dark / 1280 / 默认态
- **截图**: `_tmp/wt10-audit/A1-summary-light-1280.png`、`A3-detail-light-1280.png`
- **目视描述**: 卡片、tab 容器、徽标都有圆角，唯独所有按钮（主题切换、筛选 chip、复制错误）是刀切直角块，观感像"未套样式的原生控件"。
- **程序化证据**（`probe15-radiusdebug.mjs`、`probe16-btncls.mjs`）:
  - 探针: 遍历 `document.styleSheets` 的 `cssRules`，筛出所有命中 `border-radius` 且 `el.matches(selectorText)` 的规则
  - 输出: `[data-testid="theme-toggle"]` computed `borderTopLeftRadius = "0px"`；同元素 `--radius-lg = "0.5rem"`（变量存在）
  - 命中规则仅 **1 条**: `{layer:"base", sel:"button, input, select, optgroup, textarea, ::file-selector-button", radius:"0px"}`
  - 元素 class 明确含 `rounded-[min(var(--radius-md),12px)]`（Button `size="sm"`），但 `probe16` 枚举的 **40 条** `rounded*` 规则中**无一条**匹配该 arbitrary value
  - 对照: `summary-card` radius `8px`、tab trigger `6px`、badge `32px`、`.flux-chip-count` `9999px` 全部正常
  - `probe10` 全量按钮审计: **10/10** 按钮 `radius: "0px"`
- **判据**: styling-system.md「圆角一致性」（同层级同档、嵌套圆角=外层−padding）；shadcn/ui Button 基线。本仓 `button.tsx:13` 已声明 `rounded-lg`，被 `:47` 的 `sm: rounded-[min(var(--radius-md),12px)]` 覆盖。
- **用户影响**: 每个非设计用户都会感知"按钮是方块、卡片是圆角"的混搭；这是页面观感低于 Playwright/Cypress 参考的直接来源之一（参考实现所有控件统一 6–8px 圆角）。不阻塞任务，但系统性拉低"完成度"。
- **修复方向**:
  1. **首选**（不引入特例、与 shadcn 契约一致）: `button.tsx` 把 `size.sm` 的 `rounded-[min(var(--radius-md),12px)]` 改为静态 `rounded-md`；`icon-xs`/`icon-sm`/`xs` 同理；
  2. 或在 `tokens.css` 的 `@layer base` 追加 `button, [data-slot="button"] { border-radius: var(--radius-md); }`；
  3. 若保留 arbitrary 写法，需在构建期显式登记该 utility（`@source inline()` 或候选提取白名单）。
- **严重程度**: **P1**

### [WT10-B2-02] 主卡片描边解析为纯黑 / 纯白（21.0:1 / 18.46:1）—— `border` 未配 `border-border`

- **页面/路由**: `index.html` 汇总 + 详情（`summary-card` / `list-card` / `spec-detail` / `stat-card-exit` / `stat-card-failed` / `stat-card-duration`）
- **主题/视口/状态**: light 与 dark 双份
- **截图**: `A1-summary-light-1280.png`（可见 summary 外框是黑色硬线）、`A2-summary-dark-1280.png`
- **目视描述**: 汇总卡与列表卡的外框是明显偏黑的硬线；内部的表格行分隔线却是浅灰。四张同级统计卡出现三种描边色（黑 / 绿 / 黑 / 黑）。
- **程序化证据**（`probe4-pixels.mjs`、`probe2-full.mjs` B2_borderContrast）:
  - 探针: 读容器 computed `border`，对 border-color 与逐层合成后的相邻 bg 求 WCAG 对比度
  - light 输出: `summary-card` → `1px solid rgb(0,0,0)` on `rgb(255,255,255)` = **21.00:1**；`list-card` 同；`stat-card-exit` / `stat-card-failed` / `stat-card-duration` 同 `rgb(0,0,0)`；`stat-card-passed` → `rgb(29,175,82)` = **2.87:1**
  - dark 输出: 同一批 → `1px solid rgb(255,255,255)` on `rgb(18,20,22)` = **18.46:1**
  - 同时刻合法分隔线: `rgb(225,231,239)` on `#ffffff` = **1.24:1**（dark `rgb(40,42,47)` on `#121416` = **1.29:1**）→ 卡片边与分隔线相差 **17 倍**
  - `probe3` 统计: 5 个元素命中"黑白 border"，其余 8 个为 `rgb(225,231,239)`
  - 源码: `viewer/app.tsx:249` / `:258` `className={cn('rounded-lg border p-3', …)}` —— 只写 `border`，未写 `border-border`
  - tokens 正确值现成: `--border: 214 32% 91%`（= `rgb(225,231,239)`），**变量存在却未被消费**
- **判据**: visual-skill **B8**（描边与背景对比克制，light 下 border 通常 <1.5:1）、**B10**（不用描边做装饰）；shadcn/ui Card 恒 `border-border`；WCAG 1.4.11 是**下限**而非目标。
- **用户影响**: 用户看到"双层描边"——黑色外框 + 浅灰内线；且 4 张统计卡描边不统一，会让用户误以为"黑色框 = 有问题"，而 `duration` 明明是中性信息却是黑框 → **错误的语义暗示**。
- **修复方向**: 卡片根 class 改为 `rounded-lg border border-border`；`stat-card-passed` 的 `border-pass` 全饱和绿（2.87:1）同样过重，改 `border-pass/35`。统一后只保留"中性（`--border`）+ 语义弱色"两档强度。
- **严重程度**: **P1**（系统性 6 容器 × 2 主题，B8 + B10 双违）

### [WT10-B-01] `passed` 徽标对比度 2.55:1（需 4.5）、`timeout` 3.00:1 —— status token 做前景不可读

- **页面/路由**: 用例列表每行状态徽标 + 详情头部徽标（4 处 passed、1 处 timeout）+ `stat-card-passed` 大数字
- **主题/视口/状态**: light / 1280 / 默认
- **截图**: `A1-summary-light-1280.png`（"passed" 绿字压浅绿底，明显发虚）
- **目视描述**: 绿色 `passed` 徽标是全列表最难读的文字，比相邻灰色 spec 名浅得多。
- **程序化证据**（`probe14-contrast.mjs`，alpha 逐层合成后计算）:
  - 探针: 每个 `[data-slot="badge"]` 取 computed `color` + `effBg()` 逐层合成，算 WCAG 对比度
  - light 输出: `"passed" #1daf52 on #e4f5ea @12px = **2.55**`（需 4.5，**FAIL** ×4 处）；`"timeout" #d17205 on #f9eee1 @12px = **3.00**`（**FAIL**）
  - 同组对照: `"failed" #cc1e1e on #f9e4e4 = 4.57`（刚过线）、`"12/12" #0f1729 on #f1f5f9 = 16.32`（合格）
  - 同 token 还驱动统计卡大数字: `stat-card-passed` "3" → `#1daf52 on #ffffff = **2.87**`（16px/600，需 4.5，**FAIL**）
  - 源码: `theme/tokens.css:94` `--status-pass: 142 72% 40%`（light）；`:211-212` `background: hsl(var(--status-pass)/0.12); color: hsl(var(--status-pass))`
- **判据**: WCAG 1.4.3（正文 ≥4.5:1）；visual-skill **B1**。
- **用户影响**: 扫 6 行列表时 **passed 行反而最不清晰**——与"绿=正常、可略读"的预期相反；低视力用户基本读不出。
- **修复方向**: light `--status-pass: 142 72% 40%` → **`142 72% 30%`**（≈`#157a3a`，对 `#e4f5ea` ≈4.8:1）；`--status-timeout: 32 95% 42%` → **`28 90% 33%`**。徽标底保持 `/0.12`。**改 token 而非改徽标**——可一次收徽标与大数字两处。
- **严重程度**: **P1**（跨 5+ 元素、双表面，"通过/超时"是报告核心判读信息）

### [WT10-E-01] 第一屏四处重复同一批数字（统计卡 / counts 行 / chip 计数 / 表内断言列），4 卡视觉权重全等

- **页面/路由**: 汇总屏
- **主题/视口/状态**: light / 1280
- **截图**: `A1-summary-light-1280.png`
- **目视描述**: "passed 3" 在四张卡、一行小字、chip、表格里反复出现，但没有一处告诉用户"先看失败的那 2 个"。
- **程序化证据**（`probe17-summary.mjs`）:
  - `statCardTexts`: `["exit exit 1", "passed 3 通过率 50%", "failed 2 6 total", "duration 184320ms"]`
  - `countsLine`: `"3 passed / 2 failed / 6 total"` —— 与 4 张卡**完全重复**（passed 3 / failed 2 / 6 total 全部已在卡内）
  - 全页出现次数: `passed` ×6、`failed` ×5、`6 total` ×2；chip 行再来一次 `all(6) passed(3) failed(2) timeout(1) expected-failure(0) flaky(1)`
  - **权重均等**: 4 张卡 `h` 全部 **81.19px**、`font-size: 16px`、`font-weight: 600`、`padding: 12px` —— failed（用户最该看的）与 duration（中性）**computed 完全一致**
  - `cardAreaRatio = 0.438`；`deadSpaceBelowCards = 322.8px`（viewport 900 − viewer bottom 577.2）
- **判据**: visual-skill **E2**（视觉层级与重要性一致）；ux-skill 视角 11（主路径清晰度）、视角 12（层级平均化）。
- **用户影响**: 打开报告的第一需求是"哪里挂了"。4 卡等权 + counts 行重复使视线无落点，首屏 36% 是死区。对照 Playwright 参考实现：顶部一行紧凑过滤条（`All 4 / Passed 1 / Failed 3`）+ 列表直接展示失败项。
- **修复方向**: ① 删除 `summary-counts` 行（信息 100% 重复）；② `failed > 0` 时给 `stat-card-failed` 加权（数字 `text-2xl`、底 `bg-destructive/5`），并在 `summary-header` 右侧放"查看 2 个失败 →"跳转；③ `duration` 卡降权为 meta 级。
- **严重程度**: **P1**（跨 4 区，直接决定首屏三问能否在 3 秒内回答）

### [WT10-B2-03] 圆角档位失控为 6 档（0 / 4 / 6 / 8 / 32 / 9999px），按钮 0px 破坏嵌套关系

- **页面/路由**: 全站
- **主题/视口/状态**: light / 1280
- **截图**: `A1-summary-light-1280.png`
- **目视描述**: 徽标胶囊、tab 6px、卡片 8px、按钮直角——同一屏 4 种圆角语言。
- **程序化证据**（`probe2` B2_radius + `probe7` BADGES + `probe10`）:
  - 探针: 遍历 `report-viewer *` 统计 `borderTopLeftRadius` 分布
  - 输出: `["32px×4", 17], ["8px×4", 12], ["4px×4", 10], ["9999px×4", 6], ["6px×4", 2]` + 按钮 10 个 `0px` → **6 档**
  - 徽标 `border-radius: 32px` 压 20px 高盒 = `radiusPx/h = **1.60**`（超过半高，被浏览器钳成胶囊）—— 是"用 32px 冒充 full"的间接写法，与 `9999px` 档**语义重复**
  - 嵌套关系: 卡片 8px → 内嵌 tablist 8px → tab trigger 6px（8−3px padding≈5，接近 6 ✅）；但 chip 组容器 0px → chip 0px → 内部 count 胶囊，**组内三档并存**
- **判据**: visual-skill **B9**（同层级同档、嵌套=外层−padding）；shadcn 三档 `lg/md/full`。
- **用户影响**: 用户无法命名，但会感知"这页像拼装的"。32px 与 9999px 并存属无效重复，是精细度扣分项。
- **修复方向**: 收敛三档：容器 `--radius-lg`(8)、控件 `--radius-md`(6)、徽标 `--radius-full`。把 `rounded-4xl`(32px) 与 `9999px` 统一为 `rounded-full`；按钮取 `rounded-md`（依赖 B2-01）。
- **严重程度**: **P2**

### [WT10-B-02] 活跃筛选 chip 的计数 "6" 对比度 1.88:1（light）/ 2.65:1（dark）

- **页面/路由**: 用例列表筛选条首个 chip `all (6)`；历史 tab `down (-12%)` 徽标同模式
- **主题/视口/状态**: light + dark / 1280 / `all` 选中态
- **截图**: `A1-summary-light-1280.png`（chip 内 "6" 几乎不可见）、`14-empty-search-light.png`
- **目视描述**: 选中的蓝色 "all" chip 里，括号中的数字 6 是一个看不清的白点。
- **程序化证据**（`probe14-contrast.mjs`）:
  - light 输出: `"6" #ffffff on #9cbff6 @11px = **1.88**`（**FAIL**）；其余 5 个非活跃 chip 计数 `#48566a on #f7f9fb = **7.07**`（合格）
  - dark 输出: `"6" #0b0c0e on #3b577b @11px = **2.65**`（**FAIL**）；其余 `6.25`（合格）
  - 根因链: `.flux-chip-count { background-color: hsl(var(--muted)/0.6); color: inherit }`（`tokens.css:287-294`）→ 非活跃时 `inherit` 得 `--muted-foreground`（深灰铺浅灰，OK）；活跃时按钮 `color: hsl(var(--primary-foreground))`（白），**底色仍是 `--muted/0.6`** → 白字压 `#9cbff6`
  - 附带: 该元素 `20×15.7px`，是页面内最小的文本块
- **判据**: WCAG 1.4.3；visual-skill **B1**、**B6**（状态色不裸奔）。
- **用户影响**: 用户想知道"全部有多少条"时，恰好在选中态下读不到那个数字，必须切走才能看清——典型"高亮反而遮蔽信息"。
- **修复方向**: `.flux-chip[data-tier='active'] .flux-chip-count { background-color: hsl(var(--primary-foreground)/0.22); color: hsl(var(--primary-foreground)); }`（白字压白 22% 叠深蓝 ≈4.6:1）；dark 对称。或改为反相（`color: --primary` + `bg: --primary-foreground`）。
- **严重程度**: **P2**

### [WT10-B-03] dark 主题 `failed` 徽标 4.30:1、`exit 1` / `3/4` / `2/4` 4.33:1 —— dark 平价差 0.2 达线

- **页面/路由**: 用例列表 + 详情 + 统计卡（dark）
- **主题/视口/状态**: dark / 1280
- **截图**: `A2-summary-dark-1280.png`
- **目视描述**: dark 下红字失败标可读但偏灰，与周围灰字混在一起。
- **程序化证据**（`probe14-contrast.mjs` dark 段）:
  - `"failed" #e25050 on #2b1b1d = **4.30**`（需 4.5，**FAIL** ×2）
  - `"exit 1" #e03e3e on #121416 = **4.33**`、`"3/4"` = 4.33、`"2/4"` = 4.33（**FAIL** ×3）
  - 对照 dark 合格项: `"passed" #26d968 on #142c20 = **7.97**`、`"timeout" #fbbd23 on #2e2818 = **8.64**`、`"12/12" = 11.10`
  - 源码: `tokens.css:143` dark `--status-fail: 0 72% 60%`
- **判据**: WCAG 1.4.3；visual-skill **B5**（dark 平价；dark 专有缺陷须单独登记）。
- **用户影响**: dark 用户辨读失败计数需更费力；且与 green/yellow 的 8–9:1 形成明显不对称，红成了三色里最弱的。
- **修复方向**: dark `--status-fail: 0 72% 60%` → **`0 75% 65%`**（≈`#eb5c5c`，对 `#2b1b1d` ≈5.2:1）。**同时**为 4 个 status token × 双主题补一个"对 12% alpha 底"的对比度快照测试防回归。
- **严重程度**: **P2**

### [WT10-B-04] 同一屏三个红：`#cc1e1e`（状态列）/ `#c51111`（断言列、exit）/ `#e03e3e`（dark 断言列）

- **页面/路由**: 用例列表「状态」列 + 「断言」列 + 统计卡 exit 徽标
- **主题/视口/状态**: light + dark
- **截图**: `A1-summary-light-1280.png`
- **目视描述**: 同一屏三个红：失败徽标红、断言比例红、exit 徽标红，深浅不一致。
- **程序化证据**（`probe2` E_colors + `probe14`）:
  - 探针: 枚举 unique `fg:` 值
  - light 输出: `fg:rgb(197, 17, 17)` ×3、`fg:rgb(204, 30, 30)` ×3 —— 两个红并存
  - 归因: `spec-status-badge[data-status=failed]` = `#cc1e1e`（`--status-fail`）；`exit-code` badge 与断言列 `3/4`/`2/4` = `#c51111`（`Badge variant="destructive"` 的 oklab 派生）；dark 同样 `#e25050` vs `#e03e3e`
  - 源码: 断言列走 `Badge variant="destructive"`，状态列走 `--status-fail` —— **两条独立色源**
- **判据**: visual-skill **B3**（同一语义跨页同色）；ux-skill 视角 7。
- **用户影响**: 用户需判断"3/4 断言失败"与"❌ failed"是否同一回事，两档红削弱了"同属一个语义"的直觉。
- **修复方向**: 断言列改 `[data-status="failed"]` 同一 `--status-fail` token（或反向让 `--status-fail` 引用 `--destructive`），消除第二条红源。
- **严重程度**: **P2**

### [WT10-B-05] 控件边界 1.24:1（WCAG 1.4.11 要求 ≥3:1）—— `--input` 与 `--border` 同值，无控件专属档

- **页面/路由**: `search-input` / `sort-select` / `theme-toggle`
- **主题/视口/状态**: light + dark
- **截图**: `A1`、`16-focus-search-light.png`
- **目视描述**: 外框黑线抢注意力，而输入框/下拉的边框几乎看不见，用户靠 placeholder 才认出是搜索框。
- **程序化证据**（`probe14` INPUT/CTRL 段 + `probe2` B2_borderContrast / cssVars）:
  - light: `search-input` border `rgb(225,231,239)` on `#ffffff` = **1.24**；`sort-select` **1.24**；`theme-toggle` **1.24**
  - dark: 三者均 `rgb(40,42,47)` on `#121416` = **1.29**
  - 与容器边 21:1 之间**没有任何中间档**（如 3:1 的控件边）
  - `probe2` cssVars: `--border: 214 32% 91%` **等于** `--input: 214 32% 91%` —— 控件没有专属档
- **判据**: **WCAG 1.4.11**（UI 组件边界 ≥3:1）；visual-skill **B2**。
- **用户影响**: 低视力用户难以界定输入框的可点区域；普通用户需读 placeholder 才知道这是输入控件。
- **修复方向**: 新增 `--input-border` 档（light ≈ `214 20% 74%` → 对白 ≈3.1:1；dark ≈ `220 8% 34%` → ≈3.2:1），`Input` / `SelectTrigger` 改用；卡片边同步降到 `--border`（B2-02），形成 **1.2（装饰）/ 3.1（控件）/ 语义色** 三档层次。
- **严重程度**: **P2**

### [WT10-C-01] 375px 视口整页横向溢出到 703px（scrollWidth 703 vs clientWidth 360）

- **页面/路由**: `index.html` 汇总屏
- **主题/视口/状态**: light / 375×720
- **截图**: `A6-summary-375-overflow.png`（右侧被裁，"time" 半截露出）
- **目视描述**: 窄屏下筛选 chip 行不换行，整页出现横向滚动条，表格被裁切。
- **程序化证据**（`probe6-viewports.mjs` + `probe7` 375 culprit 扫描）:
  - `html scrollWidth=703 clientWidth=360`；`body` 同；`report-viewer` 同（703/360）
  - 溢出源头: `div.flex.items-center.gap-1`（chip 容器）`x=33 w=669.66 right=702.70` —— 该容器**无 `flex-wrap`**，7 个 chip 强制单行撑开 670px
  - 父级 `[data-testid="filter-bar"]` 虽有 `flex-wrap`，但内部此 div 自身不换行
  - 表格 `spec-table w=496` 亦超容器，但其父 `[data-slot="table-container"]` 有 `overflow-x-auto`（**有意滚动，不计**）
  - 1280 / 800 下溢出为空（除 1×1 隐藏 input）→ **溢出仅在 <~700px 触发**
- **判据**: visual-skill **C1**（无意外溢出）、**C4**（视口弹性）。
- **用户影响**: 手机上打开分享链接需横向拖拽才能看到"用时/tag"列，第一印象即"这页坏了"。
- **修复方向**: `viewer/app.tsx:104` 的 `<div className="flex items-center gap-1">` 加 `flex-wrap min-w-0`；表格保持 `overflow-x-auto`。
- **严重程度**: **P2**

### [WT10-E-04] 13 个数字列全部左对齐 —— 等宽数字已启用却未右对齐

- **页面/路由**: 用例列表 + 历史 tab 两张表
- **主题/视口/状态**: light / 1280
- **截图**: `A1`、`06-history-1280.png`
- **目视描述**: 时长列 "8420ms / 15600ms / 5120ms" 左对齐，长度不一导致右侧参差，无法按量级扫读。
- **程序化证据**（`probe13-final.mjs` NUMERIC ALIGNMENT + `probe9` HISTORY.tables）:
  - 表头 6 列 `textAlign` 全 `left`；数据行全 `start`
  - `durs` 每行: `ta:"start"`、单元格 `right: 860.5`（边缘齐但内容左贴）、`mono: true`、`fontVariantNumeric: "tabular-nums"` —— **等宽数字已开但未右对齐，等宽优势完全浪费**
  - 历史两张表: `失败次数` / `运行次数` / `失败率` / `flake 率` / `切换次数` 全 `ta:"start"`，且 `mono: false` + `fontFeatureSettings: "normal"`（连等宽都没有）
  - `断言` 列 `3/4` / `12/12` 左对齐，分数大小难以比较
- **判据**: visual-skill **E4**（数字右对齐）；ux-skill 视角 8；Playwright 参考实现时长右缘齐平（`5.4s / 494ms / 1.9s / 134ms`）。
- **用户影响**: 报告核心动作是"找最慢 / 失败最多"。左对齐 + 长度不齐让"30000ms vs 9800ms"无法一眼比出量级，用户必须逐个读。
- **修复方向**: 数字列统一 `text-right tabular-nums`；历史三表同样 `text-right` 并补 `tabular-nums`；`断言` 列建议 `text-right` 或改进度形态（`3/4` + 细进度条）。
- **严重程度**: **P2**（系统性 13 元素）

### [WT10-E-05] 历史趋势用破坏性红渲染"时长"柱 —— 与"下降=好"的蓝色徽标语义冲突

- **页面/路由**: 历史 tab → `[data-testid="trend-summary"]`
- **主题/视口/状态**: light / 1280
- **截图**: `06-history-1280.png`、`12-history-light.png`
- **目视描述**: 左侧折线、中间 5 条全红粗柱、右侧 5 个红字徽标；红柱长度实际代表**时长**（非严重度）。
- **程序化证据**（`probe9` HISTORY + `probe7` BADGES history 段）:
  - `down (-12%)` 徽标 `bg: rgb(28,110,242)`（蓝，认可"下降是好事"）
  - 同区 5 个 `4/6`…`3/6` 徽标 `bg: oklab(0.5226…/0.1)` + `color: rgb(197,17,17)`（破坏性红）
  - 5 条柱填充为同一饱和红（对应 `--status-fail`），长度 `203000ms → 141000ms` **递减**（即越来越快）
  - **语义矛盾**: "变快"（蓝徽标认可）却被渲染成满屏红（破坏性）
- **判据**: visual-skill **B3**（红=破坏性）、**B6**（状态色不裸奔）；ux-skill 视角 7。
- **用户影响**: 用户看到满屏红条会判断"这个 spec 越来越糟"，**实际数据是越来越快** → 结论级误导。
- **修复方向**: 时长柱改中性序列色（`--chart-1` 或 `--muted-foreground`），仅在超阈值处叠红；右侧失败计数才用 `--status-fail`；`down(-12%)` 用 `--status-pass` 与"下降=好"对齐。
- **严重程度**: **P2**

### [WT10-F-01] dark 模式下主题按钮仍显示"主题：亮" —— 状态文案未跟随实际模式

- **页面/路由**: header 主题切换按钮
- **主题/视口/状态**: **dark** / 1280（light 下同样显示"亮"）
- **截图**: `A2-summary-dark-1280.png`（深色页面右上角写着"主题：亮"）
- **目视描述**: 深色页面右上角按钮写"主题：亮"。
- **程序化证据**（`probe2` 双主题 + `probe10` THEME TOGGLE）:
  - light: `theme-toggle.innerText = "主题：亮"`、`aria-pressed: "false"`
  - dark: 同一探测（`probe3` 每轮 `setMode` 后遍历）`theme-toggle` 仍 `text: "主题：亮"`
  - `probe10`: `{text:"主题：亮", ariaLabel:null, ariaPressed:"false", title:null}` —— 文案是**常量**，非当前模式反映
  - `aria-pressed` 在切换后是否翻转未二次取证（见 §8 局限 5）
- **判据**: ux-skill 视角 6（trigger 文案须准确描述行为）；visual-skill **F4**（术语/文案一致）。
- **用户影响**: dark 用户看到"主题：亮"会下意识认为当前是亮色（或以为按钮坏了）—— 这是全页**唯一会让人主动怀疑"页面有 bug"** 的缺陷。
- **修复方向**: 改动作式文案（按当前模式取反）：dark 下显示"切换为亮色"、light 下显示"切换为暗色"；或改图标式 `SunIcon`/`MoonIcon` + `aria-label`，并让 `aria-pressed` 反映"暗色已启用"。
- **严重程度**: **P2**

### [WT10-E-02] 全站仅 2 个 SVG —— 状态符号是 CSS 伪元素文本，无图标体系

- **页面/路由**: 汇总 + 详情
- **主题/视口/状态**: light + dark
- **截图**: `A1-summary-light-1280.png`
- **目视描述**: 每行状态是"3px 色条 + 彩色胶囊文字"，无 ✓/✕ 矢量图形；表头、选项卡、统计卡零图标。
- **程序化证据**（`probe17-summary.mjs` + `probe13` ICONS + `tokens.css:230-240`）:
  - `svgTotal: **2**`；按表面: header `0`、statGrid `0`、filterBar `1`（select 的 chevron-down）、specTable `0`、tabBars `0`
  - `lucide` 类名仅 `["lucide-chevron-down"]`
  - 状态符号来自伪元素: `.flux-status-badge[data-status='passed']::before { content: '✓ ' }` —— **文本字符**而非图标，跨字体渲染不一致且无法继承图标视觉语言
  - 字号档（`probe2` E_type）: 24px(H1) / 16px(H2+数字) / 14px(tab) / 12.8px(按钮) / 12px(meta) / 11px(chip) —— 6 档，12 / 12.8 / 11 三档过近，不构成清晰阶梯
- **判据**: ux-skill 视角 1（图标语义）、视角 12（反模板化）；Playwright 参考实现每行 ✓/✕ 矢量 + "View Trace" 图标按钮。
- **用户影响**: 纯色 + 文字辨识速度显著低于"图标 + 色 + 文字"三通道冗余；色盲用户只剩文字；也是"像通用模板"而非"专业工具"的主因。
- **修复方向**: 建最小图标层（`lucide-react` 已在依赖）: 行状态 `CheckIcon`/`XIcon`/`ClockIcon`（替换 `::before` 文本）；行尾 `ChevronRightIcon`（可展开提示）；统计卡 `XCircle`/`CheckCircle`/`Timer` 作 label 前缀；时长列表头 `ClockIcon`。
- **严重程度**: **P2**（系统性：全页）

### [WT10-E-03] 行可展开无任何可供性提示 —— 无 chevron、展开后行无选中态、`data-state` 样式是死代码

- **页面/路由**: 用例列表行
- **主题/视口/状态**: light / 1280 / 默认 → 点击展开
- **截图**: `A1`（未展开）、`A3`（展开但首行无视觉变化）
- **目视描述**: 不点不知道行能展开；点开后行自身无任何"被选中"残留，内容突然出现在下方。
- **程序化证据**（`probe10` ROW AFFORDANCE / ROW STATE AFTER CLICK）:
  - 默认态: `cursor: "pointer"`、`hasChevronIcon: false`、`icons: []`（行内 0 个 svg）、`ariaExpanded: "false"`、`title: null`
  - 点击后: 第 1 行 `ariaExpanded: "true"`，但 `bg: "rgba(0,0,0,0)"`、`data-state: null`、`ariaSelected: null` → **无任何选中/展开视觉**
  - class 含 `data-[state=selected]:bg-[var(--table-selected-bg)]`，但**从不设置 `data-state`** → 该样式是死代码
  - 正向: hover 反馈存在（`bg` `rgba(0,0,0,0)` → `rgba(241,245,249,0.5)`，`probe7` row.changed=true）✅
- **判据**: ux-skill 视角 3（selected 态完整性）、视角 11；visual-skill **A9**；interaction-state **E 类**（能力存在但不可发现）。
- **用户影响**: 首次用户可能永远只看汇总、不知道行可点；展开后易迷失"现在是哪一行"（6 行场景明显）。
- **修复方向**: ① 行末 `ChevronRightIcon`，展开时 `rotate-90`；② 设 `data-state={expanded ? 'selected' : undefined}` 激活既有样式，或显式 `aria-current`；③ 详情面板与所属行建立 `aria-controls` 关联。
- **严重程度**: **P2**

### [WT10-E-06] 首屏三问第二问无答案 —— 页面没有任何"下一步"入口

- **页面/路由**: 汇总屏
- **主题/视口/状态**: light / 1280
- **截图**: `A1-summary-light-1280.png`
- **目视描述**: "这是什么"能答（标题 + run id）、"现在什么状态"能答（3 passed / 2 failed）、**"我该做什么"答不出**。
- **程序化证据**（`probe2` A_targets + `probe17`）:
  - 可交互元素枚举: 主题切换 1 + 主 tab 2 + 筛选 chip 7 + 搜索 1 + 排序 1 + 表格行 6 = **18 个**，**全部为"浏览/过滤"类**
  - 唯一动作类是详情内的 `复制错误`（`h=28, min=28`），且展开后才出现
  - `deadSpaceBelowCards: 322.8px`；header 仅 h1 + runId + 主题切换，**无 action affordance**
- **判据**: ux-skill 视角 11（"用户不知道下一步该做什么"应报告）；visual-skill **E1/E6**。
- **用户影响**: 看完失败原因的自然下一步是"重跑这个 spec"，需离开报告回终端手敲命令 → 报告是死胡同。
- **修复方向**: header 右侧加 action 组：`重跑失败`（复制 `pnpm test -- --grep "…"`）+ `导出 JSON`；每行 hover 露出 `复制命令` 图标按钮（对照 Playwright "View Trace"）。
- **严重程度**: **P2**

### [WT10-D-02] 统计卡在 1280 仍为 2 列（`sm:grid-cols-4` 未生效），卡内内容占用率 ≈10%

- **页面/路由**: `[data-testid="stat-grid"]`
- **主题/视口/状态**: light / 1280
- **截图**: `A1-summary-light-1280.png`（4 卡占两行、每张 501px 宽、右侧 400px 全空）
- **目视描述**: 每张卡只用了左上角一小块（"标签 + 一个数字"），却占 501×81。
- **程序化证据**（`probe2` D_gaps.statGrid）:
  - `gridTemplateColumns: "501px 501px"` —— **1280 下仍是 2 列**，与 class `grid-cols-2 sm:grid-cols-4` 的意图不符
  - `rowGap: 12px`、`colGap: 12px`、`rect.w = 1014`
  - 卡内 `p` 宽 `475px`（501 − padding 24），而文本仅 "exit 1"（≈48px）→ **内容占用率 ≈10%**
  - 纵向节奏: header→grid `12`、grid→counts `18`、counts→卡底 `~13`；card→tabs `24`（`space-y-6`）→ 组内 12 / 组间 24 = **2:1 合格**
- **判据**: visual-skill **C3**（主内容占比）、**D1**（4/8 栅格：12 ✅）、**D2**（组间>组内 ✅）。
- **用户影响**: 1280 显示器上 4 个近空卡占掉 174px 高，首屏信息密度极低（`cardAreaRatio 0.438`，死区 322.8px），是 E-01 观感问题的直接成因。
- **修复方向**: 排查 `sm:` 断点为何未命中。候选链路（**未证实**）: (a) 与 B2-01 同源的构建期 class 未生成；(b) `sm` 变量被 tokens 覆盖。修好后 4 卡一行、单卡 ≈245px。**此条与 B2-01 建议合并排查"utility 生成覆盖率"。**
- **严重程度**: **P2**

### [WT10-D-03] 表格行高 22px、单元格 padding 0 —— 低于 WCAG 24px 且零竖向呼吸

- **页面/路由**: `[data-testid="spec-table"]`
- **主题/视口/状态**: light / 1280
- **截图**: `A1-summary-light-1280.png`（6 行紧贴，仅靠 1px 线分隔）
- **目视描述**: 行非常薄，像"打印表格"，点击时没有行感。
- **程序化证据**（`probe2` D_rows）:
  - 6 行全部 `h = 22.0px`（无离群 → **D3 一致性 ✅**，问题在绝对值不在离散）
  - 每行 6 个 `td` 的 `padding` 全为 **`0px 0px 0px 0px`**
  - 每行是 `role="button"` + `tabIndex=0` 的可点实体（`probe9` a11y: `rowRole:"button", rowTabIndex:0`）
- **判据**: **WCAG 2.5.8** 最小 24×24（22px 高 **不达标**）；visual-skill **A3**、**D3**。
- **用户影响**: 鼠标影响小；平板看报告时 22px 行极易点到相邻行。零 padding 还让 3px 状态条直接顶到文字左缘。
- **修复方向**: `td` 加 `py-1.5`（行高 ≈32px，回 4/8 栅格且 ≥24）；或至少 `py-1`（≈28px）。`whitespace-nowrap` 保持不变。
- **严重程度**: **P2**

### [WT10-B2-04] dark 下卡片描边为纯白 18.46:1 —— 深色页里白框比亮色模式更刺眼

- **页面/路由**: 汇总 + 详情（dark）
- **主题/视口/状态**: dark / 1280
- **截图**: `A2-summary-dark-1280.png`
- **目视描述**: 深色背景上卡片外框是发亮白线，是全页最亮元素之一，比标题更抢眼。
- **程序化证据**（`probe3` + `probe4`）:
  - dark: `summary-card` / `list-card` / `stat-card-exit` / `stat-card-failed` / `stat-card-duration` 全部 `border-color: rgb(255,255,255)`，on `rgb(18,20,22)` = **18.46:1**
  - 同页合法分隔线: `rgb(40,42,47)` on `#121416` = **1.29:1**
  - `stat-card-passed` 却是 `rgb(38,217,104)` = **9.85:1**
  - dark `--border: 220 8% 17%`（≈`#282a2f`，1.29:1）**存在但不生效**（同 B2-02 根因）
- **判据**: visual-skill **B5**（dark 专有缺陷单独登记）、**B8**。
- **用户影响**: 深色模式的核心诉求是"夜间低刺激"，白框直接抵消；用户看到"发光的框"围绕内容。
- **修复方向**: 同 B2-02（加 `border-border`）；正确值 `--border` 已现成。
- **严重程度**: **P2**

### [WT10-E-07] chip 计数用括号字面量包裹 —— `passed ( 3 )` 括号间距不对称

- **页面/路由**: 筛选条 7 个 chip
- **主题/视口/状态**: light / 1280
- **截图**: `A1`（"passed ( 3 )" 括号与数字间隙大）
- **目视描述**: chip 文字是 `passed ( 3 )`，括号内侧有明显空格，像字符串模板拼接而非结构化渲染。
- **程序化证据**（`probe10` + `viewer/app.tsx:105/117`）:
  - `probe10` `innerText` 捕获 `all (\n6\n)`、`passed (\n3\n)` —— span 是独立行盒
  - 截图量得括号与数字间距约 4–5px（`.flux-chip-count { padding: 0 0.3rem }`），左括号紧、右括号松 → **不对称**
  - 源码: `{statusLabel(status)} (<span className="flux-chip-count">{counts[status]}</span>)` —— 括号是**字面文本**，`(` 后一个空格 + span 的 0.3rem padding = 视觉双间距
- **判据**: ux-skill 视角 8（间距）、**F4**；shadcn Badge 惯例为 `label` + gap + pill，不含括号。
- **用户影响**: 不会读错，但 7 个 chip 并列时括号噪声降低"扫读计数"效率——Playwright 直接 `Failed 3`（数字在灰底 pill 内，无括号）。
- **修复方向**: 删掉字面 `(` `)`，保留 `label` + gap + `<span className="flux-chip-count">`（胶囊样式已具备）。
- **严重程度**: **P3**

### [WT10-D-01] 筛选条控件高度三档（chip 28 / input 34 / select 38），同一视觉行垂直中心对齐但高度参差

- **页面/路由**: `[data-testid="filter-bar"]`（1280）
- **主题/视口/状态**: light / 1280
- **截图**: `A1-summary-light-1280.png`
- **目视描述**: 第一行 chip + 搜索框、第二行 sort + tag 徽标；chip 28px、input 34px、select 38px 三种高度贴在同一 region。
- **程序化证据**（`probe2` D_gaps.filterBar + `probe10` BUTTONS）:
  - 兄弟间隙序列（DOM 顺序、跨行）: `-31, 8, -482.36, 452.36, -20` —— 负值来自换行布局，说明 row-major 扫描对 wrap 容器失效（**方法局限，已记录**）
  - 控件高度: chip `h=28`、`search-input h=34`、`sort-select h=38`、`theme-toggle h=28`、detail tab `h=26`、`复制错误 h=28`
  - 同行垂直中心: chip `y=404+14=418`、input `y=401+17=418` ✅（auto 居中成立）
- **判据**: visual-skill **D4**（工具栏内边距与项间距统一）、**E4**。
- **用户影响**: 用户不会主动抱怨，但筛选区"参差"是精细度的直接观感来源。
- **修复方向**: 统一高度档：chip `h-7`、input/select 均 `h-7`，用 `hstack items-center`；chip 组 `flex-wrap min-w-0`（连带修 C-01）。
- **严重程度**: **P3**

### [WT10-A-01] 部分按钮 `cursor: default`（非 `pointer`）—— 可点却不给指针反馈

- **页面/路由**: 筛选 chip、主题切换
- **主题/视口/状态**: light / 1280 / 默认 & hover
- **截图**: `A1`
- **目视描述**: 鼠标移到"主题：亮"和 chip 上时指针仍是箭头。
- **程序化证据**（`probe7` HOVER）:
  - `theme`: before `cursor:"default"` → after `cursor:"default"`（仅 `bg` 变化）
  - `failedChip` / `passedChip`: `cursor:"default"`（前后一致）
  - 对照 `row`: `cursor:"pointer"` ✅
  - 源码线索: `button.tsx:13` 基类含 `nop-haptic` 但**无 `cursor-pointer`**（Tailwind v4 preflight 不再给 button 默认 pointer）
- **判据**: visual-skill **A1**（hover 态可感知）；shadcn/ui 惯例 button 应 `cursor-pointer`。
- **用户影响**: hover 变色已提供反馈故不致命；但指针形状是"可点"的第一线索，缺失降低点击信心（chip 尤其像纯文本）。
- **修复方向**: `button.tsx` 基类加 `cursor-pointer`（一处修复全站）。
- **严重程度**: **P3**

### [WT10-A-03] 焦点环靠改 border 实现（`ring-ring/50` 对相邻 bg 实测 1.0–1.25:1），且行用 outline、控件用 ring 两套语言

- **页面/路由**: 全部可聚焦元素
- **主题/视口/状态**: light + dark / 1280 / focus-visible
- **截图**: `16-focus-search-light.png`（**可见**）、`17-focus-keyboard-light.png`
- **目视描述**: 搜索框获得焦点时有清晰蓝色边框 + 浅蓝光晕，视觉上**可感知**。
- **程序化证据**（`probe12-focus2.mjs`，`transition-all` 落定 400ms 后）:
  - `theme` / `search` / `sort` / `filterPassed`: `boxShadow` 含 `oklab(0.5719…/0.5) 0px 0px 0px 3px`，`borderColor` 变为 `rgb(28,110,242)`
  - `tabSpecs`: `outline: rgb(28,110,242) solid 1px` + 3px ring
  - `row`: `outline: rgb(28,110,242) solid 2px` —— 行用 outline、控件用 ring → **两套焦点语言**
  - `ringContrast` 计算: ring 为 50% alpha 压在**同色 border** 上 → 对页面白底实测 **1.00–1.25**（远低于 WCAG 1.4.11 的 3:1）
  - 但**真实可见性来源是 border 变色**: `#e1e7ef` → `#1c6ef2`，对白底 ≈ **5.5:1** ✅
- **判据**: **WCAG 1.4.11**（焦点指示 ≥3:1）；visual-skill **A2**、**B11**（焦点环与描边不混——当前**恰恰混了**：靠改 border 表达焦点）。
- **用户影响**: 键盘用户能看见焦点，不迷失。问题在实现契约与一致性，**不影响可用性**。
- **修复方向**: 焦点统一为 "ring only"：`focus-visible:ring-2 focus-visible:ring-ring`（100% alpha）+ `ring-offset-2`，移除 `focus-visible:border-ring`；行的 `outline 2px` 改为同一 ring；ring 用 100% `--ring` 保证 ≥3:1。
- **严重程度**: **P3**

### [WT10-A-02] 详情 9-tab 切换条：宽窄 2.09×、无 `overflow` 兜底（当前不溢出）

- **页面/路由**: spec 详情 tab bar
- **主题/视口/状态**: light / 1280 与 800
- **截图**: `A3-detail-light-1280.png`（9 tab 挤在 500px）
- **目视描述**: 9 个 tab 横向排开，中英混排、宽窄不一，密度明显高于主 tab（2 个）。
- **程序化证据**（`probe8` + `probe6` C detailTabs）:
  - `tablist 1`: `n=9`、`scrollWidth=500 = clientWidth=500`、`overflowX: "visible"`、`flexWrap: "nowrap"`
  - 单 tab 宽: 42 / 42 / 42 / 65.5 / 67.5 / 87.7 / 56 / 48.1 / 43.2 → 最大/最小 = **2.09×**
  - 800 视口: `tablist 1 {x:50, w:500.09, right:550.09}`，容器 800 → **不溢出** ✅
  - `clippedTabs: []`（当前未裁切）
  - 但 `overflowX: visible` + `nowrap` = 一旦加第 10 个 tab 或文案变长即整体溢出，**无 scroll 兜底**
- **判据**: visual-skill **C4**（视口弹性）、**D4**。
- **用户影响**: 当前不溢出，用户可正常切换。风险在扩展性。
- **修复方向**: `tablist` 加 `max-w-full overflow-x-auto`，tab 加 `shrink-0`；或给 9 tab 设统一 `min-w-[3.5rem] text-center`。
- **严重程度**: **P3**

### [WT10-A-04] 空态有文案但无图标、无"清除筛选"出口

- **页面/路由**: 用例列表，搜索无匹配
- **主题/视口/状态**: light / 1280 / query="zzzz"
- **截图**: `14-empty-search-light.png`
- **目视描述**: 空态一行灰字"无匹配 spec（当前筛选条件下没有用例）"+ 一个"原因详情"按钮。
- **程序化证据**（`probe11-search.mjs`）:
  - 真实键入（CDP `Input.insertText` ×4）: `value: "zzzz"`、`rowCount: 0`、`hasEmpty: true`
  - 空态文案: `"无匹配 spec（当前筛选条件下没有用例）"` ✅ **非空**（前置报告称"裸 `<p>`"已不成立）
  - 但 `[data-slot="empty"]` 内**无 svg**（`probe17` 全站仅 2 svg）；**无"清除搜索"按钮**
  - 搜索框外有清除按钮（`hasClearButton: true`），但空态本身不给出口
  - 空态容器 `tableH: 152px`（正常态 153px）—— 复用表格高度
- **判据**: ux-skill 视角 5（空态需有意义提示 + 图标）、视角 11；visual-skill **A5/E6**。
- **用户影响**: 用户知道"没结果"，但需自己想到去清空搜索框；纯文字空态观感单薄。
- **修复方向**: 空态加 `SearchXIcon`；加主按钮"清除筛选"（重置 `query` + `status`）；文案补"已在 6 个 spec 中搜索"。
- **严重程度**: **P3**

### [WT10-F-02] 历史 tab 两张表行高原语不一（20.5 → 17 → 16.5），同表内首行高于后续行

- **页面/路由**: 用例列表 vs 历史 tab 两张表
- **主题/视口/状态**: light / 1280
- **截图**: `A1`、`06-history-1280.png`
- **目视描述**: 汇总表行高均匀；历史表第二行起突然变紧。
- **程序化证据**（`probe9` HISTORY.tables + `probe2` D_rows）:
  - `spec-table`: 6 行全部 `h=22.0`
  - `failure-top-section` 表: 行高 **`20.5 / 17 / 16.5`**（**同表内不一致**）
  - `flake-stats-section` 表: 同类递减
  - 三张表均无 `td padding`（同 D-03）
- **判据**: visual-skill **D3**（同页行高不一致即为发现）、**F5**（同语义表格一致）。
- **用户影响**: 历史三行高度递减 1–4px，肉眼可察觉"行在变薄"，削弱精细度。
- **修复方向**: 统一三表 `td py-1.5`（连 D-03 一起修）；行高由 padding 决定而非内容。
- **严重程度**: **P3**

### [WT10-D-04] 详情错误块与代码块贴合（间距 0）且两块 border 同为 `rgb(2,8,23)` 全黑

- **页面/路由**: spec 详情 → 错误 tab（`pre[data-testid="error-message"]` + code frame）
- **主题/视口/状态**: light / 1280
- **截图**: `A3-detail-light-1280.png`（两块的 8px 圆角对贴，只剩一条黑线）
- **目视描述**: 期望/实际错误信息与 code frame 是语义不同的两块，却贴在一起，像"一个框被中间切了一刀"。
- **程序化证据**（`probe9` DETAIL CODE/BORDER）:
  - `pre[testid=error-message]` `{y:685, h:45, border:"1px rgb(2, 8, 23)", radius:"8px", pad:"12px"}`
  - `border-color: rgb(2,8,23)` = `--foreground`，对比 **≈20:1**（同 B2-02 根因，此处更刺眼因两块相邻）
  - 两块圆角各 8px，纵向贴合 → 中间呈现 2px 视觉缝隙
- **判据**: visual-skill **D7**（零间距贴死）、**D2**、**B10**（不用描边做装饰）。
- **用户影响**: 信息仍可读，但"两块一体"削弱"错误信息 / 代码上下文"的语义分层。
- **修复方向**: `pre` 改 `border-border bg-muted/40`；确认两块间 `space-y-3` 生效（若被 `mt-0` 覆盖需显式 `mt-3`）；或有意合并为单容器 + 内部分隔线。
- **严重程度**: **P3**

### [WT10-F-03] 未激活 `tabpanel` 未加 `hidden`（仍参与可访问性树），命令树按钮缺 `testid`

- **页面/路由**: spec 详情（各 tab）+ 命令树面板
- **主题/视口/状态**: light / 1280
- **截图**: `09-viewer-command-tree-light.png`
- **目视描述**: 两个"原因详情"按钮同名、无稳定标识；非激活 tab 的可点元素仍可被 Tab 命中。
- **程序化证据**（`probe10` DISABLED ELEMENTS + `probe1` DOM dump）:
  - 按钮清单含 `"· action: click "`、`"· render: render"`、`"原因详情"` ×2 —— 均为命令树内按钮，**`data-testid` 缺失**
  - `probe1` 显示未激活的历史 `tabpanel` `rect 0x0`，但**未带 `hidden` 属性** → 仅靠尺寸隐藏
  - `09` 截图显示命令树在激活时正常渲染
- **判据**: ux-skill 视角 10（跨组件一致性）、**F4**；a11y: 隐藏面板不应可 Tab。
- **用户影响**: 不影响主流程；但 Tab 顺序可能进入视觉不可见的 tab 内容，造成焦点"消失"。
- **修复方向**: 未激活 `tabpanel` 加 `hidden` 属性（而非仅 0 尺寸）；命令树按钮补 `data-testid`。
- **严重程度**: **P3**

---

## 4. 通过项（基线记录，不计入发现）

### [WT10-B2-05] `border-width` 体系合规 —— 全部 1px，无 2/3px 混用（B7 通过）

- **程序化证据**（`probe2` B2_borders.distribution）: `[["1px/solid/rgba(0,0,0,0)", 29], ["1px/solid/rgb(0,0,0)", 22], ["1px/solid/rgb(225,231,239)", 8], ["1px/solid/rgb(29,175,82)", 1]]`
- **结论**: 无 2px/3px sprawl ✅；行焦点环 `outline 2px` 属焦点非描边 ✅；唯一 3px 是 `.flux-status-edge`（状态色条，语义强调，符合 B10 例外）。
- **备注**: **描边"粗细"是这页做得最好的一维**——问题全在描边"颜色"（B2-02 / B2-04 / B-05）。

### [WT10-D-05] 主区块间距全部落在 4/8 栅格，组间 > 组内（D1/D2 通过）

- **程序化证据**: `viewer` 兄弟间隙 `[24]`；`summary` 内 header→grid `12`、grid→counts `18`、counts→底 `~13`；`list-card` 内 filterBar→table `12`；历史 tab section 间 `[24, 24]`。全部 ∈ {0, 12, 18, 24}，均落 4 栅格 ✅；组间 24 > 组内 12 = **2:1** ✅
- **备注**: **D 维度的"垂直节奏"达标**；唯一瑕疵是 title→filterBar `gap=0`，但 h2 行盒自带 19px 高，视觉上不贴死 → 不立案。

---

## 5. 与 Playwright / Cypress 参考实现的差距（视角 12 视觉原创性）

参考物: `_tmp/flux-wt8-rerun/shots/pw-cy-reference/`（`01-summary.png`、`02-failed-detail.png`、`03-trace-viewer.png`、`05-timelines.png`）。

**结论：flux 报告仍处于"安全默认组件堆叠"，但已不是最差形态**——它有自洽的 4 色状态语义（徽标 + 3px 状态条）与双主题支持，这是真资产；差距集中在「专业工具的密度、图形语言、主路径」。

| #   | 维度           | Playwright / Cypress 做法                                                                                                              | flux 当前                                                                                                             | 量化差距                                                   |
| --- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1   | **主路径**     | 顶部一行紧凑过滤条（`All 4 / Passed 1 / Failed 3 / Flaky 0 / Skipped 0` + 齿轮）**紧贴**列表；列表项直接是测试名 + 时长 + "View Trace" | 摘要卡（4 × 81px）先占 285px，再 24px，再 tab 行，再列表 → 首个失败行在 `y≈514`（viewport 900 的 57% 处）             | 首屏死区 flux **322.8px**；PW `01-summary` 列表起点 `y≈90` |
| 2   | **失败权重**   | 3 个失败项均带红色 ✕ 图标 + 红色测试名，是整页唯一高饱和色                                                                             | 4 张统计卡 **computed 完全一致**（`h=81.19`、`fs=16px`、`fw=600`），failed 卡仅边框 `--status-fail`（且 4.30:1 偏灰） | 层级差异 = **0**                                           |
| 3   | **图标语言**   | 每行 ✓/✕ 矢量图标 + "View Trace" 图标胶囊；header 有搜索/过滤/设置齿轮                                                                 | **整页 2 个 SVG**；状态符号是 CSS `::before` 文本 `✓ `/`✕ `                                                           | 图标密度 **2 vs ≈15+**（PW 单屏）                          |
| 4   | **数字对齐**   | 时长（`5.4s / 494ms / 1.9s / 134ms`）右缘齐平、右对齐                                                                                  | 13 个数字列全 `text-align: start`；等宽数字已开但未右对齐                                                             | 右对齐 **0/13**                                            |
| 5   | **密度**       | 行高 ≈56px（时间戳 + 测试名 + `spec:line` 副行 + View Trace），信息字段 3–4                                                            | 行高 **22px**、`padding: 0`、无副行、无 trace 入口                                                                    | 行高 **22 vs 56**；每行字段 6（但无副行/无入口）           |
| 6   | **详情页头部** | `02-failed-detail`: 约 26px 大标题 + `spec.ts:6` 副标 + 右上 `View Trace \| 5.4s`，然后才是 Run tab                                    | 详情头是一行 12–14px 内联（`[❌failed] form/submit… 15600ms [flaky] 断言 3 通过/1 失败`）                             | 详情主标题字号 **缺失**（无 h2 级标题）；PW 有 26px H1     |
| 7   | **错误块层次** | `Errors` 区: `Error:` / `Locator:` / `Expected:`（绿）/ `Received:`（红）/ `Timeout:` 分行带标签                                       | `pre[error-message]` 一整块红字 + 代码块，无 `Expected/Received` 结构化标签                                           | 语义标签 **0 vs 5**                                        |
| 8   | **时间轴语义** | `05-timelines`: 每 step 横条 + 左侧树 + 底部刻度；**时长用中性色，仅失败处染红**                                                       | 历史趋势 5 条柱**全红**（时长被染成破坏性色）                                                                         | 语义误用（E-05）                                           |
| 9   | **控件形态**   | 所有控件 6–8px 圆角、28–32px 高，统一                                                                                                  | 所有 button **0px**（B2-01）；chip 28 / input 34 / select 38 三档                                                     | 圆角档 **PW 1 vs flux 4+**                                 |
| 10  | **边框克制**   | 卡片边浅灰（近不可见），靠留白与阴影分层                                                                                               | 卡片边 **21:1 / 18.46:1**（纯黑/纯白）                                                                                | 卡片边 **PW ≈1.2–1.5 vs flux 18–21**                       |

**一句话**: flux 的骨架（tab 化、9 个诊断面板、历史趋势、命令树）**信息覆盖比 PW 的 summary 页更全**，但把它装进了"4 个大卡片 + 直角按钮 + 纯黑描边 + 无图标"的外壳；PW 的视觉预算几乎全花在"让你 3 秒内看到失败的那 3 行"。**不是能力差，是注意力分配不同。**

---

## 6. 误报排除记录

| 模式                                 | 判定                  | 理由（程序化）                                                                                                                                                                                                   |
| ------------------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `filter-count` span `20×15.7px` < 24 | **驳回**              | 它是 `button` 内部纯展示 span，父 button `h=28`；WCAG 2.5.8 判定对象是可点目标整体。`probe2` selector `[data-testid^="filter-"]` **过宽**导致误捕。                                                              |
| 1×1 隐藏 `input` `overflow:clip`     | **驳回**              | shadcn Select 标准隐藏原生 input（保表单语义），`position:fixed; 1×1`，不可交互，**正确做法**。                                                                                                                  |
| 徽标 `radius:32px` 压 20px 盒        | **保留为 B2-03 子项** | 浏览器钳制后视觉为胶囊（正确），但写法与 `rounded-full`(9999px) 重复；降级为 B2-03 内实现整洁项，不单独立案。                                                                                                    |
| 折叠 `tabpanel` `rect 0x0`           | **保留为 F-03**       | 未激活面板仍参与 DOM 与可访问性树、Tab 可进入 → 真实 a11y 缺口，非误报。                                                                                                                                         |
| 行 `cursor:pointer` 无下划线         | **驳回**              | 表格行用 pointer + hover 变色是行业惯例（Ant Design Table row）。                                                                                                                                                |
| `transition-all` 存在                | **驳回**              | ux-skill 误报表已登记：当前性能预算内可接受。                                                                                                                                                                    |
| hover 截图缺态                       | **已规避**            | 全程用 CDP `Input.dispatchMouseEvent` 真实鼠标 + 落定后读 computed，非截图判定。                                                                                                                                 |
| 焦点环"看不见"（首轮探针）           | **误报，已更正**      | 首轮 `Tab` 探针在 120ms 内读取，命中 `transition-all` 中间态（`outline-style:none`）。400ms 后复测 `probe12` 显示 `ring 3px + border-ring`；`16-focus-search-light.png` 目视清晰。已在 A-03 如实记录"实际可见"。 |
| `flex` 容器兄弟间隙出现负值          | **方法局限，非缺陷**  | `filter-bar` 是 `flex-wrap` 容器，row-major 兄弟扫描跨行产生 -31 / -482 等值；改按行分组评估（见 D-01）。                                                                                                        |

---

## 7. 汇总表

### 7.1 severity × dimension 计数

| 维度 \ 严重度                 | P0    | P1    | P2     | P3     | 小计   |
| ----------------------------- | ----- | ----- | ------ | ------ | ------ |
| **A 交互**                    | 0     | 0     | 0      | 3      | 3      |
| **B 颜色**                    | 0     | 1     | 2      | 0      | 3      |
| **B2 边框线条**               | 0     | 2     | 1      | 1      | 4      |
| **C 布局**                    | 0     | 0     | 1      | 0      | 1      |
| **D 间隔**                    | 0     | 0     | 1      | 2      | 3      |
| **E 排布**                    | 0     | 1     | 3      | 2      | 6      |
| **F 一致性**                  | 0     | 0     | 1      | 2      | 3      |
| **视角 12（并入 E-02/F-01）** | 0     | 0     | 0      | 0      | 0      |
| **合计（仅发现）**            | **0** | **4** | **11** | **10** | **25** |

| 统计口径                   | 数量                 |
| -------------------------- | -------------------- |
| **真实发现条目（需修复）** | **25**               |
| P0                         | **0**                |
| P1                         | **4**                |
| P2                         | **11**               |
| P3                         | **10**               |
| 系统性根因（RC）           | **6**                |
| 通过项（基线）             | **2**                |
| 误报排除                   | **2**（+1 方法局限） |

> 视角 12 的两条观察（"默认组件堆叠"、"图标缺失"）分别落入 `E-02` 与 `E-01/F-01`，不重复计分。

### 7.2 系统性发现（≥3 元素同根因，按 visual-skill 规则整体升一级）

| RC                         | 波及发现            | 元素数             | 现状级别          |
| -------------------------- | ------------------- | ------------------ | ----------------- |
| RC-1 按钮圆角缺失          | B2-01, E-02, F-01   | 10 按钮            | P1（已升级）      |
| RC-2 卡片 border 未配色    | B2-02, B2-04, B2-05 | 6 容器 × 2 主题    | P1（已升级）      |
| RC-3 status token 亮度不足 | B-01, B-03, B-04    | 10 徽标 + 1 大数字 | P1（B-01 已升级） |
| RC-4 chip 计数继承白字     | B-02                | 7 chip × 1 active  | P2                |
| RC-5 摘要区信息重复        | E-01, E-03          | 4 区               | P1（已升级）      |
| RC-6 全站无图标体系        | E-02, E-06          | 整页               | P2                |

---

## 8. 诚实条款（局限与未证实项）

1. **加载态（A5）未覆盖**: 报告是静态 prerender HTML，无异步数据路径。`spinner/skeleton = 0` 是**正确**而非缺陷，标 `—`，不立案。
2. **弹层（维度 H）未覆盖**: 页面无 Dialog/Sheet/Drawer 触发面；`Select` 的 content 未展开取证。若后续加入导出 Dialog，需补 H1–H9。
3. **`sm:grid-cols-4` 为何在 1280 未生效**: 渲染结果确认为 2 列（`gridTemplateColumns: "501px 501px"`），但**根因未证实**。候选链路: (a) 与 B2-01 同源的构建期 utility 未生成；(b) `sm` 断点变量被覆盖。**未做源码级构建验证，按候选根因记录，不写成结论。**
4. **B2-01 的 `min()` 为何未生成**: 已由运行时枚举 40 条 `rounded*` 规则、0 条匹配证实（**强证据**）；但**具体构建原因**（Tailwind v4 对嵌套 `var()` 的 arbitrary value 处理 / `@source` 范围）未经构建日志验证。
5. **F-01 的 `aria-pressed` 是否随主题切换翻转**未二次取证（首次读到 `"false"`，未在 dark 下复读）。
6. **历史 tab `flake 率` 列颜色**未逐一测对比度（截图目视紫/红混用，未取 computed）。
7. **本次审计未跑独立复核 agent** —— 按 `visual-page-quality-inspection-prompt.md` 阶段 3，所有条目 `复核状态: 未复核`；**复核前不得宣称"已验收"**。

---

## 9. 修复优先级清单

排序依据（visual-skill 严重度规则 + ux-skill 升降级规则）：先"用户能否正确理解报告"（数据可读性 / 语义正确），再"是否系统性观感崩塌"（一修收多条），最后"细节打磨"。

### P0 — Blockers: **无**

功能完整，所有核心路径（切 tab、筛状态、搜索、展开详情、切主题、历史统计）均可达且数据正确。

### P1 — 高频主路径上的明显缺陷（4 条，建议同批修复）

| 序    | 发现                                                | 用户可见影响                                         | 修复面                                            |
| ----- | --------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| **1** | `[WT10-B2-01]` 按钮圆角 0px                         | 每次交互都看到；"方块按钮 + 圆角卡片"是最廉价的破绽  | 1 文件（`button.tsx` size 档）+ 可能 1 处构建扫描 |
| **2** | `[WT10-B2-02]` 卡片描边纯黑/纯白 21:1               | 6 容器 × 双主题；4 张同级卡三种描边色 → 错误语义暗示 | 加 `border-border`，~6 处 className               |
| **3** | `[WT10-B-01]` passed 徽标 2.55:1（+ 大数字 2.87:1） | 报告核心判读信息不可读，影响每一行                   | 2 个 token 值                                     |
| **4** | `[WT10-E-01]` 摘要区 4 区重复 + 4 卡等权            | 首屏无法回答"哪里挂了"，决定第一印象                 | 删 counts 行 + failed 卡加权                      |

> 这 4 条修完，页面从"AI 模板感"跨到"可交付工具感"。改动集中在 `packages/ui/src/components/ui/button.tsx`、`packages/flux-test-server/src/theme/tokens.css`、`packages/flux-test-server/src/reporters/viewer/app.tsx` 三个文件。

### P2 — 系统性不一致 / 缺失反馈（11 条，按用户影响降序）

| 序  | 发现                                              | 一句话                                       |
| --- | ------------------------------------------------- | -------------------------------------------- |
| 5   | `[WT10-F-01]` dark 下按钮仍写"主题：亮"           | 唯一会让人以为页面出 bug 的语义矛盾          |
| 6   | `[WT10-E-04]` 13 个数字列左对齐                   | 报告核心动作（找最慢/最多）失去可比性        |
| 7   | `[WT10-E-05]` 历史趋势 5 条时长柱全红             | 数据结论被颜色反向引导（"变快"读成"变糟"）   |
| 8   | `[WT10-D-02]` 4 卡在 1280 折成 2 行               | 首屏 322.8px 死区的直接成因                  |
| 9   | `[WT10-C-01]` 375px 溢出 703 vs 360               | 手机上打开即"坏页"                           |
| 10  | `[WT10-E-02]` 全站 2 个 SVG                       | 决定"专业 vs 模板"                           |
| 11  | `[WT10-E-03]` 行展开无 chevron、无选中态          | 功能存在但不可发现（interaction-state E 类） |
| 12  | `[WT10-B-02]` 活跃 chip 计数 1.88:1               | 高亮反而遮蔽信息                             |
| 13  | `[WT10-D-03]` 表格行 22px / padding 0             | 触摸误点 + 零呼吸                            |
| 14  | `[WT10-B2-04]` dark 卡片白框 18.46:1              | 深色模式最大观感倒退                         |
| 15  | `[WT10-B-03]` dark failed 4.30:1 等 5 处          | dark 平价差 0.2 达线                         |
| 16  | `[WT10-B-04]` 断言列与状态列两个红                | 同语义双色源                                 |
| 17  | `[WT10-B-05]` 控件边 1.24:1（WCAG 1.4.11 不达标） | 输入框边界不可辨                             |
| 18  | `[WT10-E-06]` 无主操作（无重跑/导出）             | 报告是死胡同                                 |
| 19  | `[WT10-B2-03]` 圆角 6 档                          | 实现整洁 + 嵌套失序                          |

### P3 — 细节打磨（7 条）

| 序  | 发现                                                             |
| --- | ---------------------------------------------------------------- |
| 20  | `[WT10-E-07]` chip 括号噪声（`passed ( 3 )`）                    |
| 21  | `[WT10-D-01]` 筛选条控件高度 28/34/38 三档                       |
| 22  | `[WT10-A-01]` 按钮 `cursor: default`                             |
| 23  | `[WT10-A-03]` 焦点环靠改 border、行用 outline 两套语言           |
| 24  | `[WT10-F-02]` 历史表行高 20.5→17→16.5 递减                       |
| 25  | `[WT10-A-04]` 空态无图标、无"清除筛选"出口                       |
| 26  | `[WT10-D-04]` 错误块与代码块 0 间距 + 全黑描边                   |
| 27  | `[WT10-A-02]` 9-tab bar 无 `overflow-x-auto` 兜底（当前不溢出）  |
| 28  | `[WT10-F-03]` 未激活 tabpanel 未加 `hidden`；命令树按钮缺 testid |

### Quick Wins（<30 min，单点改一行）

| 发现          | 改动                                       |
| ------------- | ------------------------------------------ |
| B2-02 / B2-04 | `border` → `border border-border`（6 处）  |
| B-01 / B-03   | 调 2 个 CSS 变量值                         |
| B-02          | `.flux-chip-count` 在 active 下加 2 行 CSS |
| C-01          | chip 容器加 `flex-wrap`                    |
| E-04          | 数字列 `text-right tabular-nums`           |
| A-01          | `button.tsx` 加 `cursor-pointer`           |
| E-07          | 删掉 chip 里的 `(` `)` 两个字符            |

---

## 10. 与前置报告（earlier）的差异对照

前置报告 `2026-11-30-wt10-report-ui-ux-audit-earlier.md` 与本轮独立复测的差异（按去重规则，同一根因不重复立案；状态有变化者显式记录）：

| 前置条目                                                        | 本轮判定                           | 本轮证据                                                                                                                                             |
| --------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[构建-B1-01]` Tailwind 正则丢弃变体/透明度类（P0，称"已修复"） | **部分成立，本轮升级为新根因**     | 变体类多数已恢复（`sm:grid-cols-4` 仍不生效见 D-02；按钮 arbitrary 圆角仍不生成见 B2-01）。根因比"正则"更宽：**特定 arbitrary value 形式未被生成**。 |
| `[构建-B1-02]` 页面无主题底色（P0，称"已修复"）                 | **已修复，本轮确认**               | `effBg()` 合成得 `rgb(255,255,255)` / dark `rgb(18,20,22)`，`--background` 已消费。**不再立案。**                                                    |
| `[视觉-E-01]` 3px 色条压住首字母（P1，称"已修复"）              | **已修复，本轮确认**               | `probe2` 行首 `td` 内容 `x=133` 与 `flux-status-edge x=126 w=3`（右缘 129）**不重叠**，留 4px gutter ✅                                              |
| `[视觉-A-01]` 空态仍裸 `<p>` 且主文案 12px（P1，称"已修复"）    | **已修复，本轮确认**               | `probe11` 空态文案为完整句 + 有"原因详情"折叠 ✅。仅剩"无图标/无清除出口"降级为 **A-04 (P3)**                                                        |
| `[审计-B2-01]` 并置对照图四象限同一份（P0，证据链问题）         | **接受，非产品缺陷**               | `00-juxtaposition-pw-reference.png` 实测四象限全为 "PW reference"，确认。**属审计过程缺陷，已在前置报告登记，本轮不重复立案。**                      |
| "对照 PW 差距"表中"图标系统：✓✕ 文字徽标"                       | **本轮量化并升级**                 | `svgTotal=2`、`lucide` 仅 1 种 → **E-02 (P2)**                                                                                                       |
| "对照 PW 差距"表中"行高密度"                                    | **本轮量化**                       | 行高 22px / padding 0 / 低于 WCAG 24 → **D-03 (P2)**                                                                                                 |
| "对照 PW 差距"表中"区块节奏偏平"                                | **本轮证伪为"节奏合格、权重偏平"** | 间距 12/18/24 全落栅格且组间>组内（**D-05 通过项**）；真正问题是 4 卡 computed 权重完全相等 → **E-01 (P1)**                                          |

**新增（前置未覆盖）**: `B2-01`、`B2-02`、`B2-03`、`B-01`~`B-05`、`C-01`、`D-01`~`D-04`、`E-02`~`E-07`、`F-01`~`F-03`、`A-01`~`A-04`。

---

## 11. 建议修复批次（供 plan 化）

| 批次                       | 范围                                                         | 预期效果                               | 验证方式                                                                                |
| -------------------------- | ------------------------------------------------------------ | -------------------------------------- | --------------------------------------------------------------------------------------- |
| **Batch 1 — 视觉地基**     | RC-1 + RC-2（B2-01 / B2-02 / B2-04）+ 圆角收敛 B2-03         | 页面脱离"未套样式"观感，卡片边回归克制 | 复跑 `probe15`（按钮 radius 应为 6px）+ `probe4`（卡片 border 应为 `rgb(225,231,239)`） |
| **Batch 2 — 颜色可读**     | RC-3 + RC-4（B-01 / B-02 / B-03 / B-04）+ B-05               | 全部文本/控件达 WCAG AA                | 复跑 `probe14`（0 个 FAIL）+ 新增 token 对比度快照测试                                  |
| **Batch 3 — 信息架构**     | RC-5（E-01 / E-03）+ F-01 + E-04 + D-02                      | 首屏 3 秒可答三问，数字可比            | 复跑 `probe17`（`deadSpaceBelowCards` 显著下降）+ `probe13` 数字列 `ta` 全 `right`      |
| **Batch 4 — 图形语言**     | RC-6（E-02）+ E-03 chevron + A-04 空态图标 + E-06 主操作     | 从"模板堆叠"跨到"专业工具"             | `probe17` `svgTotal` 应从 2 升至 ≥12                                                    |
| **Batch 5 — 响应式与收尾** | C-01 + D-01 / D-03 + F-02 + A-01 / A-02 / A-03 + D-04 + E-07 | 375 手机可用、细节齐整                 | `probe6` 375 下溢出为空                                                                 |

> 每批次完成后用同一批探针做**复检轮**（visual-skill §执行注意事项 5），summary 给出前后对比，作为"显示效果达标"的验收口径。
