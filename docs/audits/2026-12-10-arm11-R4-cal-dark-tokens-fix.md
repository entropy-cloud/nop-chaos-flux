# arm11 R4 — P2-MA3.3-004 cal 全族 dark 白 sheet 修复报告

- **任务**：MR1.0 adjudication §二 R4 行（源立项 P2-MA3.3-004，MA1.3 转 MR1.0）。先红后绿修复 cal-booking / cal-confirm / cal-success 三页共享的 `cal-replica.css` dark 白 sheet。
- **改动**：`apps/playground/src/cal-replica/cal-replica.css` 单文件，新增 §1b「Dark mode token flip」层（`html[data-mode='dark'] .cal-root, html[data-mode='dark'] .cal-dialog`，双作用域与 light 令牌声明域一致，覆盖 dialog portal）+ 头注从 "LIGHT MODE ONLY" 更新。修法比照 sundial-replica.css §15b 先例。未 commit。

## 1. 先红取证（MA3.2 基线复跑，全部复现）

探针：dev server（本会话 5174）+ 真机浏览器 computed 读取，`localStorage flux.theme` + `data-mode='dark'`。证据落 `_tmp/arm11-r4/`。

| 页面        | 读数                                                                                                                                                     | 判定                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| cal-confirm | `.cal-root` bg `rgb(255,255,255)` / color `rgb(55,65,81)` / scheme `light`；宿主 nop-card `rgb(15,23,41)`；shadcn `--background/--card` 回读 `0 0% 100%` | 红（与 MA3.2 B.1 逐值一致） |
| cal-success | 同上白 sheet；`.cal-badge` bg `rgb(255,243,224)`；`.cal-check-circle` bg `color(srgb 0.882 0.951 0.929)`（success 12% 混白）                             | 红（与 MA3.2 记载一致）     |
| cal-booking | 白 sheet；`.cal-slot-btn` 边框 `rgb(229,231,235)`                                                                                                        | 红                          |

截图：`_tmp/arm11-r4/cal-{confirm,success,booking}-dark-red-before.png`。

## 2. 修复内容（§1b dark 令牌翻转层，逐 token 裁决表）

| 令牌组                                                                  | dark 值                                                                                                                                                                  | 裁决                                                                                                                                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--cal-bg` / `--cal-bg-subtle` / `--cal-bg-muted` / `--cal-bg-emphasis` | `#0f172a` / `#1e293b` / `#172033` / `#334155`                                                                                                                            | 翻转；sheet 与宿主 nop-card `#0f172a` 同面                                                                                                                                                           |
| `--cal-bg-inverted` / `--cal-text-inverted`                             | `#e2e8f0` / `#0f172a`                                                                                                                                                    | 成对翻转（`.cal-avatar` 反色对）                                                                                                                                                                     |
| `--cal-bg-attention`                                                    | `#451a03`                                                                                                                                                                | 翻转（与 `--cal-text-attention` 成对）                                                                                                                                                               |
| `--cal-text-emphasis/text/text-subtle/text-muted`                       | `#f8fafc` / `#e2e8f0` / `#94a3b8` / `#64748b`                                                                                                                            | 翻转                                                                                                                                                                                                 |
| `--cal-action/action-hover/action-text`                                 | `#f8fafc` / `#cbd5e1` / `#0f172a`                                                                                                                                        | 翻转：brand-black 语义在 dark 翻为白面黑字（Cal.com dark 形态）；选中槽位/主按钮/active tab 消费面对全部随翻                                                                                         |
| `--cal-border/border-subtle/border-emphasis/border-error`               | `#334155` / `#1e293b` / `#f8fafc` / `#b91c1c`                                                                                                                            | 翻转                                                                                                                                                                                                 |
| `--cal-text-error/success/attention/info`                               | `#f87171` / `#34d399` / `#fbbf24` / `#60a5fa`                                                                                                                            | **翻转（与 sundial §15b 不翻 status 的注记不同）**：cal 的 status 文本永远落在随翻的着色面上（`--cal-bg-attention` 或对 `--cal-bg` 的 color-mix），两方同翻即保对比度；实测 badge/circle 对比度见 §3 |
| `--cal-radius*` / `--cal-spacing`                                       | 不翻转                                                                                                                                                                   | 双 basis 令牌主题无关                                                                                                                                                                                |
| shadcn 解钉（arm6 L90–106 钉 light 的全套）                             | `--background/--card/--popover 222 47% 11%`、`--foreground 系 210 40% 98%`、`--muted/accent/secondary 217 33% 17%`、`--border/--input 217 33% 24%`、`color-scheme: dark` | MA3.2 配方缺口：除 5 token 外，`--foreground/--card-foreground/--popover-foreground/--muted*` 等同样被钉 light，本批整套按 dark 档覆写解钉，nop-calendar / 表单控件随翻                              |

