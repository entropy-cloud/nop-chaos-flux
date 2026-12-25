# 主题与皮肤实战教程（Theming And Skins Tutorial）

> 本文是"给这个仓库做一个新主题 / 换一套皮肤"的**唯一权威操作手册**（post-terminal audit D1 建立；关闭 `docs/architecture/theme-compatibility.md` 原 :477 宿主接入示例 follow-up）。
> 规范契约以 owner 文档为准：`docs/architecture/theme-compatibility.md`（token/portal/dark 模式契约）、`docs/architecture/styling-system.md`（级联层与皮肤所有权）；本文只负责把它们串成可执行步骤。
> 面向读者：宿主集成者、复刻页作者、AI schema 作者。

---

## 0. 一图流总览

```
主题能力            机制                                你要写的全部东西
─────────────────────────────────────────────────────────────────
换主题变体          data-theme + data-mode 属性          0 行代码（HTML 属性）
整站换色            覆盖语义色变量（作用域节点）          一个 CSS 块
局部嵌入换肤        作用域类上覆盖变量（portal 自动继承）  一个 CSS 块
调密度/排版         覆盖 --control-*/--field-*（非全局）   一个 CSS 块
做一个复刻页皮肤    页面根类 + @layer skin 块             1 个 CSS 文件 + schema className
微调单个组件        schema className / data-slot 选择器   schema 或 CSS 一行
```

核心心智模型：**flux 主题是纯 CSS 契约**——没有 ThemeProvider、没有主题状态；你写的每一份"主题"都是某个作用域节点上的一组 CSS 变量声明，加上（可选的）一个 `@layer skin` 覆盖块。

---

## 1. 接入管线（import 顺序是硬契约）

Tailwind v4 宿主的完整管线（参考 `apps/playground/src/styles.css`）：

```ts
// main.tsx —— 层序声明必须最先加载
import '@nop-chaos/theme-tokens/layers.css';
// ui 组件链一次带齐（base/components/table/mobile）
import '@nop-chaos/ui/styles.css';
```

```css
/* tailwind input css */
@import 'tailwindcss';
@config '../../../tailwind.config.ts'; /* 消费 nopTailwindPreset + content 扫描 */
@import '@nop-chaos/theme-tokens/styles.css'; /* 令牌单源（裸 :root 缺省 + 4 主题块 + 39-key @theme 映射） */
@import '@nop-chaos/flux-react/default-spacing.css'; /* @layer base 布局/字段缺省 */
/* 按需引入渲染器包基线：@nop-chaos/flux-renderers-<pkg>/styles.css */
@source "../../../packages"; /* Tailwind v4 monorepo 扫描（坑见 docs/bugs/14） */
```

只要样式交付、不需要自管 Tailwind 编译时，可用单入口门面 `import '@nop-chaos/flux/style.css'`（见 `flux-guide/11-host-integration.md`）。

**规则**：`layers.css` 必须是第一个 CSS 导入（层序单源）；`theme-tokens/styles.css` 必须在 Tailwind input 内（宿主管线要求，见 `theme-compatibility.md` §M1-WI4）；不要在 Tailwind input 里重复 `import '@nop-chaos/ui/base.css'`（main.tsx 的 ui 模块链已携带，重复会产生双份输出——audit A7）。

---

## 2. 换主题变体与暗色（零代码）

```html
<html data-theme="classic|glass" data-mode="light|dark"></html>
```

- 两个属性都是唯一触发器：theme-tokens 的 4 个变体块和 Tailwind `dark:` 变体（`darkMode: ['selector', '[data-mode="dark"]']`）由同一属性驱动。
- 仓库没有 `.dark` 类、没有 `prefers-color-scheme` 未门控块；不要引入新的暗色触发器。
- 想加第三套品牌主题（如 `data-theme='acme'`）：复制 classic 两块、改值为品牌色、保持选择器形状 `:root[data-theme='acme'][data-mode='light|dark']`；共享语义名（`--background` 等 39 键）仍由 theme-tokens 独占映射，主题块内重声明合法（特异性胜出）。

