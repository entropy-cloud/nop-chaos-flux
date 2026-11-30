# WT10 报告 Viewer UI/UX 审计报告（2026-11-30）

> 方法论：`docs/skills/visual-page-quality-inspection-prompt.md`（维度 A/B/**B2**/C/D/E/F）+ `docs/skills/ux-design-pattern-audit-prompt.md`（视角 1–12）+ `docs/skills/interaction-state-audit-prompt.md`
> 目标：`http://127.0.0.1:8981/index.html`（WT10 精修后的 flux test report，6 specs，light+dark）
> 取证方式：真实 Chrome（repo CDP launcher）`getComputedStyle` / `getBoundingClientRect` / `Page.captureScreenshot`，脚本在 `_tmp/wt10-audit/`、`_tmp/wt10-shots/`

## 触发背景

需求方实机查看后两轮否决：「完全达不到 playwright report 和 cypress report 的美观程度」「这个配色，这个线条，这个边框，这个间距你认为对吗」。

## 核心发现（P0）

### [构建-B1-01] Tailwind 候选提取正则丢弃全部变体/透明度工具类 —— 设计规格写了但从未渲染

- **现象**：`failed` 统计卡无红色强调环、错误块无底衬（纯文字浮在白底上）、code frame 当前行无高亮背景、stat 卡在 1280px 视口仍为 2×2 而非设计要求的 1×4。
- **证据**：
  - `build-report-viewer.mjs:39` / `build-console.mjs:34` 的 token 正则 `/[^\s"'`<>(){}:;/]+/g`**显式排除`:`与`/`**，故 `sm:grid-cols-4`、`bg-muted/40`、`border-destructive/40`、`hover:_`、`focus-visible:_` 全部不进候选集。
  - 编译产物取证：修复前 `report-viewer.css` 647 个选择器中 **0 个**带转义 `\:` / `\/`。
  - 浏览器取证：`[data-testid=stat-card-failed]` computed `borderColor: rgb(0,0,0)`；code frame `[data-current=true]` computed `backgroundColor: rgba(0,0,0,0)`；`stat-grid` computed `gridTemplateColumns: "501px 501px"`。
- **判据**：视觉提示词「目视发现 → 程序化取证（强制转换）」；设计规格条款 ②⑤⑥ 三项实际未实现。
- **影响**：这是「配色/边框/间距都不对」的**根因**——整套 surface/tint 层（错误块底、当前行高亮、失败强调）完全缺失；也是「看起来像默认组件堆叠」的直接原因（视角 12）。
- **修复**：两个 build 脚本的正则去掉 `:` 与 `/` 的排除（改为 `/[^\s"'`<>(){};]+/g`）；并补 `dist-css-selectors.test.ts`回归守卫（对`sm\:grid-cols-4`、`border-destructive\/40`、`bg-muted\/40`、`bg-muted\/50` 断言编译产物中存在对应规则）。
- **severity**: P0（阻断，且为全仓级构建缺陷）

### [构建-B1-02] 页面无主题底色 —— 所有卡片浮在透明页面上

- **现象**：`html`/`body` computed `backgroundColor: rgba(0,0,0,0)`，卡片间距看起来像散落的 div 而非报告版面。
- **证据**：`getComputedStyle(document.documentElement).backgroundColor` → `rgba(0,0,0,0)`；token `--background: 0 0% 100%` 存在但无消费者。
- **修复**：`tokens.css` 增 `html, body { background-color: hsl(var(--background)); color: hsl(var(--foreground)); }`；复验 `bodyBg: rgb(255,255,255)` / dark 下对应深色。
- **severity**: P0

### [审计-B2-01] 「并置对照图」是四份 PW 参考副本，不是前后对照

- **现象**：`00-juxtaposition-pw-reference.png` 四个象限全部标注 "PW reference"，内容完全相同——需求方用于裁决美学的主证据与自身比较。
- **证据**：图像内容与 `_tmp/wt10-shots/report/juxtapose.html` 生成逻辑不一致（生成脚本未产出真实双列）。
- **修复**：重写 `_tmp/wt10-shots/juxtapose.mjs`，左列 flux（summary / failed detail）、右列 PW 参考帧，真实两行并置。
- **severity**: P0（证据链造假级错误，虽非产品缺陷）

### [视觉-E-01] 3px 状态色条压住 spec 文件名首字母

- **现象**：`auth/` `form/` `hav/` `ata/` `rid/` `eport/` 首字母被色条吞掉。
- **证据**：截图 05/09；`.flux-status-edge` 为 `position:absolute; left:0`，宿主 `TableCell` 无左内边距预留。
- **判据**：视觉提示词维度 C2（意外重叠）、E4（对齐）。
- **修复**：宿主单元格改 `relative pl-3`，色条成为干净 gutter。
- **severity**: P1

### [视觉-A-01] spec 列表空态未接入统一 EmptyState，且 EmptyState 主文案字号小于正文

- **现象**：列表空态仍是裸 `<p>无匹配 spec</p>`；统一 `EmptyState` 主文案 12px（正文 14px），读起来像脚注而非空态主体。
- **判据**：视角 5（空状态有意义提示）、维度 E6（三态任务引导）；提示词要求主说明 + 原因折叠。
- **修复**：列表空态接入 `EmptyState`（含原因折叠）；主文案 `text-xs`→`text-sm font-medium`，原因折叠 11px→`text-xs`。
- **severity**: P1

## 对照 PW 仍存在的差距（如实，P2/P3）

| 维度       | flux 现状                    | PW 参考                                                                | 差距                 |
| ---------- | ---------------------------- | ---------------------------------------------------------------------- | -------------------- |
| 信息密度   | 6 行表格占满宽，右侧大量空白 | 紧凑列表 + 行内 subtag/图标                                            | 行高与内容利用率仍低 |
| 图标系统   | ✓✕ 文字徽标                  | 彩色 ×/✓ 矢量图标 + 图标按钮行（过滤/设置/GitHub）                     | 无图标体系           |
| Test Steps | 命令树有比例时长条           | 折叠步骤组 + 每步条形图 + 右对齐耗时                                   | 缺折叠分组与筛选框   |
| 错误块     | code frame + 内联 locator 红 | 额外含 Call log 结构化（重复行淡显 + 计数）与 expected/received 双色行 | 已部分实现，深度略逊 |
| 头部       | 标题 + runId + 主题按钮      | 搜索框 + 计数芯片行 + 时间戳元信息                                     | 缺全局搜索与元信息带 |
| 页面节奏   | 卡片间距 24px 均匀           | 区块间距分级更明显                                                     | 节奏偏平             |

## 汇总

| severity | 数量 | 项                                                                  |
| -------- | ---- | ------------------------------------------------------------------- |
| P0       | 4    | 构建 B1-01（根因）、构建 B1-02、审计 B2-01、                        |
| P1       | 2    | 视觉 E-01 色条重叠、视觉 A-01 空态                                  |
| P2       | 4    | 图标系统、Test Steps 折叠组、错误块 Call log 深度、头部搜索与元信息 |
| P3       | 2    | 行高密度、区块节奏分级                                              |

## 结论

**P0 根因已修复并复验**（CSS 66KB→160KB，变体/透明度类全部生成；stat 卡 4 列、failed 红环、错误块底衬、code frame 当前行高亮全部实测生效；补回归守卫 5/5）。**P1 已修复**（色条 gutter、空态接入与字号）。P2/P3 为与 PW 的剩余差距，已如实登记，是否继续追赶由需求方裁定。
