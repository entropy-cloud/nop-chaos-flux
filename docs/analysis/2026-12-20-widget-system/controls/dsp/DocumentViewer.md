# DocumentViewer 文档查看

> DSP-09 · 展示 · 平台 W/M · kind display · valueKind none · a11y `document + region`
> 继承：BaseProps、PermissionProps、A11yProps

## 用途

查看 PDF、OFD、Office 转换件、合同、回单、对账单。它承担分页、缩放、检索、批注、水印、脱敏、打印与下载权限；`Image` 与 `MediaPlayer` 不应假装能承担这些。

## 值模型

无值。`src`/`file` 是文档来源；页码、缩放是视图状态。

## 属性

### 继承

- `PermissionProps`：`permission`、`redaction`、`audit`、`policy`。

### 专有

| 属性                     | 类型                                            | 默认     | 说明                                 |
| ------------------------ | ----------------------------------------------- | -------- | ------------------------------------ |
| `src`                    | `string \| ArrayBuffer`                         | `*`      | 文档地址或二进制。                   |
| `mimeType`               | `'application/pdf' \| 'application/ofd' \| ...` | 推断     | 文档类型。                           |
| `fileName`               | `string`                                        | —        | 名称；下载与标题使用。               |
| `page`                   | `number`                                        | `1`      | 当前页。                             |
| `defaultPage`            | `number`                                        | `1`      | 非受控页码。                         |
| `totalPages`             | `number`                                        | 加载后   | 总页数。                             |
| `onPageChange`           | `(page: number) => void`                        | —        | 翻页。                               |
| `zoom`                   | `number \| 'auto' \| 'fitWidth' \| 'fitPage'`   | `'auto'` | 缩放。                               |
| `rotation`               | `0 \| 90 \| 180 \| 270`                         | `0`      | 旋转。                               |
| `searchable`             | `boolean`                                       | `true`   | 全文检索。                           |
| `onSearch`               | `(keyword: string) => Promise<SearchHit[]>`     | —        | 检索；可服务端。                     |
| `annotations`            | `Annotation[]`                                  | `[]`     | 批注。                               |
| `onAnnotation`           | `(annotation) => void`                          | —        | 批注增删改。                         |
| `redactions`             | `RedactionRegion[]`                             | `[]`     | 脱敏区域（服务端生成，前端只展示）。 |
| `watermark`              | `string \| WatermarkConfig`                     | —        | 水印。                               |
| `downloadable`           | `boolean`                                       | `false`  | 下载；需权限。                       |
| `printable`              | `boolean`                                       | `false`  | 打印；需权限。                       |
| `onDownload` / `onPrint` | `() => void`                                    | —        | 审计回调。                           |
| `toolbar`                | `boolean \| ReactNode`                          | `true`   | 工具栏。                             |

## 事件

`onPageChange`、`onZoom`, `onSearch`, `onAnnotation`, `onDownload`, `onPrint`, `onError`。

## 插槽

`toolbar`、`sidebar`（缩略图/书签/批注）、`footer`、`loading`、`error`。

## 状态与变体

`loading`、`ready`、`error`、`passwordRequired`、`redacted`、`watermarked`。工具栏可精简或自定义。

## 键盘与可访问性

- 文档区域是 `region`，有文档标题；页是分组，有页码。
- PageUp/PageDown 翻页，+/- 缩放，Ctrl+F 检索，Esc 退出检索。
- 有文本层时必须可选择、可读屏；扫描件必须有 OCR 文本层，否则提供摘要。
- 缩略图侧栏是导航，不是内容。
- 下载/打印按钮的权限与审计可感知。

## 平台适配

- 移动端 `adapted`：单页、捏合缩放、横向滚动、底部工具栏；大文档懒加载页。
- 打印预览用 `Overlay + DocumentViewer + Toolbar` 模式。
- 水印与脱敏在所有平台一致。

## 组合与相关控件

- 打印预览 → `PrintPreview` 模式。
- 文件上传/预览 → `Upload` + `FilePreview` 模式。
- 合同签署 → `DocumentViewer` + `SignaturePad`。

## 反例与边界

- 不在前端做最终脱敏；脱敏区域由服务端生成并可验证。
- 不把下载权限只藏在前端。
- 不用图片查看器承担分页/检索/批注。
