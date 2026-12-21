# SwipeCell 滑动单元格

> TCH-03 · 触控 · 平台 M · kind primitive · valueKind none · a11y 需菜单替代
> 继承：BaseProps、PlatformProps

## 用途

列表行左右滑动露出操作：删除、归档、标记、置顶。它是行操作的手势层，不是通用拖拽。

## 值模型

无值。`openKey` 是视图状态；操作通过 `onAction(key, action)` 上报。

## 属性

| 属性             | 类型                                         | 默认    | 说明             |
| ---------------- | -------------------------------------------- | ------- | ---------------- |
| `leftActions`    | `SwipeAction[]`                              | `[]`    | 左滑露出的操作。 |
| `rightActions`   | `SwipeAction[]`                              | `[]`    | 右滑露出的操作。 |
| `openKey`        | `string`                                     | —       | 受控打开的项。   |
| `onOpen`         | `(key: string, side) => void`                | —       | 打开。           |
| `onClose`        | `(key: string) => void`                      | —       | 关闭。           |
| `threshold`      | `number`                                     | `0.3`   | 触发比例。       |
| `disabled`       | `boolean`                                    | `false` | 禁用。           |
| `overshoot`      | `boolean`                                    | `true`  | 超出回弹。       |
| `closeOnOutside` | `boolean`                                    | `true`  | 点击外部关闭。   |
| `closeOnScroll`  | `boolean`                                    | `true`  | 滚动时关闭。     |
| `haptic`         | `boolean`                                    | `false` | 触觉反馈。       |
| `onAction`       | `(key: string, action: SwipeAction) => void` | —       | 操作。           |

```ts
interface SwipeAction {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  onClick?: () => void;
  confirm?: string;
  disabled?: boolean;
}
```

## 事件

`onOpen`、`onClose`、`onAction`。

## 插槽

`default`（单元格内容）、`leftActions`、`rightActions`。

## 状态与变体

`closed`、`openLeft`、`openRight`、`dragging`、`disabled`、`confirming`。

## 键盘与可访问性

- 滑动不是唯一入口：必须提供行菜单（`DropdownMenu`/`ContextMenu`）或常显操作按钮。
- 操作按钮可聚焦，有“删除第 n 行”之类的可访问名。
- 打开/关闭用 `aria-live` 播报；危险操作需确认。
- 不拦截列表本身的键盘导航。

## 平台适配

- 仅移动端；与横向滚动容器/轮播做手势仲裁（横向滑动优先给 `SwipeCell`，除非边界）。
- 长按可进入多选，滑动与长按不冲突。
- 删除操作从右滑（主手）正向，危险动作用确认。

## 组合与相关控件

- 列表 → `List` + `SwipeCell`。
- 行操作 → `Table.rowActions`（桌面）。
- 菜单替代 → `ContextMenu`。
- 批量操作 → 多选模式。

## 反例与边界

- 不把关键操作只放在滑动里。
- 不无确认地滑动即删除。
- 不在桌面端强推滑动手势。
