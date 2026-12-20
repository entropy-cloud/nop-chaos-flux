# Breadcrumb 面包屑

> NAV-04 · 导航 · 平台 W/M · kind primitive · valueKind none · a11y `nav`
> 继承：BaseProps、A11yProps

## 用途

显示当前位置的层级路径，并提供向上导航。它是辅助导航，不替代主菜单。

## 值模型

无值。`items` 是路径数据。

## 属性

| 属性          | 类型                    | 默认          | 说明               |
| ------------- | ----------------------- | ------------- | ------------------ |
| `items`       | `BreadcrumbItem[]`      | `*`           | 路径项。           |
| `separator`   | `ReactNode`             | `/`           | 分隔符。           |
| `maxItems`    | `number`                | `0`（不限）   | 超过时折叠中间项。 |
| `expandable`  | `boolean`               | `true`        | 折叠后可展开。     |
| `home`        | `ReactNode`             | —             | 首页入口。         |
| `back`        | `boolean`               | 移动端 `true` | 显示返回上一级。   |
| `onItemClick` | `(item, index) => void` | —             | 自定义导航。       |

```ts
interface BreadcrumbItem {
  key?: string;
  label: ReactNode;
  href?: string;
  icon?: ReactNode;
  onClick?: () => void;
}
```

## 事件

`onItemClick`、`onExpand`。

## 插槽

`separator`、`item`、`collapsed`、`home`、`back`。

## 状态与变体

`default`、`collapsed`、`withHome`、`withBack`、`mobile`。

## 键盘与可访问性

- `nav` + `aria-label="面包屑"`；`ol/li` 结构；分隔符 `aria-hidden`。
- 最后一项 `aria-current="page"`，不可点击。
- 折叠按钮有可访问名，展开后保持焦点位置。

## 平台适配

- 移动端显示“返回 + 当前页”，中间层级折叠到菜单。
- 长路径可横向滚动，不挤压主内容。

## 组合与相关控件

- 页面头部 → `Page.breadcrumb`。
- 返回按钮 → `Page.back`。
- 站点导航 → `Menu`。

## 反例与边界

- 不用面包屑替代主菜单。
- 不把当前页做成链接。
- 不在层级不真实时伪造面包屑。
