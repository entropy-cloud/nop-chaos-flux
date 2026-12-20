# Page 页面

> LAY-01 · 布局 · 平台 W/M · kind layout · valueKind none · a11y `banner + navigation + main + contentinfo`
> 继承：BaseProps、LayoutProps、PlatformProps

## 用途

页面骨架：标题、描述、面包屑、操作区、内容区、页脚、侧栏，以及移动端的返回/导航。它负责地标与标题层级，不负责具体业务内容。

## 值模型

无值。

## 属性

### 继承

- `LayoutProps`、`PlatformProps`。

### 专有

| 属性           | 类型                           | 默认     | 说明                          |
| -------------- | ------------------------------ | -------- | ----------------------------- |
| `title`        | `ReactNode`                    | —        | 页面标题，渲染为 `h1`。       |
| `description`  | `ReactNode`                    | —        | 标题下的说明。                |
| `breadcrumb`   | `BreadcrumbProps \| ReactNode` | —        | 面包屑。                      |
| `actions`      | `ReactNode`                    | —        | 主操作区。                    |
| `header`       | `ReactNode`                    | —        | 自定义头部（覆盖 title 区）。 |
| `content`      | `ReactNode`                    | children | 主内容。                      |
| `footer`       | `ReactNode`                    | —        | 页脚。                        |
| `sidebar`      | `ReactNode`                    | —        | 侧栏；移动端默认抽屉。        |
| `tabs`         | `TabsProps`                    | —        | 页面级标签页。                |
| `back`         | `boolean \| ReactNode`         | `false`  | 返回入口；移动端默认显示。    |
| `onBack`       | `() => void`                   | —        | 返回回调。                    |
| `stickyHeader` | `boolean`                      | `false`  | 头部吸顶。                    |
| `padded`       | `boolean`                      | `true`   | 内容区内边距。                |
| `maxWidth`     | `number \| string`             | —        | 内容最大宽度。                |
| `loading`      | `boolean`                      | `false`  | 整页加载。                    |
| `status`       | `Status`                       | `'idle'` | 页面状态。                    |

## 事件

`onBack`、`onTabChange`。

## 插槽

`header`、`title`、`description`、`breadcrumb`、`actions`、`content`、`footer`、`sidebar`、`tabs`。

## 状态与变体

`default`、`withSidebar`、`withTabs`、`loading`、`error`、`empty`、`fullscreen`。移动端头部含返回与安全区。

## 键盘与可访问性

- `header`、`nav`（面包屑/侧栏）、`main`、`footer` 地标；一个页面只有一个 `h1`。
- 提供“跳到主内容”的 `SkipLink`；主内容有 `id` 与 `tabindex="-1"`。
- 头部吸顶不遮挡焦点：聚焦元素自动滚入可视区。
- 侧栏抽屉是 `dialog` 语义，焦点陷阱与归还。

## 平台适配

- Mobile：顶部栏（返回、标题、右侧动作）+ 内容 + 可选底部 `TabBar`；消费安全区。
- Web：支持侧栏与多列；窄屏侧栏转抽屉。
- `stickyHeader` 与 `Toolbar.sticky` 不叠加。

## 组合与相关控件

- 列表页 → `Page + SearchForm + Table`。
- 详情页 → `Page + Descriptions + Tabs`。
- 仪表盘 → `Page + Grid`。
- 设置页 → `SettingsPage` 模式。

## 反例与边界

- 不用多个 `Page` 嵌套；子区域用 `Container`/`Card`。
- 不用 `h2` 伪造页面标题。
- 不在 `Page` 里重复全局导航；全局导航属于应用壳。
