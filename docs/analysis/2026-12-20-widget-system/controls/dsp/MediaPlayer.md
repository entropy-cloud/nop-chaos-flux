# MediaPlayer 媒体播放

> DSP-08 · 展示 · 平台 W/M · kind display · valueKind none · a11y `region` + 原生媒体语义
> 继承：BaseProps、MediaProps、A11yProps

## 用途

播放视频或音频：培训材料、监控回放、客服录音、产品视频。它不负责采集（`MediaCapture`）或文档预览（`DocumentViewer`）。

## 值模型

无值。`src` 与播放状态是展示数据。

## 属性

### 继承

- `MediaProps`：`src`、`poster`、`controls`、`autoPlay`、`muted`、`loop`、`playsInline`、`captions`、`transcript`、`objectFit`。

### 专有

| 属性                 | 类型                                              | 默认               | 说明               |
| -------------------- | ------------------------------------------------- | ------------------ | ------------------ |
| `mediaType`          | `'video' \| 'audio'`                              | 由 mime 推断       | 媒体类型。         |
| `preload`            | `'none' \| 'metadata' \| 'auto'`                  | `'metadata'`       | 预加载。           |
| `playbackRates`      | `number[]`                                        | `[0.5, 1, 1.5, 2]` | 倍速选项。         |
| `chapters`           | `{ start: number; end: number; title: string }[]` | —                  | 章节。             |
| `aspectRatio`        | `number \| string`                                | `16/9`（视频）     | 比例。             |
| `onTimeUpdate`       | `(time: number, duration: number) => void`        | —                  | 时间更新（节流）。 |
| `onEnded`            | `() => void`                                      | —                  | 结束。             |
| `onError`            | `(error: MediaError) => void`                     | —                  | 错误。             |
| `onFullscreenChange` | `(fullscreen: boolean) => void`                   | —                  | 全屏。             |

## 事件

`onTimeUpdate`、`onEnded`、`onError`、`onFullscreenChange`、`onPlay`、`onPause`、`onSeek`。

## 插槽

`controls`、`overlay`、`transcript`、`chapters`、`poster`。

## 状态与变体

`idle`、`loading`、`playing`、`paused`、`buffering`、`ended`、`error`。`video` 与 `audio` 共用同一契约。

## 键盘与可访问性

- 原生或自定义控制条必须支持：Space 播放/暂停，←→ 快退/快进，↑↓ 音量，M 静音，F 全屏，C 字幕。
- 有声音的视频必须提供字幕；音频必须提供文字稿。自动播放只能静音。
- 控件按钮有可访问名；时间显示 `aria-valuetext`。
- 不得键盘陷阱；Esc 退出全屏。

## 平台适配

- 移动端 `playsInline`，全屏用平台能力；后台播放策略由宿主声明。
- 触控控制条 ≥ 44×44；手势（双击快进）不能替代按钮。
- 字幕字号可调，支持系统样式。

## 组合与相关控件

- 采集 → `MediaCapture`。
- 文档 → `DocumentViewer`。
- 图片 → `ImageViewer`。

## 反例与边界

- 不自动播放带声音的媒体。
- 不省略字幕/文字稿。
- 不用 `div` 自绘所有控制而不提供键盘支持。
