# 复杂页面复刻的样式复杂度与变量体系深度分析

> **⚠️ 时效横幅（post-terminal audit D9，2026-12-20）**：本文是重构**前**的问题分析，其三大"不稳契约"结论（覆盖层级不稳 / 控件尺寸排版契约不稳 / Portal 主题作用域不稳）已分别由 style-system 重构 WI3（cascade 层契约）、WI4+WI5（token 单源 + 控件密度契约）、WI6（Portal 主题继承）**修复并终局验收**；本文的 P0/P1 建议已按 WI1–WI26 落地。单独阅读本文会得出过时结论——当前终态以 `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md` 与终局审计 `docs/audits/style-system-refactor/wi26-terminal-acceptance.md` 为准；复查报告见 `docs/audits/2026-12-20-1857-deep-audit-css-system.md`。

- 日期：2026-12-17
- 范围：`nop-chaos-flux` 当前工作树；对照仓库 `nop-chaos-next` master（提交 `6592412`）
- 性质：只读分析报告，不提出新增 React 控件作为复刻手段
- 约束：所有页面复刻只使用 JSON schema + CSS（含 `className` / `classAliases` / 页面 CSS）；不得为某个复刻页新增 React 控件

## 1. 结论摘要

1. 项目已具备设计系统骨架：主题颜色变量、Tailwind 标尺、布局语义间距、表格尺寸族和弹层尺寸/解剖变量。这部分是真实存在且可复用的设计资产，不能概括为“没有设计系统”。
2. 它不是一套覆盖基础控件的完整变量体系。Button、Input、Select、Tabs、Card 等控件的内部高度、内边距、字号和部分圆角主要写在组件 class 表里；`--space-*` 只控制 Flux 的布局节奏，不控制控件 chrome。
3. 控件 `size` 已有 32/28px 的局部共识，但仍是各组件各自复制一份数值，且 `xs`、`sm`、字号和缺省档位并不完全同义。页面需要的“32px 高 + 12px 字”等组合无法稳定通过现有档位表达，于是转向 CSS 覆盖。
4. 复杂复刻页的 CSS 体量较大，但并非全部是浪费。网格几何、字段类型图标、品牌色、特殊导航和动效属于必要的页面复杂度；按钮、输入框、徽标、标签页、菜单项、属性行和对话框皮肤反复重建，属于可以下沉的偶发复杂度。
5. 最关键的公共问题不是“变量还不够多”，而是三个基础契约不稳：
   - 覆盖层级不稳：默认样式、组件工具类和页面 CSS 混在不同 cascade 层，导致工具类和页面 skin 的胜负不可预测，并诱发 `!important`。
   - 控件尺寸/排版契约不稳：没有统一的语义控制层，变量只能全局缩放 Tailwind 标尺，不能形成可靠的紧凑主题或页面皮肤。
   - Portal 主题作用域不稳：页面局部 token 不会自然进入 Dialog/Drawer 的 Portal，复刻页只能为弹层再复制一套 token 和字体。
6. `nop-chaos-next` 最值得借鉴的是宿主 token 扩展机制：基础 token 有明确命名与所有者，host extension 通过 `defineHostTokenExtension()` 同时声明 CSS 文件与 Tailwind 映射，宿主主题可注册，且已有测试锁定了部分导入顺序和规范源。它当前也没有完整的控件尺寸变量体系，并且其 `flux-spacing.css` 的后半段用未分层 CSS 和 `!important` 做旧基准对齐。因此应学习其“扩展接口和所有权”，不应把它当作“控件内部已全面变量化”或“契约测试已完备”的范本。
7. 在“只允许 JSON + CSS”的约束下，正确方向不是让每个页面写更多更精细的 CSS，而是让基础层提供：
   - 稳定的语义 token 与组件默认值；
   - 一致的 `data-slot` / `data-variant` / `data-size` 挂点；
   - 统一的级联层与局部主题作用域；
   - 对 Portal 生效的主题传递；
   - 少量高复用变体或 CSS 变量入口。
     页面 CSS 只负责这些接口无法表达的品牌视觉和领域布局，不负责修复基础控件的默认行为。

## 2. 评判标准与“可变量控制”的含义

本报告把“统一设计系统”拆成四个独立问题，避免用“有几个 CSS 变量”代替架构判断：

