# Map 地图

> MED-01 · 媒体 · 平台 W/M · kind data · valueKind record · a11y `figure + alternative list`
> 继承：BaseProps、DataProps、A11yProps

## 用途

地理数据展示与轻交互：点位、区域、热力、轨迹、网点分布。它是可视化，不是地址输入（`AddressField` 模式）。

## 值模型

```ts
interface MapValue {
  center?: { lng: number; lat: number };
  zoom?: number;
  points?: MapPoint[];
  shapes?: MapShape[];
}
interface MapPoint {
  id: string;
  lng: number;
  lat: number;
  label?: string;
  status?: string;
  weight?: number;
  raw?: unknown;
}
```

## 属性

| 属性                  | 类型                       | 默认         | 说明          |
| --------------------- | -------------------------- | ------------ | ------------- |
| `center`              | `{ lng; lat }`             | 数据范围中心 | 中心点。      |
| `zoom`                | `number`                   | 自动         | 缩放。        |
| `minZoom` / `maxZoom` | `number`                   | `2` / `18`   | 范围。        |
| `points`              | `MapPoint[]`               | `[]`         | 点位。        |
| `markers`             | `MapMarker[]`              | `points`     | 标记渲染。    |
| `polygons`            | `GeoJSON \| MapShape[]`    | `[]`         | 区域。        |
| `polylines`           | `MapShape[]`               | `[]`         | 轨迹/连线。   |
| `heatmap`             | `boolean \| HeatmapConfig` | `false`      | 热力。        |
| `clusters`            | `boolean`                  | 大数据自动   | 聚合。        |
| `draggable`           | `boolean`                  | `true`       | 可平移。      |
| `onMarkerClick`       | `(point) => void`          | —            | 标记点击。    |
| `onMapClick`          | `(lngLat) => void`         | —            | 地图点击。    |
| `onBoundsChange`      | `(bounds) => void`         | —            | 视野变化。    |
| `onZoomChange`        | `(zoom) => void`           | —            | 缩放。        |
| `tileProvider`        | `MapAdapter`               | 宿主注入     | 底图适配器。  |
| `controls`            | `boolean`                  | `true`       | 缩放/比例尺。 |
| `height`              | `number \| string`         | `360`        | 高度。        |
| `legend`              | `LegendItem[]`             | —            | 图例。        |
| `loading` / `error`   | 状态                       | —            | 生命周期。    |

## 事件

`onMarkerClick`、`onMapClick`、`onBoundsChange`、`onZoomChange`、`onReady`、`onError`。

## 插槽

`marker`、`popup`、`tooltip`、`legend`、`controls`、`empty`、`loading`、`error`。

## 状态与变体

`points`、`heatmap`、`cluster`、`polygon`、`route`、`editable`（可选）、`loading`、`error`。

## 键盘与可访问性

- `figure` + 标题/摘要；必须有文本替代：点位列表（名称、坐标、状态）或 `Table`。
- 地图可聚焦后方向键平移、+/- 缩放、Home 重置。
- 标记可通过键盘遍历（Tab 或方向键），Enter 打开详情；标记有可访问名。
- 颜色不是唯一编码；图例文本化。
- 动画和自动移动可关闭。

## 平台适配

- 移动端手势平移/缩放；与页面滚动手势仲裁。
- 定位权限被拒绝时给出替代（搜索地址、默认城市）。
- 安全区与全屏模式。
- 大量点位聚合；离线底图可选。

## 组合与相关控件

- 地址输入 → `AddressField` 模式。
- 网点表格 → `Table` + `Map`。
- 轨迹 → `Timeline` + `Map`。
- 拓扑（非地理）→ `TopologyGraph`。

## 反例与边界

- 不把地图作为唯一信息入口。
- 不用地图编辑普通表单字段。
- 不依赖第三方底图而不声明许可与离线策略。
