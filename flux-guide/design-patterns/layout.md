# 布局容器选型

> Flux 的布局 family：4 个核心布局 renderer（page/container/flex/fragment）+ grid/responsive + 交互式布局（tabs/collapse/wizard 等）。本文档帮助你快速选型；分组件 Props 契约见 §8。

## 1. 布局组件全景

### 核心布局（marker-only，无独立交互状态）

| 组件        | Marker          | Regions                                            | 核心职责                             |
| ----------- | --------------- | -------------------------------------------------- | ------------------------------------ |
| `page`      | `nop-page`      | title, header(toolbar), body, aside, footer, extra | 页面级根壳层，承载 page runtime 边界 |
| `container` | `nop-container` | header, body, footer                               | 通用内容壳层，三段式内容组织         |
| `flex`      | `nop-flex`      | body（`items` 别名）                               | 纯弹性布局原语                       |
| `fragment`  | 无              | body                                               | 无 UI 结构分组（data/isolate）       |

### 网格与响应式（`flux-renderers-layout`）

| 组件         | Marker           | 核心职责                                  |
| ------------ | ---------------- | ----------------------------------------- |
| `grid`       | `nop-grid`       | 二维网格布局（columns + colSpan/rowSpan） |
| `responsive` | `nop-responsive` | 结构级响应式：按视口断点渲染整棵子树      |

### 交互式布局

| 组件       | Marker         | 核心职责                           |
| ---------- | -------------- | ---------------------------------- |
| `tabs`     | `nop-tabs`     | 互斥面板切换（见 `tabs.md`）       |
| `collapse` | `nop-collapse` | 手风琴折叠面板（见 `collapse.md`） |

## 2. 选型决策树

```
需要页面根节点？ ─────────────────────────────────→ page
  │
  需要 header/body/footer 壳层？ ─────────────────→ container
  │
  需要纯布局控制（方向/对齐/间距）？ ─────────────→ flex
  │
  需要二维网格（仪表盘卡片）？ ────────────────────→ grid
  │
  需要按断点切换整棵子树？ ────────────────────────→ responsive
  │
  需要无 UI 结构分组（data/isolate）？ ───────────→ fragment
  │
  需要 Tab 面板切换？ ─────────────────────────────→ tabs
  │
  需要手风琴折叠？ ────────────────────────────────→ collapse
```

## 3. page vs container vs flex：核心区分

| 维度               | `page`                                             | `container`                                       | `flex`                                        |
| ------------------ | -------------------------------------------------- | ------------------------------------------------- | --------------------------------------------- |
| **语义**           | 页面根壳层                                         | 通用内容壳层                                      | 纯布局原语                                    |
| **Regions**        | title, header(toolbar), body, aside, footer, extra | header, body, footer                              | body（items 别名）                            |
| **Owner 身份**     | page runtime owner（注入 `$page`）                 | 无 owner 状态                                     | 无 owner 状态                                 |
| **DOM 层级**       | 多层（aside 是 body 兄弟）                         | 双层或 bare（见 §4）                              | 单层                                          |
| **className 挂载** | 外层 `nop-page`                                    | 外层 `nop-container`（bare 模式含 bodyClassName） | 根节点（直接影响布局）                        |
| **布局控制**       | aside position/sticky/resizable + footerFixed      | direction/wrap/align/gap（作用于 body slot）      | direction/wrap/align/justify/alignContent/gap |

## 4. Container 的双层 DOM（重要）

有布局语义（`direction`/`wrap`/`align`/`gap`/responsive）或 header/footer 时是双层：

```html
<div class="nop-container [schema-className]">
  <!-- className 挂在这里，不影响子节点排列 -->
  <div data-slot="container-body" class="[flex 类来自 direction/wrap/align/gap] [bodyClassName]">
    <!-- 这才是实际布局层 ...children... -->
  </div>
</div>
```

- `className` → 外层 `nop-container`，不影响 body 布局
- `bodyClassName` → 内层 `data-slot="container-body"`
- semantic props（`direction`/`wrap`/`gap`/`align`/responsive）→ 内层 body div
- body 基线（`packages/flux-react/src/default-spacing.css`）：container-body 与 bare 根默认 `flex-direction: column` + `gap: var(--space-form-item-gap)`；显式声明 `direction`/`gap` 后以 utilities 层类覆盖

