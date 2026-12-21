# 倒计时（`countdown`）

> 展示型组件：以 `time`（时长）或 `targetTime`（目标时间戳）驱动倒计时文本，走墙钟推导，后台节流不漂移。纯展示，无表单/请求语义。

> 源码：`packages/flux-renderers-mobile/src/countdown.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`

## 最小示例

```jsonc
{
  "type": "countdown",
  "time": 60000,
  "format": "mm:ss",
  "onFinish": { "action": "showToast", "args": { "level": "info", "message": "倒计时结束" } },
}
```

## Props

| 属性          | 类型    | 默认值     | 说明                                                                 |
| ------------- | ------- | ---------- | -------------------------------------------------------------------- |
| `time`        | number  | —          | 倒计时总时长（ms）；与 `targetTime` 同时设置时 `targetTime` 优先     |
| `targetTime`  | number  | —          | 目标时间戳（ms），剩余 = `targetTime - Date.now()`，已过期为 0       |
| `format`      | string  | `HH:mm:ss` | 格式模板；占位符 `DD` `HH` `mm` `ss` `SSS`（补零），其它字符字面输出 |
| `millisecond` | boolean | `false`    | 显示毫秒（`SSS`）；tick 间隔从 1000ms 变为 30ms                      |
| `paused`      | boolean | `false`    | 暂停；恢复时从暂停值继续（墙钟重锚定）                               |
| `autoStart`   | boolean | `true`     | `false` 时挂载后不自动开始                                           |
| `prefix`      | string  | —          | 值前缀文本                                                           |
| `suffix`      | string  | —          | 值后缀文本                                                           |

通用属性见 `../README.md#5-跨组件共性`（注意：本组件不支持 `disabled`，closed 策略下写了会编译报错）。

## 事件

| 事件       | payload              | 说明                                                                |
| ---------- | -------------------- | ------------------------------------------------------------------- |
| `onFinish` | `{ type: "finish" }` | 倒计时归零时恰好派发一次（需已开始且未暂停）；payload 注入动作 args |

## 进阶

- **未配置不空白**：`time` 与 `targetTime` 都缺省时渲染占位提示「未配置倒计时时间」（`data-missing-config="true"`），不是空壳。
- **立即结束**：`time <= 0` 或 `targetTime` 已过期时挂载即处于 finished 态，并触发一次 `onFinish`。
- **配置变更即重置**：运行时改变 `time` / `targetTime` 会重置剩余值并清除 finish 标记（重新开始）；仅切 `autoStart` 只影响启停，不重置进度。
- **不漂移**：每个 tick 由 `Date.now()` 差值推导剩余（而非累减），`setInterval` 被后台节流也不会拉长总时长；`paused` 期间的时间不计数。
