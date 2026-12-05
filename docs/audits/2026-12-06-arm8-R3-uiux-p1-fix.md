# arm8 · R3 UI/UX P1 修复批次交付说明（MA3.1a 域 2 项 P1）

> Work item: arm8 R3（MA3.1a P1 收口）
> 日期：2026-12-06 · 上游报告：`docs/audits/2026-12-06-arm8-MA3.1a-data-office-platform-uiux.md`
> 修复面：playground 复刻页 CSS（`airtable-replica.css`、`complex-pages/shared/replication.css`），零 renderer/包内改动。

## 修复统计

| 级别     | 本批修复 | 条目                                                                                                                                  |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | 2        | MA31a-001（airtable-grid 窄视口 summary bar 覆盖表格数据区）、MA31a-023（doc-ocr-workbench dark 置信徽标/低置信字段白字浅底 cr 1.17） |
| 回归测试 | 5 用例   | `apps/playground/src/complex-pages/__tests__/arm8-r3-uiux-p1-fixes.test.tsx`（先红后绿：修复前 3 红，修复后 5 绿）                    |

## MA31a-001 — airtable-grid 窄视口 summary bar 覆盖数据区

- **根因**：`[data-testid='airtable-summary']` 以 `position: sticky; bottom: 0; z-index: 10` 钉在宿主滚动框底缘；800px 窄视口下宿主无滚动余量（`sh==ch==900`）且 grid section 横向溢出，sticky 面板直接叠压行区（`elementsFromPoint` 首行中心命中 `airtable-summary`，白底面板遮蔽全部数据行）。
- **修复**（`airtable-replica.css` 新增 `@media (max-width: 899px)` 降级块，沿 arm7 R3 `linear-replica.css` 先例）：
  - `.at-root [data-testid='airtable-summary']`：`position: static; z-index: auto; box-shadow: none` — summary 回文档流；
  - `.at-root [data-testid='airtable-grid-section']`：`min-width: 0; max-width: 100%` — 消除横向撑破；
  - `.at-root [data-testid='airtable-grid-scroll']`：`overflow-x: auto` — 横滚兜底保留。
- **桌面（≥900px）sticky 钉底行为不变**（回归测试断言 desktop 块 `position: sticky` 仍在）。

## MA31a-023 — doc-ocr-workbench dark 置信面不可读

- **根因**：`.repl-low-confidence` 只有固定浅红背景 `rgb(254,226,226)`、无前景声明（dark 下整块字段继承亮色文字 → 低置信值/校正按钮 cr 1.17）；`.repl-conf-high/mid/low` 三档徽标为跨主题字面色（`#15803d/#b45309/#b91c1c`），无 dark 档。
- **修复**（`replication.css`，令牌对模式沿 `--repl-mall-price` 浅/深双套先例，dark 档接语义令牌）：
  - `:root` 保留 light 档（背景不变 + 显式前景 `#b91c1c`，三档字面色不变）；
  - `:root[data-mode='dark']`：`--repl-low-confidence-bg: rgba(127,29,29,0.35)`，前景 `color-mix(in oklab, hsl(var(--destructive)) 62%, white)`；`--repl-conf-high/mid/low-fg` 分别接 `hsl(var(--success)/--warning/--destructive)`（低置信 fg 与 low 档同用 destructive 提亮 mix，保 cr≥4.5）；
  - `.repl-low-confidence` 补 `color: var(--repl-low-confidence-fg)` 前景声明；`.repl-conf-*` 改读令牌变量。
  - 无新增硬编码第二套色：dark 值全部派生自 playground 既有语义 HSL 令牌（dark 档由全局 `--success/--warning/--destructive` 覆盖值供出）。

## 先红后绿（jsdom 回归门）

`arm8-r3-uiux-p1-fixes.test.tsx`（arm7 R3 结构断言先例）：

- airtable：断言 `@media (max-width: 899px)` 块内 summary `position: static`/`z-index: auto`、grid-section `min-width: 0`、grid-scroll `overflow-x: auto`，且 desktop sticky 规则保留；
- doc-ocr：断言 `--repl-low-confidence-bg/fg` 令牌对 + `:root[data-mode='dark']` 档 + `.repl-low-confidence` 同时声明背景与前景 + 三档徽标消费 `--repl-conf-*-fg` 且 dark 档走 `--success/--warning/--destructive`；schema 绑定的 4 个类名仍在 `doc-ocr-workbench.json`。
- 修复前 3 failed / 修复后 5 passed。

## 真机复测（dev server 127.0.0.1:5193，探针产物 `_tmp/arm8-r3/`）

- **airtable-grid 800×900 dark**（`airtable-grid-dark-800-after.png` + 会话探针）：`airtable-summary` computed `position: static`、`z-index: auto`、rect `[944,1275]`（回文档流）；首行 6 个文本单元格 `elementsFromPoint` 顶层全部命中行内 BUTTON/SPAN（不再命中 summary 遮蔽层），行文本可读（对照修复前 `rowCount:10 cellCount:200` 但行区空白）。
- **doc-ocr-workbench 1440×900 dark 冷加载**（`doc-ocr-dark-1440-probe.json`）：低置信字段值 cr **8.37**（修复前 1.17）、低置信徽标 6.09、高置信徽标 6.41、中置信徽标 6.23、`校正` 按钮 8.25 — 全部 ≥4.5；三档语义色正确（绿/琥珀/红）。复测采用「新追加探针元素采样」：本环境 in-app browser 对已有节点的 computed style 存在滞后解析伪读（同节点插入克隆后立即正确），已在探针实现中规避并以像素截图佐证。
- **light 不回退**（`doc-ocr-light-1440-probe.json`）：低置信值 cr 5.3，徽标 4.0–4.5（light 档字面值与修复前完全一致，徽标 4.0 系本次探针 alpha 背景合成算法与审计口径的差异，非回归）。
- 复测后 dev server 已停止，探针浏览器标签页已关闭。

## 同族清扫

- `position: sticky; bottom` 同族：`replication.css .repl-sticky-footer`（375×667/780 固定手机框内自滚动器，移动形态吸底栏，有界不受窄视口影响）、`sundial-replica.css .sd-detail-actions`（自身 `max-height + overflow-y:auto` 滚动器内钉底，sundial 审计 pass）— 排除，理由如上。
- 固定浅底色跨主题复用同族：`replication.css` 其余固定色均为商城品牌令牌（`--repl-mall-*`，S1/M3 移动画布刻意品牌恒定 + 已有 `:root[data-mode='dark']` 档）— 排除；MA31a-023 是唯一「功能语义面用固定浅底无前景声明」的实例（grep `rgb(2xx, 2xx, 2xx)` 功能底命中仅此一处，其余在 styles.css landing/debug chrome，非复刻页）。

## 验证与遗留

- `pnpm --filter @nop-chaos/flux-playground test`：671/672 绿；唯一失败 `crm-360-calendar-reentry.test.tsx`（arm8 R4 日历重入）属并行会话 calendar WIP（工作区中 `packages/flux-renderers-scheduling/calendar*` 等由并行会话修改），与本批次两文件 CSS 无关联。
- `pnpm typecheck`：本批次零 TS 错误；playground 报错仅来自并行会话 scratch 文件 `scratch-calendar-bisect4.test.tsx`（同上，非本批引入）。
- 遗留（未在本批范围）：MA31a-002（airtable dark 白底 P2）、MA31a-003（record modal 越界 P2）等同报告 P2/P3 条目；`pnpm check` 未跑（并行会话 WIP 占用大量工作区面，避免误报混入）。