纯 body（无上述任何语义、无 header/footer）时是 **bare 模式**：body 直接铺在根节点（`data-container-bare`），`bodyClassName` 合并到根——外层 className 上的布局类（如 `flex`）能直接作用到内容。

## 5. 典型 Schema 示例

### 5.1 标准页面（带侧栏）

```json
{
  "type": "page",
  "title": "用户管理",
  "asidePosition": "left",
  "asideResizable": true,
  "asideSticky": true,
  "aside": [
    {
      "type": "data-source",
      "name": "departments",
      "action": "ajax",
      "args": { "url": "/r/departments" }
    },
    { "type": "tree", "data": "${departments}" }
  ],
  "header": [{ "type": "button", "label": "新建用户" }],
  "body": [
    { "type": "data-source", "name": "users", "action": "ajax", "args": { "url": "/r/users" } },
    {
      "type": "table",
      "source": "${users}",
      "columns": [
        { "name": "name", "label": "姓名" },
        { "name": "email", "label": "邮箱" }
      ]
    }
  ]
}
```

### 5.2 三段式内容壳层

```json
{
  "type": "container",
  "header": [{ "type": "text", "text": "用户列表" }],
  "body": [
    {
      "type": "table",
      "columns": [
        { "name": "name", "label": "姓名" },
        { "name": "email", "label": "邮箱" }
      ]
    }
  ],
  "footer": [{ "type": "flex", "justify": "end", "body": [{ "type": "button", "label": "导出" }] }]
}
```

### 5.3 纯行列排列

```json
{
  "type": "flex",
  "direction": "row",
  "gap": "md",
  "align": "center",
  "body": [
    { "type": "input-text", "placeholder": "搜索..." },
    { "type": "button", "label": "查询" }
  ]
}
```

### 5.4 二维网格（仪表盘）

```json
{
  "type": "grid",
  "columns": 3,
  "gap": "md",
  "items": [
    { "body": { "type": "card", "title": "待审批", "body": { "type": "text", "text": "12 项" } } },
    {
      "body": { "type": "card", "title": "进行中", "body": { "type": "text", "text": "8 项" } },
      "colSpan": 2
    },
    { "body": { "type": "card", "title": "已完成", "body": { "type": "text", "text": "156 项" } } }
  ]
}
```

### 5.5 响应式布局

**样式级响应式**（同一棵树内切换方向/换行，CSS 断点类驱动）：

```json
{
  "type": "flex",
  "direction": "column",
  "responsiveDirection": { "md": "row" },
  "gap": "md",
  "body": [
    { "type": "container", "className": "flex-1", "body": { "type": "text", "text": "主内容" } },
    { "type": "container", "className": "flex-1", "body": { "type": "text", "text": "侧边信息" } }
  ]
}
```

**结构级响应式**（`responsive` 容器：同一区域按视口断点渲染**一棵完整子树**，断点跨越时整树重建，scope 数据保持）——适合"桌面三栏 ↔ 移动单栏"这类结构切换：

```json
{
  "type": "responsive",
  "variants": [
    {
      "key": "mobile",
      "max": "lg",
      "body": [{ "type": "container", "body": { "type": "text", "text": "移动端树（无侧边栏）" } }]
    },
    {
      "key": "desktop",
      "body": [
        {
          "type": "flex",
          "direction": "row",
          "body": [{ "type": "text", "text": "桌面树（侧边栏 + 主区）" }]
        }
      ]
    }
  ]
}
```

- `min`/`max`：命名断点（sm=640/md=768/lg=1024/xl=1280/2xl=1536）或任意 px；min 含、max 不含
- 匹配：声明顺序取第一个满足 bounds 的变体；无命中渲染第一个无 bounds 变体（默认树）
- 无 matchMedia 环境（SSR/jsdom）回退默认树；检测经 `@nop-chaos/ui` 的 `useBreakpoints` hook
- 完整说明：`docs/architecture/responsive-and-renderer-enhancements.md`

## 6. 常见误区

| 误区                                   | 正确做法                             |
| -------------------------------------- | ------------------------------------ |
| 页面内嵌套多个 `page`                  | 用 `container` 包装 section          |
| 用 `container` 的 `className` 控制布局 | 用 `bodyClassName` 或 semantic prop  |
| 用 `flex` 做三段式内容组织             | 用 `container` 的 header/body/footer |
| 用 `tabs` 做可折叠内容组               | 用 `collapse`                        |
| 用 `flex` 嵌套模拟网格                 | 用 `grid`                            |
| 在 layout renderer 上硬编码间距类      | 通过 schema 的 className/gap 控制    |

