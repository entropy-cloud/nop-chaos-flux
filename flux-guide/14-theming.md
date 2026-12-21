# 主题与样式

> Flux 主题是 **纯 CSS 契约**：**没有** `ThemeProvider`、`useTheme`、`setTheme` 等 runtime API（显式 Non-Goal，见 `docs/architecture/theme-compatibility.md`）。宿主通过 CSS 变量、`data-*` 属性、Tailwind preset 切换主题，flux 渲染器自身只读 CSS 变量与固定 marker/slot 类。

---

## 三层 CSS

| 层                  | 来源                                 | 作用                                                                                                                                                       |
| ------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **基础 tokens**     | `@nop-chaos/theme-tokens/styles.css` | shadcn 风格 CSS 变量（`--primary`、`--background` 等，HSL 三元组）+ 4 个主题变体 + 组件级 token 面 + Tailwind v4 `@theme` 颜色映射                         |
| **Tailwind preset** | `@nop-chaos/tailwind-preset`         | 圆角/阴影/字体/surface 背景 utility、`darkMode: ['selector', '[data-mode="dark"]']`、`tailwindcss-animate` 插件；颜色键由 theme-tokens 独占（39 个语义键） |
| **包内局部变量**    | 各包 `*.css`                         | `--nop-*`（app/playground/notice-bar 等）、`--fd-*`（flow-designer）、`--flux-editor-*`（form-advanced）等 namespace                                       |

---

## CSS 变量

### 通用 `:root`（`packages/theme-tokens/src/styles.css` 裸 `:root` 块）

- **颜色（HSL 三元组）**：`--background` / `--foreground` / `--card` / `--card-foreground` / `--popover` / `--popover-foreground` / `--muted` / `--muted-foreground` / `--accent` / `--accent-foreground` / `--border` / `--input` / `--ring` / `--primary` / `--primary-foreground`
- **侧栏**：`--sidebar` / `--sidebar-foreground` / `--sidebar-primary` / `--sidebar-primary-foreground` / `--sidebar-accent` / `--sidebar-accent-foreground` / `--sidebar-border` / `--sidebar-ring`
- **危险/语义状态**：`--destructive` / `--destructive-foreground`；另有裸宿主 fallback 集 `--success(-foreground/-bg)` / `--warning(-foreground/-bg)` / `--info(-foreground)` / `--danger(-foreground)` 与次级表面族 `--secondary(-surface/-surface-hover/-foreground)`（值镜像 classic-light；主题块重声明并按特异性胜出）
- **表面（rgba）**：`--surface-primary` / `--surface-secondary` / `--surface-ghost` / `--surface-highlight` / `--surface-hover` / `--surface-overlay`（裸 `:root` 与 dark 主题块声明；light 主题块继承裸值）
- **尺寸**：`--radius-sm/md/lg/xl`（`--radius` 是 `--radius-md` 别名）、`--shadow-xs/sm/md/lg/xl`、`--shadow-primary-sm/md`
- **控件/字段密度**：`--control-height-*` / `--control-font-size-*` / `--control-gap-*` / `--control-padding-x` / `--field-label-*` / `--field-message-*` / `--fieldset-legend-*` / `--selection-control-*` / `--radio-indicator-size` / `--switch-{width,height,thumb-size}-*`
- **间距**：`--space-page-body` / `--space-section-gap` / `--space-block-gap` / `--space-form-item-gap` / `--space-fieldset-body-gap` / `--space-form-actions-gap` / `--space-form-body-to-actions` / `--space-field-internal` / `--space-field-label-gap` / `--space-field-label-h-gap` / `--space-tabs-content-gap`
- **图表**：`--chart-1` ... `--chart-5`

### 组件级 token 面

组件视觉基线（Table / Dialog 等弹层 / CRUD 工具栏）的**所有关键数值**经下列变量控制，组件与样式文件内不写死魔法数字。全部定义在 `packages/theme-tokens/src/styles.css` 的 `:root` 默认块，宿主覆盖同名变量即可整体换调：

- **表格**（消费链：`packages/ui/src/styles/table.css` ← `ui Table/TableHead/TableCell` + `flux-renderers-data` table-renderer）：