| 问题                     | 应有答案                                                                  |
| ------------------------ | ------------------------------------------------------------------------- |
| 是否有统一视觉标尺？     | 间距、字号、圆角、颜色有稳定标尺，组件使用标尺而不是散落字面值            |
| 是否能换主题？           | 颜色、密度、排版等可跨组件变化，不要求改每个页面                          |
| 是否有可预测的覆盖路径？ | 默认值、主题皮肤、单节点特例三层优先级稳定，不依赖加载顺序和 `!important` |
| 页面是否只需表达差异？   | 通用控件 chrome 由基础层提供；页面只写领域布局和品牌差异                  |

“通过变量控制”还要区分三种情况：

- **直接语义变量**：例如 `--overlay-anatomy-body-padding-x`、`--table-cell-padding-x`，改它只影响明确对象。
- **间接标尺变量**：Tailwind v4 的 `h-8` 编译为 `calc(var(--spacing) * 8)`，`text-sm` 使用 `var(--text-sm)`，`rounded-lg` 使用圆角变量。它们确实受变量控制，但改变 `--spacing` 会同时改变几乎全部间距和高度，是全局标尺，不是控件密度控制。
- **不可由既有变量控制**：任意值类、内联字面值、写在组件选择器中的 13px/12px/11px 字号、绕过变量的 `rounded-[min(var(--radius-md),10px)]` 等任意圆角类。只能覆盖 class 或修改源码。

不能因为存在第三种情况就宣布体系失败，也不能因为第一种情况存在就宣布所有控件都可主题化。关键在于：**需要随主题/密度/宿主变化的值是否在正确的层以正确的粒度变量化。**

## 3. 当前实现的分层与实测范围

### 3.1 主题基础层

`packages/theme-tokens/src/styles.css` 定义：

- 颜色：核心语义色以 HSL 通道值存储，经 Tailwind preset 的 `hsl(var(--token))` 映射成 utility；surface、overlay 等直接消费色则以 `rgba(...)`/`rgb(...)` 完整 CSS 颜色定义，由 preset 用 `var(--token)` 直接消费；
- 圆角、阴影、图标尺寸、过渡；
- 布局间距：`--space-page-body`、`--space-section-gap`、`--space-form-item-gap` 等；
- 表格变量：字号、表头字重、单元格 padding、行高、密度档位、hover/selected 背景等；
- 弹层变量：`--overlay-size-*`、`--overlay-anatomy-*`、dialog 位置变量。

这说明主题层已有“少量语义 token”意识，并非要求所有组件间距都变量化。

### 3.2 布局默认层

`packages/flux-react/src/default-spacing.css` 在 `@layer base` 中为 page、form、fieldset、container bare 路径、tabs content、field 设置默认排列与间距；`docs/architecture/container-spacing-design.md` 记录了这组契约。

优点是：

- page body 的 16px padding 和 24px section gap 可统一调整；
- form item gap、actions gap、label-to-control gap 等有明确所有者；
- 这些默认值可被 `@layer utilities` 中的作者工具类覆盖。

局限是：

- 只覆盖 Flux-owned layout；不覆盖 Button/Input/Card 等 UI 控件内部；
- 同一文件中的字段排版仍硬编码：标签 13px、hint/error 12px、remark 11px、行高 1.4、label 顶部 padding 6px；
- 文档同时存在“无隐式布局、每个使用点显式声明”和“底层提供默认间距”两种强表述。实现选择了后者，但作者心智模型并未完全统一。

### 3.3 UI 控件层

`@nop-chaos/ui` 组件主要通过 Tailwind class / cva 定义外观。

已对齐的部分：

- Button 与 Input/Select 有 32px default、28px sm 的高度基准；
- 颜色、focus ring、disabled 状态大量使用语义颜色与透明度；
- 不少组件暴露 `size` 或 `variant`；
- 圆角主要引用 Tailwind 圆角标尺，弹层有统一的 `--overlay-anatomy-*`。

未统一的部分：

