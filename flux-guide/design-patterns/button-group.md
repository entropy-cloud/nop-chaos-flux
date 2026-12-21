# ButtonGroup & DropdownButton 按钮组合

> `button-group` 是一组动作/切换按钮，`dropdown-button` 是主按钮 + 下拉菜单。本页同时收录最高频的动作组件 `button`。表单内做「按钮组选值」用 `button-group-select`（表单字段，选中值写入表单数据）。

## ButtonGroup

> 源码：`packages/flux-renderers-layout/src/button-group-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/definitions/button-group.ts`

`button-group` 的 `items` 是**纯数据项**（`{ key, label, action, variant, disabled }`），不是 button 子 schema——组内按钮由渲染器统一绘制。组级 `variant` / `size` 的取值集合比 `button` 窄（无 `primary`/`info`/… 与 `icon*`），需要那些取值时直接用独立 `button`。

### 最小示例

```jsonc
{
  "type": "button-group",
  "items": [
    {
      "key": "save",
      "label": "保存",
      "action": { "action": "component:submit", "componentId": "form1" },
    },
    { "key": "cancel", "label": "取消", "action": { "action": "closeSurface" } },
  ],
}
```

### Props

| 属性                     | 类型                                                                          | 默认值         | 说明                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------- |
| `items`                  | `ButtonGroupItemSchema[]`                                                     | —              | 必填。纯数据项，见下表；`key` 缺省回退索引                                                        |
| `orientation`            | `'horizontal' \| 'vertical'`                                                  | `'horizontal'` | 排列方向                                                                                          |
| `variant`                | `'default' \| 'outline' \| 'secondary' \| 'ghost' \| 'destructive' \| 'link'` | `'outline'`    | 组级默认 variant，`item.variant` 可覆盖；比 `button` 窄（无 `primary`/`info`/`success` 等语义色） |
| `size`                   | `'default' \| 'xs' \| 'sm' \| 'lg'`                                           | `'default'`    | 组内按钮尺寸；无 `icon*`（图标按钮用 `button`）                                                   |
| `selectionMode`          | `'none' \| 'single' \| 'multiple'`                                            | `'none'`       | `none` = 纯动作按钮；`single`/`multiple` = 本地受控选中态                                         |
| `value` / `defaultValue` | `string \| number \| (string \| number)[]`                                    | —              | 初始选中 key（种子）。选中态是本地状态，运行时改 `value` 不响应                                   |

通用属性见 `../README.md#5-跨组件共性`。

### 事件

| 事件       | payload                                  | 说明                                                                                                       |
| ---------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `onChange` | `{ value, selectedKeys, selectionMode }` | `selectionMode ≠ none` 时点击派发。`value`：single 为单 key（再次点击取消 → `null`），multiple 为 key 数组 |

### 进阶

- `item.action` 派发时注入 `{ item, index }` 绑定，args 模板可读 `${item.label}`；无 `action` 的 item 是静态按钮。
- `selectionMode ≠ none` 时点击一次会同时：更新选中态（派发 `onChange`）**和**派发 `item.action`（若声明）。
- 选中样式走 marker：item 输出 `data-selected` / `data-item-key`（`aria-pressed` 仅在 `selectionMode ≠ none` 时输出），视觉由宿主 CSS 消费。
- ⚠️ item 写显式 `"type": "button"` 时会按完整 button 渲染器定义编译（组级纯数据项 fieldRules 被忽略，`action` 不再是事件字段、点击不派发）——与纯数据项语义不同，推荐统一用纯数据项。
- 选择值要写回表单数据的场景用 `button-group-select`。

## DropdownButton

> 源码：`packages/flux-renderers-layout/src/dropdown-button-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/definitions/dropdown-button.ts`

### 最小示例

