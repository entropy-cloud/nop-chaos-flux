# 内容展示组件（图文/信息类）

> 本页覆盖图文与信息类展示组件：`text`、`icon`、`badge`、`link`、`image`、`image-compare`、`html`、`json-view`、`markdown`、`amount-in-words`、`progress`、`spinner`、`empty`、`scope-debug`。状态/容器类（`card` / `alert` / `status` / `mapping`）见 `content-display.md`；统计数字见 `statistics.md`；多媒体（`audio` / `video` / `carousel`）见 `media.md`。
>
> 通用属性（`id` / `className` / `when` / `visible` / `testid` 等）见 `../README.md#5-跨组件共性`，各组件 Props 表只列专有属性与语义有变化的通用属性。

---

## Text 文本（`text`）

> 输出纯文本（不解析 HTML）；支持 `${}` 模板与 scope 字段绑定。渲染 HTML 用 `html`，渲染 Markdown 用 `markdown`。

> 源码：`packages/flux-renderers-basic/src/text.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/content.ts`

### 最小示例

```jsonc
{
  "type": "text",
  "text": "本期收入 ¥${kpi.revenue ?? 0}",
  "tag": "h3",
  "className": "text-success font-bold",
}
```

### Props

| 属性            | 类型                                                                                | 默认值   | 说明                                                              |
| --------------- | ----------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------- |
| `text`          | `string`                                                                            |          | 文本内容，支持 `${}` 表达式模板。纯文本，HTML 标签按字面输出      |
| `body`          | `string`                                                                            |          | 同 `text` 的备选内容源；同时给出时 `body` 优先                    |
| `tag`           | `'span' \| 'p' \| 'h1' \| 'h2' \| 'h3' \| 'h4' \| 'h5' \| 'h6' \| 'label' \| 'div'` | `'span'` | 包裹文本的 HTML 标签；非法值回退 `span`                           |
| `copyable`      | `boolean`                                                                           | `false`  | 追加复制按钮，点击复制最终文本并 toast                            |
| `maxLine`       | `number`                                                                            |          | 行数截断（line-clamp）。正有限数生效（向下取整，超过 100 按 100） |
| `maxLineToggle` | `boolean`                                                                           | `false`  | 配合 `maxLine`：文本溢出时显示"展开/收起"按钮                     |

### 进阶

- `name` 绑定：设置 `name`（如 `"order.title"`）后文本优先取 scope 中该路径的值（无值才回退 `body`/`text`）。
- `maxLineToggle` 只在 `maxLine` 为有效正数且实际溢出时才出现按钮；未溢出无 UI。
- 复制经剪贴板 API，失败时 toast 报错。

---

## Icon 图标（`icon`）

> 渲染单个 Lucide 图标。按钮内图标用 `button` 的 `icon`/`rightIcon`。

> 源码：`packages/flux-renderers-basic/src/icon.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/content.ts`

### 最小示例

```jsonc
{ "type": "icon", "icon": "check-circle", "size": 20, "color": "#16a34a" }
```

### Props

| 属性    | 类型                             | 默认值         | 说明                                                                                             |
| ------- | -------------------------------- | -------------- | ------------------------------------------------------------------------------------------------ |
| `icon`  | `string`                         |                | Lucide kebab-case 图标名；无法解析时回退 circle 占位图标                                         |
| `size`  | `number \| 'sm' \| 'md' \| 'lg'` | `'md'`（16px） | 数字为像素（向下取整，最小 1）；token `sm`=12 / `md`=16 / `lg`=20；非法值回退 16 并 console.warn |
| `color` | `string`                         |                | CSS color 值，写入 inline style `color`（Lucide 走 currentColor）                                |

### 进阶

- 兼容 Ant Design 图标名：`ant-design:` 前缀与 `-outlined`/`-filled`/`-twotone` 后缀会被剥离并按映射表转成 Lucide 等价图标（104 条，见 `packages/ui/src/lib/icon-utils.ts` 的 `ANT_DESIGN_LUCIDE_MAP`）。如 `{ "type": "icon", "icon": "ant-design:setting-outlined" }`。
- 未知图标名不报错，渲染占位 circle 图标。

---

## Badge 徽标（`badge`）

> 单文本语义色徽标。值→徽标映射用 `status`，键→展示映射用 `mapping`。

> 源码：`packages/flux-renderers-basic/src/badge.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/content.ts`

### 最小示例

```jsonc
{ "type": "badge", "text": "进行中", "level": "warning" }
```

### Props