| 维度             | 当前主要实现                                                                         | 后果                                                     |
| ---------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| 控件高度/padding | 各组件在 class 表直接写 `h-8`、`h-7`、`px-3`、`px-2`                                 | 新控件容易漂移；不能只靠一个密度变量切换整套控件         |
| 字号             | Button `sm` 用 `text-[0.8rem]`；Input/Select 多用 `text-sm` 并在移动端用 `text-base` | 同名 `size` 的字体语义不同；任意值绕过标尺               |
| 字号体系         | 字段标签、hint、error 在 Flux CSS 中硬编码固定 px；UI Label 用 `text-sm`             | 两套 label 体系无法由同一主题同步调整                    |
| 边框             | 全局只统一 `border-color`；宽度、focus ring 宽度、hairline 使用由组件决定            | 没有统一边框语义；页面只能按元素覆盖                     |
| 圆角来源         | theme-tokens 的 `--radius-*` 与 playground `@theme inline` 的另一组圆角映射同时存在  | 同一 `rounded-lg` 在不同接入方式下可能解析到不同的最终值 |
| 任意尺寸         | Switch 使用 18.4px/14px 高度，部分组件用 `min(...)` 圆角                             | 精确改密度需改组件源码或覆盖内部类                       |

证据位置：

- `packages/ui/src/components/ui/button.tsx:44`
- `packages/ui/src/components/ui/input.tsx:18`
- `packages/ui/src/components/ui/select.tsx:45`
- `packages/ui/src/components/ui/native-select.tsx:21`
- `packages/ui/src/components/ui/switch.tsx:20`
- `packages/ui/src/styles/base.css:9`
- `packages/flux-react/src/default-spacing.css:153`
- `apps/playground/src/styles.css:66`

### 3.4 实际可变量控制范围

| 对象                          | 直接语义变量     | 通过 Tailwind 标尺间接控制 | 备注                                                                       |
| ----------------------------- | ---------------- | -------------------------- | -------------------------------------------------------------------------- |
| 颜色/表面                     | 是               | 是                         | 页面若写十六进制 class 或局部 `--xx-*` 字面值则不再跟随全局主题            |
| Page/Form/Field/Tabs 布局间距 | 是               | 是                         | `--space-*` 只覆盖布局默认值                                               |
| Field 字体层级                | 否               | 部分                       | 标签/hint/error 字号、行高写死                                             |
| Table 尺寸/密度               | 是               | 是                         | `data-density` + `--table-*` 是现有最佳范例                                |
| Dialog/Sheet 尺寸与部分解剖   | 是               | 部分                       | 宽度、body padding、title 字号等已 token 化；部分 header/footer p-4 仍固定 |
| Button/Input/Select 几何      | 否（无专属变量） | 是（全局标尺）             | variant/size 只能选择既定组合                                              |
| Card 间距/内边距              | 否               | 是（全局标尺）             | 无法用变量做局部密度                                                       |
| 字段排版                      | 否               | 否                         | 只能改 CSS 或覆盖 class                                                    |
| 边框宽度/focus ring           | 否               | 否                         | 宽度字面值固定在组件中                                                     |

## 4. `nop-chaos-next` 的变量体系及可借鉴之处

### 4.1 它做对了什么

1. **基础 token 有显式名称表与类型**：`packages/theme-tokens/src/index.ts` 导出 `BASE_TOKEN_NAMES`、`BaseTokenName`、`HostTokenExtension`、`defineHostTokenExtension()`。这使 token 从“CSS 里的字符串约定”变成可检查的包级接口。
2. **宿主扩展是一等能力**：`HostTokenExtension` 同时描述 `tokens`、`cssFile`、`tailwindThemeExtension`。`apps/main/src/styles/fluxHostTailwindExtension.ts` 用 `defineHostTokenExtension()` 声明 `--host-*` token 与 Tailwind `colors.host.*` 映射。
3. **共享预设支持宿主增量合并**：`createNopTailwindPreset(extension)` 对嵌套 theme 对象做合并，宿主不需要 fork 共享 preset。
4. **主题与模式是单一属性契约**：使用 `data-theme` + `data-mode`，Tailwind 的 `darkMode` 也绑定到 `data-mode`，主题注册表允许扩展注册主题。
5. **有契约测试固定部分加载顺序与规范来源**：`apps/main/src/styles/themeContract.test.ts` 锁定了 theme-tokens 样式先于 host extension 注入、禁止深导入源码路径、基础样式早于 App 求值，以及 Tailwind 扫描规范源。它没有断言 UI/base 与 app overrides 的完整层序，也没有自动防止主题 token 被重复定义；这些不能算作 next 已有的测试能力。
6. **修正过重复定义**：`docs/plans/20-theme-system-gaps-plan.md` 记录了移除应用层重复的 `--radius: 0.75rem`，让圆角由 theme-tokens 统一提供。该修复是清理和计划记录，未看到对应的防重复回归断言。flux 目前仍存在类似的圆角多来源风险。

