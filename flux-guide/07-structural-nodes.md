# 结构节点与组件方法

> 结构节点不产出视觉 UI（或只做分组/循环），负责子树的组织、监听与派发。字段定义看 `flux-types/*.d.ts`；联动语义（依赖追踪、微任务批量）见 `18-reactions.md`；动作写法见 `04-action-system.md`。

---

## Fragment（分组）

> 源码：`packages/flux-renderers-basic/src/fragment.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

无 DOM 容器的分组节点，用于给一段子树统一挂 `when` 等条件字段。

```jsonc
{
  "type": "fragment",
  "when": "${showAdvanced}",
  "body": [{ "type": "input-text", "name": "adminCode", "label": "管理员代码" }],
}
```

| 属性      | 类型       | 默认值  | 说明                                   |
| --------- | ---------- | ------- | -------------------------------------- |
| `body`    | `Schema[]` | 无      | 子节点（region）                       |
| `data`    | `object`   | 无      | 注入 body 作用域的额外绑定             |
| `isolate` | `boolean`  | `false` | `true` 时 body 子树不继承父 scope 数据 |

`when=false` 时子树整体不激活、不参与生命周期。

## Loop（循环）

> 源码：`packages/flux-renderers-basic/src/loop.tsx` · 循环引擎：`packages/flux-renderers-basic/src/structural-loop.tsx`

集合展开；每项一个子作用域（继承外层 + `item` / `index` / `key` 绑定）。

```jsonc
{
  "type": "loop",
  "items": "${users}",
  "itemName": "user",
  "indexName": "idx",
  "body": [{ "type": "text", "text": "${idx + 1}. ${user.name}" }],
  "empty": [{ "type": "empty", "description": "暂无数据" }],
}
```

| 属性        | 类型                 | 默认值       | 说明                                                                                                                         |
| ----------- | -------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `items`     | `SchemaValue`        | 无           | 集合表达式；非数组按空集处理                                                                                                 |
| `itemName`  | `string`             | `'item'`     | 当前项绑定名（空串/空白同样回落默认）                                                                                        |
| `indexName` | `string`             | `'index'`    | 当前下标绑定名                                                                                                               |
| `keyName`   | `string`             | 无（不注入） | 实例 key 绑定名                                                                                                              |
| `itemData`  | `object`             | 无           | 每项额外注入的绑定（lazy 求值，参数 `item` / `index` / `key`）                                                               |
| `keyBy`     | `string \| \${expr}` | 无           | 实例 key 取值路径（`'item.id'`、`'item'` 本身，或 `\${...}` 表达式）；缺省依次取 `item.id` → `item.key` → `item.name` → 下标 |
| `body`      | `Schema[]`           | 无           | 每项模板（region，作用域参数 `item` / `index`）                                                                              |
| `empty`     | `Schema[]`           | 无           | 空集渲染（region）                                                                                                           |

## Recurse（递归树）

> 源码：`packages/flux-renderers-basic/src/recurse.tsx` · 循环引擎：`packages/flux-renderers-basic/src/structural-loop.tsx`

`recurse` 自身没有 `body`：它复用最近 enclosing `loop` 的 `body` 模板，以新的 `items` 再次实例化（词法递归）。不在 loop 上下文内时渲染 null；未声明的 `itemName` / `indexName` / `keyName` / `keyBy` 继承外层 loop。props 与 loop 一致，另加 `maxDepth`（`number`；达到深度后返回 null，防无限递归）。

```jsonc
{
  "type": "loop",
  "items": "${treeData}",
  "itemName": "node",
  "body": [
    { "type": "text", "text": "${node.name}" },
    {
      "type": "fragment",
      "when": "${node.children && node.children.length > 0}",
      "body": [{ "type": "recurse", "items": "${node.children}" }],
    },
  ],
}
```

## Reaction（响应式监听）

> 源码：`packages/flux-renderers-basic/src/reaction.tsx` · 运行时：`packages/flux-runtime/src/async-data/reaction-runtime.ts`

不可见 logic 节点：监听 scope 值变化 → 触发动作。字段（`watch` / `when` / `actions` / `dependsOn` / `immediate` / `debounce` / `once`）与触发语义统一见 `18-reactions.md`，此处不重复。

```jsonc
{
  "type": "reaction",
  "watch": "${form.total}",
  "when": "${form.total > 1000}",
  "actions": { "action": "showToast", "args": { "level": "warning", "message": "金额超过 1000" } },
}
```

## Keyboard（键盘绑定）

> 源码：`packages/flux-renderers-basic/src/keyboard.tsx` · 匹配引擎：`packages/flux-react/src/keyboard.ts`

不可见 logic 渲染件（与 `reaction` 同族，恒渲染 null）：把键盘序列绑定到动作派发。挂在 page body 即页面级，挂在子树即局部级。

```jsonc
{
  "type": "keyboard",
  "chordTimeout": 1000,
  "bindings": [
    { "keys": "mod+shift+s", "action": { "action": "submitForm" } },
    { "keys": "g o", "action": { "action": "navigate", "args": { "url": "/orders" } } },
    {
      "keys": "g u",
      "when": "flags.canEdit",
      "action": { "action": "navigate", "args": { "url": "/users" } },
    },
    {
      "keys": "mod+enter",
      "allowInInput": true,
      "action": { "action": "showToast", "args": { "level": "success", "message": "已保存" } },
    },
  ],
  "onTrigger": { "action": "setValue", "args": { "path": "lastKeys", "value": "${keys}" } },
}
```

| 属性           | 类型               | 默认值 | 说明                                                     |
| -------------- | ------------------ | ------ | -------------------------------------------------------- |
| `chordTimeout` | `number \| string` | 1000   | chord 窗口（ms）：首键后须在窗口内续键才推进序列         |
| `bindings`     | `Binding[]`        | 无     | 绑定列表                                                 |
| `onTrigger`    | `ActionSchema`     | 无     | 每次命中后触发（payload `{ keys, index, nativeEvent }`） |

`bindings[]` 字段：

| 字段             | 类型                             | 默认值  | 说明                                                                                                                                                                                                                                                      |
| ---------------- | -------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keys`           | `string`                         | 必备    | 单键位组合 `"mod+shift+s"` 或空格分隔 chord 序列 `"g o"`；每 token 为 `[(mod\|ctrl\|shift\|alt)+]key`；键名别名 `space` / `esc` / `return` / `plus`；`mod` 同时匹配 meta 与 ctrl，但同一 token 内 `mod` 与 `ctrl` 互斥（同时出现该绑定被忽略并 dev 告警） |
| `when`           | `string`                         | 无      | 裸布尔表达式（无 `${}`），按键时对节点 scope 求值，falsy 不触发；求值抛错按不触发处理（dev warn）                                                                                                                                                         |
| `allowInInput`   | `boolean`                        | `false` | 缺省时焦点在 input/textarea/select/contenteditable 内不触发；`true` 豁免                                                                                                                                                                                  |
| `preventDefault` | `boolean`                        | `true`  | 命中后阻止浏览器默认行为                                                                                                                                                                                                                                  |
| `action`         | `ActionSchema \| ActionSchema[]` | 无      | 静态派发轨，命中时派发（payload `{ keys, index, nativeEvent }` 可作 args 模板绑定）                                                                                                                                                                       |

