# TabBar 标签栏

> NAV-08 · 导航 · 平台 M · kind primitive · valueKind scalar · a11y `navigation`
> 继承：BaseProps、PlatformProps、A11yProps

## 用途

移动端底部主导航：首页、消息、工作台、我的。它是应用级导航，不是内容标签页（`Tabs`）。

## 值模型

`string`，当前路由/标签 key。空值表示无激活项（不推荐）。

## 属性

| 属性           | 类型                          | 默认    | 说明                   |
| -------------- | ----------------------------- | ------- | ---------------------- |
| `items`        | `TabBarItem[]`                | `*`     | 2–5 个导航项。         |
| `value`        | `string`                      | —       | 受控激活项。           |
| `defaultValue` | `string`                      | 第一项  | 非受控。               |
| `onChange`     | `(key: string, item) => void` | —       | 切换。                 |
| `fixed`        | `boolean`                     | `true`  | 固定在底部。           |
| `safeArea`     | `boolean`                     | `true`  | 消费底部安全区。       |
| `raisedKey`    | `string`                      | —       | 凸起的主操作。         |
| `hidden`       | `boolean`                     | `false` | 隐藏（如全屏编辑时）。 |
| `badgeMax`     | `number`                      | `99`    | 徽标上限。             |
| `haptic`       | `boolean`                     | `false` | 切换触觉反馈。         |

```ts
interface TabBarItem {
  key: string;
  label: ReactNode;
  icon: ReactNode;
  activeIcon?: ReactNode;
  badge?: number | string | ReactNode;
  dot?: boolean;
  disabled?: boolean;
  href?: string;
}
```

## 事件

`onChange`、`onItemClick`。

## 插槽

`icon`、`label`、`badge`、`raised`。

## 状态与变体

`default`、`fixed`、`raised`、`hidden`、`withBadge`、`withDot`。

## 键盘与可访问性

- `nav` + `ul/li`；每项是链接或按钮；当前项 `aria-current="page"`。
- 不使用 `tablist`，除非它真的切换同页面板。
- 图标需要文本标签；徽标需要“n 条未读”的可访问名。
- 凸起按钮不能是唯一入口；必须有同功能的其他路径。

## 平台适配

- 仅移动端；安全区；横屏可收起或保持。
- 键盘弹起时隐藏或上移（由 `avoidKeyboard` 决定）。
- 2–5 项；超过 5 项用“更多”。

## 组合与相关控件

- 内容切换 → `Tabs`。
- 侧边导航 → `Menu`。
- 应用壳 → `Page` + `TabBar`。

## 反例与边界

- 不用底部标签栏承载表单提交。
- 不在桌面端使用。
- 不把徽标当唯一未读信息。
