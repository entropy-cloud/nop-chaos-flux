# 滑动单元格（`swipe-cell`）

> 容器型手势组件：列表项左右滑出操作区，点击操作区按钮派发 `onAction` 后自动回弹。方向 `direction` 描述**手指滑动方向**（`left` = 手指左滑，露出 `right` 操作区），不是露出的操作区。

> 源码：`packages/flux-renderers-mobile/src/swipe-cell.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`

## 最小示例

```jsonc
{
  "type": "swipe-cell",
  "right": [
    {
      "type": "button",
      "label": "删除",
      "variant": "destructive",
      "onClick": {
        "action": "ajax",
        "args": { "url": "/api/item/${item.id}", "method": "delete" },
      },
    },
  ],
  "body": [{ "type": "text", "text": "${item.title}" }],
}
```

## Props

| 属性             | 类型                          | 默认值  | 说明                                                                   |
| ---------------- | ----------------------------- | ------- | ---------------------------------------------------------------------- |
| `threshold`      | number                        | `30`    | 滑动判定阈值（px）                                                     |
| `direction`      | `"left" \| "right" \| "both"` | `both`  | 允许的手指方向：`left` 左滑露出 `right` 区，`right` 右滑露出 `left` 区 |
| `closeOnOutside` | boolean                       | `true`  | 点击单元格外部区域自动关闭                                             |
| `disabled`       | boolean                       | `false` | 禁用后不绑定触摸处理                                                   |

通用属性见 `../README.md#5-跨组件共性`。

## 事件

| 事件       | payload          | 说明                                                                                                                                                     |
| ---------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onAction` | `{ type, side }` | 点击已露出操作区内的可交互控件（`button`/`a`/`[role="button"]`/`input`/`select`/`textarea`）时派发，随后自动回弹关闭；payload 注入动作 args（`${side}`） |
| `onOpen`   | `{ type, side }` | 滑动落定为打开时派发                                                                                                                                     |
| `onClose`  | `{ type, side }` | 关闭时派发（外部点击 / 操作点击 / 未达阈值回弹），`side` 为关闭前打开的一侧                                                                              |

`side` 取值：`"open-left"`（`left` 操作区露出）/ `"open-right"`（`right` 操作区露出）。

## 插槽

| 插槽    | 说明                     |
| ------- | ------------------------ |
| `body`  | 主体内容（跟随手势平移） |
| `left`  | 手指右滑露出的操作区     |
| `right` | 手指左滑露出的操作区     |

## 进阶

- **快速滑动也触发**：释放判定 = 静态位移过阈值 OR 甩动（flick/速度投掷）；拖动超过操作区宽度 1.15 倍的过滑动（overswipe）直接触发该区第一个可交互控件的点击（即 onAction + 回弹），区内没有可交互控件时退化为仅打开。
- **循环列表项**：配合 `loop` 使用，操作区按钮的 onClick 里可直接读行作用域变量（`${item.id}`）。
- **a11y**：未露出的操作区带 `inert`，不进 Tab 序与可访问性树；拖拽超过 6px 后抑制"幽灵点击"，避免松手误触 body 内容。
- **系统取消**：`touchcancel`（滚动接管、多指、来电）不视为松手——静默回弹到拖拽前状态，不派发 onOpen/onClose。
- 未配置 `left` / `right` 任何一个区域时，组件退化为纯静态容器，不启用手势。