---

## 3. 整站/局部换色（变量作用域）

语义色与表面变量在任意祖先节点覆盖即生效（portal 自动继承，见 §5）：

```css
/* 整站：挂在 html 或 .nop-theme-root */
.acme-shell {
  --primary: 262 83% 58%; /* HSL 三元组，不带 hsl() 包装 */
  --primary-foreground: 0 0% 100%;
  --radius: 0.5rem;
  --surface-overlay: rgb(20 12 40 / 0.55); /* 完整色值则直接写完整颜色 */
}

/* 局部嵌入：挂在嵌入容器，不影响外部 */
.embedded-widget {
  --card: 220 14% 96%;
  --table-row-height: 36px;
}
```

**颜色格式规则**（M1-WI4）：HSL 通道令牌消费时必须 `hsl(var(--token))`；完整色值令牌（`--surface-*`）消费 `var(--token)`，不要再包 `hsl()`。

**命名边界**：宿主/页面自建变量用 `--host-*` / 页面前缀命名空间；禁止重定义 theme-tokens 独占的共享名（`--background`/`--primary`/`--radius`/`--sidebar*`…在全局 `:root` 会被契约测试拒绝；页面作用域内的历史复刻页覆盖属登记在案的 legacy debt）。

---

## 4. 调密度与字段排版

`--control-*`（高度/内边距/字号/圆角/环宽）、`--field-*`（标签/消息/备注排版）、`--selection-*`、`--switch-*` 只在裸 `:root` 有缺省；在**非全局作用域**覆盖即得紧凑/宽松主题：

```css
.compact-scope {
  --control-height-md: 1.75rem;
  --control-font-size-base: 0.875rem;
  --field-label-font-size: 12px;
  --table-row-height: 32px;
}
```

完整注册表与组件兼容矩阵：`docs/architecture/styling-system.md` §Control Size, Density And Field Typography（M1-WI5）。没有 `data-density` 宿主 API——CSS 变量作用域就是密度 API。

---

## 5. Portal 局部主题继承（弹层不用复制 token）

`ThemeScope` 机制（M1-WI6）：作用域根旁边挂一个零尺寸 portal 宿主节点，12 个 Base UI portal（Dialog/Drawer/Popover/Select/…）全部 portal 进去——**页面根上声明的 token 自动进入弹层**，无需 `.xx-dialog` 二次声明。

- 用 `PageRenderer` 渲染的页面自动宿主（`ThemeScope as="section" portalScopeRoot`）；
- 自建宿主用 `ThemeScope` 组件包住你的作用域节点；
- 已知边界：**sonner Toaster 不参与**（portal 到 body，主题只跟 `documentElement[data-mode]`）；需要主题化 toast 时用 documentElement 门控规则 + 自备色值（deepseek 先例 `deepseek-replica.css:1224-1229`，已登记 branch (b)）。

---

## 6. 做一个页面皮肤（复刻页标准工作流）

以"给页面 P 做一套品牌皮肤"为例（复刻页约束：只用 JSON schema + CSS，不为单页新增 React 控件）：

1. **schema**：页面根节点 `className: "acme-root"`（其余样式仍走 schema 工具类/`classAliases`）。
2. **token scope**：皮肤 CSS 里先写 `.acme-root { --primary: …; --font-…; }` 作用域块（可含 `[data-mode='dark'] .acme-root` 暗色覆盖块）。弹层继承由 §5 自动获得。
3. **皮肤规则**：全部写进**一个 `@layer skin` 块**（层序 skin < utilities：schema 上的工具类天然赢过皮肤——这是设计意图，页面只表达"领域差异"，通用控件外观归基础层）。
4. **需要赢过工具类的规则**：留在 `@layer skin` 块之后的未分层位置，且**必须**登记进 `scripts/baselines/style-system-residual-baseline.json`（登记之外 = 硬失败；"no new page-skin waiver will ever be accepted"——新页面应通过调整 schema 工具类来避免新的未分层规则，而不是新增）。
5. **渲染器 inline 的属性**（如 nop-floating-panel 的 `bottom`/顶角 radius）通过其暴露的变量覆盖（`--nop-floating-panel-bottom` / `--nop-floating-panel-radius`），不要用 `!important`（登记簿锁死增长）。
6. **import**：皮肤文件在 `apps/playground/src/styles.css` 追加 `@import './acme-replica/acme-replica.css';`。
7. **验证**：真实 Chrome computed probe（亮/暗 + 窄视口）前后逐值对比；像素对比走 `--visual compare`（操作见 `docs/references/e2e-test-diagnostic-guide.md`）。