相关源文件位于对照仓库：

- `nop-chaos-next-master/packages/theme-tokens/src/index.ts:1`
- `nop-chaos-next-master/packages/tailwind-preset/src/index.ts:112`
- `nop-chaos-next-master/tailwind.config.ts:6`
- `nop-chaos-next-master/apps/main/src/styles/fluxHostTailwindExtension.ts:3`
- `nop-chaos-next-master/docs/design/styling-system-specification.md:41`
- `nop-chaos-next-master/apps/main/src/styles/themeContract.test.ts:15`

### 4.2 它没有解决什么

1. **控件内部尺寸仍未 token 化**：next 的 Button 仍是 `h-8`/`h-7`，Input 还是 `h-8`/`h-7`，Switch 等同样直接写类。它的变量体系仍主要覆盖颜色、表面、圆角和阴影，未提供完整控件密度体系。
2. **旧基准对齐依赖宿主补丁层**：`apps/main/src/styles/flux-spacing.css` 前半段（第 1–273 行）仍在 `@layer base`；从旧基准对齐段开始，使用未分层 `:root`、属性选择器与 10 处 `!important` 覆盖 Flux 上游输出。注释明确警告不能在同步的 `packages/theme-tokens/src/styles.css` 中直接改值，否则会被覆盖。这是“上游默认值没有可插入的语义入口”时产生的宿主补丁，不是值得复制的解决方式。
3. **文档与实现存在张力**：styling-system-specification 同时强调“组件无隐式布局”“显式声明间距”，而同步的 Flux 默认间距 CSS 会提供隐式 gap/padding。两层语义融合后，需要区分“默认值可继承”和“组件注入任意布局”。
4. **变量类型格式有混用**：核心颜色是 HSL 通道值，而 host/page 的 `--xx-*` 多为完整颜色或 `rgba`。接入者必须知道每个 token 的格式，否则 `hsl(var(--x))` 会失效。next 的扩展契约没有解决这个语义格式约束。

### 4.3 对 flux 的启发

flux 不应再发明另一套与 next 冲突的 theme 机制，而应与其兼容并补上“复杂页面皮肤”这一层：

- 基础共享 token：颜色、字体、间距标尺、圆角、阴影，唯一来源；
- 语义/解剖 token：会随密度和宿主主题变化的控件尺寸、字排版、边框、弹层与表格 anatomy；
- host/page extension：允许 playground/页面作用域声明 `--replica-*` token 及其 Tailwind 映射，但不能覆盖基础 token 名制造第二来源；
- 主题作用域与 portal 传播：页面局部 token 进入 Dialog/Drawer，不让页面手工复制；
- 契约测试：next 已锁定部分导入顺序和规范源；flux 还需新增 token 唯一来源、层优先级、portal 继承和变量可解析性的断言，不能把 next 已有测试当作完整先例。

## 5. 复杂复刻页的实证

统计基于当前工作树页面 schema 与页面 CSS：

| 示例          |       CSS 行数 | JSON 规模/特征                                          | 观察                                                                  |
| ------------- | -------------: | ------------------------------------------------------- | --------------------------------------------------------------------- |
| Airtable      |            855 | 3979 行 schema，505 节点，321 个 className 节点         | 网格真正的领域样式与通用按钮/菜单/弹层皮肤混在一起                    |
| Notion        |            752 | 7220 行 schema，859 节点，579 个 className 节点         | 重做 tabs、button、prop row、菜单项；对话框重复 token                 |
| Sundial       |            847 | 四个主要页面大量使用任意值 class；共 41 处 `!important` | 直接覆盖 `[data-slot=button]`、checkbox、input 内部结构；硬编码颜色多 |
| Linear        |           1273 | 页面数量较多，页面级 token 和控件皮肤比例高             | 通用 chrome 与页面特有导航/列表皮肤混在同一份 CSS                     |
| DeepSeek 复刻 |           1216 | 大量按 `data-slot` 修改 AI 组件的内部布局与外观         | 页面级皮肤深入到组件内部结构，依赖 DOM 细节                           |
| 标准 CRUD     | 无页面专用 CSS | 36 节点仅 4 个 className 节点                           | 说明常规页面基本可以只靠现有能力完成                                  |

