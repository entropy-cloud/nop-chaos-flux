# 图片查看器（`image-viewer`）

> 受控全屏图片预览：双指捏合缩放、双击 1↔2 倍、横滑翻页、下滑关闭。`open` 完全受控——组件只派发关闭事件，卸载由宿主写回 `open=false`。

> 源码：`packages/flux-renderers-mobile/src/image-viewer.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts`

## 最小示例

```jsonc
{
  "type": "image-viewer",
  "open": "${viewerOpen}",
  "images": ["https://example.com/a.jpg", "https://example.com/b.jpg"],
  "onClose": { "action": "setValue", "args": { "path": "viewerOpen", "value": false } },
}
```

## Props

| 属性           | 类型     | 默认值  | 说明                                                                                |
| -------------- | -------- | ------- | ----------------------------------------------------------------------------------- |
| `images`       | string[] | —       | 图片 URL 列表；为空时即使 `open=true` 也不渲染                                      |
| `open`         | boolean  | `false` | 受控打开；关闭只派发 `onClose`，不自行卸载                                          |
| `initialIndex` | number   | `0`     | 打开时定位的页（0 基），越界钳制到 [0, images.length-1]；每次重新打开按此值重置页码 |
| `disabled`     | boolean  | `false` | 冻结手势响应（弹层仍渲染）                                                          |

通用属性见 `../README.md#5-跨组件共性`。

## 事件

| 事件       | payload                     | 说明                                                                                 |
| ---------- | --------------------------- | ------------------------------------------------------------------------------------ |
| `onClose`  | `{ type: "close", index }`  | 下滑超过 120px / 点击遮罩 / 右上角关闭按钮 / Esc 关闭时派发；宿主应写回 `open=false` |
| `onChange` | `{ type: "change", index }` | 横滑翻页落定（≥60px）或方向键翻页后派发                                              |

## 进阶

- **手势仲裁**：放大态（scale > 1）冻结翻页，单指拖拽为平移；双指捏合以两指中点为锚缩放；双击（300ms 内）在 1 倍与 2 倍间切换（以点按处为锚）。
- **键盘**：Esc 关闭，←/→ 翻页（disabled 时不响应）；弹层为 `role="dialog" aria-modal="true"`，带焦点陷阱与恢复。
- **多图指示器**：多图时底部显示「当前页 / 总数」；翻页后缩放状态重置为 1 倍。