匹配语义：

- **chord 时序**：失配或超时复位，失配键按 idle 重新求值（重叠序列可启动）；短绑定 `g` 与长序列 `g o` 并存时按最长匹配，窗口内续键派发长序列，超时兜底派发短绑定。
- **输入优先**：焦点在可编辑元素内不触发（`allowInInput: true` 豁免）。
- **内建优先**：已被更早注册的内建键位消费的按键（`defaultPrevented`）不再触发绑定。
- **冲突**：同节点内归一化序列重复 → 登记序（数组序）优先 + dev warn；`keys` 非法（无法解析）该条绑定被忽略 + dev warn。
- **surface 路由**：dialog/drawer/sheet 打开期间页面级绑定暂停；surface 内声明的绑定保持活跃，栈复位自动恢复。
- **派发失败**：dev warn，监听不解绑。

## Dynamic Renderer（动态子树）

> 源码：`packages/flux-renderers-basic/src/dynamic-renderer.tsx` · 契约：`packages/flux-renderers-basic/src/aux-renderer-definitions.ts`

运行时求值 `loadAction` 拿到 schema 再渲染（schema 来自接口/表达式的场景）。

| 属性         | 类型           | 默认值 | 说明                                         |
| ------------ | -------------- | ------ | -------------------------------------------- |
| `loadAction` | `ActionSchema` | 必备   | 返回 schema 的动作（通常 `ajax`）            |
| `autoLoad`   | `boolean`      | `true` | `false` 时挂载不加载，等 `component:refresh` |
| `body`       | `Schema[]`     | 无     | 加载前/失败时的占位子树（region）            |