```jsonc
{
  "type": "dropdown-button",
  "label": "操作",
  "items": [
    {
      "key": "edit",
      "label": "编辑",
      "action": { "action": "openDialog", "args": { "title": "编辑" } },
    },
    {
      "key": "remove",
      "label": "删除",
      "destructive": true,
      "action": { "action": "confirm", "args": { "message": "确认删除？" } },
    },
  ],
}
```

### Props

| 属性         | 类型                                                                          | 默认值      | 说明                                                 |
| ------------ | ----------------------------------------------------------------------------- | ----------- | ---------------------------------------------------- |
| `label`      | string \| region                                                              | —           | 主按钮文字（value-or-region）                        |
| `icon`       | string                                                                        | —           | 主按钮图标（Lucide 名称）                            |
| `variant`    | `'default' \| 'outline' \| 'secondary' \| 'ghost' \| 'destructive' \| 'link'` | `'default'` | 比 `button` 窄（无 `primary`/`info` 等语义色）       |
| `size`       | `'default' \| 'xs' \| 'sm' \| 'lg'`                                           | `'default'` | 无 `icon*`                                           |
| `items`      | `DropdownButtonItemSchema[]`                                                  | —           | 菜单项，见下表                                       |
| `trigger`    | `'click' \| 'hover'`                                                          | `'click'`   |                                                      |
| `side`       | `'top' \| 'bottom' \| 'left' \| 'right'`                                      | `'bottom'`  | 首选弹出侧，空间不足自动翻转                         |
| `align`      | `'start' \| 'center' \| 'end'`                                                | `'start'`   |                                                      |
| `sideOffset` | number                                                                        | `4`         | 按钮与菜单间距（px）                                 |
| `split`      | boolean                                                                       | `false`     | 分裂模式：主段执行 `mainAction`，caret 段开菜单      |
| `mainAction` | ActionSchema                                                                  | —           | 事件字段。split 模式主段派发；缺省时主段退化为开菜单 |
| `disabled`   | boolean                                                                       | `false`     |                                                      |

### 事件

| 事件         | payload                            | 说明                          |
| ------------ | ---------------------------------- | ----------------------------- |
| `mainAction` | `{ type: 'dropdown-button:main' }` | 仅 `split: true` 时由主段派发 |

### 菜单项字段（items[]）

| 字段          | 类型                             | 说明                                                                                                     |
| ------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `key`         | `string \| number`               | 缺省回退索引                                                                                             |
| `label`       | string                           | 菜单项文字，缺省回退 key                                                                                 |
| `action`      | `ActionSchema \| ActionSchema[]` | 点击派发；优先于 `onClick`（AMIS 兼容别名）                                                              |
| `onClick`     | `ActionSchema \| ActionSchema[]` | `action` 的兼容别名                                                                                      |
| `disabled`    | boolean                          |                                                                                                          |
| `destructive` | boolean                          | 危险样式                                                                                                 |
| `visible`     | `boolean \| string`              | 行内条件（静态布尔或 `${...}`，对所在 scope 求值）；falsy 条目**整个不渲染**（非置灰），求值失败放行显示 |

### 进阶

- 菜单经 portal 渲染到 `document.body`；`trigger: "hover"` 有 150ms 关闭宽限（指针从触发器移入菜单不丢），split 模式 hover 只由 caret 段开菜单。
- 点击菜单项：先派发 action（注入 `{ item, index }`），随后关闭菜单。

## Button（`button`）

> 源码：`packages/flux-renderers-basic/src/button.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/actions.ts`

最高频的动作组件。**按钮文字写在 `label`**——`button` 没有 `text` 属性。`variant` / `size` 取值集合是三者的超集（含 `primary`/`info`/… 语义色与 `icon*` 方形尺寸），组级组件（`button-group` / `dropdown-button`）只有上文的窄集合。

### 最小示例

```jsonc
{
  "type": "button",
  "id": "submitBtn",
  "label": "提交",
  "variant": "primary",
  "icon": "save",
  "onClick": { "action": "submitForm" },
}
```

### Props

