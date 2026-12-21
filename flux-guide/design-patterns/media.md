# 媒体组件（Audio / Video / Carousel）

> `audio` / `video` 渲染原生媒体元素（figure 包裹，可带封面与标题），二者共享同一错误契约：未提供 `src` 时渲染空态占位（不派发事件）；`src` 加载失败时渲染破坏色错误占位并派发 `onLoadError`；`src` 变化后自动重置重试。`carousel` 渲染图片轮播，无媒体错误契约。

> 通用属性见 `../README.md#5-跨组件共性`。

---

## Audio 音频（`audio`）

> 源码：`packages/flux-renderers-content/src/audio.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "audio",
  "src": "https://example.com/audio.mp3",
  "controls": true,
}
```

### Props

| 属性       | 类型                 | 默认值  | 说明                                                    |
| ---------- | -------------------- | ------- | ------------------------------------------------------- |
| `src`      | `string`             |         | 音频 URL，支持 `${}`                                    |
| `poster`   | `string`             |         | 封面图片（音频无视频帧，作视觉封面，渲染在播放器上方）  |
| `autoPlay` | `boolean`            | `false` | 自动播放（受浏览器自动播放策略约束）                    |
| `loop`     | `boolean`            | `false` | 循环播放                                                |
| `controls` | `boolean`            | `true`  | 显示原生播放控件                                        |
| `tracks`   | `MediaTrackSchema[]` |         | 文本替代轨（章节/描述/元数据），渲染为 `<track>` 子元素 |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                |
| ------- | ------------------------- | ----------------------------------- |
| `title` | 无                        | 标题（figcaption），value-or-region |

### 事件

| 事件          | payload | 说明                                             |
| ------------- | ------- | ------------------------------------------------ |
| `onLoadError` | 无      | src 加载失败；显示破坏色错误占位。src 变化后重置 |

### MediaTrackSchema

| 字段      | 类型                                                                      | 必填 | 说明                        |
| --------- | ------------------------------------------------------------------------- | ---- | --------------------------- |
| `kind`    | `'captions' \| 'subtitles' \| 'descriptions' \| 'chapters' \| 'metadata'` | 是   | track 类型                  |
| `src`     | `string`                                                                  | 是   | track 资源地址（WebVTT 等） |
| `srcLang` | `string`                                                                  |      | 语言标签（BCP 47）          |
| `label`   | `string`                                                                  |      | 展示标题                    |
| `default` | `boolean`                                                                 |      | 默认启用该 track            |

---

## Video 视频（`video`）

> 源码：`packages/flux-renderers-content/src/video.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "video",
  "src": "${videoUrl}",
  "poster": "${thumbnailUrl}",
  "controls": true,
  "width": 640,
  "height": 360,
}
```

### Props

| 属性               | 类型                 | 默认值  | 说明                                                 |
| ------------------ | -------------------- | ------- | ---------------------------------------------------- |
| `src`              | `string`             |         | 视频 URL，支持 `${}`                                 |
| `poster`           | `string`             |         | 播放前展示的预览帧                                   |
| `autoPlay`         | `boolean`            | `false` | 自动播放（autoplay 场景常需配合 `muted` 才生效）     |
| `loop`             | `boolean`            | `false` | 循环播放                                             |
| `controls`         | `boolean`            | `true`  | 显示原生播放控件                                     |
| `muted`            | `boolean`            | `false` | 静音                                                 |
| `width` / `height` | `number \| string`   |         | 数字按 px，字符串支持任意 CSS 单位                   |
| `tracks`           | `MediaTrackSchema[]` |         | 字幕/音轨（WCAG captions），结构同 Audio 的 `tracks` |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                |
| ------- | ------------------------- | ----------------------------------- |
| `title` | 无                        | 标题（figcaption），value-or-region |

### 事件

| 事件          | payload | 说明                                             |
| ------------- | ------- | ------------------------------------------------ |
| `onLoadError` | 无      | src 加载失败；显示破坏色错误占位。src 变化后重置 |

---

## Carousel 轮播（`carousel`）

> 图片轮播（embla 内核）：自动播放、循环、指示点、前后控件；支持 `component:next/prev/setValue` 编程控制。

> 源码：`packages/flux-renderers-content/src/carousel.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "carousel",
  "id": "banner",
  "autoPlay": true,
  "interval": 3000,
  "items": [
    { "image": "/img/banner1.jpg", "title": "春季促销", "caption": "全场八折" },
    { "image": "/img/banner2.jpg", "title": "新品上市", "caption": "限时抢购" },
  ],
}
```

### Props

| 属性         | 类型                   | 默认值  | 说明                                                                                                                   |
| ------------ | ---------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------- |
| `items`      | `CarouselItemSchema[]` |         | 轮播项集合。每项仅支持 `image`（媒体地址）、`title`（标题）、`caption`（说明）三个字段；无 `image` 时渲染"第 N 张"占位 |
| `autoPlay`   | `boolean`              | `false` | 自动轮播。悬停/聚焦/离屏时暂停；用户开启减弱动态效果（prefers-reduced-motion）时不启动                                 |
| `interval`   | `number`               | `5000`  | 自动轮播间隔（ms）；非正数或非数字回退默认                                                                             |
| `loop`       | `boolean`              | `true`  | 循环（末尾回到开头）                                                                                                   |
| `controls`   | `boolean`              | `true`  | 显示左右切换控件                                                                                                       |
| `indicators` | `boolean`              | `true`  | 显示底部指示点（点击跳转到对应页）                                                                                     |

### 事件

| 事件       | payload                                          | 说明                                                               |
| ---------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| `onChange` | `{ type: 'carousel:change', activeIndex, item }` | 当前页变化（滑动/自动播放/指示点/编程控制）时派发；`item` 为当前项 |

### 组件方法

| `component:<id>` | 参数                | 返回        | 说明                                                     |
| ---------------- | ------------------- | ----------- | -------------------------------------------------------- |
| `next`           | 无                  | `{ index }` | 滚动到下一张                                             |
| `prev`           | 无                  | `{ index }` | 滚动到上一张                                             |
| `setValue`       | `{ value: number }` | `{ index }` | 跳转到指定索引（钳制到有效范围）；参数无法转为数字时报错 |

```jsonc
// 示例：按钮点击把轮播跳到第 3 张（index 从 0 计）。
// 目标组件与动作必须在同一 schema 树内，编译期才能校验方法与参数。
{
  "type": "page",
  "body": [
    {
      "type": "carousel",
      "id": "banner",
      "autoPlay": true,
      "items": [{ "image": "/img/banner1.jpg" }, { "image": "/img/banner2.jpg" }],
    },
    {
      "type": "button",
      "label": "查看新品",
      "onClick": {
        "action": "component:setValue",
        "componentId": "banner",
        "args": { "value": 2 },
      },
    },
  ],
}
```

### 进阶

- `items` 为空时渲染"暂无数据"占位，不初始化轮播。
- 轮播项没有 `body`/自定义 region 字段，写了会被忽略：

```text
{ "type": "carousel", "items": [{ "image": "/img/s.jpg", "body": [{ "type": "button" }] }] }
// ❌ body 不是 CarouselItemSchema 字段，渲染时被丢弃
```