| 属性    | 类型                                           | 默认值   | 说明                                                                 |
| ------- | ---------------------------------------------- | -------- | -------------------------------------------------------------------- |
| `text`  | `string`                                       |          | 徽标文本                                                             |
| `level` | `'info' \| 'success' \| 'warning' \| 'danger'` | `'info'` | 语义色。`success`→绿色、`warning`→黄色、`danger`→红色、`info`→中性灰 |

### 进阶

- badge 没有 `variant` 属性（AMIS/其它 UI 库的写法迁移时易错）：

```text
{ "type": "badge", "text": "3", "variant": "destructive" }   // ❌ variant 不存在，编译报 unknown-property
{ "type": "badge", "text": "3", "level": "danger" }          // ✅ 红色徽标
```

---

## Link 链接（`link`）

> 原生 `<a>` 导航链接，可同时绑定 `onClick` 动作。

> 源码：`packages/flux-renderers-content/src/link.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "link",
  "label": "查看详情",
  "href": "/detail/${id}",
  "target": "_blank",
}
```

### Props

| 属性       | 类型                                         | 默认值    | 说明                                                                                                                                                                              |
| ---------- | -------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `href`     | `string`                                     |           | 导航地址，支持 `${}`。协议白名单为 http/https/mailto/tel/data，其余（如 `javascript:`/`vbscript:`）被安全守卫清空（链接不可导航但仍显示文本）；`blob:` 仅在设置 `download` 时放行 |
| `target`   | `'_self' \| '_blank' \| '_parent' \| '_top'` | `'_self'` | 打开方式；新窗口用 `_blank`（无 `blank` 属性）                                                                                                                                    |
| `rel`      | `string`                                     |           | 覆盖 rel；缺省且 `target="_blank"` 时自动补 `noopener noreferrer`                                                                                                                 |
| `download` | `boolean \| string`                          |           | 下载语义。`true` → `download=""`（浏览器生成文件名），字符串为保存文件名。`data:`/`blob:` 导出链接必须设置，否则被浏览器拦截                                                      |
| `disabled` | `boolean`                                    | `false`   | 通用属性，但 link 语义：禁用后移除 href、拦截点击                                                                                                                                 |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                                            |
| ------- | ------------------------- | --------------------------------------------------------------- |
| `label` | 无                        | 链接文本，value-or-region（字符串或 schema）；缺省时显示 `href` |

### 事件

| 事件      | payload      | 说明                                                   |
| --------- | ------------ | ------------------------------------------------------ |
| `onClick` | 原生点击事件 | 与原生导航并行执行；动作内 `preventDefault` 可阻止导航 |

---

## Image 图片（`image`）

> 单图展示，可选点击放大预览、懒加载与受鉴权 fetcher 加载。

> 源码：`packages/flux-renderers-content/src/image.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "image",
  "src": "${user.avatar}",
  "alt": "用户头像",
  "width": 100,
  "height": 100,
}
```

### Props

| 属性               | 类型                                                       | 默认值    | 说明                                                                                |
| ------------------ | ---------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------- |
| `src`              | `string`                                                   |           | 图片地址，支持 `${}`                                                                |
| `alt`              | `string`                                                   | `''`      | 替代文本；src 为空/加载失败时作为占位文案                                           |
| `title`            | `string`                                                   |           | 原生 `title` 提示                                                                   |
| `preview`          | `boolean`                                                  | `false`   | 点击在 Dialog 中放大预览                                                            |
| `fit`              | `'contain' \| 'cover' \| 'fill' \| 'none' \| 'scale-down'` | `'cover'` | object-fit                                                                          |
| `width` / `height` | `number \| string`                                         |           | 数字 px 或任意 CSS 单位字符串                                                       |
| `lazy`             | `boolean`                                                  | `false`   | 原生 `loading="lazy"`；不支持的原生懒加载的旧浏览器走 IntersectionObserver 回退     |
| `fetcher`          | `ActionSchema`                                             |           | 鉴权图片：派发该动作加载，取响应 `url`/`data`/`result` 作为 src；加载中显示 spinner |

### 事件

| 事件          | payload | 说明                                                                     |
| ------------- | ------- | ------------------------------------------------------------------------ |
| `onClick`     | 无      | 点击图片（`preview` 开启时同时打开预览）                                 |
| `onLoadError` | 无      | src 加载失败或 fetcher 失败/无有效 URL；显示错误占位。src 变化后自动重试 |

---

## Image Compare 图片对比（`image-compare`）

