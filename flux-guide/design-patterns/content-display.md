# 内容展示组件（Card / Alert / Status / Mapping）

> 本页覆盖状态/容器类展示组件：`card`（卡片容器）、`alert`（反馈提示条）、`status`（业务状态徽标）、`mapping`（值→展示映射）。图文/信息类（`text` / `icon` / `image` 等）见 `content-display-components.md`；操作终态页 `result` 见 `page-templates.md`。
>
> 通用属性见 `../README.md#5-跨组件共性`；动作写法见 `04-action-system.md`。

---

## Card 卡片（`card`）

> 通用卡片容器：可选头部/标题/主体/底部/操作区，可带顶部图片。纯布局分栏用 `container`/`flex`。

> 源码：`packages/flux-renderers-content/src/card.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "card",
  "variant": "default",
  "title": "用户信息",
  "body": [
    { "type": "text", "text": "姓名：张三" },
    { "type": "text", "text": "角色：管理员" },
  ],
  "footer": [
    {
      "type": "button",
      "label": "编辑",
      "onClick": { "action": "showToast", "args": { "message": "编辑" } },
    },
  ],
}
```

### Props

| 属性             | 类型                | 默认值      | 说明                                                 |
| ---------------- | ------------------- | ----------- | ---------------------------------------------------- |
| `variant`        | `'default' \| 'sm'` | `'default'` | 卡片尺寸；非法值回退 default                         |
| `image`          | `string`            |             | 顶部图片 URL（`aspect-video` 裁切，无图不渲染）      |
| `imageClassName` | `string`            |             | 图片附加 className（经 `cn()` 合并，可覆盖默认几何） |

### 插槽

| 插槽      | 作用域参数（`$slot.xxx`） | 说明                                                               |
| --------- | ------------------------- | ------------------------------------------------------------------ |
| `title`   | 无                        | 标题，value-or-region；渲染在 CardHeader 内                        |
| `header`  | 无                        | 头部附加区（与 title 并存时排在 title 下方）                       |
| `body`    | 无                        | 主体内容，value-or-region                                          |
| `footer`  | 无                        | 底部区                                                             |
| `actions` | 无                        | 操作区，渲染到 footer 行右侧；footer/actions 任一存在才渲染 footer |

### 事件

| 事件      | payload      | 说明                                        |
| --------- | ------------ | ------------------------------------------- |
| `onClick` | 原生点击事件 | 点击卡片根节点；仅在绑定了 onClick 时挂监听 |

### 进阶

- `variant: "sm"` 渲染小尺寸卡片，适合摘要/统计小块。
- header/body/footer/actions 均为可选 region：全空时只渲染图片。

---

## Alert 提示（`alert`）

> 反馈提示条：级别色 + 默认图标，可关闭、可挂操作按钮。操作流程终态页用 `result`（见 `page-templates.md`）。

> 源码：`packages/flux-renderers-content/src/alert-renderer.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "alert",
  "level": "warning",
  "title": "注意",
  "body": "此操作不可撤销",
  "closable": true,
  "actions": [{ "type": "button", "label": "重试" }],
  "onClose": { "action": "showToast", "args": { "message": "提示已关闭" } },
}
```

### Props

| 属性       | 类型                                          | 默认值   | 说明                                                                                                                                                                      |
| ---------- | --------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `level`    | `'info' \| 'success' \| 'warning' \| 'error'` | `'info'` | 反馈级别，决定配色与默认图标；非法值回退 info。**注意**：alert 接受 `error` 而非词表规范的 `danger`，写 `danger` 会静默回退 `info`（`status` 的 levelMap 同时认这两个词） |
| `icon`     | `string`                                      |          | Lucide 图标名，覆盖级别默认图标；无法解析时不渲染图标                                                                                                                     |
| `closable` | `boolean`                                     | `false`  | 显示关闭按钮；点击后隐藏整个提示并触发 `onClose`                                                                                                                          |

### 插槽

| 插槽      | 作用域参数（`$slot.xxx`） | 说明                           |
| --------- | ------------------------- | ------------------------------ |
| `title`   | 无                        | 标题，value-or-region          |
| `body`    | 无                        | 主要内容，value-or-region      |
| `actions` | 无                        | 操作区（渲染在 body 下方一排） |

### 事件

| 事件      | payload     | 说明                                                                                                                            |
| --------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `onClose` | `{ level }` | 点击关闭按钮（需 `closable: true`）时派发；随后提示隐藏。payload 另含 `type: "alert:close"`（动作模板里 `${level}` 可直接取值） |

### 进阶

- 各级别默认图标：info→info、success→check-circle、warning→triangle-alert、error→circle-alert。