| 属性                 | 类型                                                                                                                                                            | 默认值                           | 说明                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`              | string                                                                                                                                                          | —                                | 按钮文字（通用属性，此处为唯一文字来源）                                                                                                            |
| `variant`            | `'default' \| 'primary' \| 'destructive' \| 'outline' \| 'secondary' \| 'ghost' \| 'link' \| 'info' \| 'success' \| 'warning' \| 'danger' \| 'light' \| 'dark'` | `'default'`                      |                                                                                                                                                     |
| `size`               | `'default' \| 'xs' \| 'sm' \| 'lg' \| 'icon' \| 'icon-xs' \| 'icon-sm' \| 'icon-lg'`                                                                            | `'default'`                      | `icon*` 为方形图标按钮                                                                                                                              |
| `icon` / `rightIcon` | string                                                                                                                                                          | —                                | Lucide 图标名，渲染在 label 前/后                                                                                                                   |
| `loading`            | `boolean \| string`                                                                                                                                             | —                                | 转圈并强制禁用；支持表达式（收敛 amis `loadingOn`）                                                                                                 |
| `tooltip`            | string                                                                                                                                                          | —                                | 悬停提示（启用时）                                                                                                                                  |
| `disabledTip`        | string                                                                                                                                                          | —                                | 禁用时的提示，优先于 `tooltip`                                                                                                                      |
| `tooltipPlacement`   | `{ side?: 'top'\|'right'\|'bottom'\|'left', align?: 'start'\|'center'\|'end' }`                                                                                 | `side: 'top'`, `align: 'center'` |                                                                                                                                                     |
| `countDown`          | number                                                                                                                                                          | —                                | 秒数。onClick 动作**成功后**开始倒数，倒数期间禁用                                                                                                  |
| `countDownTpl`       | string                                                                                                                                                          | `'{timeLeft}s'`                  | 倒计时文案模板，`{timeLeft}` 为剩余秒数                                                                                                             |
| `countDownStorage`   | 宿主适配器（`get/set/remove`）                                                                                                                                  | —                                | 倒计时持久化（INV-1：渲染器不直接碰 localStorage）。需显式 `id` 或 `name` 才持久化，键为 `flux-countdown-${pathname}-${id\|name}`；无适配器时会话级 |
| `href`               | string                                                                                                                                                          | —                                | 设置后渲染为 `<a>`（保留 variant/size 视觉）                                                                                                        |
| `target`             | string                                                                                                                                                          | —                                | 配合 `href`；`_blank` 时缺省自动补 `rel="noopener noreferrer"`                                                                                      |
| `rel`                | string                                                                                                                                                          | —                                | 显式 rel 优先于自动补全                                                                                                                             |
| `block`              | boolean                                                                                                                                                         | —                                | 全宽按钮                                                                                                                                            |
| `active`             | `boolean \| string`                                                                                                                                             | —                                | 按压态：`data-active` + `aria-pressed`                                                                                                              |

通用属性见 `../README.md#5-跨组件共性`。

### 事件

| 事件      | payload                                           | 说明                                                                      |
| --------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| `onClick` | `{ type, nativeEvent?, currentTarget?, target? }` | `countDown` 在 onClick 动作成功分支后才启动；动作失败不启动（可立即重试） |

### 组件方法

| `component:<id>` | 参数 | 返回 | 说明         |
| ---------------- | ---- | ---- | ------------ |
| `focus`          | —    | —    | 聚焦按钮元素 |

### 进阶

- 禁用、加载、倒计时任一为真 → 整体禁用（`<a>` 分支加 `pointer-events-none` + `aria-disabled`，阻止默认导航）。
- `href` 走安全协议守卫：`javascript:` 等不安全 scheme 剥离 href、降级为不可导航的锚（label 仍渲染）。
- 移动端 `default`/`lg` 尺寸自动加 `min-h-11` 触控高度。
- `size: "icon*"` 配 `icon`（不带 label）做图标按钮。