`#2563eb` seeded-date 回退（L536 `var(--cal-action, #2563eb)`）为 var 回退值，token 在位即不触发，dark 下由 `--cal-action` 白面接管（seeded 格白边在 dark sheet 上可见）。

## 3. 绿验证（dark 三页真机 computed 断言）

| 断言                                       | cal-booking               | cal-confirm                                                                                                    | cal-success                                  |
| ------------------------------------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `.cal-root` bg                             | `rgb(15,23,42)` 非 255 白 | 同                                                                                                             | 同                                           |
| `color-scheme`                             | `dark`                    | `dark`                                                                                                         | `dark`                                       |
| 正文对比度（root color/bg）                | **14.48:1**               | 14.48:1                                                                                                        | 14.48:1                                      |
| 次级文字对比度（subtle）                   | 6.96:1（≥4.5 达标）       | —                                                                                                              | —                                            |
| 输入控件（confirm 表单 input/textarea ×3） | —                         | bg dark 档（oklab 0.34 ≈ #1e293b/30%）、color `rgb(226,232,240)` 对比 **17.03:1**、border `rgb(41,56,81)` 可见 | —                                            |
| 主按钮                                     | —                         | 白面 `rgb(248,250,252)` + 黑字 `rgb(15,23,42)` 17.06:1                                                         | —                                            |
| badge/circle（成对着色面）                 | —                         | —                                                                                                              | attention badge 8.97:1；check-circle 10.91:1 |
| cal-cal-link-row                           | —                         | —                                                                                                              | dark 面 + `#334155` 边框 17.06:1             |

绿截图：`_tmp/arm11-r4/cal-{confirm,success,booking}-dark-green-after.png`；JSON 读数 `cal-*-dark-green-probe.json`。

## 4. 同族清扫

- `var(--cal-*)` 消费面：grep 91 处与 MA3.2 B.2 分布表逐项一致，无遗漏 token；全部非 token 硬编码色仅存在于 §1 令牌声明块与 `#2563eb` var 回退，其余着色（color-mix）全部随 token 翻转。
- `.cal-root` 之外无 cal 选择器（grep `cal-root|cal-dialog` 仅命中 cal-replica.css；schemas 侧类名全部被 §1/§1b 双作用域覆盖）。
- sundial §15b 同配方族抽查：sundial-detail dark 下 `.sd-root` 读数与修复前行为一致（本批仅改 cal-replica.css，git diff 单文件佐证），未受影响。

## 5. Light 回归

cal-confirm light 逐 token 回读与原 spec 逐值一致：bg `#ffffff` / text `#374151` / action `#111827` / subtle `#6b7280` / success `#059669` / shadcn `--background 0 0% 100%` / `--input 220 13% 91%` / scheme `light`；主按钮 `rgb(17,24,39)`+白字。读数 `_tmp/arm11-r4/cal-confirm-light-regression-probe.json`、截图同目录。

## 6. 验证链

- playground typecheck exit 0。
- playground unit 全量 683 passed（含 arm7 R3 cal css 断言组）。
- 未跑 e2e（本批为 playground replica CSS 令牌层，无渲染器/运行时行为变更；computed 断言探针即为回归面，MA3.2 先例同口径）。
- dev server（5174）已关闭。

## 7. 遗留与建议

- adjudication R4 行绿判据「dark 下 `.cal-root` 内容面 ∈ dark 档」已满足，建议销行。
- 建议后续如需把本探针固化为回归钉，可参照 MA3.2 探针口径在 `tests/e2e/flux/` 加 cal dark spec（本批未加，避免与 MR1.0 范围扩散）。
