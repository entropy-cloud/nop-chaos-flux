# UI/UX 迭代台账 — flux-test-server 报告/控制台面（2026-11-30）

> 方法基线：`docs/skills/ui-ux-audit-prompt.md`（维度 A–O、四协议、P0–P3 判级）。
> 迭代协议：每轮 = 审计（程序化取证）→ 修复 → 独立复评 → scoped 全绿 → 一轮一提交。
> 截图/探针/对照图全部在 `_tmp/uiux-iterate/`（gitignored，不入库）。

## 环境与对象

- 报告面：`_tmp/flux-wt7-smoke/gen-viewer-report.mjs` 生成的静态报告（bundle 由 `packages/flux-test-server/build-report-viewer.mjs` 重建后生成）。
- 控制台面：`dist/cli.js --open`（WT5 smoke site + specs）live 面板。
- 截图通道：仓库 CDP launcher（`launchBrowser`），P-2 显式设 `data-mode` 并回读核对；取证全部 `getComputedStyle` / boundingRect / DOM 断言，截图仅佐证。

## R1 — 报告面残留项（commit `7354bd0a7`）

| 发现                                                                  | 判级 | 取证（before）                                                               | 修复                                                                                                                                                                                                                                                         | 取证（after）                                                                               |
| --------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| R1-F1 网络面零渐进披露（维度 D5 / O-E）                               | P1   | `network-row`=0，lane 为扁平 pre，无行交互                                   | NetworkPanel 重建：chevron 行 + 展开 mime/全 URL/status，aria-expanded + 90° 旋转 + 行 hover                                                                                                                                                                 | `network-row`=3，点击展开 details 0→1、`aria-expanded=true`、chevron `matrix(0,1,-1,0,0,0)` |
| R1-F2 空态矛盾：筛选无匹配时失败 spec 详情仍展开（维度 O-C，场景 09） | P1   | `zzz-no-match` 下 `empty-list` 与 `spec-detail` 同屏（detailStillOpen=true） | SpecDetail 仅在所选 spec 仍在筛选结果内时渲染（保留选择，清筛选恢复）                                                                                                                                                                                        | detailStillOpen=false                                                                       |
| R1-F3 图标语言为零（维度 I）                                          | P2   | `svg[data-flux-icon]`=0，全文本面                                            | 新增 `icons.tsx`：23 个单笔划语义图标（1.5 stroke/24 viewBox/currentColor），接线 9 个详情 tab、搜索、主题（sun/moon）、Copy（copy/check）、console/network/screenshot 标题、错误块、EmptyState、回放外链；tokens.css 增 `.flux-icon` 契约与 `.flux-chevron` | 图标 25 个，双主题渲染正常，`smallTargets=0`（无 <24px 命中目标）                           |

验证：scoped 275/275 绿、typecheck/lint 绿、dist-css 守卫绿。前后对照图：`r1-{before,after}-{light,dark}-network.png`。

## R2 — 控制台面 D8（commit `80456ca78`）

| 发现                                                                                             | 判级 | 取证（before）                                  | 修复                                                                                                                                                                               | 取证（after）                                             |
| ------------------------------------------------------------------------------------------------ | ---- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| R2-F1 探针应答卡可读性：正文 `opacity-85`、提示 `opacity-55`（≈3.4:1，低于 WCAG 1.4.3 的 4.5:1） | P1   | live console `opacity-55` 提示行                | 提示/空态文本 `text-muted-foreground`；应答卡 `bg-muted/30` + `flux-type-code` 正文 + 状态图标（ok=check / error=circle-x / pending=clock animate-pulse）；`why` 按钮加 flask 图标 | 对比度实测 light 7.46:1 / dark 7.24:1                     |
| R2-F2 控制台图标缺位（维度 I/F1）                                                                | P2   | run/watch/theme/结果警告均纯文本或字符（"— ⚠"） | run=play、watch=eye、theme=sun/moon、结果行警告=alert-triangle 图标                                                                                                                | live 面 5 个语义图标渲染（`r2-console-{dark,light}.png`） |

验证：scoped 275/275 绿、typecheck/lint 绿。

## R3 — 报告面信息密度对标 PW（commit `313ab32f6`）

