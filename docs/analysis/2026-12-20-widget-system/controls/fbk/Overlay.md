# Overlay 弹层

> FBK-03 · 反馈 · 平台 W/M · kind feedback · valueKind none · a11y `dialog` / `alertdialog`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

模态浮层：对话框、抽屉、底部面板、动作面板、全屏页。它是唯一承载模态内容的浮层控件；`Popover`、`Tooltip`、`Popconfirm`、`DropdownMenu` 是非模态或轻量特化。

## 值模型

无表单值。`open` 是浮层状态；内部内容可以有表单值。

## 属性

### 继承

- `PopupProps`：`open`、`defaultOpen`、`onOpenChange(open, reason)`、`presentation`、`modal`、`mask`、`maskClosable`、`dismissOnEsc`、`dismissOnOutside`、`portal`、`keepMounted`、`zIndex`、`initialFocus`、`returnFocus`、`animation`、`aria*`。

### 专有

| 属性             | 类型                                                               | 默认         | 说明                          |
| ---------------- | ------------------------------------------------------------------ | ------------ | ----------------------------- |
| `variant`        | `'dialog' \| 'drawer' \| 'sheet' \| 'actionSheet' \| 'fullscreen'` | `'dialog'`   | 呈现形态。                    |
| `placement`      | `Placement`                                                        | variant 决定 | 位置。                        |
| `size`           | `'sm' \| 'md' \| 'lg' \| 'xl' \| 'full' \| number \| string`       | `'md'`       | 尺寸。                        |
| `title`          | `ReactNode`                                                        | —            | 标题；提供可访问名。          |
| `description`    | `ReactNode`                                                        | —            | 描述。                        |
| `children`       | `ReactNode`                                                        | —            | 内容。                        |
| `footer`         | `ReactNode \| false`                                               | 默认操作区   | 页脚。                        |
| `actions`        | `ActionConfig[]`                                                   | —            | 默认页脚动作。                |
| `closeButton`    | `boolean`                                                          | `true`       | 关闭按钮。                    |
| `closeOnConfirm` | `boolean`                                                          | `true`       | 动作后关闭。                  |
| `loading`        | `boolean`                                                          | `false`      | 内容加载。                    |
| `confirmLoading` | `boolean`                                                          | `false`      | 确认按钮加载。                |
| `draggable`      | `boolean`                                                          | `false`      | 可拖动（dialog）。            |
| `resizable`      | `boolean`                                                          | `false`      | 可调整大小（dialog/drawer）。 |
| `fullscreenable` | `boolean`                                                          | `true`       | 可全屏。                      |
| `destroyOnClose` | `boolean`                                                          | `true`       | 关闭销毁。                    |
| `showHandle`     | `boolean`                                                          | sheet `true` | 底部拖拽把手。                |

## 事件

`onOpenChange`、`onConfirm`、`onCancel`、`onClose`、`onResize`、`onDragEnd`。

## 插槽

`header`、`title`、`description`、`default`、`footer`、`actions`、`close`、`handle`。

## 状态与变体

`dialog`、`drawer`（left/right）、`sheet`（bottom）、`actionSheet`、`fullscreen`；`open`、`closing`、`loading`、`confirming`、`error`。

## 键盘与可访问性

- `role="dialog"`（危险确认用 `alertdialog`）；`aria-modal="true"`；`aria-labelledby` + `aria-describedby`。
- 焦点陷阱：打开时进入初始焦点（标题/第一个可交互项/确认按钮，按语义选择）；Tab 循环；Esc 关闭（可配）；关闭后焦点归还触发元素。
- 背景 `inert`；滚动锁；嵌套弹层只关最上层。
- 动作按钮有明确动词；破坏性动作不与取消并排同色。

## 平台适配

- Mobile：默认底部 sheet；下滑关闭；返回键关闭；安全区；高度不超过视口。
- Web：dialog 居中，drawer 侧滑；宽屏限制最大宽度。
- 键盘弹起时内容区滚动，按钮保持可见。

## 组合与相关控件

- 轻量确认 → `Popconfirm`。
- 非模态浮层 → `Popover`。
- 提示 → `Tooltip`/`Toast`。
- 页面内抽屉 → `variant='drawer'`。
- 动作菜单 → `variant='actionSheet'` + `Menu` 模式。

## 反例与边界

- 不嵌套超过两层弹层。
- 不在弹层里再开同权重弹层；先关闭或合并。
- 不用弹层展示可以用页面承载的长表单。
- 不自动关闭需要用户阅读的错误。
