# 表单扩展字段

> 覆盖基础/日期/上传之外的表达型与组织型表单字段：`slider`、`rating`、`input-color`、`user-select`、`department-select`、`input-city`、`input-signature`、`verification-code`、`cron-editor`、`button-group-select`、`hidden`。所有字段继承 `BoundFieldSchemaBase`（见 [`../README.md#5-跨组件共性`](../README.md#5-跨组件共性)）；校验见 [`../06-form-validation.md`](../06-form-validation.md)。

---

## Slider 滑块（`slider`）

单值滑块，右侧实时显示当前数值。

> 源码：`packages/flux-renderers-form/src/renderers/slider-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions.ts`

```jsonc
{
  "type": "slider",
  "name": "volume",
  "label": "音量",
  "min": 0,
  "max": 100,
  "step": 5,
}
```

| 属性          | 类型     | 默认值      | 说明                                     |
| ------------- | -------- | ----------- | ---------------------------------------- |
| `min` / `max` | `number` | `0` / `100` | 滑块范围。                               |
| `step`        | `number` | `1`         | 拖动增量；必须 > 0，否则运行期回退为 1。 |

**值类型**：`number`。组件方法：`component:clear`（清为 `undefined`）、`component:reset`（回当前绑定值）、`component:focus`（聚焦滑块拇指）。

## Rating 评分（`rating`）

星级评分，右侧显示数值。

> 源码：`packages/flux-renderers-form/src/renderers/rating-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions.ts`

```jsonc
{
  "type": "rating",
  "name": "score",
  "label": "评分",
  "count": 5,
  "allowHalf": true,
  "allowClear": true,
}
```

| 属性         | 类型      | 默认值 | 说明                             |
| ------------ | --------- | ------ | -------------------------------- |
| `count`      | `number`  | `5`    | 星数（向下取整；非法值回退 5）。 |
| `allowHalf`  | `boolean` | -      | 允许半星。                       |
| `allowClear` | `boolean` | -      | 再次点击当前值可清零。           |

**值类型**：`number`。组件方法：`component:clear` / `component:reset` / `component:focus`。

## InputColor 颜色选择（`input-color`）

色板 + 自由输入的颜色字段。

> 源码：`packages/flux-renderers-form/src/renderers/input-color-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions.ts`

```jsonc
{
  "type": "input-color",
  "name": "themeColor",
  "label": "主题色",
  "valueFormat": "hex",
  "presetColors": ["#1f2937", "#2563eb", "#16a34a"],
}
```

| 属性           | 类型                | 默认值 | 说明                                                                    |
| -------------- | ------------------- | ------ | ----------------------------------------------------------------------- |
| `valueFormat`  | `"hex"` \| `"rgba"` | `hex`  | 提交格式：`hex`（丢弃透明度）或保留透明度的 `rgba(r, g, b, a)` 字符串。 |
| `presetColors` | `string[]`          | -      | 输入框上方展示的预设色板（非字符串条目丢弃）。                          |

**值类型**：`string`。组件方法：`component:clear` / `component:reset` / `component:focus`。

## UserSelect 人员选择（`user-select`）

基于组织数据协议的树形人员选择器（弹层面板：层级浏览 + 搜索 + 已选回显）。协议全文见 `docs/architecture/org-data-source-protocol.md`；data 契约见下方「组织数据协议」。

> 源码：`packages/flux-renderers-form/src/renderers/org/org-select-control.tsx` · 契约：`packages/flux-renderers-form/src/renderers/org/org-renderer-definitions.ts`

```jsonc
{
  "type": "user-select",
  "name": "owners",
  "label": "负责人",
  "multiple": true,
  "sourceChildren": {
    "action": "ajax",
    "args": {
      "url": "/api/org/children?nodeId=${orgNodeId}&page=${orgPage}&pageSize=${orgPageSize}",
    },
  },
  "sourceSearch": {
    "action": "ajax",
    "args": { "url": "/api/org/search?q=${searchQuery}" },
  },
  "sourceResolve": {
    "action": "ajax",
    "args": { "url": "/api/org/resolve?ids=${orgValues}" },
  },
}
```

| 属性              | 类型                      | 默认值     | 说明                                                                                                               |
| ----------------- | ------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| `options`         | `OrgNode[]`               | -          | 静态节点（宽容解析，见协议节）；提供时根层不发起请求。                                                             |
| `sourceChildren`  | ActionSchema              | -          | 懒加载一层子节点；scope 注入 `orgNodeId`（根为 `""`）/`orgDepth`/`orgPage`/`orgPageSize`。                         |
| `sourceSearch`    | ActionSchema              | -          | 关键字平铺搜索；scope 注入 `searchQuery`/`orgPage`/`orgPageSize`（300ms 防抖）。缺省时退化为本地 `name` 包含匹配。 |
| `sourceResolve`   | ActionSchema              | -          | 回显解析：未加载的已选值经它换回完整节点；scope 注入 `orgValues`（id 数组）。                                      |
| `multiple`        | `boolean`                 | -          | 多选（chips 展示）。                                                                                               |
| `searchable`      | `boolean`                 | `true`     | 搜索框（默认开启，`false` 关闭）。                                                                                 |
| `clearable`       | `boolean`                 | -          | 显示清除按钮。                                                                                                     |
| `searchMergeMode` | `"append"` \| `"replace"` | `append`   | 远程搜索结果与本地匹配的合并方式。                                                                                 |
| `selectableTypes` | `string[]`                | `['user']` | 可选节点 `type`；不匹配的节点可见可导航但不可选，无 `type` 节点恒可选。                                            |
| `pageSize`        | `number`                  | `50`       | 注入 `orgPageSize` 的分页大小。                                                                                    |
| `extraParams`     | `object`                  | -          | 注入每次请求 scope 的额外参数；字符串值为 form 作用域表达式，键可覆盖协议变量。                                    |

**值类型**：节点 `id`（单选 `string`/`undefined`，多选 `string[]`/`[]`）。组件方法：`component:clear` / `component:reset` / `component:focus` / `component:open`。

## DepartmentSelect 部门选择（`department-select`）

与 `user-select` 同一套属性与面板，仅默认可选类型不同（`selectableTypes` 默认 `['department']`）：

> 源码：`packages/flux-renderers-form/src/renderers/org/org-select-control.tsx` · 契约：`packages/flux-renderers-form/src/renderers/org/org-renderer-definitions.ts`

```jsonc
{
  "type": "department-select",
  "name": "dept",
  "label": "所属部门",
  "sourceChildren": {
    "action": "ajax",
    "args": { "url": "/api/departments/children?nodeId=${orgNodeId}" },
  },
}
```

## InputCity 省市区级联（`input-city`）

组织协议收窄版：仅层级级联浏览——**没有** `sourceSearch`/`multiple`/`searchable`/`searchMergeMode`（写了会报 unknown-property）。层级深度 `orgDepth`：省 0 / 市 1 / 区 2；协议默认每一层都可选（`selectableTypes` 可收窄）。

> 源码：`packages/flux-renderers-form/src/renderers/org/region-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/org/org-renderer-definitions.ts`

```jsonc
{
  "type": "input-city",
  "name": "region",
  "label": "所在地区",
  "sourceChildren": {
    "action": "ajax",
    "args": { "url": "/api/region/children?nodeId=${orgNodeId}" },
  },
  "sourceResolve": {
    "action": "ajax",
    "args": { "url": "/api/region/resolve?ids=${orgValues}" },
  },
}
```

| 属性                                                                                                          | 类型           | 默认值 | 说明                                  |
| ------------------------------------------------------------------------------------------------------------- | -------------- | ------ | ------------------------------------- |
| `options` / `sourceChildren` / `sourceResolve` / `clearable` / `selectableTypes` / `pageSize` / `extraParams` | 同 user-select | -      | 收窄后的组织协议属性（无搜索/多选）。 |

**值类型**：选中节点 `id`（单选）。组件方法：`component:clear` / `component:reset` / `component:focus` / `component:open`。

### 组织数据协议（user-select / department-select / input-city 共用）

- **节点**：`{ id|value, name|label, type?, disabled?, disabledTip?, leaf?, children?, ...其余字段并入 extra }`；非对象条目丢弃；`leaf: true` 展开时不再发子节点请求。
- **响应**：裸数组按 `{ nodes }` 处理；标准信封 `{ nodes, total?, hasMore? }`。
- **翻页终止**：按序判定 `hasMore === false` → `total` 达到 → 空页 → 整页 id 重复（防服务端不发分页标记）。
- **合并**：同 id 节点后来者覆盖。

## InputSignature 手写签名（`input-signature`）

签名画布，值为画布位图的 PNG data URL；零笔画 ⇔ `undefined`（画/撤销到空/清除殊途同归）。

> 源码：`packages/flux-renderers-form/src/renderers/signature-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/signature-renderer-definitions.ts`

```jsonc
{
  "type": "input-signature",
  "name": "sign",
  "label": "签字",
  "required": true,
  "penColor": "#1f2937",
  "height": 160,
}
```

| 属性              | 类型      | 默认值    | 说明                                    |
| ----------------- | --------- | --------- | --------------------------------------- |
| `penColor`        | `string`  | `#1f2937` | 笔画颜色（CSS 颜色串）。                |
| `penWidth`        | `number`  | `2`       | 笔画宽度（CSS px；> 0，否则回退 2）。   |
| `height`          | `number`  | `160`     | 画布高度（CSS px；> 0，否则回退 160）。 |
| `backgroundColor` | `string`  | `#ffffff` | 画布底色（渲染在笔画下并导出进 PNG）。  |
| `clearable`       | `boolean` | `true`    | 工具栏显示清除按钮（`false` 关闭）。    |

组件方法：`component:clear`（清笔画并提交 `undefined`）、`component:reset`、`component:undo`（撤销最后一笔）、`component:export`（导出当前签名为 PNG data URL，空画布返回 `undefined`）。

## VerificationCode 验证码（`verification-code`）

OTP 分格输入（基于 ui `InputOTP`）。值不变式：输入长度 < `length` ⇔ 值为 `undefined`——凑满一格才提交，回删立即回落为 `undefined`，不保留残码。

> 源码：`packages/flux-renderers-form/src/renderers/verification-code-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/verification-renderer-definitions.ts`

```jsonc
{
  "type": "verification-code",
  "name": "otp",
  "label": "验证码",
  "length": 6,
}
```

| 属性     | 类型      | 默认值 | 说明                             |
| -------- | --------- | ------ | -------------------------------- |
| `length` | `number`  | `6`    | 格数；非正整数回退 6（无上限）。 |
| `masked` | `boolean` | -      | 已输入字符半透明打码显示。       |

组件方法：`component:clear`（清码并提交 `undefined`）、`component:reset`、`component:focus`（聚焦第一格）。

## CronEditor 定时计划（`cron-editor`）

cron 表达式编辑字段。值为 `CronScheduleValue` 对象：`{ cron: string, repeat?: { every, unit: 'day'|'week', anchor? }, range?: { start?, end?, count? } }`——`cron` 是本体，`repeat`/`range` 是 cron 表达不了的配套结构（编辑只覆写 `cron` 键并透传保留）。

> 源码：`packages/flux-renderers-form/src/renderers/cron-editor-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/cron-editor-renderer-definitions.ts`

```jsonc
{
  "type": "cron-editor",
  "name": "schedule",
  "label": "执行计划",
  "mode": "visual",
  "showPreview": true,
  "previewCount": 5,
  "clearable": true,
}
```

| 属性           | 类型                                    | 默认值   | 说明                                                                                                                                                             |
| -------------- | --------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`         | `"visual"` \| `"text"`                  | `visual` | 初值模式：分段编辑器 / 原始表达式；用户可在两种模式间切换。注意此 `mode` 与表单布局 `mode` 同名不同义（`flux-types` 的继承窄化未反映本值域，以本表与源码为准）。 |
| `showPreview`  | `boolean`                               | `true`   | 显示下次触发时间预览列表。                                                                                                                                       |
| `previewCount` | `number`                                | `5`      | 预览条数（收敛到 1-20）。                                                                                                                                        |
| `clearable`    | `boolean`                               | `false`  | 显示清除按钮（text 模式下清空文本同样清值）。                                                                                                                    |
| `showRepeat`   | `boolean`                               | `true`   | 显示「重复周期」（每 N 天/周 + 锚点）区块。                                                                                                                      |
| `showRange`    | `boolean`                               | `true`   | 显示「重复范围」（起止/次数）区块。                                                                                                                              |
| `presets`      | `{ label, value: CronScheduleValue }[]` | 内置预设 | 覆盖内置常用预设列表。                                                                                                                                           |

组件方法：`component:clear`（清值，提交 `undefined`）、`component:reset`、`component:focus`（聚焦当前模式的主输入）。

## ButtonGroupSelect 按钮组选择（`button-group-select`）

按钮组形态的单/多选字段：单选等价 radio-group（按钮形态），多选等价 checkbox-group（按钮形态）；选中项为实心按钮，未选中为描边按钮。

> 源码：`packages/flux-renderers-form/src/renderers/button-group-select-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`

```jsonc
{
  "type": "button-group-select",
  "name": "size",
  "label": "尺寸",
  "options": [
    { "label": "S", "value": "s" },
    { "label": "M", "value": "m" },
    { "label": "L", "value": "l" },
  ],
}
```

| 属性                 | 类型                                                          | 默认值       | 说明                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`            | `{ label, value, disabled? }[]` / `${scopeVar}` / source 绑定 | -            | 选项列表；`value` 须为 `string`/`number`/`boolean`，非法条目丢弃。                                                                                         |
| `optionsSourceState` | -                                                             | -            | `options` 走 source 绑定（`{ "type": "source", ... }`）时的瞬态通道（`loading`/`error`）：加载中禁用交互并显示 loading，错误显示在控件下方；一般无需手写。 |
| `dict`               | `string`                                                      | -            | 字典名（经宿主 `env.loadDict`，同 `select.dict`）；与 `options` 同时提供时字典优先。                                                                       |
| `multiple`           | `boolean`                                                     | -            | 多选。                                                                                                                                                     |
| `direction`          | `"horizontal"` \| `"vertical"`                                | `horizontal` | 排列方向。                                                                                                                                                 |

**值类型**：单选为选项原始 `value`，多选为 `value[]`。组件方法：`component:focus`。

## Hidden 隐藏字段（`hidden`）

不渲染可见控件，仅以 `<input type="hidden">` 存在于表单数据中；用于随表单提交固定值或上游透传值。

> 源码：`packages/flux-renderers-form/src/renderers/hidden-renderer.tsx`（注册契约同文件）

```jsonc
{
  "type": "hidden",
  "name": "source",
  "value": "wizard",
}
```

| 属性                | 类型                                             | 默认值 | 说明                                     |
| ------------------- | ------------------------------------------------ | ------ | ---------------------------------------- |
| `value`             | `string` \| `number` \| `boolean`                | -      | 写入表单数据的值。                       |
| `hiddenFieldPolicy` | `{ validateWhenHidden?, clearValueWhenHidden? }` | -      | 隐藏字段策略；也可写在 form 上统一配置。 |

默认隐藏字段不参与校验（`validateWhenHidden` 默认 false）、隐藏时不清值（`clearValueWhenHidden` 默认 false）。
