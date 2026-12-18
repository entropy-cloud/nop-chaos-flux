# Steps & Timeline 过程展示

> `steps` 是轻量进度指示器（点击可切换当前步，但不拥有提交流程）；`timeline` 是事件时间线（展示为主，可选受控高亮）。多步提交流程用 `wizard`（见 `wizard.md`）。

## Steps

> 源码：`packages/flux-renderers-layout/src/steps-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/process-display-definitions.ts`

### 最小示例

```json
{
  "type": "steps",
  "value": "${currentStep}",
  "items": [
    { "key": "submit", "title": "提交申请", "description": "填写基本信息" },
    { "key": "review", "title": "审核中", "description": "等待管理员审核" },
    { "key": "done", "title": "已完成", "description": "流程结束" }
  ]
}
```

### 显式状态

`status` 显式声明优先于由当前步派生的 finish/process/wait：

```json
{
  "type": "steps",
  "value": "review",
  "items": [
    { "key": "submit", "title": "提交申请", "status": "finish" },
    { "key": "review", "title": "审核中", "status": "process" },
    { "key": "done", "title": "已完成", "status": "wait" }
  ]
}
```

### Props

| 属性             | 类型                                 | 默认值         | 说明                                                                           |
| ---------------- | ------------------------------------ | -------------- | ------------------------------------------------------------------------------ |
| `items`          | `StepsItemSchema[]`                  | —              | 必填。纯数据项：`{ value?, key?, title, description?, status?, disabled? }`    |
| `value`          | `string \| number`                   | —              | 当前步 key/value；无 key 命中的数字按索引（clamp）                             |
| `defaultValue`   | `string \| number`                   | —              | `value` 未提供时的初始值                                                       |
| `valueOwnership` | `'local' \| 'controlled' \| 'scope'` | `'local'`      | 当前步值归属；`scope` 需配 `valueStatePath`，缺 path 降级 local 并给开发态警告 |
| `valueStatePath` | string                               | —              | scope 模式读写路径                                                             |
| `orientation`    | `'horizontal' \| 'vertical'`         | `'horizontal'` |                                                                                |

通用属性见 `../README.md#5-跨组件共性`。

### 事件

| 事件       | payload                         | 说明                                                              |
| ---------- | ------------------------------- | ----------------------------------------------------------------- |
| `onChange` | `{ value, stepIndex, stepKey }` | 点击步骤派发（整步为点击热区；disabled 步与根 `disabled` 不派发） |

### 进阶

- 当前步解析链：`value` 按 `item.value ?? item.key` 匹配 → 数字（含数字字符串）按索引 clamp → `defaultValue` → **0（回退首项）**。
- `status` 取值 `'wait' | 'process' | 'finish' | 'error'`；finish/error 指示器为图标，未完成步显示序号。
- `statusPath` 不属于 `steps`（属 `wizard`）；steps 的当前步状态由 `value` 派生。

## Timeline

> 源码：`packages/flux-renderers-layout/src/timeline-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/process-display-definitions.ts`

### 最小示例

```json
{
  "type": "timeline",
  "mode": "left",
  "items": [
    {
      "time": "2024-01-15 10:00",
      "title": "创建订单",
      "detail": "订单 #12345",
      "icon": "file-plus"
    },
    { "time": "2024-01-15 10:05", "title": "付款成功", "icon": "check-circle", "level": "success" },
    { "time": "2024-01-16 14:00", "title": "已发货", "icon": "truck", "level": "primary" },
    { "time": "2024-01-18 09:30", "title": "已签收", "icon": "package", "level": "success" }
  ]
}
```

### 水平 / 倒序 / 受控高亮

```jsonc
// 水平交替布局
{ "type": "timeline", "orientation": "horizontal", "mode": "alternate", "items": [{ "time": "Q1", "title": "需求评审" }] }

// 倒序（最新在上）
{ "type": "timeline", "reverse": true, "items": [{ "time": "2024-06-01", "title": "最新事件" }] }
```

`value` 驱动当前事件高亮，点击事件项 seek（声明 `onChange` 后条目才可点）：

```json
{
  "type": "timeline",
  "value": "${playback.currentStep}",
  "valueOwnership": "scope",
  "valueStatePath": "playback.currentStep",
  "onChange": {
    "action": "setValue",
    "args": { "path": "playback.currentStep", "value": "${event.value}" }
  },
  "items": [
    { "value": "turn-1", "time": "09:00", "title": "用户发起请求" },
    { "value": "turn-2", "time": "09:01", "title": "策略拦截", "level": "error" },
    { "value": "turn-3", "time": "09:02", "title": "重试成功", "level": "success" }
  ]
}
```

### Props

| 属性             | 类型                                 | 默认值       | 说明                                                                                              |
| ---------------- | ------------------------------------ | ------------ | ------------------------------------------------------------------------------------------------- |
| `items`          | `TimelineItemSchema[]`               | —            | 必填。纯数据项：`{ value?, time?, title?, detail?, icon?, level? }`；字段缺失逐项降级，不中断渲染 |
| `value`          | `string \| number`                   | —            | 当前事件 item `value`（steps 的 key 别名在 timeline 不存在；数字/数字串按索引 clamp），驱动高亮   |
| `defaultValue`   | `string \| number`                   | —            | `value` 未命中时的回退值（每次渲染都参与解析链，非 seed-only）                                    |
| `valueOwnership` | `'local' \| 'controlled' \| 'scope'` | `'local'`    | 同 steps                                                                                          |
| `valueStatePath` | string                               | —            | scope 模式读写路径                                                                                |
| `mode`           | `'left' \| 'right' \| 'alternate'`   | `'left'`     | 内容相对轴的位置                                                                                  |
| `orientation`    | `'horizontal' \| 'vertical'`         | `'vertical'` |                                                                                                   |
| `reverse`        | `boolean`                            | `false`      | 倒序渲染                                                                                          |

### 事件

| 事件       | payload                  | 说明                                                                                                                                                                           |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `onChange` | `{ value, index, item }` | 点击事件项 seek。声明后才可点（`data-clickable` + Enter/Space，根 `disabled` 同样禁点）；`value` 为 item value（无 value 用索引），`index` 为逻辑序索引，`item` 为完整条目数据 |

### 进阶

- 当前事件解析链：`value` 按 `item.value` 匹配 → 数字按索引 clamp → `defaultValue` → **无高亮**（不回退首项，与 steps 的 →0 兜底不同，见 `docs/components/timeline/design.md`）。
- `level` 取值 `'default' | 'primary' | 'success' | 'warning' | 'error' | 'info'`，非法值回退 `'primary'`。
- 播放/暂停计时器不内置：宿主用 `setValue` 递增 `valueStatePath` 驱动（timeline 不拥有 playback）；进度条展示配 `progress`。