| 变量                                                      | 默认                     | 语义                     |
| --------------------------------------------------------- | ------------------------ | ------------------------ |
| `--table-body-font-size`                                  | 12px                     | 表体字号                 |
| `--table-header-font-size` / `--table-header-font-weight` | 14px / 400               | 表头字号/字重            |
| `--table-cell-padding-y` / `--table-cell-padding-x`       | 11px / 10px              | 单元内边距               |
| `--table-edge-padding-x`                                  | 16px                     | 首/末列水平边距          |
| `--table-row-height` / `-compact` / `-relaxed`            | 40px / 32px / 48px       | 行高三档                 |
| `--table-header-bg`                                       | `hsl(var(--background))` | thead 背景               |
| `--table-header-separator-color`                          | `hsl(var(--border))`     | thead 列分隔线           |
| `--table-hover-bg` / `--table-hover-bg-gradient`          | primary 6% / 9% 渐变     | 行 hover（含固定列透传） |
| `--table-selected-bg` / `--table-selected-bg-strong`      | primary 10% / 12%        | 行选中                   |
| `--table-striped-bg`                                      | `hsl(var(--muted))`      | stripe 行背景            |
| `--table-fixed-edge-width`                                | 30px                     | 固定边缘阴影宽           |
| `--table-fixed-edge-shadow` / `-right`                    | inset 阴影               | 左/右固定边缘阴影        |
| `--table-row-action-height`                               | 32px                     | 操作列按钮高             |
| `--table-row-action-gap`                                  | 10px                     | 操作列按钮 gap           |
| `--crud-toolbar-gap`                                      | 8px                      | CRUD 工具栏 gap          |

- **弹层共享阶梯与解剖**（消费链：Dialog / Sheet / Drawer / AlertDialog 的 size props，词汇单见 `docs/architecture/styling-system.md`「Overlay 尺寸与解剖学」）：

| 变量                                        | 默认                                           | 职责                               |
| ------------------------------------------- | ---------------------------------------------- | ---------------------------------- |
| `--overlay-size-xs/sm/base/md/lg/xl`        | 360/480/560/720/960px / min(1280px, 100%-4rem) | 弹层共享阶梯 6 档（单调 8pt 对齐） |
| `--dialog-top-offset`                       | 60px                                           | 顶部吸附定位                       |
| `--dialog-stack-step`                       | 30px                                           | 多层叠加步进                       |
| `--dialog-overlay-bg`                       | `rgb(0 0 0 / 0.7)`                             | 遮罩色                             |
| `--overlay-anatomy-title-font-size`         | 14px                                           | 标题字号（四弹层共享节律）         |
| `--overlay-anatomy-body-padding-x`          | 24px                                           | body 水平内边距                    |
| `--overlay-anatomy-footer-gap`              | 8px                                            | footer 间距                        |
| `--overlay-anatomy-footer-button-min-width` | 72px                                           | footer 按钮最小宽                  |
| `--overlay-anatomy-content-border-radius`   | 6px                                            | content 圆角                       |

宿主覆盖示例（如在 `.host-shell` 上）：

```css
.host-shell {
  --table-body-font-size: 13px; /* 更大表体 */
  --dialog-overlay-bg: rgb(0 0 0 / 0.5); /* 更浅遮罩 */
}
```

### 4 个主题变体（`packages/theme-tokens/src/styles.css` 的 `:root[data-theme=…][data-mode=…]` 块，变体块后含 M1-WI4 语义色映射）

每个变体都重新定义基础 token 的扩展超集（额外含 `--primary-dark/light/bg`、`--secondary(+surface/-hover/-foreground)`、`--info`、`--success`、`--danger`、`--warning`、`--gray-50..900`、`--glass-blur`、`--app-topbar-bg`、`--app-sidebar-bg`、`--app-tabs-bg`、`--card-surface`、`--border-surface` 等；classic-light 块还设置整页渐变 `background`）：

| 主题    | 模式  | 选择器                                           |
| ------- | ----- | ------------------------------------------------ |
| classic | light | `:root[data-theme='classic'][data-mode='light']` |
| classic | dark  | `:root[data-theme='classic'][data-mode='dark']`  |
| glass   | light | `:root[data-theme='glass'][data-mode='light']`   |
| glass   | dark  | `:root[data-theme='glass'][data-mode='dark']`    |

