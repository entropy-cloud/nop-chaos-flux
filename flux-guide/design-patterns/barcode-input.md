# Barcode Input 条码输入（`barcode-input`）

> 表单字段组件：手动输入 + 摄像头扫码（原生 BarcodeDetector 优先 / zxing wasm 回退）、
> 连续扫码、批量队列与校验。

> 源码：`packages/flux-renderers-scheduling/src/barcode-input/barcode-input.tsx` · 契约：`packages/flux-renderers-scheduling/src/barcode-input/barcode-input-capability-contracts.ts`

## 最小示例

```json
{
  "type": "barcode-input",
  "name": "productCode",
  "label": "产品条码",
  "placeholder": "输入或扫描条码",
  "formats": ["qr_code", "code_128", "ean_13"],
  "scanButton": true,
  "wasmUrl": "https://static.example.com/zxing/barcode-detector.wasm"
}
```

> 扫码通道：原生 `BarcodeDetector` 优先；环境不支持时回退 zxing wasm——`wasmUrl` 必须
> 显式提供（无内建默认端点，fail-closed），wasm 经宿主 `RendererEnv.fetcher` 加载。

## 连续扫码与批量模式

```json
{
  "type": "barcode-input",
  "name": "assetCodes",
  "label": "盘点资产",
  "continuousScan": true,
  "scanInterval": 300,
  "batchMode": true,
  "formats": ["qr_code", "data_matrix"]
}
```

> `batchMode: true` 时不逐条派发 `onScan`，每次识别（含连续同值）都向扫码面板队列追加
> 一条 `pending` 条目；`autoSubmit` 时逐条派发 `onScan` 并标记 `submitted`，否则由宿主
> 在面板内统一提交。条目状态 `pending`/`submitted`/`duplicate` 在用，`error` 为预留。

## 自动提交与校验

```json
{
  "type": "barcode-input",
  "name": "barcode",
  "label": "条码",
  "autoSubmit": true,
  "scanOnFocus": true,
  "clearable": true,
  "pattern": "^[A-Z]{2}-[0-9]{4}$",
  "validate": {
    "action": { "action": "ajax", "args": { "url": "/api/barcode/check" } },
    "debounce": 500
  },
  "onScan": {
    "action": "ajax",
    "args": { "url": "/api/products/${barcode}" }
  }
}
```

> 校验分两层。扫码本地检查按 `required` → `minLength` → `maxLength` → `pattern` 顺序
> 执行（回溯不安全的 `pattern` 直接拒绝）；**`validate.message` 是扫码一票否决文案**：
> 只要声明，任何扫码结果都以该文案拒绝（不写值、不派发 `onScan`，手工输入不受影响），
> 因此纯文案的 `validate` 无法做出"部分通过"的扫码校验。`required`/`minLength`/
> `maxLength`/`pattern` 与 `validate.action`（宿主表单 async 校验规则，`debounce`/
> `message` 透传）同时进入表单校验，在提交与字段事件时执行。

## Props

| 属性                    | 类型                               | 默认值     | 说明                                                                 |
| ----------------------- | ---------------------------------- | ---------- | -------------------------------------------------------------------- |
| `name`                  | `string`                           | -          | 表单项名称（扫码成功写回 `form.setValue(name, value)`）              |
| `label`                 | `string`                           | -          | 标签文本                                                             |
| `placeholder`           | `string`                           | -          | 占位文本                                                             |
| `required`              | `boolean`                          | -          | 必填                                                                 |
| `disabled`              | `boolean`                          | -          | 禁用（含扫码通道）                                                   |
| `readOnly`              | `boolean`                          | -          | 只读                                                                 |
| `clearable`             | `boolean`                          | -          | 显示清除按钮                                                         |
| `trimContents`          | `boolean`                          | -          | 裁剪首尾空白                                                         |
| `minLength`/`maxLength` | `number`                           | -          | 输入长度限制                                                         |
| `pattern`               | `string`                           | -          | 正则校验                                                             |
| `validate`              | `{ action?, debounce?, message? }` | -          | `action` 进宿主表单 async 校验；`message` 是扫码拒绝文案（见上节注） |
| `formats`               | `BarcodeFormat[]`                  | 全部 12 种 | 支持的条码格式数组（见下）                                           |
| `continuousScan`        | `boolean`                          | `false`    | 连续扫码模式（识别后不关面板）                                       |
| `scanButton`            | `boolean`                          | `true`     | 显示扫码按钮（摄像头可用性检查失败后自动隐藏）                       |
| `scanInterval`          | `number`                           | `300`      | 识别轮询间隔 ms                                                      |
| `batchMode`             | `boolean`                          | `false`    | 批量模式（结果入队而非立即 `onScan`，同值不去重）                    |
| `torchButton`           | `boolean`                          | `false`    | 显示手电筒按钮（设备支持时）                                         |
| `wasmUrl`               | `string`                           | -          | zxing wasm 地址（原生 BarcodeDetector 优先；wasm 回退必须显式提供）  |
| `scanButtonClassName`   | `string`                           | -          | 扫码按钮类名                                                         |
| `autoSubmit`            | `boolean`                          | `false`    | 扫码后自动提交表单                                                   |
| `scanOnFocus`           | `boolean`                          | `false`    | 聚焦后自动开启扫码                                                   |

通用表单项属性（`readOnly`/`required`/`mode`/`labelAlign`/`hint`/`description`…）见
`../README.md#5-跨组件共性`。

## 事件

| 事件          | payload                                      | 说明                                                    |
| ------------- | -------------------------------------------- | ------------------------------------------------------- |
| `onScan`      | `{ type: 'scan', barcode, format }`          | 扫码成功（payload 键可直接作模板绑定，如 `${barcode}`） |
| `onScanError` | `{ type: 'scan-error', error: { message } }` | 扫码失败                                                |
| `onMount`     | -                                            | 挂载完成                                                |
| `onUnmount`   | -                                            | 卸载前                                                  |

## 组件方法（`component:<id>`）

| 方法               | 参数 | 说明                                 |
| ------------------ | ---- | ------------------------------------ |
| `clear`            | -    | 清空当前条码值                       |
| `reset`            | -    | 重置扫码器到初始状态                 |
| `focus`            | -    | 聚焦输入框                           |
| `scanNow`          | -    | 立即触发一次扫码                     |
| `stopScan`         | -    | 停止进行中的扫码                     |
| `resetWasmPromise` | -    | 重置 WASM 解码器 promise（换地址后） |

## 支持格式

`aztec`, `code_39`, `code_93`, `code_128`, `data_matrix`, `ean_8`, `ean_13`, `itf`,
`pdf_417`, `qr_code`, `upc_a`, `upc_e`
