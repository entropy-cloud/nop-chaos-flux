# Link 链接

> ACT-02 · 操作 · 平台 W/M · kind primitive · valueKind none · a11y `link`
> 继承：BaseProps、ActionProps、A11yProps

## 用途

导航到另一个位置，或执行一个“看起来是链接”的轻量动作。它是锚点语义，不是按钮语义。

## 值模型

无值。

## 属性

### 继承

- `ActionProps`：`onClick`、`href`、`target`、`tooltip`。
- `BaseProps`。

### 专有

| 属性        | 类型                                       | 默认                         | 说明                                        |
| ----------- | ------------------------------------------ | ---------------------------- | ------------------------------------------- |
| `href`      | `string`                                   | `*`                          | 目标地址；必填，除非提供 `onClick`。        |
| `target`    | `string`                                   | —                            | 浏览上下文；外链默认 `_blank`。             |
| `rel`       | `string`                                   | 外链 `'noopener noreferrer'` | 链接关系。                                  |
| `external`  | `boolean`                                  | `false`                      | 外链：加图标并设置安全 `rel`。              |
| `underline` | `'auto' \| 'always' \| 'hover' \| 'never'` | `'auto'`                     | 下划线策略。                                |
| `variant`   | `'inline' \| 'standalone'`                 | `'inline'`                   | 行内或独立链接。                            |
| `tone`      | `Tone`                                     | `'primary'`                  | 语义色。                                    |
| `disabled`  | `boolean`                                  | `false`                      | 渲染为不可导航文本；保留语义或改为 `span`。 |

## 事件

| 事件         | 载荷            | 说明                                   |
| ------------ | --------------- | -------------------------------------- |
| `onNavigate` | `(href, event)` | 导航前；可 `preventDefault` 接管路由。 |
| `onClick`    | `(event)`       | 点击；无 `href` 时的动作入口。         |

## 插槽

`default`（文本）、`icon`、`externalIcon`。

## 状态与变体

- 状态：`idle`、`hover`、`focus-visible`、`visited`（可选）、`disabled`。
- `external` 只影响图标与 `rel`，不改变行为。
- 无 `href` 且有 `onClick` 时渲染 `button` 语义，但视觉仍是链接；这是唯一允许的“链接式按钮”。

## 键盘与可访问性

- 原生 `a[href]`；Enter 激活。
- 文本必须描述目标；禁止“点击这里”。
- 新窗口打开必须提示（图标 + 可访问名）。
- `disabled` 时不用 `href="#"`；移除 `href` 并设置 `aria-disabled`。

## 平台适配

- Mobile：触控目标至少 44×44；行内链接用足够行高与间距。
- 外链在移动端优先交给系统浏览器。

## 组合与相关控件

- 命令 → `Button`。
- 面包屑末项不是链接 → `Breadcrumb`。
- 文档内跳转 → `Anchor` 模式（`Menu` + `Sticky`）。

## 反例与边界

- 不用 `Link` 触发“保存”“删除”等命令。
- 不用 `href="javascript:void(0)"`。
- 不把整段复杂内容塞进链接的可访问名。
