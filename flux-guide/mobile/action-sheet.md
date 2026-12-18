# 底部弹层（`action-sheet` / `number-keyboard`）

> 两个底部弹层组件：`action-sheet` 自带触发按钮 + 选项面板（列表/宫格）；`number-keyboard` 是受控虚拟数字键盘（`open` prop 控制显隐），用于替代系统键盘的支付/验证码输入场景。

## action-sheet 最小示例

> 源码：`packages/flux-renderers-mobile/src/action-sheet.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-aux.ts`

```jsonc
{
  "type": "action-sheet",
  "triggerText": "更多操作",
  "title": "请选择",
  "items": [
    { "label": "编辑", "value": "edit" },
    { "label": "删除", "value": "delete" },
    { "label": "置顶（不可用）", "value": "top", "disabled": true },
  ],
  "onSelect": {
    "action": "showToast",
    "args": { "level": "info", "message": "${label}" },
  },
}
```

### action-sheet Props

| 属性          | 类型                          | 默认值       | 说明                                                    |
| ------------- | ----------------------------- | ------------ | ------------------------------------------------------- |
| `triggerText` | string                        | —            | 触发按钮文案                                            |
| `title`       | string                        | —            | 弹层顶部标题（通用属性，本组件中渲染为面板标题）        |
| `items`       | `{label, value, disabled?}[]` | —            | 选项列表；`disabled: true` 的条目置灰且不可选           |
| `display`     | `"list" \| "grid"`            | `list`       | 展示形态；`grid` 为 4 列宫格                            |
| `cancelText`  | string                        | i18n「取消」 | 底部取消按钮文案                                        |
| `closeOnMask` | boolean                       | `true`       | 点击遮罩关闭（走 `onCancel`）；Esc 关闭同步受此开关控制 |
| `disabled`    | boolean                       | `false`      | 禁用触发按钮                                            |

### action-sheet 事件

| 事件       | payload                                   | 说明                                                                       |
| ---------- | ----------------------------------------- | -------------------------------------------------------------------------- |
| `onSelect` | `{ type: "select", index, value, label }` | 点击可用条目后派发并关闭；payload 注入动作 args（`${value}` / `${label}`） |
| `onCancel` | `{ type: "cancel" }`                      | 取消按钮 / 遮罩 / Esc 关闭时派发                                           |

## number-keyboard 最小示例

> 源码：`packages/flux-renderers-mobile/src/number-keyboard.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts`

```jsonc
{
  "type": "number-keyboard",
  "open": "${kbOpen}",
  "randomOrder": true,
  "onKey": {
    "action": "setValue",
    "args": { "path": "pin", "value": "${pin}${value}" },
  },
  "onConfirm": { "action": "setValue", "args": { "path": "kbOpen", "value": false } },
}
```

### number-keyboard Props

| 属性              | 类型    | 默认值  | 说明                                                                              |
| ----------------- | ------- | ------- | --------------------------------------------------------------------------------- |
| `open`            | boolean | `false` | 受控显隐；确认/遮罩/Esc 关闭后宿主需写回 `open=false`，宿主再翻 `open` 会重新同步 |
| `decimal`         | boolean | `true`  | `false` 时不渲染小数点键                                                          |
| `randomOrder`     | boolean | `false` | 防窥乱序：每次打开对数字键 1–9 Fisher-Yates 重排（键集不变，0 固定末行）          |
| `confirmDisabled` | boolean | `false` | 确认键禁用态                                                                      |
| `disabled`        | boolean | `false` | 禁用所有按键与确认                                                                |
| `title`           | string  | —       | 通用属性；编译器接受但当前实现未渲染                                              |

### number-keyboard 事件

| 事件        | payload                        | 说明                                                                                                   |
| ----------- | ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `onKey`     | `{ type: "key", key, value? }` | 数字/小数点/delete 按键各派发一次；delete 省略 `value`；payload 注入动作 args（`${key}` / `${value}`） |
| `onConfirm` | `{ type: "confirm" }`          | 确认键派发后自动关闭（`confirmDisabled` / `disabled` 时不派发）                                        |
| `onCancel`  | `{ type: "cancel" }`           | 遮罩或 Esc 关闭时派发                                                                                  |

## 进阶

- **弹层壳一致**：两者共用同一弹层模式——全局 z-index 坐席、打开期间锁定页面滚动、`nop-safe-bottom` 安全区内边距、Esc 关闭 + 焦点陷阱。
- **键盘不写表单**：`number-keyboard` 只派发事件，不直接写表单字段；写值由 `onKey`/`onConfirm` 动作完成（`wheel-picker` 家族才内置 `name` 写值）。
- **选中即关**：`action-sheet` 的 `onSelect` 派发后面板关闭；`disabled` 条目点击无效果。
