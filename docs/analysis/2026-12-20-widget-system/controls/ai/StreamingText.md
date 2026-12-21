# StreamingText 流式文本

> AI-03 · 智能 · 平台 W/M · kind primitive · valueKind stream · a11y `log` / `status`
> 继承：BaseProps、A11yProps

## 用途

增量渲染流式内容：模型输出、日志、实时命令结果。它负责缓冲、节流、背压、自动滚动与中断恢复，不负责消息外壳。

## 值模型

```ts
interface StreamState {
  chunks: { seq: number; text: string }[];
  status: 'idle' | 'connecting' | 'streaming' | 'paused' | 'done' | 'aborted' | 'error';
  error?: Error;
}
```

## 属性

| 属性          | 类型                                            | 默认        | 说明                           |
| ------------- | ----------------------------------------------- | ----------- | ------------------------------ |
| `stream`      | `AsyncIterable<string \| Chunk> \| StreamState` | `*`         | 数据来源。                     |
| `text`        | `string`                                        | —           | 已聚合文本（受控时）。         |
| `status`      | `StreamStatus`                                  | 推断        | 状态。                         |
| `onDone`      | `(text: string) => void`                        | —           | 完成。                         |
| `onAbort`     | `() => void`                                    | —           | 中断。                         |
| `onRetry`     | `() => void`                                    | —           | 重试。                         |
| `onError`     | `(error) => void`                               | —           | 错误。                         |
| `markdown`    | `boolean`                                       | `true`      | 增量 Markdown。                |
| `cursor`      | `boolean`                                       | `true`      | 光标。                         |
| `throttleMs`  | `number`                                        | `50`        | 渲染节流。                     |
| `announceMs`  | `number`                                        | `500`       | 读屏播报节流。                 |
| `maxBuffer`   | `number`                                        | `1_000_000` | 最大缓冲字符；超出截断并提示。 |
| `autoScroll`  | `boolean`                                       | `true`      | 自动滚动。                     |
| `renderChunk` | `(chunk, index) => ReactNode`                   | —           | 自定义块渲染。                 |

## 事件

`onDone`、`onAbort`、`onRetry`、`onError`、`onScrollPause`、`onResume`.

## 插槽

`cursor`、`prefix`、`suffix`、`error`、`actions`、`placeholder`。

## 状态与变体

`idle`、`connecting`、`streaming`、`paused`、`done`、`aborted`、`error`、`truncated`。

## 键盘与可访问性

- 容器 `aria-live="polite"`、`aria-busy`；每 `announceMs` 或按句子播报一次，不逐 token。
- 提供“暂停/恢复播报”与“跳到最新”；用户滚动时暂停自动滚动。
- `aborted` 保留已收到内容并标注“已停止”；`error` 保留内容并显示重试。
- 完成后一次性提供全文，便于读屏与复制。

## 平台适配

- 移动端自动滚动与键盘避让；用户上滑后显示“回到最新”。
- 长文本虚拟化或分段折叠；代码块横向滚动。
- 减少动效时关闭光标闪烁。

## 组合与相关控件

- 消息 → `ChatMessage`。
- 推理 → `ReasoningPanel` 模式。
- 日志 → `LogViewer` 模式（等宽、级别、搜索）。
- 实时数据 → `LiveDataSource`。

## 反例与边界

- 不伪造打字速度；渲染真实到达的内容。
- 不在每个 token 上触发 React 全树更新。
- 不把错误当成正常结束。