### 其他 namespace

- `--nop-*`（app 层）：playground 应用壳（`apps/playground/src/styles.css`，作用域类 `.nop-theme-root`），覆盖 `--nop-app-bg` / `--nop-app-text` / `--nop-accent` / `--nop-surface` / `--nop-border` / `--nop-nav-*` / `--nop-hero-*` / `--nop-dialog-backdrop` 等，带 `[data-mode='dark'] .nop-theme-root` 暗色覆盖
- `--nop-code-editor-*`：code-editor 包私有（`packages/flux-code-editor/src/code-editor-styles.css`），自带 `[data-theme='dark']` 覆盖
- `--nop-notice-bar-*`：notice-bar 包私有（`packages/flux-renderers-mobile/src/styles.css`），dark 覆盖由单一触发器 `:root[data-mode='dark']` 门控
- `--flux-editor-*`：word/markdown 编辑器族私有（`packages/flux-renderers-form-advanced/src/styles.css`），值为 `hsl(var(--token, fallback))` 桥接主题 token
- `--fd-*`：flow-designer（`packages/flow-designer-renderers/src/designer-theme.css`），仅在用法点带 fallback（`var(--fd-page-bg, <literal>)`）
- `--nop-hairline-color`：移动端 hairline 边（`packages/ui/src/styles/mobile.css`）

---

## 主题切换：纯 CSS 属性

flux 不提供切换 API。宿主在 `:root`（或任何祖先节点）设置以下属性即可：

```html
<!-- 方式 1：data-theme + data-mode（theme-tokens 变体块 + Tailwind dark: 变体的唯一触发器） -->
<html data-theme="glass" data-mode="dark"></html>
```

Tailwind preset 的 dark 触发器统一为 `darkMode: ['selector', '[data-mode="dark"]']`（`packages/tailwind-preset/src/index.ts`）。仓库内**没有** `.dark` 类选择器或挂类代码路径（post-terminal audit A4 已清残留），preset 与 UI carrier 的双定义由 `packages/ui/src/__tests__/dark-trigger-sync-contract.test.ts` 冻结。

---

## `data-slot` 协议

每个 shadcn 原子组件与 flux 渲染器在 DOM 上发**稳定**的 `data-slot="<component>-<role>"` 属性（全仓静态 slot 名 1400+、使用 5500+ 处）。宿主 CSS 可基于这些选择器做精细定制，**接口稳定性有保证**（约定文档：`docs/architecture/renderer-markers-and-selectors.md`）。

```css
[data-slot='dialog-overlay'] {
  background: rgba(0, 0, 0, 0.5);
}
[data-slot='page-body'] {
  padding: 24px;
}
[data-slot='field-label'] {
  font-weight: 600;
}
```

### data-slot 基线样式

| 文件                                                                                         | 覆盖                                           |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `packages/flux-react/src/default-spacing.css`                                                | page / form / fieldset / tabs 的 slot 间距基线 |
| `packages/flux-renderers-form/src/styles.css`（`@nop-chaos/flux-renderers-form/styles.css`） | 表单控件 slot 基线                             |
| `packages/ui/src/styles/base.css`                                                            | ui 原子组件 slot 基线                          |

---

## `nop-*` marker 类

每个渲染器在根 DOM 上发 `nop-<name>` marker，用于全局选择与样式覆盖：`nop-page` / `nop-form` / `nop-card` / `nop-text` / `nop-crud` / `nop-pagination` / `nop-tabs` / `nop-container` / `nop-designer-*` / `nop-list` / `nop-chart` / `nop-icon` / `nop-button` / `nop-field` / `nop-dialog` / `nop-drawer` / `nop-scope-debug` 等。

---

## schema 上的样式字段

| 字段             | 作用位置                                            | 备注                                                                                                                                                         |
| ---------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `className`      | 渲染器根 DOM（与 `nop-<name>` marker 并列）         | 标准 Tailwind 类                                                                                                                                             |
| `frameClassName` | 外层 `FieldFrame` 包装 `<Tag>`（仅 field 形渲染器） | schema `frameWrap: 'none'`（或 `false`）时跳过（`FrameWrapMode = boolean \| 'label' \| 'group' \| 'none'`，定义于 `packages/flux-core/src/types/schema.ts`） |
| `classAliases`   | 编译期展开（非运行时）                              | `Record<string, string>`，递归展开；定义见 `packages/flux-core/src/class-aliases.ts`                                                                         |