| 发现                                                                 | 判级 | 取证（before）           | 修复                                              | 取证（after）                                                |
| -------------------------------------------------------------------- | ---- | ------------------------ | ------------------------------------------------- | ------------------------------------------------------------ |
| R3-F1 spec 行缺相对时长读数（PW 报告标配 duration bar；维度 E2/N）   | P2   | 时长列仅裸数字           | 行内 4px 比例条（prerender 宽度，hydration-safe） | barCount=2，宽度 35%/100%（42ms/120ms 归一化），track 高 4px |
| R3-F2 `total 162ms` meta 行与 duration 统计卡完全重复（E2 信息重复） | P3   | summary 底部重复同一数值 | 移除 `summary-meta` 行（duration 卡为单一 owner） | `summary-timing` 不存在                                      |

验证：scoped 275/275 绿、typecheck/lint 绿。

## R4 — 双盲第 1 轮修复（commit `fcad7d764`）+ 需求方实机项（commit `ccc5505aa`）

盲评输入：评审员 A（设计规范 lens，flux ≈4.0/5；summary 场景与 PW 打平 4.17、失败详情 4.00 vs PW 4.17）+ 评审员 B（信息设计 lens，flux ≈4.0 vs PW 3.1 vs CY 2.25；网络渐进披露 5.0 vs PW 3.0 明确领先）。两 lens 共识高优先项全部落地：

| 发现                                                                           | 判级 | 修复                                                                                                          | 程序化取证（after）                                                                                           |
| ------------------------------------------------------------------------------ | ---- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A-P1-1/B-2 network 行方法重复（pill 与行内 GET 双写）、chevron 视觉主行不明确  | P1   | 行内只留 chevron + URL；方法/状态 pill 留行头                                                                 | 行文本逐行 = 纯 URL，methodGone=true                                                                          |
| A-P1-2/B-3 行尾"–"占位无语义                                                   | P1   | mime 缺席时不再渲染占位符                                                                                     | dashGone=true                                                                                                 |
| A-P2-3/B-4 状态 pill 两套填充制（200 实心蓝 vs 4xx/5xx 软底红）且 4xx/5xx 不分 | P2   | `.flux-net-status` 三档软底：2xx 绿 / 4xx 琥珀（timeout 令牌）/ 5xx 强红（fail 令牌 + 600 字重）              | 实测 bg/color：200→rgba(29,175,82/.14)+绿字；404→rgba(209,114,5/.16)+琥珀字；500→rgba(204,30,30/.16)+红字 600 |
| A-P2-4 dark 嵌套描边近白                                                       | P2   | 探针卡 border-subtle + 底色差分层（8f764f71b 已把 surface 边框钉 subtle）                                     | dark lane/detail 描边实测 rgb(37,39,45)（=subtle 暗档，非近白）；light rgb(225,228,234)                       |
| A-P3-5 嵌套圆角未递减                                                          | P3   | lane rounded-lg（实测 8px）、内层行/展开块 rounded-md                                                         | laneRadius=8px                                                                                                |
| A-P3-6 dom tab `<>` 字符混入线形图标体系；globe 每行重复                       | P3   | dom tab 换 BoxIcon 线形立方体；移除行内 globe                                                                 | domTabIcon="box"                                                                                              |
| B-5 展开信息次序                                                               | P3   | mime → 完整 URL                                                                                               | detail 首行 mime                                                                                              |
| B-1 搜索空态动线不完整、触发语含混                                             | P2   | EmptyState 加可选 action；viewer 空态接「清除搜索并重置筛选」；触发语改「为何为空？」（对应结构测试同步更新） | actionPresent=true；点击后 rows 0→2、输入清空、action 消失                                                    |

需求方实机复核坐实两条（并入 R4b）：

| 发现                                                                                                                               | 判级 | 修复                                                                                                      | 取证                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| active chip 计数徽标边界对比 1.34:1（WCAG 1.4.11 需 3:1）                                                                          | P2   | 改不透明白 pill（hsl card）+ primary 蓝字                                                                 | 边界 4.60:1、文字 4.60:1 双达标                                          |
| 搜索框图标与文字重叠（pl-7 被 ui Input px-3 级联覆盖，computed 12px < 图标右缘 22px；"工具类级联"家族缺陷，同 bare border-b 事件） | P1   | tokens.css scoped 规则 `.flux-report-surface input[data-testid='search-input'] { padding-left: 1.75rem }` | padding=28px、overlap=false；全库 grep 仅此一处 absolute 图标+Input 组合 |

