# Barcode Input 条码输入（`barcode-input`）

> 表单字段组件：手动输入 + 摄像头扫码（原生 BarcodeDetector 优先 / zxing wasm 回退）、
> 连续扫码、批量队列与静态校验。

## 最小示例

```json
{
  "type": "barcode-input",
  "name": "productCode",
  "label": "产品条码",
  "placeholder": "输入或扫描条码",
  "formats": ["qr_code", "code_128", "ean_13"],
  "scanButton": true,
  "wasmUrl": "<宿主自托管的 zxing wasm 地址>"
}
```

> 扫码通道：原生 `BarcodeDetector` 优先；环境不支持时回退 zxing wasm——`wasmUrl` 必须
> 显式提供（无内建默认端点，fail-closed）。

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

> `batchMode: true` 时不立即触发 `onScan`，而是把扫码结果压入队列
> （条目状态 `pending → submitted | duplicate`，`error` 为预留状态），由宿主统一处理
> 批量提交。

## 自动提交与校验

```json
{
  "type": "barcode-input",
  "name": "barcode",
  "label": "条码",
  "autoSubmit": true,
  "scanOnFocus": true,
  "clearable": true,
  "validate": {
    "message": "条码不存在"
  },
  "onScan": {
    "action": "ajax",
    "args": { "url": "/api/products/${barcode}" }
  }
}
```

> `validate` 当前只消费 `message`（静态校验文案，配合 `required`/`minLength`/`maxLength`/
> `pattern` 使用）；`validate.action` / `validate.debounce` 已声明但未接线。

## Props

| 属性                    | 类型                                       | 默认值  | 说明                                                                |
| ----------------------- | ------------------------------------------ | ------- | ------------------------------------------------------------------- |
| `name`                  | `string`                                   | -       | 表单项名称（扫码成功写回 `form.setValue(name, value)`）             |
| `label`                 | `string`                                   | -       | 标签文本                                                            |
| `placeholder`           | `string`                                   | -       | 占位文本                                                            |
| `required`              | `boolean`                                  | -       | 必填                                                                |
| `disabled`              | `boolean`                                  | -       | 禁用（含扫码通道）                                                  |
| `readOnly`              | `boolean`                                  | -       | 只读                                                                |
| `clearable`             | `boolean`                                  | -       | 显示清除按钮                                                        |
| `trimContents`          | `boolean`                                  | -       | 裁剪首尾空白                                                        |
| `minLength`/`maxLength` | `number`                                   | -       | 输入长度限制                                                        |
| `pattern`               | `string`                                   | -       | 正则校验                                                            |
| `validate`              | `{ message?: string; action?; debounce? }` | -       | 自定义校验（仅 `message` 生效，action/debounce 未接线）             |
| `formats`               | `BarcodeFormat[]`                          | 全格式  | 支持的条码格式数组（见下）                                          |
| `continuousScan`        | `boolean`                                  | `false` | 连续扫码模式                                                        |
| `scanButton`            | `boolean`                                  | `true`  | 显示扫码按钮（无摄像头能力时自动隐藏）                              |
| `scanInterval`          | `number`                                   | `300`   | 连续扫码间隔 ms                                                     |
| `batchMode`             | `boolean`                                  | `false` | 批量模式（结果入队而非立即 `onScan`）                               |
| `torchButton`           | `boolean`                                  | `false` | 显示手电筒按钮（设备支持时）                                        |
| `wasmUrl`               | `string`                                   | -       | zxing wasm 地址（原生 BarcodeDetector 优先；wasm 回退必须显式提供） |
| `scanButtonClassName`   | `string`                                   | -       | 扫码按钮类名                                                        |
| `autoSubmit`            | `boolean`                                  | `false` | 扫码后自动提交表单                                                  |
| `scanOnFocus`           | `boolean`                                  | `false` | 聚焦后自动开启扫码                                                  |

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