### `cn()` 合并工具

`packages/ui/src/lib/utils.ts` 导出 `cn() = twMerge(clsx(inputs))`，从 `@nop-chaos/ui` 导入。Tailwind 类冲突时 `twMerge` 在**同一条 className 字符串内部**去重（后者胜）。注意这只是字符串内的去重；**跨来源**（schema `className` vs 页面 skin vs 组件默认）的胜负由 cascade 层序决定，与合并顺序无关——见「级联层与谁赢」一节。

---

## 移动端 helper（`packages/ui/src/styles/mobile.css`）

| 类/变量                                                   | 用途                                       |
| --------------------------------------------------------- | ------------------------------------------ |
| `.nop-hairline` / `.nop-hairline-{top,right,bottom,left}` | 0.5px hairline 边框（高 DPI 屏）           |
| `.nop-haptic`                                             | 触觉反馈标记                               |
| `.nop-safe-{top,bottom,left,right}`                       | 安全区 inset                               |
| `--nop-hairline-color`                                    | hairline 颜色（默认 `hsl(var(--border))`） |

### reduced-motion

`packages/ui/src/styles/base.css` 在 `@media (prefers-reduced-motion: reduce)` 下零化所有动画/过渡。

---

## 宿主集成步骤

```css
/* 1. 应用入口（main.tsx）：级联层序声明必须最先加载 */
import '@nop-chaos/theme-tokens/layers.css';
// ui 组件链（base/components/table/mobile 一次带齐；勿再在 Tailwind input 里重复 import base.css）
import '@nop-chaos/ui/styles.css';

/* 2. Tailwind input CSS（参考 apps/playground/src/styles.css） */
@import 'tailwindcss';
@config '../../../tailwind.config.ts'; /* 根配置消费 nopTailwindPreset + content 扫描 */
@source '../../../packages'; /* monorepo 必需：扫描 packages 内类名，缺失会导致 canvas 类不生成（docs/bugs/14） */
@import '@nop-chaos/theme-tokens/styles.css';
@import '@nop-chaos/flux-react/default-spacing.css';
/* 渲染器包基线 CSS 按需引入：@nop-chaos/flux-renderers-*/styles.css */
```

更简单的门面：宿主只需样式交付时可改用单入口 `import '@nop-chaos/flux/style.css'`（见 `flux-guide/11-host-integration.md`）；需要自管 Tailwind 编译时才走上面的完整管线。

```ts
// 3. 根 tailwind.config.ts 消费 preset（packages/tailwind-preset）
import { nopTailwindPreset } from './packages/tailwind-preset/src';
export default {
  presets: [nopTailwindPreset],
  content: [
    './apps/playground/index.html',
    './apps/playground/src/**/*.{ts,tsx,json}',
    './packages/ui/src/**/*.{ts,tsx}',
    './packages/flux-react/src/**/*.{ts,tsx}',
    './packages/flux-renderers-basic/src/**/*.{ts,tsx}',
    './packages/flux-renderers-form/src/**/*.{ts,tsx}',
    './packages/flux-renderers-data/src/**/*.{ts,tsx}',
    // 未覆盖到的包需要宿主把路径加进 content（Tailwind v4 monorepo 扫描坑见
    // docs/bugs/14-tailwind-v4-monorepo-content-scan-canvas-invisible-fix.md）
  ],
};
```

```css
/* 4. 自定义 token 覆盖（无 JS bridge）：在任意祖先节点覆盖变量 */
.host-shell {
  --table-body-font-size: 13px;
  --primary: 217 89% 53%;
}

/* 5. 暗色切换：纯 CSS 属性（Tailwind dark: 变体与 theme-tokens 变体共用同一触发器） */
html[data-mode='dark'] {
  /* 生效 */
}
```

## 级联层与谁赢（cascade layers）

```css
/* 字面示例：页面 skin 永远写在 @layer skin 块内（skin < utilities，utilities 勝） */
@layer skin {
  .my-page-card {
    background: var(--nop-app-bg);
  }
}
```