补充统计（遍历 `apps/playground/src/complex-pages/page-schemas/` 下 65 个 schema）：约 3476 个节点带 `className`，而 `classAliases` 只有 1 处。在 13 个含任意值工具类的页面 schema 中，约 314 个节点的 className 含有方括号任意值工具类（按本次工具类前缀口径统计的节点数，更宽口径会略有差异；不是工具类 token 数）；这些 schema 的 className 中共出现 296 处十六进制颜色字面量，绝大多数集中在 Sundial 页面。这说明示例的样式复用主要依赖页面专用 CSS 和字面类名，设计系统提供的别名机制没有被真正用起来。

### 5.1 示例中哪些是必要复杂度

- Airtable：可变列宽、行高、单元格选择、字段类型 glyph 调色板、toolbar/segmented control 的视觉复制；
- Notion：属性面板结构、页面图标、database view 布局；
- Sundial：特定的圆角 checkbox、品牌配色、时间线/列表视觉；
- DeepSeek：工具调用、消息气泡、轨迹视图的特殊信息层级；
- 页面局部品牌 token（`--at-*`、`--nt-*`、`--sd-*` 等）。

这些内容如果强行抽取成全局组件变体，会把应用品牌差异污染公共 UI，通常不值得。

### 5.2 哪些是偶发复杂度

1. **通用 chrome 重造**：`.at-btn`、`.nt-btn`、`.sd-btn[...]` 分别实现 inline-flex、gap、height、padding、border、radius、font、color、hover、disabled。即使各品牌视觉不同，它们也共享同一组状态和结构语义。
2. **用深层选择器覆盖内部**：`.sd-input input`、`.sd-checkbox [data-slot='checkbox']`、`.nt-tabs [data-slot='tabs-trigger']`、`.dsh-* [data-slot='...']`。这些规则把页面绑定到具体 DOM 结构；组件内部调整标记或加一层包装就可能破坏页面样式。
3. **局部皮肤没有作用域传播**：`.at-root, .at-dialog`、`.nt-root, .nt-dialog` 等必须重复声明 token 和字体，因为弹层 portal 在页面 root 外。
4. **绕开语义颜色的硬编码**：schema 中 `text-[#636363]`、`text-[#0d0d0d]` 等不能随主题切换，也无法集中改变；这直接违反 token 化目标。
5. **用 `!important` 解决层级问题**：Sundial 的 41 处 `!important` 与共享 `replication.css` 的 20 处表明皮肤层在与默认规则进行优先级竞争，而不是声明一个清晰的覆盖关系。
6. **大量 schema 内联样式类**：结构性布局可以用工具类，但品牌控件若每个节点都带一长串任意值 class，既不可复用，也无法通过主题变量统一调整。

### 5.3 复刻页应当如何写

在“不新增 React 控件”的约束下，理想写法是：

```json
// 页面只需表达结构与语义差异
{
  "type": "button",
  "label": "新建记录",
  "variant": "primary",
  "size": "sm",
  "className": "at-toolbar-action"
}
```

```css
/* 页面 CSS 只声明页面皮肤和领域布局，且作用域清晰 */
.at-root {
  --at-accent: #2d7ff9;
}

.at-toolbar-action {
  /* 仅写页面特有差异；不重写 height/padding/typography 等基础 chrome */
}
```

如果页面需要紧凑但基础组件没有合适档位，正确方向是给现有控件增加/调整变量入口和变体，而不是在页面 CSS 里重造一个 Button，也不是新增 `AirtableButton` React 组件。

## 6. 根因与建议优先级

### P0：统一覆盖层级，消灭“页面必须用 `!important` 才能生效”的结构

这是最基础的问题。当前事实是：

- 设计意图：默认在 `@layer base`，组件/皮肤在中间层，schema 的 Tailwind 工具类在 `@layer utilities`。
- 实际：`packages/ui/src/styles/table.css`、`mobile.css`，以及多个渲染器包的 `src/styles.css` 存在未分层规则，未分层规则高于所有层。本次核查为 0 个 `@layer` 的包括 `flux-renderers-form/content/ai/form-advanced/industrial/layout/map/mobile/pivot/scheduling/dashboard`；`basic`、`graph` 只有部分内容在 `@layer` 中。各复刻页 CSS（通过 playground `styles.css` import）也未分层。表格 CSS 注释甚至明确承认 renderer 的 `pr-0` 会失败。
- 后果：作者无法根据 class 预测结果；页面 skin 与组件 utility 互相压；最后增加 specificity 或 `!important`。