## 7. 与其他组件的边界

| 需求           | 用这个              | 不要用      |
| -------------- | ------------------- | ----------- |
| 页面根节点     | `page`              | `container` |
| 表单 owner     | `form`              | `container` |
| 弹层           | `dialog` / `drawer` | `page`      |
| Tab 切换       | `tabs`              | `collapse`  |
| 可折叠面板     | `collapse`          | `tabs`      |
| 表单字段分组   | `fieldset`          | `container` |
| 无 UI 结构分组 | `fragment`          | `container` |
| 多步提交流程   | `wizard`            | `steps`     |

## 8. 分组件 Props 速查

通用属性（`id`/`className`/`when`/`testid`…）见 `../README.md#5-跨组件共性`，不在下表重复。`gap` 在 container/flex/grid 语义一致：数字 → px；命名 token（`none`/`xs`/`sm`/`md`/`lg`/`xl` → gap-0/1/2/4/6/8）；其它字符串 → 原样 CSS。container/flex 的 schema 不注入默认值：未声明的属性不输出对应 Tailwind 类，视觉回落 CSS flex 基线（下表「默认值」列标注「基线」的条目）。

### page

> 源码：`packages/flux-renderers-basic/src/page.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

Regions：`title`（字符串直写，value-fallback）、`header`（渲染进 `page-toolbar` 条）、`footer`、`aside`、`extra`（标题行右簇）、`body`。注入局部变量 `$page`；`statusPath` 发布 `{ refreshTick }`（页面刷新计数）。

| 属性                                                                                            | 类型                          | 默认值        | 说明                                                                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------- | ------------- | ----------------------------------------------------------------------------------------------------- |
| `title` / `subTitle` / `remark`                                                                 | string                        | —             | 标题 / 副标题 / 标题旁 Tooltip（remark）                                                              |
| `breadcrumb`                                                                                    | `{ label, href? }[]` 或表达式 | —             | 面包屑，渲染在标题行上方；不合法条目跳过                                                              |
| `data`                                                                                          | object                        | —             | 初始数据，一次性 merge 进页面 scope                                                                   |
| `asidePosition`                                                                                 | `'left' \| 'right'`           | `'left'`      |                                                                                                       |
| `asideResizable`                                                                                | boolean                       | —             | 侧栏拖拽调宽（受 min/max 约束）                                                                       |
| `asideMinWidth` / `asideMaxWidth`                                                               | `number \| string`            | `200` / `600` | px                                                                                                    |
| `asideSticky`                                                                                   | boolean                       | —             | 侧栏粘性定位                                                                                          |
| `modalContainer`                                                                                | string                        | —             | 浮层挂载容器选择器（供 dialog/drawer 用）                                                             |
| `statusPath`                                                                                    | string                        | —             | 发布 `{ refreshTick }` 摘要                                                                           |
| `footerFixed`                                                                                   | boolean                       | —             | 移动端固定底栏（视觉视口偏移补偿）                                                                    |
| `asideClassName` / `bodyClassName` / `headerClassName` / `footerClassName` / `toolbarClassName` | string                        | —             | `headerClassName` 样式化标题栏（title+subTitle+remark）；`header` slot 区由 `toolbarClassName` 样式化 |

无事件。移动端 aside 自动折叠为 Sheet（菜单按钮触发）；空 aside 不渲染占位。

### container

> 源码：`packages/flux-renderers-basic/src/container.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

Regions：`header` / `body` / `footer`。

| 属性                                                    | 类型                                                | 默认值           | 说明                                                                       |
| ------------------------------------------------------- | --------------------------------------------------- | ---------------- | -------------------------------------------------------------------------- |
| `direction`                                             | `'row' \| 'column'`                                 | `column`（基线） | `"col"`（amis 简写）编译期拒绝，用 `"column"`；未声明时 body 基线即 column |
| `wrap`                                                  | boolean                                             | —                | 换行                                                                       |
| `align`                                                 | `'start' \| 'center' \| 'end' \| 'stretch'`         | —                | 作用于 body slot；`start`/`center`/`end` 会同时输出同名 `justify-*` 类     |
| `gap`                                                   | `number \| string`                                  | —                | 见 §8 头部说明                                                             |
| `responsiveDirection`                                   | `{ sm?, md?, lg?, xl?, "2xl"?: 'row' \| 'column' }` | —                | 断点覆盖方向                                                               |
| `responsiveWrap`                                        | `{ sm?, md?, lg?, xl?, "2xl"?: boolean }`           | —                | 断点覆盖换行                                                               |
| `bodyClassName` / `headerClassName` / `footerClassName` | string                                              | —                | bare 模式下 `bodyClassName` 合并到根                                       |

