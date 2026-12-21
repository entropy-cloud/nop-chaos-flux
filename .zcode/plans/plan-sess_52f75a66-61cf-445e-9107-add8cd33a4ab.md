# 问题追踪（linear-*）6 页高保真 Linear 风格重设计

## Context

用户反馈「问题追踪」系列复杂页面（linear-issues / board / inbox / detail / projects / settings）不美观。这批页面是 `app-replica` 类的 Linear 复刻，已有暗色 token 体系（`apps/playground/src/linear-replica/linear-replica.css`，1140 行）和权威设计规格 `docs/analysis/ui-review/P1-reference-apps/linear.md`。经确认：方向为**高保真 Linear 风格**，范围**全部 6 页**。

现状的主要「不美观」根因（探索结论）：
1. **排版层次不足**：未实现规格 §2.2 的字号档（small 13/caption 12/micro 11）、OpenType `cv01+ss03`、大标题负字距；表头未按 12px/510/`#62666d` 规格。
2. **交互质感缺失**：无规格 §2.4 的 focus 双层靛紫环、active `scale(0.98)`、hover `rgba(255,255,255,0.03)` + 左缘浮出、modal `opacity+scale 0.96→1` 进场、100–150ms easeOutQuad 微交互。
3. **浮层无投影**：规格要求浮层多层复合投影，当前 `ln-dialog` 基本平面。
4. **Tailwind 尺寸 hack 散落**：`ln-btn ... h-7 px-3 text-xs` 等逐实例硬编码，各页不一致 → 视觉不统一。
5. **细节粗糙**：状态 pill/优先级条/进度条/时间线/开关等缺精致化；ux-r13 的全容器底部渐隐 mask 让页面像被裁切。

方案：以 `linear.md` §2 规格为准绳升级 CSS 令牌与 marker 组件质感，收敛 schema 内散落的 Tailwind hack 为统一 marker 变体；**不改数据流、不改 testid、不改交互逻辑**。

## 改动

### 1. `apps/playground/src/linear-replica/linear-replica.css`（主体）

- **令牌补全**：新增字号档 `--ln-text-sm/caption/micro`（13/12/11px）、行高档、负字距档；投影档 `--ln-shadow-1/2`（多层复合，仅浮层）；focus 环 `--ln-focus-ring`。
- **排版**：`.ln-root` 全局 `font-feature-settings: "cv01","ss03"`；表头 12px/500/`--ln-text-4`；大标题/页头加 `-0.01~-0.022em`。
- **交互质感**：所有可点 marker（`ln-btn*`、`ln-side-item`、行、卡片、menu-item）统一加 120ms easeOutQuad transition；`:active` scale(0.98)+加深；`:focus-visible` 双层靛紫环；modal/抽屉进场 `opacity+scale(.96→1)` 200ms；行 hover 高亮 + 左缘 checkbox 浮出形态。
- **浮层**：`ln-dialog` 多层复合投影 + 8→12px 圆角层级核对（按钮/输入 6px，卡片/下拉 8px，modal 12px）。
- **收敛 Tailwind hack**：新增尺寸变体 `ln-btn-sm/ln-btn-md`、`ln-input`、`ln-side-item`（40px 触达高）、`ln-topbar`（顶栏高度）、`ln-table-row`（36–40px 行密度、单元格 10×16 padding）等；保留 ux-r12/r13 的 token 覆盖与滚动条暗色化（修真实 bug），但把全容器 `mask-image` 底部渐隐改为仅作用于 showcase 内嵌溢出场景（`.ln-embedded` 之类），避免正常整页看起来被裁切。
- **细节精致化**：状态 pill（rgba 0.15 底+同色字+全圆角）、优先级条三段色、进度条（轨道+圆角+填充渐变）、活动时间线（节点+竖线）、开关 36×20、开关/checkbox 2px 圆角等按规格逐项校准。

### 2. Schema 微调（6 个 JSON）

- `page-schemas/linear-{issues,board,inbox,detail,projects,settings}.json`：仅把散落的 `h-7 px-3 text-xs` 类 Tailwind 尺寸 hack 替换为新 marker 变体类；**不改结构、testid、文案、键盘绑定**。linear-issues.json 2660 行，用脚本化精确替换 + 抽查。

### 3. 测试同步

- `tests/e2e/flux/linear-replica-visual.flux-spec.ts`：computed-style/token 断言按新值更新（仅断言值变化，不改断言目标）；结构断言与 testid 不动。
- interactions / keyboard / fetch-failure 三个 spec 理论上不受影响，跑通确认。

### 4. 文档

- 更新 `docs/logs/2026/12-16.md`（重设计记录）。
- `docs/analysis/ui-review/P1-reference-apps/linear.md` 差异声明如令牌值有微调则同步备注。

## 不做

- 不做浅色主题（差异声明已记录 dark-only）。
- 不动 mock backend、页面注册、entries 描述、交互/键盘逻辑。
- 不引入新依赖、不改 renderer 内部。

## 验证

1. `pnpm --filter playground typecheck && pnpm --filter playground build`（JSON/CSS 改动仍需过链路）。
2. e2e：`pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/linear-replica-visual.flux-spec.ts` 及 interactions/keyboard/fetch-failure 四个 spec 全绿。
3. 单测：`apps/playground` 相关（linear-titles-single-source、linear-mock-backend）通过。
4. 视觉自查：起 playground，逐页截图人工确认（截图不作 pass/fail 依据，以 e2e 断言为准）。
5. `pnpm check` 无新增红项。
6. 全绿后更新 dev log 并按惯例提交（commit 标题含 full-green verification）。