建议明确一套不依赖加载顺序的层策略，并在所有包中一致：

1. theme/base：reset、theme tokens、Flux 布局默认值；
2. components：UI 组件默认皮肤与组件级变体；
3. page/theme skin：页面 scope 内的皮肤覆盖；
4. utilities：schema 节点显式声明的单个覆盖。

**上述层表只有先选定组件默认皮肤的承载方式后才成立。** 如果组件默认皮肤本身是 Tailwind utility（当前 Button/Card 的 cva 类），它们也位于 utilities 层，页面 CSS 写入 components 层无法仅凭层顺序覆盖它们；页面 skin 即使排在第 3 层也会输给第 4 层的组件默认类。

- **推荐路径**：把可主题化的默认皮肤从字面 utility 中抽出来，默认值读取组件级 CSS 变量，并进入 components 专属层/语义类；页面 skin 只在 scope 内设置变量或语义类，不直接与默认 utility 竞争；节点级显式 utility 仍保留最高优先级，由 `cn`/tailwind-merge 的冲突处理与目标顺序测试保证。若只把默认值改成读变量而仍留在 utilities 层，不能仅凭层序断言节点 utility 一定胜出。
- **备选路径**：默认皮肤继续用 utility，但皮肤只允许通过官方 variant、组件级 token/CSS 变量入口表达，不允许页面直接覆盖内部工具类。该路径对页面复刻的表达力较弱，需要先补齐公共变体。

只是把所有文件塞进 `@layer components` 并不能解决 Button 默认 utility 的优先级，必须同时改变“默认皮肤的承载方式”。推荐路径的优势是页面 skin 只改变量、不抢 utility 优先级，因而与 JSON 节点上的显式 class 可以共存；备选路径需要更大范围的组件 class 重构和更完整的变体覆盖。

### P0：为控件建立一套最小但真实的语义尺寸/排版契约

不需要把每个 `p-4` 都变量化，也不应复制第二套 Tailwind 标尺。应抽出会跨主题/密度变化的最小集：

- 控件高度和水平 padding 的语义档位（例如 control height / control padding-x）；
- 控件字号、行高和图标尺寸的对应关系；
- 字段标签、提示、错误、标题的排版语义；
- 少量 border/radius/focus 语义（如果主题或密度确实需要改变它们）。

重点是**同一语义在不同控件上同义**。如果 `sm` 表示“小尺寸”，它应在 Button/Input/Select/NativeSelect 上有一致的几何和字体规则，或明确拆分为两个维度的语义（例如 geometry size 与 typography size），不能同名不同义。

同时保留 Tailwind 基础标尺：padding/gap 的普通局部值继续由标准 utility 表达，不引入 `--padding-4` 之类重复 token。变量层只承载：

- 主题/宿主需要改变的跨组件语义；
- 高复用组件 anatomy；
- 已知会被多个页面重用的密度档位。

不应走得过远：为每个组件的每个 padding 建变量会让 CSS 更难推理，也违背 next 所强调的“少量 token、显式组件变体”。

### P0：让局部主题作用域可进入 Portal

Dialog、Sheet、Drawer、AlertDialog 不应要求页面复制 token 到 `.xx-root, .xx-dialog` 两处。底层需要：

- 弹层 Portal 仍处于同一主题 scope（或在 portal container 上带同一 scope 标记）；
- 自定义 token、字体、字号、圆角等可继承值自然传给弹层；
- 若必须跨 DOM 边界复制，应由基础 runtime/组件处理，而不是页面 CSS 负责。

这是所有页面都会遇到的公共问题，必须先修底层，否则“页面局部 token”永远不是完整可用的主题作用域。

### P1：给 CSS-only 复刻提供稳定的 anatomy 挂点与变体，而不是鼓励深层选择器

复刻页不能新增 React 控件，因此公共能力必须通过以下形式到达页面：