### 事件（container）

| 事件      | payload                                           | 说明                                                              |
| --------- | ------------------------------------------------- | ----------------------------------------------------------------- |
| `onClick` | `{ type, nativeEvent?, currentTarget?, target? }` | 点击根节点派发；声明后根带 `role="button"` + Enter/Space 键盘通道 |

### flex

> 源码：`packages/flux-renderers-basic/src/flex.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

Regions：`body`（`items` 别名，渲染输出相同）。

| 属性                                     | 类型                                                                             | 默认值            | 说明                                          |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ----------------- | --------------------------------------------- |
| `direction`                              | `'row' \| 'column' \| 'row-reverse' \| 'column-reverse'`                         | `row`（基线）     | 非法值运行时静默降级（schema 契约编译期兜底） |
| `wrap`                                   | boolean                                                                          | —                 |                                               |
| `align`                                  | `'start' \| 'center' \| 'end' \| 'stretch' \| 'baseline'`                        | `stretch`（基线） |                                               |
| `justify`                                | `'start' \| 'center' \| 'end' \| 'between' \| 'around' \| 'evenly'`              | `start`（基线）   |                                               |
| `alignContent`                           | `'start' \| 'center' \| 'end' \| 'between' \| 'around' \| 'evenly' \| 'stretch'` | `stretch`（基线） | 多行交叉轴分布                                |
| `gap`                                    | `number \| string`                                                               | —                 |                                               |
| `responsiveDirection` / `responsiveWrap` | `{ sm?, md?, lg?, xl?, "2xl"? }`                                                 | —                 | 断点覆盖方向（flex 四值）/换行                |

### 事件（flex）

同 container `onClick`（根激活）；`disabled` 为真时点击与键盘通道停用，输出 `data-disabled`。

### grid

> 源码：`packages/flux-renderers-layout/src/grid-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/definitions/grid.ts`

| 属性                          | 类型                                                            | 默认值 | 说明                                                                                                               |
| ----------------------------- | --------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `items`                       | `{ body, colSpan?, rowSpan? }[]`                                | —      | item 的 `body` 是 region；span 归一化 clamp 到有效范围                                                             |
| `columns`                     | `number \| string`                                              | —      | 数字 → `repeat(N, minmax(0,1fr))`；字符串 → 原样 `grid-template-columns`                                           |
| `responsiveColumns`           | `{ sm?, md?, lg? }`                                             | —      | `<768px` → `sm`；`≥768px` → `lg ?? md`；缺省回退 `columns`（运行时 `useIsMobile` 分支，hook 来自 `@nop-chaos/ui`） |
| `gap`                         | `number \| string`                                              | —      |                                                                                                                    |
| `autoFlow`                    | `'row' \| 'column' \| 'dense' \| 'row dense' \| 'column dense'` | —      | 直写 inline style `gridAutoFlow`                                                                                   |
| `alignItems` / `justifyItems` | `'start' \| 'end' \| 'center' \| 'stretch'`                     | —      | 直写 inline style                                                                                                  |

无事件。

### fragment

> 源码：`packages/flux-renderers-basic/src/fragment.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

Regions：`body`。无 UI 输出。

| 属性      | 类型    | 说明                 |
| --------- | ------- | -------------------- |
| `data`    | object  | 给 body 子树绑定数据 |
| `isolate` | boolean | 切断父 scope 继承    |

无事件。

### responsive

> 源码：`packages/flux-renderers-layout/src/responsive-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/definitions/responsive.ts`

| 属性       | 类型                           | 说明                                                                                                                                              |
| ---------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `variants` | `{ key?, min?, max?, body }[]` | 必填。`min`/`max` 为命名断点或 px（min 含、max 不含）；声明顺序取第一个命中者，无命中渲染第一个无 bounds 变体（不存在无 bounds 变体时渲染第一项） |

无事件。根输出 `data-active-variant`（item 缺 `key` 时为下标）。