> 前后图叠加 + 可拖拽分隔线对比（如修图前后、版本对比）。拖动分隔线或用键盘（方向键 / PageUp/PageDown / Home/End）调节。

> 源码：`packages/flux-renderers-content/src/image-compare.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "image-compare",
  "before": "/img/before.jpg",
  "after": "/img/after.jpg",
  "alt": "修图前后对比",
  "orientation": "horizontal",
}
```

### Props

| 属性              | 类型                         | 默认值         | 说明                                                              |
| ----------------- | ---------------------------- | -------------- | ----------------------------------------------------------------- |
| `before`          | `string`                     |                | 前图（overlay 层，随分隔线裁切显示）                              |
| `after`           | `string`                     |                | 后图（base 层，完整显示）                                         |
| `defaultPosition` | `number`                     | `50`           | 分隔线初始位置（0-100 百分比）；仅初始播种，后续拖拽不回写 schema |
| `alt`             | `string`                     | `''`           | 双图共用替代文本                                                  |
| `orientation`     | `'horizontal' \| 'vertical'` | `'horizontal'` | 分隔线方向：horizontal 左右对比，vertical 上下对比                |

---

## HTML 富文本（`html`）

> 渲染受净化（DOMPurify）的原始 HTML 片段。仅用于信任来源的内容；Markdown 文本用 `markdown`。

> 源码：`packages/flux-renderers-content/src/html.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "html",
  "content": "<strong>注意：</strong>此操作不可撤销",
}
```

### Props

| 属性       | 类型      | 默认值 | 说明                                                           |
| ---------- | --------- | ------ | -------------------------------------------------------------- |
| `content`  | `string`  |        | 原始 HTML 字符串，支持 `${}`                                   |
| `sanitize` | `boolean` | `true` | DOMPurify 净化开关；`false` 为显式信任逃生口（调用方自担风险） |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                             |
| ------- | ------------------------- | ------------------------------------------------ |
| `empty` | 无                        | `content` 为空时的自定义空态；缺省显示"暂无数据" |

---

## JSON View（`json-view`）

> 树形查看任意 JSON 数据，可折叠、可复制。

> 源码：`packages/flux-renderers-content/src/json-view.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "json-view",
  "value": "${apiResponse}",
  "collapsed": 1,
  "showCopy": true,
}
```

### Props

| 属性        | 类型                | 默认值  | 说明                                                   |
| ----------- | ------------------- | ------- | ------------------------------------------------------ |
| `value`     | `unknown`           |         | 待展示数据；原始类型会包成 `{ value }` 展示            |
| `collapsed` | `boolean \| number` | 展开    | `true` 全折叠 / `false` 全展开 / `number` 默认展开层级 |
| `showCopy`  | `boolean`           | `false` | 显示复制按钮（复制格式化 JSON）                        |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                                                  |
| ------- | ------------------------- | --------------------------------------------------------------------- |
| `empty` | 无                        | `value` 为 `null`/`undefined`/`''` 时的自定义空态；缺省显示"暂无数据" |

---

## Markdown 渲染（`markdown`）

> 渲染 Markdown（GFM 表格/任务列表等），可选内嵌 HTML 与代码高亮；支持远程 src 拉取。

> 源码：`packages/flux-renderers-content/src/markdown.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "markdown",
  "content": "${article.content}",
}
```

### Props

| 属性            | 类型      | 默认值  | 说明                                                                                                              |
| --------------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `content`       | `string`  |         | Markdown 源文本，支持 `${}`                                                                                       |
| `src`           | `string`  |         | 远程 Markdown URL（经 RendererEnv fetcher 拉取）；仅在 `content` 为空时生效。加载中显示 spinner，失败显示错误态   |
| `allowHtml`     | `boolean` | `false` | 允许内嵌 HTML。关闭时 HTML 按字面转义；开启时源文本先过 DOMPurify（剥离 script/事件属性/`javascript:` URI）再渲染 |
| `codeHighlight` | `boolean` | `false` | 代码块语法高亮                                                                                                    |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                                 |
| ------- | ------------------------- | ---------------------------------------------------- |
| `empty` | 无                        | 无内容且非加载失败时的自定义空态；缺省显示"暂无数据" |

---

## Amount In Words 人民币大写（`amount-in-words`）

> 只读展示金额的 zh-CN 财务大写（人民币大写），常用于合同/票据金额确认。

> 源码：`packages/flux-renderers-content/src/amount-in-words.tsx` · 转换函数：`packages/flux-core/src/utils/amount-in-words.ts`