- 现有组件已有的 `data-slot` 挂点保持稳定；
- 作为基础层改进提议，为现有组件根节点补充 `data-variant`、`data-size`、状态属性，供作用域 CSS 做有限、可预测的选择。当前只有部分组件已有这些属性：Card/Input/Select/Switch 已有 `data-size`，Tabs 已有 `data-variant`；Button 目前只有 `data-slot`、`data-loading` 等，不能当作既成契约直接依赖；
- 基础控件提供可组合的 CSS 变量或语义 class；
- 页面只用自己的 scope class 修饰这些挂点，例如 `.at-scope .at-toolbar-action[data-slot='button']`，而不是 `.at-scope button` 或 `input` 元素选择器；
- 若确实需要全局约定，优先在 `@nop-chaos/ui` / `theme-tokens` 提供，不复制到每个页面。

这不会新增 React 控件，也不会牺牲复刻能力，只是把“页面猜内部结构”改成“基础层公开皮肤接口”。

### P1：统一字体、边框和圆角来源

- `html`/基础字体栈应来自一个主题变量，不由 base.css 与 preset 各自写一份；
- 字段排版变量与 UI Label/Field 的语义统一，避免 13/14/12/11 多套来源；
- 圆角只保留一个事实源，避免 `theme-tokens --radius-*` 与应用层 `@theme inline` 映射并存；
- 明确边框宽度/focus ring 是否需要主题化，不要为了形式把每个边框宽度都做成变量；
- 把 token 颜色格式约束写入类型/文档，并在构建或测试中检查 `hsl(var(--x))` 的可解析性。

### P1：把页面复刻中的局部 token 纳入正式可发现的扩展约定

参考 next 的 `HostTokenExtension`，但不要把两类颜色格式混在同一族里。可行的方向：

- 明确 token 的类型与消费方式。共享主题里供 `hsl(var(--token))` 使用的变量继续存 HSL 通道值（next 的 `--host-*` 即此格式）；页面 skin 里直接作为完整颜色消费的 `--at-*`、`--skin-*` 可以存完整 CSS 颜色（如 `#2d7ff9`），但绝不能再传给 `hsl(var())`。如果页面 token 需要生成语义 utility，则通过显式映射把完整颜色映射为 Tailwind 颜色变量，或为需要 HSL 通道的 token 单独声明一族并写清格式；
- 通过 CSS 在页面 root 和 portal 上继承；
- 只在需要 Tailwind 语义 utility 时，通过一个显式映射表注册，避免在 schema 中不断写 `[color:var(--...)]`；
- 页面样式全部限定在 scope 内，不向全局 `:root` 注入品牌色；
- 对页面 token 做命名空间隔离，防止与共享语义 token 冲突。

`nop-chaos-next` 的 `--host-*` 方案证明“基础 token + host extension + Tailwind merge”是可行方向；flux 的页面复刻场景比全站主题切换更局部，因此更适合 page/skin scope，不应让所有页面 token 都进入全局主题注册表。

### P2：收敛高复现率的通用模式

根据页面证据，优先评估这些模式是否应由现有控件变体或稳定 CSS 入口提供：

- Button：紧凑、ghost、primary、danger、icon-only、disabled；
- Input/Select/NativeSelect：默认、紧凑、无边框/bare、仅底部线、数字/等宽；
- Badge/Chip：语义色调、尺寸、可移除；
- Tabs：pill、line、plain；
- Menu item / property row：标签-值对齐、hover/selected、图标位置；
- Dialog/Drawer：标题、body padding、footer actions 的统一 anatomy。

只有当多个页面出现且语义稳定时才下沉；一次性的品牌差异留在页面 scope。不是把所有复刻页的 CSS 全部搬进 UI 层。

### P2：用约束而不是样例堆叠保证体系不退化

建议的验收信号：

- 任意主题切换下，页面不需要改 schema 就能跟随颜色/字体/密度变量；
- 新页面不写 `!important` 即可覆盖需要的视觉；
- 页面 CSS 不通过裸 `input`、`button`、`span` 后代选择器造型；
- 修改 `--space-*` 只影响布局，修改控件密度 token 才影响控件；
- 同一控件在 playground、独立宿主和不同主题下圆角/字号一致；
- 新增页面皮肤通过 scope + token 完成，不在 schema 中散落颜色字面值；
- 现有 `classAliases` 能被实际采用，或明确其与页面 CSS 的分工，避免 3476 个 className 节点对 1 个 alias 的失衡继续扩大。

## 7. 对“复杂页面 CSS 是否过于复杂”的回答

