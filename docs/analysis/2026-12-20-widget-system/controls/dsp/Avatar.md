# Avatar 头像

> DSP-04 · 展示 · 平台 W/M · kind display · valueKind none · a11y `img` 或装饰
> 继承：BaseProps

## 用途

用户或实体头像；`maxCount` 时表达头像组：审批人、参与者、协作者。

## 值模型

无值。`src`、`name`、`items` 是展示数据。

## 属性

| 属性       | 类型                                        | 默认         | 说明                             |
| ---------- | ------------------------------------------- | ------------ | -------------------------------- |
| `src`      | `string`                                    | —            | 图片地址。                       |
| `alt`      | `string`                                    | `name`       | 替代文本；有 `src` 时必填。      |
| `name`     | `string`                                    | —            | 名称；用于首字母回退与可访问名。 |
| `icon`     | `ReactNode`                                 | —            | 图标回退。                       |
| `fallback` | `'initials' \| 'icon' \| ReactNode`         | `'initials'` | 加载失败回退。                   |
| `size`     | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'`      | `'md'`       | 尺寸。                           |
| `shape`    | `'circle' \| 'square' \| 'rounded'`         | `'circle'`   | 形状。                           |
| `status`   | `'online' \| 'offline' \| 'busy' \| 'away'` | —            | 在线状态点。                     |
| `items`    | `AvatarItem[]`                              | —            | 头像组。                         |
| `maxCount` | `number`                                    | `3`          | 组内最多显示数；其余显示 `+n`。  |
| `onClick`  | `(item?) => void`                           | —            | 点击。                           |

## 事件

`onClick`、`onError`（图片加载失败）。

## 插槽

`fallback`、`status`、`overflow`。

## 状态与变体

`idle`、`loading`、`error`（回退）、`group`、`withStatus`。

## 键盘与可访问性

- 单头像：有 `src` 时是 `img` + `alt`；回退文本是名称首字母，`aria-hidden` 由外层名称替代。
- 头像组：容器有“参与者，共 n 人”的可访问名；每个头像有名称；`+n` 可展开。
- 可点击头像用按钮语义，不用 `div onClick`。

## 平台适配

- 触控目标 ≥ 44×44（可点击时）。
- 头像组在窄屏减少显示数。

## 组合与相关控件

- 用户选择 → `EntityPicker`。
- 在线状态 → `Badge`。
- 参与者列表 → `List` + `Avatar`。

## 反例与边界

- 无替代文本的 `img`。
- 用头像颜色代表唯一身份。
- 把状态点作为唯一在线信息。
