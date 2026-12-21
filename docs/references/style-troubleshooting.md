# 样式排查决策树（Style Troubleshooting）

> "我设置了 className / 写了 CSS，但样式没生效"——按本树自上而下排查，第一命中的即根因。
> 建立缘起：post-terminal audit D5（此前只有 container bare/wrapper 一例有文档）。层契约细节见 `docs/architecture/styling-system.md` §Cascade Layer Contract；宿主 inline 契约见 `docs/architecture/theme-compatibility.md` §2a。

## 0. 先分清"样式没生效"的三种表现

| 表现 | 多半是 |
| --- | --- |
| 规则根本没被应用（devtools 里没有这条规则） | 选择器/挂点写错，或类名没被 Tailwind 编译（§1） |
| 规则存在但被划掉（devtools 显示 crossed-out） | 输给了更高优先级来源（§2–§5） |
| 规则应用了但值不对/不完整 | 值本身非法（如通道令牌没包 `hsl()`，§6） |

## 1. 选择器/编译层

- **className 挂在哪个节点？** schema `className` 挂渲染器根；field 形渲染器想改外层包装用 `frameClassName`；想改内层 slot 用 `bodyClassName` / `headerClassName` 等 per-slot props（映射表：`docs/architecture/container-spacing-design.md`）。
- **container 特例（最高频坑）**：wrapper 形态（有 header/footer 或用了 semantic flex props）时，`className` 的布局类挂在外层不达内容——用 `direction/gap` 语义 prop 或 `bodyClassName`；bare 形态（`data-container-bare`）时外层 `className` 直达内容。详见 `styling-system.md` §Container 的 className 路由。
- **Tailwind 类没被编译？** 类名必须出现在 `@source`/content 扫描路径内的源文件或 schema JSON 里；monorepo 扫描坑见 `docs/bugs/14-tailwind-v4-monorepo-content-scan-canvas-invisible-fix.md`。
- **twMerge 干扰？** `cn()` 只在同一条 className 字符串内部去重（后者胜）；跨来源的胜负与它无关（§2）。

## 2. 层序：谁赢（最常见）

层序单源 `packages/theme-tokens/src/layers.css`：`base < components < skin < utilities`。层序**压倒**选择器特异性——你 `@layer skin` 里写得再具体也输给元素上一个工具类：

```
schema 工具类（utilities）
  > 页面/宿主皮肤（skin）
    > 共享 UI 组件默认（components）
      > 包级缺省（base）
```

- 你的皮肤规则输给了 schema 上的工具类 → 移除该工具类（改 schema）或把规则提为登记在案的未分层规则（仅存量，新增被硬门禁拒绝）。
- 你在宿主 CSS 里没写 `@layer`（未分层）→ 未分层规则赢所有分层规则——这既可能是你的"侥幸生效"，也可能是无意覆盖了组件默认；皮肤请写进 `@layer skin`。
- **组件默认皮肤挂点**：找 `nop-<type>` / `nop-ui-*` marker 与 `data-slot`/`data-variant`/`data-size` 状态属性（`docs/architecture/renderer-markers-and-selectors.md`）；`data-slot` 可被调用方覆盖，皮肤钩子优先用 marker。

## 3. 特异性与源序（同层内才看）

同一层内：后加载赢同特异性；需要稳定赢同层规则时用双类/属性叠加特异性（先例：skin 内 `.repl-xx.repl-xx` 倍类补偿），不要用 `!important`（登记簿硬门禁，只减不增）。

## 4. inline style（不可战胜层）

渲染器/组件写的 inline literal 赢过一切样式表（`!important` 除外，且本仓库禁止新 important）。若目标属性是 inline：

- 先查该组件是否暴露了覆盖变量（宿主契约表：`theme-compatibility.md` §2a，如 nop-floating-panel 的 `--nop-floating-panel-bottom/-radius/-bg`）→ 有则覆盖变量。
- schema 语义 prop 产生的 inline（如数值 `gap`）→ 改 schema 值，CSS 无法覆盖。
- 都没有 → 属包缺陷（稳定 chrome 不该 literal inline），走 tokenize 化修复先例（audit C1），不要用 `!important` 对轰。

## 5. 未分层 vendor CSS 与 Sonner 例外

- CodeMirror/xyflow/katex 等三方库 CSS 以未分层形态加载，赢过所有分层规则——对位覆盖规则也须未分层且（如 vendor 同位同特异性时）`!important`；这类残留全部登记在 `scripts/baselines/style-system-residual-baseline.json`，不要私加。
- sonner Toaster portal 到 body：页面作用域 token 不生效，主题只跟 `documentElement[data-mode]`（见 `theme-compatibility.md` Overlay 边界）。

## 6. 值非法（规则被静默丢弃）

- HSL 通道令牌（`214 32% 91%` 形态）必须消费为 `hsl(var(--token))`；写成 `border: 1px solid var(--border)` 会让整条声明在 computed-value 阶段失效（真实案例：audit A1，边框表格的边框整体消失）。完整色值令牌（`--surface-*`）则直接 `var(--token)`，不要再包 `hsl()`。
- 自定义属性继承链断裂：检查变量声明作用域是否真的是目标元素的祖先（portal 场景查 §5 的 ThemeScope/sonner 边界）。
- 真实浏览器 `getComputedStyle` 是唯一有效判据（happy-dom 的自定义属性解析不完整，不作判据）。

## 7. 还没解决？

按序检查：`packages/theme-tokens/src/styles.css` 里变量是否真的有值 → 目标元素 computed style 里 `--token` 的解析值 → 层归组（devtools 会显示每条规则的 layer）。仍无法解释时，按 `docs/audits/00-audit-execution-guide.md` 开一张独立审计卡再动手。