B-7（材料与被测版本对齐）已执行：第 2 轮对照图 `_tmp/uiux-iterate/r4-3way-blind-round2.png` 全部由最新 build 重拍（含 R3 时长条与 R4/R4b 全部修复，light+dark）。

## R5 — 第 2 轮双盲收敛（commit `5bfbbc8c1`）

第 2 轮复评：A 4.0→**4.35**/5（两场景均值 4.42/4.25 反超 PW 4.17/4.17）、B 4.0→**4.4**/5（第 1 轮 7 项全关闭、0 P0/P1/P2 残留）。规范体系判闭环。收敛轮清单：

| 发现                                     | 判级 | 修复                                                                                                                                                   | 取证（after）                                                                                                               |
| ---------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| A-P2 chevron 仍在 URL 行行首、首行无指示 | P2   | 单条目 lane 整块做成一个 button：chevron 首行行首垂直居中、pill 行 + URL 行同属一个点击目标、aria-expanded 移至该首行按钮；多条目 lane 保持逐行 toggle | chevronOnFirstLine=true、chevronCenteredInPillLine=true、toggleMinH=46px（≥24 WCAG 2.5.8）、cursor=pointer、aria 在首行按钮 |
| A-P3 lane 容器圆角 8px 未递减            | P3   | rounded-lg→rounded-md                                                                                                                                  | laneRadius=6px                                                                                                              |
| A-P3 dark 筛选 chips 文字边缘            | P3   | dark 非 active chip 文字/计数 foreground/0.82（light 不变）                                                                                            | dark label 15.05:1、count 12.83:1（原 ~5.8:1）                                                                              |
| A-P3 时长比例条复用激活蓝权重偏高        | P3   | bg-primary/60→bg-muted-foreground/50（中性）                                                                                                           | computed 由 primary 蓝变为中性 muted-foreground                                                                             |
| B-P3 折叠/展开 URL 字面重复              | P3   | 展开行只补 mime 差量                                                                                                                                   | detailText="mime: …"、duplicatesUrl=false，URL 保持单处呈现                                                                 |
| B-P3 探针纪律登记                        | P3   | `docs/skills/ui-ux-audit-prompt.md` B.3 加注记：外部探针切主题只允许 `data-mode` 或应用 toggle，禁手动加 `.dark`                                       | 文档已落                                                                                                                    |

验证：275/275 scoped 绿、typecheck 48/48、lint 48/48。R5 无新 P0/P1 → 按任务协议**收敛收官**。

## P-4 盲评状态

- 第 1 轮双盲（A 设计规范 / B 信息设计）落 R4/R4b；第 2 轮复评落 R5。
- 每轮评分变化：A 4.0（R1 后基线）→ 4.35（R4 后）；B 4.0 → 4.4。对照基线：A 口径 PW summary 4.17 / failed-detail 4.17；B 口径 PW 3.1 / CY 2.25。
- 登记遗留（不做）：B-6 `data-mode`/`.dark` 双主题钩子收敛（tokens.css 双形式是兼容设计，收敛需评估全消费面）；B-5 的 exit/failed KPI 卡合并评估（需信息设计裁决）。
- **最终对照材料**：`_tmp/uiux-iterate/r5-final-3way.png`（PW/CY 参考条复用 `_tmp/ui-compare-3way/`，flux 侧为 R5 最新 build light+dark）。
- 执行者未对"是否超越 PW/Cypress"下任何美学结论——终判归 WT8 §4d 人工合闸。

## 遗留项

- R2 场景 10 的 `b=auth` 重叠 pill（评审员 B Round 1 记录）未复现定位（live 面 probe 卡未重现该形态）；第 2 轮双盲亦未再出现，视为不可复现观察，留档。
- 控制台 Runner 侧 watch/live 长运行面仅做了图标与对比度轮，未做整页密度对标（双盲第 2 轮未列入缺陷，留作后续 backlog）。
- exit code / failed 两张 KPI 卡信息合并评估（B-5 第 2 轮 P3，需信息设计裁决，登记未做）。