组件方法：`component:refresh` 重新求值 `loadAction` 并重载（中止在途请求）。

## Scope Debug（调试）

> 源码：`packages/flux-renderers-basic/src/scope-debug.tsx` · 契约：`packages/flux-renderers-basic/src/aux-renderer-definitions.ts`

不可见调试节点：把当前 scope 数据渲染成可展开的 JSON 树。折叠态不订阅 scope（零开销），展开后才订阅并序列化。

| 属性            | 类型       | 默认值          | 说明                                      |
| --------------- | ---------- | --------------- | ----------------------------------------- |
| `title`         | `string`   | `'Scope Debug'` | 面板标题（i18n 回落）                     |
| `defaultExpand` | `boolean`  | `false`         | 默认展开                                  |
| `dataPaths`     | `string[]` | 无              | 只展示指定 scope 路径（同时收窄订阅路径） |

---

## 组件实例方法

`component:<method>` 动作调用组件句柄暴露的方法；目标用顶层 `componentId`（循环/模板实例用 `_targetCid`），参数放 `args`。完整机制（目标解析、返回值元数据、方法全集入口）见 `04-action-system.md` §组件方法。组件在 schema 中声明了 `type` 与 `id` 才有稳定句柄；缺显式目标绑定时编译期给 `unvalidated-component-target` 诊断。

带组件方法的常见类型：form / crud / table / list / tabs / dialog / drawer / data-source / dynamic-renderer / resizable / ai-chat 等；方法签名以各组件页「组件方法」表为准。

---

## Resizable（可调分栏）

> 源码：`packages/flux-renderers-layout/src/resizable-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/resizable-renderer-definition.ts`

`flux-renderers-layout` 的面板分栏节点（包装 react-resizable-panels）。拖拽手柄自动渲染在相邻面板间；键盘焦点下方向键可调整。

| 属性               | 类型                         | 默认值         | 说明                                                                                    |
| ------------------ | ---------------------------- | -------------- | --------------------------------------------------------------------------------------- |
| `direction`        | `'horizontal' \| 'vertical'` | `'horizontal'` | 分栏方向                                                                                |
| `panels`           | `Panel[]`                    | 必备           | 面板数组                                                                                |
| `persistStatePath` | `string`                     | 无（不持久化） | 拖拽结束后把尺寸百分比数组写回该 scope 路径；挂载时读回种子（损坏值回落 `defaultSize`） |

`panels[]` 字段：`key`（必填唯一）、`defaultSize` / `min` / `max`（百分比数字，如 `30`）、`collapsible`（拖到 `min` 以下吸附到 `collapsedSize`）、`collapsedSize`（折叠态尺寸，缺省 0）、`defaultCollapsed`（挂载后命令式折叠）、`body`（面板 schema）。

声明了 `id` 的 resizable 节点注册 `type: 'resizable'` 组件句柄，`component:collapse` / `component:expand` / `component:toggle` 驱动**最后注册的可折叠面板**：

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "resizable",
      "id": "split",
      "direction": "vertical",
      "panels": [
        {
          "key": "main",
          "defaultSize": 84,
          "min": 45,
          "body": [{ "type": "text", "text": "主区" }],
        },
        {
          "key": "debug",
          "defaultSize": 16,
          "min": 10,
          "max": 60,
          "collapsible": true,
          "collapsedSize": 7,
          "defaultCollapsed": true,
          "body": [{ "type": "text", "text": "调试面板" }],
        },
      ],
    },
    {
      "type": "button",
      "label": "切换调试面板",
      "onClick": { "action": "component:toggle", "componentId": "split" },
    },
  ],
}
```
