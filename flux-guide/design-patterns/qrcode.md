# QR Code 二维码（`qrcode`）

> 把值渲染成二维码 canvas。value/size/level/颜色任一变化即重绘；生成失败显示错误占位并派发 `onLoadError`。
>
> 源码：`packages/flux-renderers-content/src/qrcode.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`
>
> 通用属性见 `../README.md#5-跨组件共性`。

## 最小示例

```jsonc
{
  "type": "qrcode",
  "value": "https://example.com",
  "size": 200,
  "level": "M",
}
```

## Props

| 属性         | 类型                       | 默认值      | 说明                                                                                            |
| ------------ | -------------------------- | ----------- | ----------------------------------------------------------------------------------------------- |
| `value`      | `unknown`                  |             | 编码内容；非字符串值转字符串后编码，为空时渲染占位（i18n `flux.common.noValue`，zh-CN「无值」） |
| `size`       | `number`                   | `128`       | 二维码像素尺寸（正数生效）                                                                      |
| `level`      | `'L' \| 'M' \| 'Q' \| 'H'` | `'M'`       | 纠错级别；非法值回退 M                                                                          |
| `foreground` | `string`                   | `'#000000'` | 前景色（深色模块）                                                                              |
| `background` | `string`                   | `'#ffffff'` | 背景色（浅色模块）                                                                              |

## 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                                                               |
| ------- | ------------------------- | ---------------------------------------------------------------------------------- |
| `label` | 无                        | 底部标签（figcaption），value-or-region；字符串 label 同时用作 canvas 的无障碍名称 |

## 事件

| 事件          | payload | 说明                                                                 |
| ------------- | ------- | -------------------------------------------------------------------- |
| `onLoadError` | 无      | 二维码生成失败（如内容超长）；显示破坏色错误占位。任一输入变化后重试 |
