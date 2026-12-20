# 滚轮选择家族（`picker-view` / `wheel-picker` / `wheel-date-picker` / `wheel-time-picker` / `wheel-cascader`）

> 五个组件共享同一滚轮内核（拖拽 → 吸附/惯性落定，`packages/flux-renderers-mobile/src/wheel-view.tsx`）：`picker-view` 是内联滚轮（无弹层）；`wheel-picker` / `wheel-date-picker` / `wheel-time-picker` / `wheel-cascader` 是触发按钮 + 底部弹层的表单字段，确认时写表单并派发 `onConfirm`。

## picker-view 最小示例

> 源码：`packages/flux-renderers-mobile/src/picker-view.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`

```jsonc
{
  "type": "picker-view",
  "columns": [
    [
      { "label": "周一", "value": "mon" },
      { "label": "周二", "value": "tue" },
    ],
    [
      { "label": "上午", "value": "am" },
      { "label": "下午", "value": "pm" },
    ],
  ],
  "value": ["mon", "am"],
  "onChange": {
    "action": "setValue",
    "args": { "path": "picked", "value": "${value}" },
  },
}
```

### picker-view Props

| 属性          | 类型                   | 默认值  | 说明                                         |
| ------------- | ---------------------- | ------- | -------------------------------------------- |
| `columns`     | `{label, value}[][]`   | —       | 滚轮列配置；多列为并列独立内核（无级联）     |
| `value`       | `(string \| number)[]` | —       | 受控选中值（按列）；未知值回退到第 0 行      |
| `rowHeight`   | number                 | `44`    | 行高（px）                                   |
| `visibleRows` | number                 | `5`     | 可视行数（视口高 = rowHeight × visibleRows） |
| `disabled`    | boolean                | `false` | 禁用拖拽                                     |

### picker-view 事件

| 事件       | payload                                           | 说明                                                                                             |
| ---------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `onChange` | `{ type: "change", column, index, value, label }` | 单列落定（吸附或惯性）时派发一次；payload 注入动作 args（`${value}` / `${label}` / `${column}`） |

## wheel-picker 最小示例

> 源码：`packages/flux-renderers-mobile/src/wheel-picker.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts`

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "wheel-picker",
      "name": "city",
      "label": "城市",
      "placeholder": "请选择",
      "columns": [
        { "label": "杭州", "value": "hz" },
        { "label": "上海", "value": "sh" },
      ],
    },
  ],
}
```

### wheel-picker Props

| 属性                          | 类型                   | 默认值  | 说明                                                                                                |
| ----------------------------- | ---------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `columns`                     | `{label, value}[][]`   | —       | 滚轮列配置                                                                                          |
| `value`                       | `(string \| number)[]` | —       | 受控选中值（按列）；触发按钮显示对应 label（空格拼接）或 `placeholder`；未知值在滚轮内回退到第 0 行 |
| `placeholder`                 | string                 | —       | 无选中值时的触发按钮文案                                                                            |
| `required`                    | boolean                | `false` | FieldFrame 必填标记                                                                                 |
| `label` / `name` / `disabled` | —                      | —       | FieldFrame 标签 / 表单字段名 / 禁用（见 `../README.md#5-跨组件共性`）                               |

### wheel-picker 事件

| 事件        | payload                              | 说明                                                                                                |
| ----------- | ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `onConfirm` | `{ type: "confirm", value, labels }` | 弹层确认键派发；`value` 为各列选中值数组、`labels` 为各列 label；有 `name` 时先写表单字段再触发校验 |
| `onCancel`  | `{ type: "cancel" }`                 | 取消按钮 / 遮罩 / Esc 关闭（不写值）                                                                |

## wheel-date-picker / wheel-time-picker

> 源码：`packages/flux-renderers-mobile/src/wheel-date-picker.tsx` · `packages/flux-renderers-mobile/src/wheel-time-picker.tsx`（列配置：`packages/flux-renderers-mobile/src/wheel-date-columns.ts`）

