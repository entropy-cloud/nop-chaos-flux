# 通知栏（`notice-bar`）

> 展示型组件：单行公告条，文本溢出时可跑马灯滚动，多条文案可轮播，可关闭。

> 源码：`packages/flux-renderers-mobile/src/notice-bar.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`

## 最小示例

```jsonc
{
  "type": "notice-bar",
  "text": "系统将于今晚 22:00 进行维护",
  "variant": "warning",
  "closable": true,
  "onClose": { "action": "setValue", "args": { "path": "noticeVisible", "value": false } },
}
```

## Props

| 属性         | 类型                                          | 默认值     | 说明                                                                                                       |
| ------------ | --------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------- |
| `text`       | string \| string[]                            | —          | 通知文本；数组为多条轮播；空数组 / 全空串时不渲染                                                          |
| `scrollable` | boolean                                       | `false`    | 开启跑马灯；仅当文本实际溢出容器宽度时才滚动，否则静态截断                                                 |
| `speed`      | number                                        | `50`       | 滚动速度（px/s）；一个滚动周期 = (文本宽 + 100) / speed 秒（下限 1s）                                      |
| `direction`  | `"left" \| "right"`                           | `"left"`   | 滚动方向：`left`（默认）文本自左向右移动，`right` 自右向左移动（映射与命名直觉相反，为 schema 稳定性锁定） |
| `loop`       | boolean                                       | `true`     | 跑马灯/轮播是否循环；`false` 播完最后一条（或一遍）即停                                                    |
| `closable`   | boolean                                       | `false`    | 显示关闭按钮；点击后整条隐藏并派发 `onClose`                                                               |
| `icon`       | string                                        | 按 variant | Lucide 图标名；缺省用变体默认图标 `info` / `triangle-alert` / `circle-check` / `circle-x`                  |
| `variant`    | `"info" \| "warning" \| "success" \| "error"` | `"info"`   | 视觉变体，同时决定默认图标                                                                                 |

通用属性见 `../README.md#5-跨组件共性`（注意：本组件不支持 `disabled`，closed 策略下写了会编译报错）。

## 事件

| 事件      | payload | 说明                                                                                                                       |
| --------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `onClick` | —       | 点击通知主体；绑定后内容区成为可操作控件（`role="button"` 落在内容区，Enter/Space 同效；未绑定时根节点为 `role="status"`） |
| `onClose` | —       | 点击关闭按钮后派发；整条从 DOM 移除（后续不再渲染）                                                                        |

## 进阶

- **多条轮播**：`text` 为数组时按条切换，每条驻留 3000ms；当前条正在滚动时驻留延长到至少一整个跑马灯周期，保证滚完再切。
- **暂停可达性**：hover / focus 暂停滚动与轮播（WCAG 2.2.2）；系统开启"减少动态效果"（prefers-reduced-motion）时轮播 tick 完全停用。
- **容器宽度自适应**：内部用 ResizeObserver 跟踪容器宽度，宿主布局变化（视口旋转、父级收缩）后重新判定是否溢出滚动。
- **图标即变体回退**：`icon` 只接受单个 Lucide 图标名，解析失败时回退到变体默认图标。