层序**单源**在 `packages/theme-tokens/src/layers.css`：`properties < theme < base < components < skin < utilities`。胜负由层序决定，**与选择器特异性、文件加载顺序无关**（同层内才比特异性和源序）：

| 来源                                                      | 所在层       | 输给谁                                                                                                             |
| --------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------ |
| 渲染器/UI inline style（literal）                         | 无层（最高） | 只有 `!important` 能赢——所以稳定 chrome 一律写成变量（见 `docs/architecture/theme-compatibility.md` §2a 宿主契约） |
| schema `className` / `classAliases`（Tailwind utilities） | `utilities`  | 只输给 inline literal                                                                                              |
| 页面/宿主皮肤                                             | `skin`       | 输给 schema utilities                                                                                              |
| 共享 UI 组件默认皮肤                                      | `components` | 输给 skin 与 utilities                                                                                             |
| 包级渲染器缺省（间距/字段排版）                           | `base`       | 输给以上全部                                                                                                       |
| 未分层 vendor CSS（CodeMirror/xyflow 等）                 | 无层         | 赢所有分层规则——只能以未分层声明对位覆盖（登记簿管理）                                                             |

判断口诀：**schema 工具类 > 页面皮肤 > 组件默认 > 包缺省；inline literal 除 `!important` 外不可战胜；未分层 vendor 例外登记。** 出现「样式设置不上」时按 `docs/references/style-troubleshooting.md` 的决策树排查。

## Portal 局部主题继承（M1-WI6）

`ThemeScope` 在作用域根旁挂一个零尺寸 portal 宿主（`[data-slot="theme-scope-portal-host"]`），12 个 Base UI portal 全部消费它——因此**声明在页面/作用域根上的 token 会自然进入 Dialog/Drawer/Popover 弹层**，无需为弹层复制第二份声明。`PageRenderer` 自动以 `ThemeScope as="section" portalScopeRoot` 宿主页面，复刻页皮肤开箱即得弹层继承。已知边界：**sonner Toaster 不参与**（`ToasterProps` 无 container，portal 到 body，主题只跟 `documentElement[data-mode]`；见 `docs/architecture/theme-compatibility.md` Overlay 边界小节）。

## 密度调节（CSS 变量作用域）

`--control-*` / `--field-*` / `--selection-*` / `--switch-*` 家族只在裸 `:root` 声明缺省（冻结于 `packages/theme-tokens/src/control-size-contract.test.ts`）。调密度 = **在非全局作用域覆盖同名变量**（`.nop-theme-root`、页面根类、嵌入式 widget 根均可；全局 `:root` 覆盖被契约测试拒绝）：

```css
.compact-scope {
  --control-height-md: 1.75rem;
  --control-font-size-base: 0.875rem;
}
```

没有 `data-density` 宿主 API、没有密度 React prop——CSS 变量作用域即密度 API（表格渲染器内部另有 `data-density` 行高档位属性，属组件内机制）。

### 标准做法清单

| 想做的事           | 标准做法                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| 切换主题           | 在 `:root` 设 `data-theme='classic'\|'glass'` + `data-mode='light'\|'dark'`                         |
| 整页换色           | 在祖先节点覆盖 `--primary` / `--background` 等 CSS 变量                                             |
| 单组件微调         | schema 上写 `className`（渲染器根）或 `frameClassName`（外层 field 包装）                           |
| 跨组件复用类组合   | schema 上声明 `classAliases: { myBtn: 'px-4 py-2 rounded-md bg-primary' }`，再 `className: 'myBtn'` |
| 全局重写某组件样式 | 在宿主 CSS 里用 `[data-slot='xxx']` 或 `.nop-<name>` 选择器                                         |
| 嵌入式局部主题     | 在包裹节点覆盖局部 CSS 变量（参考 playground `.nop-theme-root` 的作用域类模式）                     |

### 显式 Non-Goal

- ❌ 不提供 `ThemeProvider` / `useTheme` / `setTheme`
- ❌ 不在 `RendererEnv` 里存主题状态
- ❌ 不在 `ActionScope` / `ScopeRef` / page runtime / form runtime 里存主题状态
- ❌ 不需要任何 JavaScript bridge（CSS 变量本身即契约）