日期/时间变体：**纯列配置不同，弹层与确认行为同 `wheel-picker`**（含 `label`/`name`/`placeholder`/`required`/`disabled`、`onConfirm`/`onCancel`、确认写表单）。payload 差异：`onConfirm` 为 `{ type: "confirm", value, labels }`——`value` 是单个字符串（日期 `YYYY-MM-DD` / 时间 `HH:mm`），`labels` 为各列选中 label（年/月/日或时/分）。

| 属性         | 类型   | 默认值       | 说明                                                                |
| ------------ | ------ | ------------ | ------------------------------------------------------------------- |
| `min`        | string | `1900-01-01` | 最小日期 `YYYY-MM-DD`（仅 `wheel-date-picker`）                     |
| `max`        | string | `2100-12-31` | 最大日期 `YYYY-MM-DD`（仅 `wheel-date-picker`）                     |
| `minuteStep` | number | `1`          | 分钟步进（仅 `wheel-time-picker`；非正数按 1 处理）                 |
| `value`      | string | —            | `wheel-date-picker` 为 `YYYY-MM-DD`；`wheel-time-picker` 为 `HH:mm` |

- `wheel-date-picker`：年/月/日三列；列范围固定（年列跨 min–max），**逐选收敛**——改年/月后日列自动收敛到该月天数（闰年/月长）并钳入 min/max；非 `YYYY-MM-DD` 的 `value` 视为空，打开时定位到 min。
- `wheel-time-picker`：时/分两列（时 00–23，分按 `minuteStep` 取点）；`value` 分钟会向下取整到步进网格。

## wheel-cascader 最小示例

> 源码：`packages/flux-renderers-mobile/src/wheel-cascader.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts`

```jsonc
{
  "type": "wheel-cascader",
  "name": "region",
  "label": "所在地区",
  "options": [
    {
      "label": "浙江省",
      "value": "zj",
      "children": [{ "label": "杭州市", "value": "hz" }],
    },
    { "label": "北京市", "value": "bj" },
  ],
  "value": ["zj", "hz"],
}
```

### wheel-cascader Props

| 属性                                       | 类型                          | 默认值 | 说明                                                                                            |
| ------------------------------------------ | ----------------------------- | ------ | ----------------------------------------------------------------------------------------------- |
| `options`                                  | `{label, value, children?}[]` | —      | 级联树；列 n 显示列 n−1 选中项的 children                                                       |
| `value`                                    | `(string \| number)[]`        | —      | 级联选中路径（自根到叶）；完全未知/空路径定位到首个首链，部分前缀可匹配时保留已匹配前缀不重定位 |
| `placeholder`                              | string                        | —      | 触发按钮文案（有选中时显示路径 label，`/` 拼接）                                                |
| `required` / `label` / `name` / `disabled` | —                             | —      | 同 `wheel-picker`                                                                               |

### wheel-cascader 事件

| 事件        | payload                              | 说明                                                                                                    |
| ----------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `onConfirm` | `{ type: "confirm", value, labels }` | 确认派发；`value` / `labels` 是**补全到叶**的完整路径（非叶确认提交其首个后代链）；有 `name` 时先写表单 |
| `onCancel`  | `{ type: "cancel" }`                 | 同 `wheel-picker`                                                                                       |

## 进阶

- **受控写保护**：手势进行中的外部 `value` 写入被抑制，落定后以落点为准；落定动画中的写入会立即打断并对齐到写入值。手势进行中拖拽超边有 rubberband 阻尼（仅视觉，落定按原始位移）。
- **弹层草稿态**：弹层内滚动只改草稿；确认才写表单/派发 onConfirm，取消不落任何值。
- **触摸取消不派发**：系统 `touchcancel` 静默回弹到拖拽前位置，不触发 `onChange`。
- **叶子收敛**：`wheel-cascader` 改父列后所有更深层列重置为该父的首个后代链；叶节点不再产生空尾列。
