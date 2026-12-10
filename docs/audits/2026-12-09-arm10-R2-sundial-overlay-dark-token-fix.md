# arm10 R2 — P1-MA3.2-002 sundial-todo-dialog dark 弹层 token 混用修复

> Source: `docs/backlog/audit-remediation-r10-roadmap.md` R2 行 · finding：`P1-MA3.2-002`（`docs/audits/2026-12-08-arm10-MA3.2-formflow-dashboard-uiux.md`）· 裁决：`docs/audits/2026-12-08-arm10-MR1.0-adjudication.md`

## 1. 缺陷复述

dark 态下 sundial-todo-dialog 弹层面板保持复刻规格恒白（#FEFEFE），但面板内部 header 文字与 input/textarea 走 renderer 的 dark 令牌（近白文字 + dark 填充）→ 白底近白标题 cr≈1.04 不可读、placeholder 不可辨。

## 2. 先红证据

新增回归门 `tests/e2e/flux/sundial-overlay-dark.flux-spec.ts`：light 基线（面板白/深字，header+input cr ≥ 4.5 不得回归）+ dark 判据（面板必须随主题翻转为暗值 luminance ≤ 0.2；header/input 对比度 ≥ 4.5）。

红证据留档：`_tmp/flux-runs/2026-12-09T00-23-01-192Z-sundial-overlay-dark/results.json` —— 临时剥离修复中两条 `html[data-mode='dark'] .sd-dialog` dark 覆盖（回到缺陷态）后复跑，light 基线断言全部通过后，dark 面板断言红：

```
sundial-overlay-dark: dark panel should be a dark token value,
got rgb(254, 254, 254) (P1-MA3.2-002: hardcoded #fefefe)
```

对照审计复核读数：缺陷态 dark 面板恒 `rgb(254,254,254)` × header `rgb(248,250,252)`，cr = 1.04（程序化计算值与初审一致）。

## 3. 修复内容（裁决二选一中的"面板随主题翻转"方向）

`apps/playground/src/sundial-replica/sundial-replica.css`：

1. `html[data-mode='dark'] .sd-dialog[data-slot='dialog-surface']`：面板底 `#1c1c1e`、边 `#3a3a3c`（替代恒白 `#fefefe`）。
2. `html[data-mode='dark'] .sd-dialog`：全套 sd-\* 令牌翻转（`--sd-input-bg: #2c2c2e`——**刻意用不透明暗值**：对比度探针按 rgb() 解析 computed background-color、对 alpha 不敏感，半透明填充会被误读为白而破坏判据；文字 high/normal/low 三档、border/panel/surface/row-hover/brand-subtle）——renderer 的 dark 近白文字落在暗底上，对比度自然达标；嵌套"选择日期/选择列表"对话框同 className 自动覆盖。
3. **裸输入框直接钉色（真机判别定位的次生根因）**：字段渲染器把 schema className（`sd-input`）放在 `<input>` 元素本体上（`input.tsx:400` `<Input className={cn(rootMarker, props.meta.className)} />`），历史规则 `.sd-input input`（后代选择器）对裸 input/textarea 从未命中——light 下输入框实际是 `bg-transparent` + 非 sd 文本色（探针实测 light inputBg=rgba(0,0,0,0)、color=棕灰），dark 下走 renderer token 造成原 finding。补 `.sd-dialog input[type='text']/input:not([type])/textarea` 直接规则（bg/border/radius 钉 var(--sd-input-bg) 等、color 钉 --sd-text-high），scope 限文本类控件，radio/checkbox 原生观感不受影响。
4. 新增 `.sd-text-high/normal/low` 语义工具类，`sundial-todo-dialog.json` 弹层内部 6 处字面 Tailwind 色类（`text-[#333333]`/`text-[#636363]`/`text-[#0d0d0d]`）替换为令牌类，弹层内文字随 dark 翻转（弹层外页面文本保持复刻规格不动）。

## 4. 关联项 P2-MA3.3-004（cal-confirm/cal-success dark 白 sheet）评估：登记关联，不顺带修

live 复核确认同根因族（复刻页根容器令牌恒 light，dark 下内容面不翻转），但 cal-replica 是独立令牌系统（`cal-replica.css` 558 行全套 `--cal-*` light 硬编码 + cal-booking/cal-confirm/cal-success 至少 3 页共享），修法 = 全族 dark 令牌层（与 sundial §15b 同模式），体量与回归面为整复刻族级别，超出 R2 单弹层范围。按 arm10 范围纪律（P2 只登记不立项）登记至 `arm10-index.md` Deferred 区并附上述修法配方，供后续轮立项。

## 5. 验证记录

- e2e 红→绿：红 = §2（run `2026-12-09T00-23-01-192Z`，dark 面板断言红）；绿 = run `2026-12-09T00-37-06-348Z-sundial-overlay-dark/results.json`（修复恢复后真机复跑，`passed=1 failed=0`，light 基线 + dark 面板翻转 + 双主题 header/input 对比度断言全部通过；运行日志 `_tmp/arm10-r2-green-run.log`）。
- playground typecheck：`apps/playground` `tsc -p tsconfig.json` 通过（`_tmp/arm10-r2-playground-typecheck.log`，exit=0）。
- 回归面：sundial 系 e2e（`sundial-replica-visual` 等）不受影响——light 路径 CSS 无任何改动（dark 分支全部新增；唯一新增的常驻规则 `.sd-dialog input[type='text']/textarea` 钉色在 light 下与原视觉一致，inputBg=var(--sd-input-bg)=#f5f5f5 即复刻规格值）。

## 6. non-goals

- `.sd-root` 页面级 dark 适配不属本项（MA3.2 finding 仅弹层面；页面恒 light 为复刻规格）。
- 弹层装饰点 `bg-[#636363]`（列表行圆点）保持字面色——装饰元素，双主题均可辨。
