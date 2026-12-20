# ThreeCanvas 三维画布

> MED-02 · 媒体 · 平台 W · kind data · valueKind record · a11y `figure + text alternative`
> 继承：BaseProps、A11yProps

## 用途

三维场景容器：设备模型、工厂/楼宇、数字孪生、SCADA、数据可视化。它是渲染宿主，不是普通图片。

## 值模型

```ts
interface SceneValue {
  camera?: { position: [number, number, number]; target?: [number, number, number]; fov?: number };
  nodes?: SceneNode[];
  environment?: string;
  background?: string;
}
interface SceneNode {
  id: string;
  type: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  data?: Record<string, unknown>;
  status?: string;
}
```

## 属性

| 属性                | 类型                            | 默认         | 说明                       |
| ------------------- | ------------------------------- | ------------ | -------------------------- |
| `value`             | `SceneValue`                    | `*`          | 场景。                     |
| `controls`          | `'orbit' \| 'map' \| 'none'`    | `'orbit'`    | 相机控制。                 |
| `lights`            | `LightConfig[]`                 | 默认环境光   | 光照。                     |
| `background`        | `string`                        | 主题         | 背景。                     |
| `onReady`           | `(api) => void`                 | —            | 初始化。                   |
| `onNodeClick`       | `(node) => void`                | —            | 节点点击。                 |
| `onPick`            | `(hit) => void`                 | —            | 拾取。                     |
| `autoRotate`        | `boolean`                       | `false`      | 自动旋转；减少动效时关闭。 |
| `paused`            | `boolean`                       | `false`      | 暂停渲染循环。             |
| `dpr`               | `number \| [number, number]`    | `[1, 2]`     | 像素比。                   |
| `performance`       | `'high' \| 'balanced' \| 'low'` | `'balanced'` | 性能档。                   |
| `postprocessing`    | `boolean`                       | `false`      | 后处理。                   |
| `fallback`          | `ReactNode`                     | 静态图       | 不支持 WebGL 时的回退。    |
| `loading` / `error` | 状态                            | —            | 生命周期。                 |

## 事件

`onReady`、`onNodeClick`、`onPick`、`onCameraChange`、`onError`、`onContextLost`、`onContextRestored`。

## 插槽

`overlay`、`tooltip`、`legend`、`loading`、`error`、`fallback`。

## 状态与变体

`idle`、`loading`、`ready`、`paused`、`error`、`contextLost`、`fallback`。

## 键盘与可访问性

- `figure` + 文本说明；必须提供节点列表/表格等价视图。
- 键盘可旋转/缩放（方向键、+/-、Home 重置），不能只靠鼠标。
- 交互控件有可访问名；动画可暂停；尊重减少动效。
- 场景节点有名称与状态文本，不只靠颜色。

## 平台适配

- 仅 Web；不支持 WebGL 时显示 `fallback` 与数据表。
- 触控板/触屏手势可选；性能档按设备能力下降。
- 大场景用 LOD、按需渲染、视口裁剪。

## 组合与相关控件

- 二维拓扑 → `TopologyGraph`。
- 地图 → `Map`。
- 设备详情 → `Overlay` + `Descriptions`。
- 工业监控 → SCADA 模式。

## 反例与边界

- 不用三维展示简单二维图表。
- 不无 fallback 地强依赖 WebGL。
- 不在场景里放不可访问的关键信息。
