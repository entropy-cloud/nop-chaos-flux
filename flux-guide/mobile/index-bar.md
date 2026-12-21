# 索引条（`index-bar`）

> 非弹层组件：贴容器右侧的字母/键索引条（通讯录式），按住拖动定位到键，并可将目标滚动容器内的锚点滚到视口顶部。放在 `position: relative` 的列表容器内使用（自身绝对定位于右侧全高）。

> 源码：`packages/flux-renderers-mobile/src/index-bar.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts`

## 最小示例

```jsonc
{
  "type": "container",
  "className": "relative",
  "body": [
    {
      "type": "index-bar",
      "items": [
        { "label": "A", "value": "a" },
        { "label": "B", "value": "b" },
        { "label": "C", "value": "c" },
      ],
      "targetSelector": "#contact-list",
      "onChange": {
        "action": "showToast",
        "args": { "level": "info", "message": "${label}" },
      },
    },
  ],
}
```

## Props

| 属性             | 类型               | 默认值  | 说明                                                                                                            |
| ---------------- | ------------------ | ------- | --------------------------------------------------------------------------------------------------------------- |
| `items`          | `{label, value}[]` | —       | 索引键列表；为空时组件不渲染                                                                                    |
| `targetSelector` | string             | —       | 联动滚动容器选择器；键定位后滚动容器内 `[data-index-anchor="<序号>"]` 元素至视口顶部（0 基，与 items 序号对应） |
| `disabled`       | boolean            | `false` | 禁用触摸定位                                                                                                    |

通用属性见 `../README.md#5-跨组件共性`。

## 事件

| 事件       | payload                                   | 说明                                                                             |
| ---------- | ----------------------------------------- | -------------------------------------------------------------------------------- |
| `onChange` | `{ type: "select", index, value, label }` | 手指滑动过程中定位键变化时派发；payload 注入动作 args（`${value}` / `${label}`） |

## 进阶

- **锚点约定**：联动滚动需消费方在容器内每组标题元素上放 `data-index-anchor="<序号>"`（0 基，对应 items 下标）；选择器非法或锚点不存在时静默不滚动，不抛错。
- **定位容错**：用 `document.elementFromPoint` + `[data-index-key]` 找键，键间空隙/超出条范围时按几何位置钳制到最近键。
- **非模态**：不占全局 z-index 坐席、不锁页面滚动；激活键旁显示大号气泡提示，松手后气泡消失（最近选中键通过 `data-selected` 保留标记）。
