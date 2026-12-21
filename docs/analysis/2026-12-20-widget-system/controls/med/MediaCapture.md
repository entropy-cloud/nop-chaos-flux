# MediaCapture 媒体采集

> MED-03 · 媒体 · 平台 W/M · kind input · valueKind file · a11y `region + controls`
> 继承：BaseProps、FieldProps、PermissionProps、PlatformProps、A11yProps

## 用途

通过摄像头/麦克风采集照片、视频、音频、活体：KYC、远程开户、双录、客服录音、装维拍照、证据留存。它不是普通文件上传。

## 值模型

`FileItem[]`（单次采集也是数组）。每项带 `meta`：时长、分辨率、码率、时间戳、水印、设备、分段。

## 属性

### 继承

- `FieldProps`、`PermissionProps`、`PlatformProps`。

### 专有

| 属性            | 类型                                               | 默认                    | 说明                       |
| --------------- | -------------------------------------------------- | ----------------------- | -------------------------- |
| `modality`      | `'photo' \| 'video' \| 'audio' \| 'liveness'`      | `'photo'`               | 采集类型。                 |
| `facingMode`    | `'user' \| 'environment'`                          | `'user'`                | 摄像头方向。               |
| `resolution`    | `'480p' \| '720p' \| '1080p' \| { width; height }` | `'720p'`                | 分辨率。                   |
| `maxDuration`   | `number`                                           | `60`                    | 视频/音频最长秒数。        |
| `maxSize`       | `number`                                           | —                       | 文件最大字节。             |
| `watermark`     | `string \| WatermarkConfig`                        | —                       | 水印。                     |
| `timestamp`     | `boolean`                                          | `true`                  | 画面时间戳。               |
| `segment`       | `number`                                           | `0`                     | 分段时长（秒）；0 不分段。 |
| `torch`         | `boolean`                                          | `false`                 | 手电筒（若设备支持）。     |
| `zoom`          | `number`                                           | `1`                     | 缩放。                     |
| `mirror`        | `boolean`                                          | `facingMode === 'user'` | 镜像预览。                 |
| `consentText`   | `ReactNode`                                        | i18n                    | 录制告知/同意。            |
| `onConsent`     | `(accepted: boolean) => void`                      | —                       | 同意结果。                 |
| `autoStart`     | `boolean`                                          | `false`                 | 自动打开摄像头。           |
| `uploadAdapter` | `(file: FileItem) => Promise<FileItem>`            | —                       | 上传/加密/证据链。         |
| `onCapture`     | `(files: FileItem[]) => void`                      | —                       | 采集完成。                 |
| `onError`       | `(error: CaptureError) => void`                    | —                       | 权限/设备错误。            |
| `preview`       | `boolean`                                          | `true`                  | 预览。                     |

## 事件

`onCapture`、`onError`、`onPermissionChange`、`onConsent`、`onSegment`、`onDeviceChange`。

## 插槽

`preview`、`controls`、`permissionHint`、`consent`、`fileList`、`error`。

## 状态与变体

`idle`、`requestingPermission`、`ready`、`recording`、`paused`、`processing`、`done`、`denied`、`error`、`unsupported`。

## 键盘与可访问性

- 录制按钮有明确名称与状态（“开始录制”“停止”）；状态用文本与 `aria-live` 播报，不只靠红点。
- 必须有非摄像头的替代路径（上传已有文件、输入文字说明），并在权限被拒绝时可见。
- 同意文本可读，必须显式同意才能录制。
- 活体检测要有文字引导与失败重试，不只动画。
- 预览视频不加自动播放声音；音频采集时显示电平。

## 平台适配

- 移动端：前后摄像头、权限、屏幕旋转、安全区、后台暂停；相机与麦克风权限分别处理。
- Web：`getUserMedia`，不支持时 `unsupported` + 回退。
- 录制分段上传；弱网重试；退出页面提示未完成。
- 证据文件加水印、时间戳、哈希；上传走合规存储。

## 组合与相关控件

- 普通文件 → `Upload`。
- 人脸 → `FaceCapture` 由本控件 `modality='liveness'` 实现。
- 双录 → 视频 + 音频 + 同意 + 时间戳。
- 文档拍摄 → `photo` + 裁剪/质量校验。

## 反例与边界

- 不用媒体采集替代普通上传。
- 不在未同意时录制。
- 不把采集文件当普通临时文件；证据留存有生命周期与权限。
- 不在不支持的环境假装可用。