---

## Status 状态（`status`）

> 业务状态值 → 带图标、语义色 Badge。命中以 `labelMap` 为准：值不在 `labelMap` 即视为未命中。

> 源码：`packages/flux-renderers-content/src/status.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "status",
  "value": "${order.status}",
  "labelMap": { "0": "待付款", "1": "已付款", "2": "已完成" },
  "levelMap": { "0": "warning", "1": "processing", "2": "success" },
  "iconMap": { "0": "clock", "2": "circle-check" },
}
```

### Props

| 属性          | 类型                      | 默认值 | 说明                                                                     |
| ------------- | ------------------------- | ------ | ------------------------------------------------------------------------ |
| `value`       | `unknown`                 |        | 业务状态值（键按字符串形式查表）                                         |
| `labelMap`    | `Record<string, unknown>` |        | 值→显示标签；命中依据。命中但 label 非字符串时显示键名（值的字符串形式） |
| `levelMap`    | `Record<string, unknown>` |        | 值→语义级别，投影到 Badge 颜色；未命中按 `default`（中性灰）             |
| `iconMap`     | `Record<string, unknown>` |        | 值→Lucide 图标名；缺省无图标                                             |
| `placeholder` | `string`                  |        | 值为空或未命中 labelMap 时的占位文本                                     |

### 进阶

- `levelMap` 合法级别（大小写不敏感）及颜色：`success`→绿、`warning`→黄、`error`/`fail`/`danger`/`destructive`→红、`pending`/`inactive`→描边、`info`/`default`/`neutral`/`processing`→中性灰。

### Status 在 CRUD 列中使用

列项不要直接写 `type: "status"`：列项带已注册渲染器的 `type` 时按该渲染器语义编译，容器的列级 fieldRules（`label`/`cell` 等）全部被忽略并产生 `conflicting-field-definition` 警告（见 `table.md`「不要给列写注册表里的 type」）。自定义单元格走 `cell` region，作用域为当前行，行字段可裸读：

```jsonc
{
  "type": "crud",
  "source": "${orders}",
  "columns": [
    { "name": "orderNo", "label": "订单号" },
    {
      "name": "status",
      "label": "状态",
      "cell": {
        "type": "status",
        "value": "${status}",
        "labelMap": { "0": "待付款", "1": "已付款", "2": "已完成" },
        "levelMap": { "0": "warning", "1": "processing", "2": "success" },
      },
    },
  ],
}
```

---

## Mapping 映射（`mapping`）

> 任意值 → 展示结果的查找表。与 `status` 的差异：`status` 固定渲染为语义色 Badge，`mapping` 输出纯文本或自定义模板。

> 源码：`packages/flux-renderers-content/src/mapping.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "mapping",
  "value": "${task.status}",
  "map": { "todo": "待办", "doing": "进行中", "done": "已完成" },
  "defaultLabel": "未知",
  "placeholder": "-",
}
```

### Props

| 属性           | 类型                      | 默认值 | 说明                                                                                                                    |
| -------------- | ------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| `value`        | `unknown`                 |        | 待映射的输入值                                                                                                          |
| `map`          | `Record<string, unknown>` |        | 查找表：键为值的字符串形式。值为 string/number/boolean 时直接转文本；对象值会被 JSON 序列化为文本（**不会**渲染成组件） |
| `defaultLabel` | `string`                  |        | 值存在但未命中 map 时显示，优先于 placeholder                                                                           |
| `placeholder`  | `string`                  |        | 值为空（`null`/`undefined`/`''`）时显示，优先于 defaultLabel                                                            |
| `source`       | `unknown`                 |        | 动态 map（表达式解析为对象时生效，非对象忽略），与静态 `map` 合并；同键时 source 覆盖                                   |

### 插槽

| 插槽   | 作用域参数（`$slot.xxx`） | 说明                                                                                           |
| ------ | ------------------------- | ---------------------------------------------------------------------------------------------- |
| `item` | 无                        | 命中时的统一自定义模板（对任何命中键生效），替代 map 文本；表达式取外层 scope，无 `$slot` 参数 |

### 进阶

- 展示优先级：值为空 → `placeholder` > `defaultLabel` > 空；未命中 → `defaultLabel` > `placeholder` > 空；命中 → `item` 模板 > map 文本。
- 富渲染示例（命中时渲染 badge 而非文本）：

```jsonc
{
  "type": "mapping",
  "value": "${task.priority}",
  "map": { "high": "P0", "medium": "P1", "low": "P2" },
  "item": [{ "type": "badge", "text": "${task.priority}", "level": "danger" }],
}
```
