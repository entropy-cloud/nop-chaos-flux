# Page / Dialog / Drawer

> `page` 是页面根容器；`dialog` / `drawer` / `command-palette` 是浮层 surface（声明式 `type:` 节点或动作式 `openDialog`/`openDrawer` 两种用法）。三者都支持 `body` region 与 `data` 数据域。

---

## 1. Page 页面根容器

> 源码：`packages/flux-renderers-basic/src/page.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

```jsonc
{
  "type": "page",
  "title": "用户管理",
  "subTitle": "管理系统中的所有用户",
  "body": [{ "type": "text", "text": "欢迎使用用户管理系统" }],
  "header": [{ "type": "button", "label": "设置" }],
  "footer": [{ "type": "text", "text": "© 2024 Company" }],
}
```

**Page 区域**：

| 区域     | 说明                                               |
| -------- | -------------------------------------------------- |
| `title`  | 页面标题（字符串直写，value-fallback）             |
| `extra`  | 标题行右簇（配合面包屑/标题使用）                  |
| `header` | 顶部工具条，渲染在 `data-slot="page-toolbar"` 区域 |
| `body`   | 主内容区                                           |
| `aside`  | 侧边栏（桌面内联 / 移动端 Sheet）                  |
| `footer` | 底部栏                                             |

面包屑（`breadcrumb` 属性）渲染在标题行上方。

**Page 属性**：

| 属性                            | 类型                          | 默认值 | 说明                                                        |
| ------------------------------- | ----------------------------- | ------ | ----------------------------------------------------------- |
| `title` / `subTitle` / `remark` | string                        | —      | 标题 / 副标题 / 标题旁 Tooltip 提示                         |
| `breadcrumb`                    | `{ label, href? }[]` 或表达式 | —      | 面包屑条目；不合法条目跳过                                  |
| `data`                          | `object`                      | —      | 初始数据，一次性 merge 进页面 scope                         |
| `statusPath`                    | string                        | —      | 发布只读摘要 `{ refreshTick }`（页面刷新计数）              |
| `asidePosition`                 | `'left' \| 'right'`           | `left` | 侧边栏位置                                                  |
| `asideResizable`                | `boolean`                     | —      | 侧边栏可拖拽调整宽度                                        |
| `asideMinWidth`                 | `number \| string`            | `200`  | 侧边栏最小宽度（px）                                        |
| `asideMaxWidth`                 | `number \| string`            | `600`  | 侧边栏最大宽度（px）                                        |
| `asideSticky`                   | `boolean`                     | —      | 侧边栏粘性定位（不随内容滚动）                              |
| `modalContainer`                | string                        | —      | 浮层默认挂载容器（dialog/drawer 未指定 `container` 时生效） |
| `footerFixed`                   | `boolean`                     | —      | 移动端固定底栏（视觉视口偏移补偿）                          |
| `asideClassName`                | string                        | —      | 侧边栏额外 CSS 类                                           |
| `bodyClassName`                 | string                        | —      | body 区域额外 CSS 类                                        |
| `headerClassName`               | string                        | —      | 标题栏（title+subTitle+remark）额外 CSS 类                  |
| `footerClassName`               | string                        | —      | footer 区域额外 CSS 类                                      |
| `toolbarClassName`              | string                        | —      | `header` slot 内容区域额外 CSS 类                           |

> **命名注意**：`headerClassName` 样式化标题栏，`header` slot 内容渲染在 `data-slot="page-toolbar"` 区域、由 `toolbarClassName` 样式化。

`page` 注入局部变量 `$page`（页面根作用域）；无事件。

---

## 2. Page 带侧栏（aside）

```jsonc
{
  "type": "page",
  "title": "用户管理",
  "asidePosition": "left",
  "asideResizable": true,
  "asideSticky": true,
  "aside": [
    {
      "type": "data-source",
      "name": "departments",
      "action": "ajax",
      "args": { "url": "/r/departments" },
    },
    // tree 只展示（数据走 data）；需要点选节点后过滤表格时改用 tree-select 字段
    { "type": "tree", "data": "${departments}" },
  ],
  "header": [
    {
      "type": "button",
      "label": "新建用户",
      "onClick": {
        "action": "openDialog",
        "args": {
          "title": "新建用户",
          "body": {
            "type": "form",
            "body": [{ "type": "input-text", "name": "name", "label": "姓名" }],
          },
        },
      },
    },
  ],
  "body": [
    { "type": "data-source", "name": "users", "action": "ajax", "args": { "url": "/r/users" } },
    { "type": "table", "source": "${users}", "columns": [] },
  ],
}
```

**Aside 行为**：

| 场景     | 行为                                      |
| -------- | ----------------------------------------- |
| 桌面端   | 内联渲染 aside，可拖拽调整宽度            |
| 移动端   | aside 折叠为 Sheet 滑出，点击菜单按钮触发 |
| 空 aside | 自动折叠，不渲染占位列                    |

---

## 3. Page 带数据请求

```jsonc
{
  "type": "page",
  "title": "仪表盘",
  "body": [
    {
      "type": "data-source",
      "name": "stats",
      "action": "ajax",
      "args": { "url": "/api/dashboard" },
    },
    { "type": "text", "text": "用户数: ${stats.userCount}" },
  ],
}
```

---

## 4. Dialog 弹窗

> 源码：`packages/flux-renderers-basic/src/dialog.tsx`（host 渲染：`packages/flux-react/src/dialog-host.tsx`）· 契约：`packages/flux-renderers-basic/src/surface-renderer-definitions.ts`

### 声明式 `type: "dialog"`

```jsonc
{
  "type": "dialog",
  "id": "editUserDialog",
  "title": "编辑用户",
  "size": "lg",
  "data": { "userId": "${id}" },
  "body": {
    "type": "form",
    "id": "editForm",
    "submitAction": {
      "action": "ajax",
      "args": { "url": "/api/users/${userId}", "method": "put" },
    },
    "body": [{ "type": "input-text", "name": "name", "label": "姓名" }],
  },
  "onClose": { "action": "refreshNearest" },
}
```

声明式 dialog 默认不渲染任何东西；用句柄开合：

```jsonc
{
  "type": "button",
  "label": "编辑",
  "onClick": { "action": "component:open", "componentId": "editUserDialog" },
}
```

**Dialog 属性**：

| 属性                                                    | 类型                                             | 默认值  | 说明                                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `title`                                                 | string \| region                                 | —       | 标题（value-fallback）                                                                                                               |
| `body` / `actions` / `header` / `footer`                | region                                           | —       | 内容 / 自定义按钮区（声明 `actions` 后 `confirm` 失效）/ 头部 / 底部                                                                 |
| `size`                                                  | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | —       | 预设尺寸；`full` = 100vw×100vh；移动端未声明 `size` 时自动 `full`                                                                    |
| `width` / `height`                                      | `string \| number`                               | —       | 显式尺寸（数字=px），覆盖 size 推导                                                                                                  |
| `data`                                                  | `object`                                         | —       | 传入弹窗的初始数据（scope 变量 `dialogId` 同名注入）                                                                                 |
| `isolate`                                               | `boolean`                                        | `false` | 切断父 scope 继承，弹窗只读 own data                                                                                                 |
| `open`                                                  | 表达式                                           | —       | 受控开合。简单路径表达式（如 `"${paletteOpen}"`）在用户关闭（X/Esc/外点/执行）时自动写回 `false`；幂等 `setValue(path, true)` 可重开 |
| `defaultOpen`                                           | `boolean`                                        | `false` | 非受控初始打开                                                                                                                       |
| `statusPath`                                            | string                                           | —       | 发布 `{ id, kind, open, active }` 摘要                                                                                               |
| `container`                                             | string                                           | —       | 组件 id（解析到其 DOM 元素内挂载）；缺省跟随 page 的 `modalContainer`                                                                |
| `closeOnOutsideClick`                                   | `boolean`                                        | `true`  | 点击遮罩关闭                                                                                                                         |
| `closeOnEsc`                                            | `boolean`                                        | `true`  | Esc 关闭                                                                                                                             |
| `showCloseButton`                                       | `boolean`                                        | `true`  | 右上角关闭按钮                                                                                                                       |
| `showMask`                                              | `boolean`                                        | `true`  | 遮罩                                                                                                                                 |
| `confirm`                                               | `boolean \| string`                              | —       | 真值且未声明 `actions` 时自动生成 [取消][确认] 按钮；字符串为确认按钮文案，确认点击派发 `onConfirm`                                  |
| `draggable` / `allowFullscreen`                         | `boolean`                                        | —       |                                                                                                                                      |
| `bodyClassName` / `headerClassName` / `footerClassName` | string                                           | —       | 对应区域额外 CSS 类                                                                                                                  |

**Dialog 事件**（payload 均为 `{ surfaceId, kind, open }`）：

| 事件        | 触发时机                                                          |
| ----------- | ----------------------------------------------------------------- |
| `onOpen`    | surface 打开后                                                    |
| `onClose`   | surface 关闭后（X / Esc / 外点 / `closeSurface`）                 |
| `onConfirm` | 用户点击自动生成的确认按钮（仅 `confirm` 真值且未声明 `actions`） |

**Dialog 方法**：`component:open` / `component:close` / `component:toggle`（`componentId` 寻址）。受控（声明 `open`）时均为 no-op，返回 `{ ok: true, skipped: true }`。

### 动作式 `openDialog`（一次性弹窗）

```jsonc
{
  "type": "button",
  "label": "打开弹窗",
  "onClick": {
    "action": "openDialog",
    "args": {
      "title": "编辑用户",
      "size": "lg",
      "data": { "id": "${id}", "name": "${name}" },
      "body": {
        "type": "form",
        "submitScope": "surface",
        "submitAction": {
          "action": "ajax",
          "args": { "url": "/api/users/${id}", "method": "put" },
        },
        "body": [{ "type": "input-text", "name": "name", "label": "姓名" }],
      },
      "closeOnSubmit": true,
    },
  },
}
```

`args` 即 surface 配置，字段名与声明式 dialog 相同（`title`/`size`/`width`/`body`/`footer`/`data`/`isolate`/`closeOnEsc`…），另支持 lifecycle callback 字段（`onClose`/`onSubmitSuccess`/`onSubmitError`/`closeOnSubmit`，见 §6 与 `../04-action-system.md`）。

**作用域**：默认继承触发位置的 scope（弹窗内可直接读父级变量）。`isolate: true` 切断继承，弹窗只看到 `data` 显式传入的值——两种用法（声明式/动作式）语义一致。

---

## 5. Drawer 抽屉

> 源码：`packages/flux-renderers-basic/src/drawer.tsx`（host 渲染：`packages/flux-react/src/dialog-host.tsx`）· 契约：`packages/flux-renderers-basic/src/surface-renderer-definitions.ts`

### 声明式 `type: "drawer"`

与 dialog 同族：`title`/`body`/`actions`/`size`/`width`/`height`/`data`/`isolate`/`open`/`defaultOpen`/`statusPath`/`container`/`showCloseButton`/`showMask`/`confirm`/`closeOnEsc`/`closeOnOutside`/`onOpen`/`onClose`/`onConfirm`/`component:open|close|toggle` 全部同 dialog 语义。差异：

| 属性             | 类型                                     | 默认值               | 说明                                                       |
| ---------------- | ---------------------------------------- | -------------------- | ---------------------------------------------------------- |
| `side`           | `'left' \| 'right' \| 'top' \| 'bottom'` | `'right'`（ui 默认） | 弹出侧。**移动端强制压为 `bottom`**（除非本来就是 bottom） |
| `resizable`      | `boolean`                                | —                    | 抽屉边缘拖拽调宽；本地状态，重开复位                       |
| `closeOnOutside` | `boolean`                                | `true`               | 注意字段名与 dialog 的 `closeOnOutsideClick` 不同          |
| `width`          | `string \| number`                       | —                    | 左右抽屉的宽度覆盖                                         |
| `height`         | `string \| number`                       | —                    | 上下抽屉的高度覆盖                                         |

### 动作式 `openDrawer`

```jsonc
{
  "type": "button",
  "label": "查看详情",
  "onClick": {
    "action": "openDrawer",
    "args": {
      "title": "用户详情",
      "side": "right",
      "size": "md",
      "data": { "id": "${id}" },
      "body": {
        "type": "form",
        "body": [{ "type": "input-text", "name": "name", "label": "姓名", "readOnly": true }],
      },
    },
  },
}
```

---

## 6. 关闭 Surface 与 Lifecycle Callback

弹窗/抽屉打开后，通过 `closeSurface` 关闭：

```jsonc
{ "type": "button", "label": "取消", "onClick": { "action": "closeSurface" } }
```

### 6.1 Lifecycle Callback（owner 侧响应 surface 内部事件）

`openDialog` / `openDrawer` 的 `args` 支持 lifecycle callback 字段（callback 在 **owner ctx** 执行，不是 surface child scope——`refreshNearest` 能命中外层 CRUD，`setValue` 写到 owner scope）：

| 字段              | 触发时机                                                                   | 典型用途                                 |
| ----------------- | -------------------------------------------------------------------------- | ---------------------------------------- |
| `onClose`         | surface 被关闭时（手动 / `closeSurface` / ESC / 外点；异步执行不阻塞关闭） | 关闭后刷新列表、清理状态                 |
| `onSubmitSuccess` | body 内 `submitScope: 'surface'` 的 form 提交成功                          | 刷新列表、导航、上报                     |
| `onSubmitError`   | 同上，提交失败                                                             | 错误恢复（不替代默认错误 toast）         |
| `closeOnSubmit`   | 行为开关：上述 form 提交成功后自动关闭（先跑 `onSubmitSuccess`）           | 取代手写 `submitForm.then: closeSurface` |

`$formData` / `$result` 注入与完整规则见 `../04-action-system.md` 与 `docs/architecture/surface-lifecycle-callbacks.md`。**declarative `type: 'dialog'` / `type: 'drawer'` 不走此机制**（用自己的 `onClose`/`onConfirm` 事件）。

### 6.2 提交后刷新外部列表：`refreshNearest` + `closeOnSubmit`

**推荐**：关闭用 `closeOnSubmit`，刷新用 `refreshNearest`（沿 scope 链向上找最近的 CRUD / tree / data-source，不需要知道外层 id/name）。

```jsonc
{
  "action": "openDialog",
  "args": {
    "body": {
      "type": "form",
      "submitScope": "surface",
      "submitAction": { "action": "ajax", "args": { "url": "/api/users", "method": "post" } },
      "body": [{ "type": "input-text", "name": "name", "label": "姓名" }],
    },
    "onSubmitSuccess": { "action": "refreshNearest" },
    "closeOnSubmit": true,
  },
}
```

> **为什么不用 `submitForm.then: closeSurface`？** 输入框内按 Enter 会触发 form 内置提交，不经过提交按钮的 onClick，then 链不会执行——产生"提交成功但 dialog 不关闭"的落差。`closeOnSubmit` 把"提交成功 → 关闭"绑到 form 提交流程本身，Enter 与按钮行为一致（提交失败不关闭）。`submitForm.then: closeSurface` 仍可用（仅按钮点击路径），叠加时幂等关闭无副作用。

不推荐依赖 then 链的隐式 scope 行为（declarative dialog + 共享 page scope 时偶尔能工作，对动作式 `openDialog` 不可靠——`then` 不切换 ctx，`refreshSource` 的 scope 精确匹配可能找不到 owner 注册的 source）：

```text
{ "action": "closeSurface", "then": { "action": "refreshSource", "targetId": "listData" } }   // ⚠️ 不推荐
```

dialog/page 的 footer actions 中可用零参数 `submitForm` 触发提交，无需 `componentId`：

```jsonc
{
  "type": "page",
  "body": {
    "type": "form",
    "submitScope": "surface",
    "submitAction": { "action": "ajax", "args": { "url": "/api/users", "method": "post" } },
    "body": [{ "type": "input-text", "name": "name", "label": "姓名" }],
  },
  "footer": [
    { "type": "button", "label": "取消", "onClick": { "action": "closeSurface" } },
    {
      "type": "button",
      "label": "提交",
      "variant": "primary",
      "onClick": { "action": "submitForm" },
    },
  ],
}
```

`submitForm` 查找优先级：① 按钮在 form body 内 → `ctx.form`；② 在 dialog/page footer → surface 上注册了 `submitScope: 'surface'` 的 form；③ 显式 `componentId` → component registry。`refreshNearest` 参数（`targetType`/`notFound`）见 `../04-action-system.md`。

### 6.3 多 form dialog：用 `submitScope` 区分主提交 form

dialog 内有多个 form 时（搜索 form + 编辑 form 等），默认 `submitScope: 'local'` 的 form **不触发** surface callback；必须在主提交 form 上显式声明 `submitScope: 'surface'`：

```jsonc
{
  "action": "openDialog",
  "args": {
    "body": [
      {
        "type": "form",
        "submitAction": { "action": "ajax", "args": { "url": "/api/search" } },
        "body": [{ "type": "input-text", "name": "keyword", "label": "关键字" }],
      },
      {
        "type": "form",
        "submitScope": "surface",
        "submitAction": { "action": "ajax", "args": { "url": "/api/save" } },
        "body": [{ "type": "input-text", "name": "name", "label": "姓名" }],
      },
    ],
    "onSubmitSuccess": { "action": "refreshNearest" },
  },
}
```

> 同一 surface 内多个 `submitScope: 'surface'` 的 form 的 submit 都会触发同一个 callback——业务侧自行保证只有一个主 form。完整多 form 场景见 `../examples/crud-with-dialog-and-search-form.md`。

---

## 7. page vs dialog vs drawer 选型

| 特性     | page          | dialog                  | drawer                  |
| -------- | ------------- | ----------------------- | ----------------------- |
| 位置     | 全屏          | 居中浮层                | 侧边浮层                |
| 遮罩     | 无            | 有                      | 有                      |
| 关闭方式 | 导航          | `closeSurface`          | `closeSurface`          |
| 适用场景 | 主页面        | 表单编辑、确认操作      | 详情查看、长表单        |
| 数据传递 | `data` 初始化 | `data`/`args.data` 传入 | `data`/`args.data` 传入 |

---

## 8. Command Palette 命令面板（⌘K）

> 源码：`packages/flux-renderers-basic/src/command-palette.tsx` · 契约：`packages/flux-renderers-basic/src/surface-renderer-definitions.ts`

`command-palette` 是键盘优先的命令面板 surface（dialog/drawer 同族）：搜索过滤、分组清单、键盘选择（↑↓/Enter/Esc，cmdk 内建）、命令执行后**面板即关**（先关后派发）。

```jsonc
{
  "type": "command-palette",
  "id": "appPalette",
  "placeholder": "输入命令或搜索…",
  "emptyText": "没有匹配的命令",
  "groups": [
    {
      "label": "导航",
      "items": [
        {
          "id": "go-issues",
          "label": "前往问题列表",
          "shortcut": "G I",
          "action": { "action": "navigate", "args": { "url": "/issues" } },
        },
      ],
    },
  ],
  "items": [
    {
      "id": "new-issue",
      "label": "新建问题",
      "group": "操作",
      "icon": "plus",
      "action": { "action": "openDialog", "args": { "title": "新建问题", "body": [] } },
    },
  ],
  "onCommand": [{ "action": "setValue", "args": { "path": "lastCommand", "value": "${id}" } }],
}
```

**Props**：

| 属性                                              | 类型                          | 默认值         | 说明                                                                                  |
| ------------------------------------------------- | ----------------------------- | -------------- | ------------------------------------------------------------------------------------- |
| `items`                                           | 条目数组或表达式              | —              | 扁平静态条目（按 `group` 首现顺序聚类成组）                                           |
| `groups`                                          | `{ label, items }[]` 或表达式 | —              | 显式分组段，渲染在扁平 `items` 之前                                                   |
| `source`                                          | `SourceSchema` 或表达式/数组  | —              | 动态条目轨，就绪条目追加在静态段之后；加载中/失败/为空均落空态                        |
| `placeholder`                                     | string                        | i18n「搜索」   | 搜索框占位                                                                            |
| `emptyText`                                       | string                        | i18n「无结果」 | 空态文案                                                                              |
| `shouldFilter`                                    | `boolean`                     | `true`         | cmdk 内建过滤；外置过滤（表达式自行筛 items）时设 `false`                             |
| `hotkey`                                          | string                        | —              | 呼出键位（如 `"mod+k"`，`mod` = meta‖ctrl）；受控（`open`）时 no-op；不做键位冲突仲裁 |
| `open` / `defaultOpen` / `container`              | 同 dialog                     | —              |                                                                                       |
| `statusPath`                                      | string                        | —              | 发布 `{ id, kind, open }` 摘要（无 dialog 的 `active` 字段）                          |
| `closeOnEsc` / `closeOnOutsideClick` / `showMask` | `boolean`                     | `true`         |                                                                                       |

**条目形态**：`{ id?, label?, description?, icon?, shortcut?, group?, disabled?, action? }`——`icon` 为 lucide 图标名，`shortcut` 为右侧键位提示；缺 `label` 回退 `id`，缺 `id` 用合成键，条目降级不中断清单。

**事件**：

| 事件                 | payload                     | 说明                                  |
| -------------------- | --------------------------- | ------------------------------------- |
| `onOpen` / `onClose` | `{ surfaceId, kind, open }` | 同 dialog                             |
| `onCommand`          | `{ id, item, groupId }`     | 命令执行时派发（close-then-dispatch） |

**命令执行双轨**（可并存）：条目 `action`（静态轨，执行该条目时派发）+ palette `onCommand`（事件轨，每次执行恒派发）。执行序列：**先关面板（onClose）→ 条目 `action` → `onCommand`**；派发失败走既有 action 错误约定，面板不回滚。

**开合**：非受控用 `defaultOpen` + `component:open` / `component:close` / `component:toggle`；受控（声明 `open`）时句柄与 hotkey 均 no-op，简单路径表达式关闭时自动写回 `false`（同 dialog）。

CSS 消费：面板根 marker `nop-command-palette`，内部区域为 ui `data-slot="command*"` 标记；选中态为 cmdk `data-selected` / `aria-selected`。