### 最小示例

```jsonc
{
  "type": "amount-in-words",
  "value": "${contract.amount}",
  "placeholder": "—",
}
```

### Props

| 属性          | 类型               | 默认值 | 说明                                                                       |
| ------------- | ------------------ | ------ | -------------------------------------------------------------------------- |
| `value`       | `number \| string` |        | 金额（数字或数字字符串）。转大写输出，如 `1234.5` → `壹仟贰佰叁拾肆元伍角` |
| `placeholder` | `string`           |        | 值为空或不可数值化时的占位文本                                             |

### 进阶

- 超过两位小数四舍五入到分；负数加"负"前缀；绝对值超过约 9e13（分值超出安全整数）或非有限数输出占位。

---

## Progress 进度条（`progress`）

> 线性进度条，可选变体色、数值与前置标签。

> 源码：`packages/flux-renderers-content/src/progress.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "progress",
  "value": 75,
  "max": 100,
  "variant": "success",
  "showValue": true,
}
```

### Props

| 属性        | 类型                                              | 默认值      | 说明                                            |
| ----------- | ------------------------------------------------- | ----------- | ----------------------------------------------- |
| `value`     | `number`                                          | `0`         | 当前进度值；非有限数按 0，自动钳制到 `[0, max]` |
| `max`       | `number`                                          | `100`       | 最大值；非有限数或 ≤0 回退 100                  |
| `variant`   | `'default' \| 'success' \| 'warning' \| 'danger'` | `'default'` | 语义色变体（无 `status` 属性）                  |
| `showValue` | `boolean`                                         | `false`     | 尾部显示数值（完成时显示 `max`）                |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                      |
| ------- | ------------------------- | ------------------------- |
| `label` | 无                        | 前置标签，value-or-region |

---

## Spinner 加载中（`spinner`）

> 行内加载指示符，可带文案。

> 源码：`packages/flux-renderers-content/src/spinner.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{ "type": "spinner", "size": "sm", "label": "加载中…" }
```

### Props

| 属性      | 类型                   | 默认值 | 说明                               |
| --------- | ---------------------- | ------ | ---------------------------------- |
| `size`    | `'sm' \| 'md' \| 'lg'` | `'md'` | 指示符尺寸                         |
| `visible` | `boolean`              | `true` | 通用属性；`false` 时整个节点不渲染 |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                      |
| ------- | ------------------------- | ------------------------- |
| `label` | 无                        | 加载文案，value-or-region |

---

## Empty 空状态（`empty`）

> 列表/区域无数据时的空态占位，可带描述与操作按钮。

> 源码：`packages/flux-renderers-content/src/empty.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "empty",
  "title": "暂无订单",
  "description": "下单后订单会显示在这里",
  "actions": [{ "type": "button", "label": "去下单" }],
}
```

### Props

| 属性    | 类型     | 默认值 | 说明                                                          |
| ------- | -------- | ------ | ------------------------------------------------------------- |
| `image` | `string` |        | Lucide 图标名作为空态图标；缺省 `inbox`，无法解析时不渲染图标 |

### 插槽

| 插槽          | 作用域参数（`$slot.xxx`） | 说明                                  |
| ------------- | ------------------------- | ------------------------------------- |
| `title`       | 无                        | 标题，value-or-region；缺省"暂无数据" |
| `description` | 无                        | 描述文本，value-or-region             |
| `actions`     | 无                        | CTA 操作区（如按钮组）                |

---

## Scope Debug（`scope-debug`）

> 调试工具：展开显示当前组件 scope 的 JSON 快照。仅用于开发排查，勿留在生产 schema。

> 源码：`packages/flux-renderers-basic/src/scope-debug.tsx` · 契约：`packages/flux-renderers-basic/src/aux-renderer-definitions.ts`

### 最小示例

```jsonc
{
  "type": "scope-debug",
  "title": "当前行数据",
  "defaultExpand": true,
  "dataPaths": ["item", "index"],
}
```

### Props

| 属性            | 类型       | 默认值                           | 说明                                                                |
| --------------- | ---------- | -------------------------------- | ------------------------------------------------------------------- |
| `title`         | `string`   | i18n 文案（zh-CN「作用域调试」） | 面板标题                                                            |
| `defaultExpand` | `boolean`  | `false`                          | 初始是否展开                                                        |
| `dataPaths`     | `string[]` |                                  | 只订阅并序列化指定 scope 路径（如 `item`、`item.id`），避免整域快照 |