参考实现：11 个既有复刻页（airtable/notion/sundial/linear/deepseek/pih/cal/antdpro/stripe/bisheng/landing + replication 族）——迁移后全部是"一个 `@layer skin` 块 + 页面作用域 token"的形态，抽查 `apps/playground/src/linear-replica/linear-replica.css` 是最好的范本。

---

## 7. 30 分钟 reskin 实战（worked example）

目标：把一个嵌入宿主的 flux 页面变成"紫罗兰色 + 紧凑密度 + 圆角更大"的皮肤，不改 schema、不碰仓库代码。

```html
<div class="my-flux-embed">
  <!-- flux 页面挂载点 -->
</div>
```

```css
/* 1) 作用域 token（~3 分钟）：色、密度、几何一次到位 */
.my-flux-embed {
  --primary: 262 83% 58%;
  --primary-foreground: 0 0% 100%;
  --ring: 262 83% 58%;
  --radius: 0.75rem;
  --control-height-md: 1.75rem;
  --control-font-size-base: 0.875rem;
  --field-label-font-size: 12px;
  --table-row-height: 32px;
  --overlay-size-base: 480px;
}

/* 2) 组件级微调（~5 分钟）：只动 data-slot / nop-* 挂点 */
.my-flux-embed [data-slot='field-label'] {
  font-weight: 600;
}
.my-flux-embed .nop-page > [data-slot='page-body'] {
  padding: 20px;
}

/* 3) 皮肤层（~10 分钟，可选）：品牌特有视觉放 @layer skin */
@layer skin {
  .my-flux-embed .nop-card {
    box-shadow: var(--shadow-lg);
  }
}
```

到这一步不需要任何 `!important`、不需要改任何包源码。什么时候才需要更多：想覆盖**渲染器 inline 写死的属性**——先查该组件是否暴露了变量（宿主契约表见 `docs/architecture/theme-compatibility.md` §2a）；都没有时，属包缺陷，走 tokenize 化修复（audit C1 先例）而不是 CSS hack。

---

## 8. 常用速查

| 想做的事           | 做法                                                                          | 备注             |
| ------------------ | ----------------------------------------------------------------------------- | ---------------- |
| 切主题/暗色        | `data-theme` + `data-mode` 属性                                               | 唯一触发器       |
| 整站换色           | 语义色变量作用域覆盖                                                          | HSL 三元组格式   |
| 弹层继承页面 token | `PageRenderer` 自动 / `ThemeScope` 手动                                       | sonner 例外      |
| 调密度             | 非全局作用域覆盖 `--control-*`                                                | 禁全局 `:root`   |
| schema 级样式      | `className` / `frameClassName` / `classAliases` / per-slot `bodyClassName` 等 | utilities 层最高 |
| 页面皮肤           | 页面根类 + 单个 `@layer skin` 块                                              | 必赢规则须登记   |
| 排查"样式不生效"   | `docs/references/style-troubleshooting.md`                                    | 决策树           |

## 9. 显式 Non-Goal（与 owner 文档一致）

- ❌ `ThemeProvider` / `useTheme` / `setTheme`（纯 CSS 契约）
- ❌ `!important`（组件默认层与皮肤层禁用；登记簿只减不增）
- ❌ 全局 `:root` 覆盖共享令牌名
- ❌ 皮肤层发明组件内部结构（只允许作用于已登记的 marker/slot）
