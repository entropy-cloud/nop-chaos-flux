# 文件/图片上传（`input-file` / `input-image`）

> 上传字段自己不发请求：选中文件后逐个派发字段上的 `uploadAction`（宿主动作，请求下沉到 action），把动作结果桥接为字段值；form 的 `submitAction` 只提交上传后的字段值（文件引用）。数量上限 `maxFiles`，单文件大小上限 `maxSize`（字节，客户端预检）。

> 源码（共享实现）：`packages/flux-renderers-form-advanced/src/upload-field.tsx` · 契约：`packages/flux-renderers-form-advanced/src/upload-schemas.ts`

## 最小示例

```json
{
  "type": "input-file",
  "name": "attachment",
  "label": "附件",
  "accept": ".pdf,.doc,.docx",
  "maxFiles": 3,
  "uploadAction": { "action": "ajax", "args": { "url": "/api/upload", "method": "post" } }
}
```

## Props

`input-file` 与 `input-image` 共享同一套属性（`previewMode` / `crop` 仅 `input-image`）：

| 属性           | 类型                                                           | 默认值                            | 说明                                                                                                                                                                 |
| -------------- | -------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`        | `string \| UploadResultItem \| (string \| UploadResultItem)[]` | -                                 | 字段值，形态由 `valueMode` / `multiple` 决定（见下「值语义」）；读回时字符串项按 `{ url }` 协议化展示。                                                              |
| `uploadAction` | ActionSchema \| ActionSchema[]                                 | -                                 | 实际上传动作（逐文件派发）。派发 scope 注入 `__uploadFile: { name, size, type }` 与 `__uploadFileRef`（原始 File）；动作结果 `data` 需能取出 `url`（见「值语义」）。 |
| `deleteAction` | ActionSchema \| ActionSchema[]                                 | -                                 | 服务端删除动作；派发 scope 注入 `__deleteFile: { name, url, size }`。失败时文件仍从字段值移除。                                                                      |
| `multiple`     | `boolean`                                                      | `false`                           | 多文件；input 原生多选。                                                                                                                                             |
| `accept`       | `string`                                                       | -                                 | 原生文件类型过滤（如 `".pdf,image/*"`）。                                                                                                                            |
| `maxFiles`     | `number`                                                       | -                                 | 数量上限（剩余配额把在途上传也计入；多选下超出的文件被拒绝并触发 `onReject`，上传完成时二次复核）。                                                                  |
| `maxSize`      | `number`                                                       | -                                 | 单文件字节上限（客户端预检，超限触发 `onReject`，不上传）。                                                                                                          |
| `valueMode`    | `"url"` \| `"object"` \| `"array"`                             | `multiple` 时 `array`，否则 `url` | 字段值形态：每文件贡献 `url` 字符串或完整结果对象。                                                                                                                  |
| `buttonText`   | `string`                                                       | 内置文案（单文件/多文件）         | 上传按钮文本。                                                                                                                                                       |
| `placeholder`  | `string`                                                       | -                                 | 无文件时按钮下方的提示文本。                                                                                                                                         |
| `previewMode`  | `"thumbnail"` \| `"fill"`                                      | `thumbnail`                       | （input-image）缩略图尺寸：小方图 / 通栏。                                                                                                                           |
| `crop`         | `object`                                                       | -                                 | 预留的裁剪工作台扩展点，当前只声明、无实现逻辑。                                                                                                                     |

**值语义**（`UploadResultItem = { url, name?, size?, type?, ... }`，由 `uploadAction` 的结果 `data` 决定；`data` 为含 `url` 的对象、纯 URL 字符串、或包在 `data`/`result` 键下的 `{ url }` 对象均可）：

- 单选 + `url`（默认）：值为上传结果 `url` 字符串；空为 `undefined`。
- 单选 + `object`：值为完整结果对象。
- `multiple`（默认 `valueMode: array`）或 `valueMode: array`：值为数组，元素是完整结果对象；多选 + `valueMode: url` 得 `url[]`。

## 事件

| 事件              | payload（`${event.xxx}` / 模板绑定可用）                 | 说明                                                             |
| ----------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `onUploadSuccess` | `file: { name, size, type }`、`item`（UploadResultItem） | 单个文件上传成功。                                               |
| `onUploadError`   | `file`、`error`（原始错误消息字符串，非本地化文案）      | 单个文件上传失败（含被取消外的错误）。                           |
| `onReject`        | `file`、`reason`（字符串）                               | 文件被拒（超 `maxSize` / 超 `maxFiles`）。界面同时显示拒绝提示。 |
| `onDelete`        | `file: { name?, url?, size? }`                           | 用户移除已上传文件时（先于服务端删除）。                         |
| `onDeleteSuccess` | `file`                                                   | `deleteAction` 成功。                                            |
| `onDeleteFail`    | `file`、`error`                                          | `deleteAction` 失败（文件仍会从字段值移除）。                    |

## 组件方法

| `component:<id>` | 参数 | 返回 | 说明                                                          |
| ---------------- | ---- | ---- | ------------------------------------------------------------- |
| `clear`          | -    | -    | 清空全部已上传值（单选清为 `undefined`，数组形态清为 `[]`）。 |
| `focus`          | -    | -    | 聚焦上传按钮。                                                |

## 常见配方

图片上传（缩略图预览）：

```json
{
  "type": "input-image",
  "name": "avatar",
  "label": "头像",
  "accept": "image/*",
  "uploadAction": { "action": "ajax", "args": { "url": "/api/upload", "method": "post" } },
  "previewMode": "thumbnail"
}
```

多文件上传：

```json
{
  "type": "input-file",
  "name": "files",
  "label": "多文件",
  "multiple": true,
  "accept": ".pdf,.doc,.docx,.xls,.xlsx",
  "maxFiles": 10,
  "maxSize": 10485760,
  "uploadAction": { "action": "ajax", "args": { "url": "/api/upload", "method": "post" } }
}
```

带表单提交（上传先行，表单提交文件引用）：

```json
{
  "type": "form",
  "id": "uploadForm",
  "submitAction": { "action": "ajax", "args": { "url": "/api/save", "method": "post" } },
  "body": [
    { "type": "input-text", "name": "title", "label": "标题", "required": true },
    {
      "type": "input-file",
      "name": "file",
      "label": "文件",
      "required": true,
      "uploadAction": { "action": "ajax", "args": { "url": "/api/upload", "method": "post" } }
    },
    {
      "type": "button",
      "label": "提交",
      "variant": "default",
      "onClick": { "action": "component:submit", "componentId": "uploadForm" }
    }
  ]
}
```

## 进阶

- **未配置 `uploadAction`** 时选择文件直接在本行报错提示（不产生请求、不写值）。
- 上传可取消：等待期间取消或字段卸载会中止请求并丢弃该条目；字段在上传完成瞬间变为只读/禁用时结果也会被丢弃。单选模式下重新选择文件会中止在途上传，仅保留最新选择。
- 并发上传按已提交值累加（每个文件独立派发 `uploadAction`），完成时的 `maxFiles` 复核防止选 burst 超限。
