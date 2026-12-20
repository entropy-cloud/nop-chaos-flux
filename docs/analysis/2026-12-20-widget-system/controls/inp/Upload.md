# Upload 上传

> INP-09 · 输入 · 平台 W/M · kind input · valueKind file · a11y `button + list`
> 继承：BaseProps、FieldProps、PermissionProps、A11yProps

## 用途

文件、图片、头像、凭证、导入文件、证据材料的上传与预览。值是文件集合，即使只有一个文件也是数组。

## 值模型

`FileItem[]`（见 `01-foundations.md` §2.5）。空值 `[]`。单文件用 `maxCount = 1`，不改变类型。

## 属性

### 继承

- `FieldProps`、`PermissionProps`。

### 专有

| 属性              | 类型                                                  | 默认       | 说明                                  |
| ----------------- | ----------------------------------------------------- | ---------- | ------------------------------------- |
| `accept`          | `string`                                              | —          | MIME/扩展名过滤，如 `image/*,.pdf`。  |
| `multiple`        | `boolean`                                             | `false`    | 多文件。                              |
| `maxCount`        | `number`                                              | `Infinity` | 最大数量。                            |
| `maxSize`         | `number`                                              | —          | 单文件最大字节。                      |
| `minSize`         | `number`                                              | —          | 单文件最小字节。                      |
| `listType`        | `'text' \| 'picture' \| 'picture-card'`               | `'text'`   | 列表样式。                            |
| `drag`            | `boolean`                                             | `false`    | 拖拽上传区。                          |
| `capture`         | `'user' \| 'environment' \| false`                    | `false`    | 移动端直接拍照/录像。                 |
| `crop`            | `boolean \| CropConfig`                               | `false`    | 图片裁剪。                            |
| `compress`        | `boolean \| CompressConfig`                           | `false`    | 图片压缩。                            |
| `directory`       | `boolean`                                             | `false`    | 目录上传。                            |
| `action`          | `string`                                              | —          | 上传地址；与 `customRequest` 二选一。 |
| `customRequest`   | `(options: UploadRequest) => { abort(): void }`       | —          | 自定义传输。                          |
| `headers`         | `Record<string, string>`                              | —          | 请求头。                              |
| `withCredentials` | `boolean`                                             | `false`    | 携带凭证。                            |
| `chunk`           | `boolean \| ChunkConfig`                              | `false`    | 分片上传。                            |
| `concurrency`     | `number`                                              | `3`        | 并发数。                              |
| `autoUpload`      | `boolean`                                             | `true`     | 选后自动上传。                        |
| `sortable`        | `boolean`                                             | `false`    | 列表可排序。                          |
| `beforeUpload`    | `(file: File) => boolean \| Promise<boolean \| File>` | —          | 上传前校验/转换。                     |
| `onProgress`      | `(file: FileItem) => void`                            | —          | 进度。                                |
| `onSuccess`       | `(file: FileItem, response: unknown) => void`         | —          | 成功。                                |
| `onError`         | `(file: FileItem, error: Error) => void`              | —          | 失败。                                |
| `onRemove`        | `(file: FileItem) => boolean \| Promise<boolean>`     | —          | 删除前确认。                          |
| `onPreview`       | `(file: FileItem) => void`                            | —          | 预览。                                |
| `onRetry`         | `(file: FileItem) => void`                            | —          | 重试。                                |

## 事件

`onChange(FileItem[], context)`、`onProgress`、`onSuccess`、`onError`、`onRemove`、`onPreview`、`onRetry`。

## 插槽

`trigger`、`item`、`empty`、`tip`、`actions`。

## 状态与变体

`idle`、`dragging`、`uploading`、`success`、`error`、`removed`、`disabled`、`readOnly`。每项有独立状态与进度。

## 键盘与可访问性

- 触发区是按钮（或带 `role="button"` 的区域），Enter/Space 打开文件选择。
- 拖拽区不是唯一入口；必须有键盘可用的按钮。
- 文件列表用 `list`；每项有名称、大小、状态、进度（`progressbar` 语义）、删除/重试按钮的可访问名。
- 错误逐项播报，且汇总到字段错误。
- 图片缩略图有替代文本（文件名）。

## 平台适配

- 移动端支持拍照、相册、文件；权限被拒绝时给出可操作提示。
- 触控目标 ≥ 44×44；列表项滑动删除需确认。
- 大文件分片、断点续传、后台继续；页面隐藏时暂停并提示。

## 组合与相关控件

- 头像 → `Upload(maxCount=1, listType='picture-circle')` + `Image` 裁剪。
- 导入 → `DataImportWizard`。
- 证据材料 → `MediaCapture` + `Upload`。
- 文档预览 → `DocumentViewer`。

## 反例与边界

- 不把文件内容存进表单值；只存 `FileItem` 元数据与 URL。
- 不在前端做唯一的安全校验；类型/大小/病毒扫描服务端也要做。
- 不用 `Upload` 做签名（用 `SignaturePad`）或富文本图片（用编辑器的上传适配器）。
