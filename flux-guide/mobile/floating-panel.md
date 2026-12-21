# 浮层（`floating-panel` / `floating-bubble`）

> 两个 `position: fixed` 悬浮组件：`floating-panel` 是多锚点可拖拽的底部面板（拖面板/滚内容自动仲裁），`floating-bubble` 是可拖拽、磁吸边缘的悬浮球（典型场景：快捷入口）。

## floating-panel 最小示例

> 源码：`packages/flux-renderers-mobile/src/floating-panel.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-aux.ts`

```jsonc
{
  "type": "floating-panel",
  "anchors": [120, 320],
  "onChange": {
    "action": "setValue",
    "args": { "path": "panelAnchor", "value": "${index}" },
  },
  "body": [{ "type": "text", "text": "面板内容；满屏后可滚动" }],
}
```

### floating-panel Props

| 属性            | 类型     | 默认值           | 说明                                                           |
| --------------- | -------- | ---------------- | -------------------------------------------------------------- |
| `anchors`       | number[] | —                | 锚点高度数组（px）；非正数被过滤并升序排序，拖拽后吸附最近锚点 |
| `defaultHeight` | number   | 吸附到第一个锚点 | 初始高度（px）                                                 |
| `disabled`      | boolean  | `false`          | 禁用拖拽                                                       |

通用属性见 `../README.md#5-跨组件共性`。

### floating-panel 事件

| 事件       | payload                             | 说明                                                 |
| ---------- | ----------------------------------- | ---------------------------------------------------- |
| `onChange` | `{ type: "anchor", index, height }` | 面板落定到新锚点时派发（点击把手循环锚点也走此路径） |

### floating-panel 插槽

| 插槽   | 说明                                   |
| ------ | -------------------------------------- |
| `body` | 面板内容；面板到最高锚点后该区域可滚动 |

## floating-bubble 最小示例

> 源码：`packages/flux-renderers-mobile/src/floating-bubble.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-aux.ts`

```jsonc
{
  "type": "floating-bubble",
  "initialX": 320,
  "initialY": 700,
  "onClick": { "action": "showToast", "args": { "level": "info", "message": "快捷入口" } },
}
```

### floating-bubble Props

| 属性        | 类型    | 默认值                  | 说明                                                 |
| ----------- | ------- | ----------------------- | ---------------------------------------------------- |
| `initialX`  | number  | 容器右缘（视口宽 − 48） | 初始 X（px，相对视口左缘）                           |
| `initialY`  | number  | 容器底缘（视口高 − 48） | 初始 Y（px，相对视口上缘）                           |
| `magnetic`  | boolean | `true`                  | 松手吸附最近的左右边缘                               |
| `ariaLabel` | string  | i18n「快捷动作」        | 可访问名称；绑定 `onClick` 后以 `role="button"` 呈现 |
| `disabled`  | boolean | `false`                 | 禁用拖拽与点击                                       |

### floating-bubble 事件

| 事件      | payload             | 说明                                             |
| --------- | ------------------- | ------------------------------------------------ |
| `onClick` | `{ type: "click" }` | 位移小于 6px 的点按（键盘 Enter/Space 同效）派发 |

## 进阶

- **面板滚动仲裁**：未到最高锚点时拖拽归属面板；到最高锚点后下拉归属面板、上滑归属内容滚动（内容 `scrollTop > 0` 时始终滚内容），仲裁逐 touchmove 重估，支持手势中途移交。拖拽期间锁定页面滚动穿透。
- **把手可点**：面板顶部把手是一个按钮，点击在锚点间循环切换（仅一个锚点或 disabled 时禁用），并带 `aria-expanded` 展开态。
- **气泡边界**：拖拽出视口边界有 rubberband 阻尼（视觉），落点始终钳制在视口内；`magnetic` 只吸附水平边缘，Y 轴不吸附。
- **气泡点击判定**：拖动位移任一轴超过 6px 即视为拖拽（不派发 onClick）；`ariaLabel` / `role="button"` / 键盘支持仅在绑定了 `onClick` 时生效。
- 气泡本体无插槽（固定渲染圆点），面板内容走 `body` 插槽；主题变量：`--nop-floating-panel-bg/fg`、`--nop-floating-bubble-bg/fg`（带内置回退色，见 `../14-theming.md`）。