**复杂复刻页的 CSS 总体上偏重，但不能简单归因为“复制页面的 CSS 写太多”。**

- 必要的部分：Airtable 网格/选择状态、Notion 属性面板、Sundial 品牌细节、DeepSeek 会话轨迹的领域视觉；这些是第三方产品的特殊设计，保留在页面层是合理的。
- 可以简化的部分：通用按钮/输入/标签/徽标/菜单/对话框 chrome、portal token 重复、硬编码颜色、任意值工具类、深层元素选择器和 `!important`。这些并不是复刻的固有成本，而是当前基础变量与覆盖机制不足，导致每个页面用 CSS 补偿。
- 不该做的事：为了减少页面 CSS 而新增 React 专用控件、把品牌差异强行塞入通用组件、或让页面只能在 JSON 与 CSS 之间二选一。

因此结论不是“复刻页只需少量 CSS”，而是：**复刻页应当只需领域 CSS 和品牌 token；通用控件的实现应由基础层统一提供。**

## 8. 建议的分阶段落地顺序（仅分析，不含修改）

1. **先建立契约**：确定 cascade 层、token 所有权、颜色格式、scope 和 portal 传递规则，并写测试固定。
2. **再补公共入口**：抽出控件最小语义尺寸/排版变量、field/portals 继承、稳定 `data-slot` 挂点；更新 next/flux 的 preset/token 扩展约定。
3. **再迁移高频模式**：优先 Button、Input、Tabs、Badge、Menu item、Dialog，减少复刻页重建。
4. **最后清理示例**：逐页替换硬编码色、`!important`、裸元素和深层选择器；保留真正页面特有的网格与品牌 CSS，并把剩余 token 归入页面 scope。

每一步都应保持“页面只写 JSON + CSS，不新增 React 控件”的约束。

## 9. 最终判断

- 设计系统基础：**有，处于中等成熟度，颜色/布局/表格/弹层已成型**。
- 控件变量覆盖：**部分**；标准 Tailwind 标尺可全局调整，但没有完整的控件密度、排版、边框语义控制。
- 复杂页面 CSS：**偏复杂**，其中相当一部分来自公共层缺位与级联不稳定，而非复刻目标本身。
- `nop-chaos-next`：**最值得借鉴的是 host token extension、preset 合并、主题注册，以及已有的部分导入顺序/规范源契约测试；最需要避免的是用未分层 CSS / `!important` 作为宿主补丁层**。它没有防止 token 重复定义的自动测试，也没有完整控件尺寸变量体系，flux 需要补齐而不是照搬。
- 最高优先级公共修复：**层优先级 + 控件语义尺寸/排版 + Portal 主题继承**。三者解决后，JSON+CSS 复刻才能在不新增 React 控件的前提下，保持表现力并把复杂度控制在一个可维护的范围内。

## 10. 独立审查记录

报告经两位未参与写作的独立子 agent 先后审查，审查过程只读：

1. **第一轮：`CHANGES_REQUIRED`**。审查者同意核心诊断，但指出报告把 `nop-chaos-next` 的契约测试说得过强：这些测试只锁定部分导入顺序、禁止深导入和 Tailwind 规范源，并未锁定完整 `UI/base → app overrides` 层序或防止 token 重复定义。审查还要求收紧统计口径、明确 `flux-spacing.css` 只有后半段未分层、补充级联建议成立的前提、区分拟议与既有的 `data-variant`/`data-size`，并写清 token 颜色格式。
2. **修订**：逐项修正了 next 测试边界和 `--radius` 清理的测试事实，补充统计语料与口径、未分层文件范围、token 分类与格式规则，并明确“组件默认皮肤仍是 utilities 时，仅改页面 CSS 层无效”的依赖关系与推荐路径。
3. **第二轮：`APPROVE`**。另一位独立审查者确认无剩余阻断性事实错误或逻辑缺口，明确同意形成审查共识。其非阻断精化建议已继续采纳：补充未分层包的清单边界、精确主题色格式、限定统计语料为 65 个 complex-pages schema、补充 Input/Select/Switch 已有 `data-size`，并收紧节点级 utility 优先级的保证措辞。

审查共识：报告对现状、复杂度归因、`nop-chaos-next` 可借鉴边界及“不新增 React 控件、只用 JSON + CSS”的方向判断成立，可发布。
