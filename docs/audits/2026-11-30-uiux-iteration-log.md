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

## P-4 盲评状态

- **材料已备**：三方对照图 `_tmp/uiux-iterate/r1-3way-blind-A.png`（PW/CY 参考条复用 `_tmp/ui-compare-3way/`，同页含修复后 flux light/dark）；场景截图与探针 JSON 同目录。
- **执行者环境无 Agent 工具**，无法按协议自行派独立盲评子代理；盲评（2 名独立评审 × 设计规范/信息设计双 lens × ≥2 轮）须由需求方/coordinator 派 fresh 会话执行。执行者未对"是否超越 PW/Cypress"下任何美学结论——该终判按任务红线归 WT8 人工合闸。

## 遗留项

- R2 场景 10 的 `b=auth` 重叠 pill（评审员 B Round 2 记录）未复现定位（live 面 probe 卡未重现该形态），留待盲评复核；如复现属 step-tree/pill 布局，另开修复。
- 控制台 Runner 侧 watch/live 长运行面仅做了图标与对比度轮，未做整页密度对标（候选 R4，待盲评输入）。
- 亮色密度整体已接近 PW（比例条 + 去重后），最终判定待盲评。
