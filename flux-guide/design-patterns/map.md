# Map 地图（`map`）

> OpenLayers 双模式地图：`pin`（点位标记 + 内置 cluster 聚合）/ `region`（GeoJSON 区域填色 choropleth），主题色随 flux CSS 变量。包：`@nop-chaos/flux-renderers-map`。不做路线规划/室内图等场景。

> 源码：`packages/flux-renderers-map/src/map-renderer.tsx` · 契约：`packages/flux-renderers-map/src/map-renderer-definitions.ts`

## 宿主注册

不在默认 bundle 内，宿主需单独注册：

```ts
import { registerMapRenderers } from '@nop-chaos/flux-renderers-map';
registerMapRenderers(registry); // map
```

双重懒加载：`map` renderer 本体走 `createLazyRendererComponent` 异步 chunk；OpenLayers 模块在渲染期按需动态导入（`createLazyLibLoader`），不进初始 bundle。内建边界 JSON（`packages/flux-renderers-map/src/map-data/*.json`，`china-provinces.json` / `world-countries.json`）随 lazy chunk 加载。

## 最小示例（pin 模式）

```jsonc
{
  "type": "map",
  "mapType": "pin",
  "pinData": [
    { "name": "北京", "lat": 39.9, "lng": 116.4, "value": 82 },
    { "name": "上海", "lat": 31.2, "lng": 121.5, "value": 64 },
  ],
  "cluster": true,
  "height": 420,
  "onClick": { "action": "showToast", "args": { "message": "${event.name}: ${event.value}" } },
}
```

## region 模式示例

```jsonc
{
  "type": "map",
  "mapType": "region",
  "geojsonName": "china-provinces",
  "regionData": [
    { "name": "广东省", "value": 980 },
    { "name": "江苏省", "value": 620 },
  ],
  "visualMap": {
    "min": 0,
    "max": 1000,
    "colors": ["#1e88e5", "#ffd54f", "#e53935"],
    "defaultColor": "#dddddd",
  },
  "fillOpacity": 1,
  "center": [104, 35],
  "zoom": 4,
}
```

## Props

通用属性见 [../README.md#5-跨组件共性](../README.md#5-跨组件共性)。

| 属性            | 类型                                     | 默认值            | 说明                                                                                                                                             |
| --------------- | ---------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mapType`       | `"pin" \| "region"`                      | `pin`             | 双模式：pin 点位（+cluster 聚合）/ region 区域填色                                                                                               |
| `basemap`       | `Basemap`                                | OSM xyz           | 瓦片底图（结构见下表）；tile key 在 url 内由 schema/RendererEnv 注入，无硬编码 key                                                               |
| `regionData`    | `RegionDatum[]`                          | —                 | region 模式值：`[{ name, value? }]`，表达式/data-source 求值                                                                                     |
| `geojsonName`   | `"china-provinces" \| "world-countries"` | `china-provinces` | 内建边界数据（35 省 / 177 国）；`geojsonSource` 存在时被覆盖                                                                                     |
| `geojsonSource` | `ActionSchema`                           | —                 | action 加载自定义边界：`helpers.dispatch` → FeatureCollection 校验 → 按 action+scope 缓存复用（in-flight 去重）。失败/非法 → error 态 + 重试按钮 |
| `pinData`       | `PinDatum[]`                             | —                 | pin 模式点位：`[{ name?, lat, lng, value? }]`，表达式求值                                                                                        |
| `cluster`       | `boolean`                                | `true`            | OL 内置 Cluster 源聚合邻近点位                                                                                                                   |
| `visualMap`     | `VisualMap`                              | —                 | 色阶（结构见下表）；region 与 pin 点位着色共用                                                                                                   |
| `fillOpacity`   | `number`                                 | `1`               | region 填充透明度 0-1；低值 + 描边适合围栏/覆盖圈语义                                                                                            |
| `center`        | `number[]`                               | 按模式            | 初始中心 `[lng, lat]`；缺省 china-provinces/pin `[104,35]`、world `[0,20]`                                                                       |
| `zoom`          | `number`                                 | 按模式            | 初始缩放；缺省 china-provinces/pin `4`、world `2`                                                                                                |
| `height`        | `number`                                 | `400`             | 容器高度 px                                                                                                                                      |
| `loading`       | `boolean`                                | `false`           | 外部 loading 开关（data-source 驱动）；true 时渲染 loading 占位                                                                                  |

### 嵌套结构

| 结构        | 字段                                    | 说明                                                                                                                                                                       |
| ----------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `basemap`   | `url?` `attribution?` `type?`           | `url`：xyz 模板（`{x}`/`{y}`/`{z}`）或 wms GetMap 请求；`attribution`：版权声明；`type`：`xyz`（缺省）\| `wms`                                                             |
| `visualMap` | `min?` `max?` `colors?` `defaultColor?` | `min`/`max` 缺省取数据实际范围；`colors` 由低到高多段线性插值、越界 clamp，缺省 `#1e88e5→#29b6f6→#ffd54f→#ff8f00→#e53935`；`defaultColor`（缺省 `#dddddd`）用于无值/无范围 |

### 数据契约

| 数据                 | 契约                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `regionData`         | `name` 与 geojson feature `properties.name` 精确匹配；无 `value` 条目保留（走 `defaultColor`），不参与色阶范围；无匹配 feature 的 name 丢弃 + dev warn |
| `pinData`            | `lat ∈ [-90,90]`、`lng ∈ [-180,180]` 且为有限数；非法坐标丢弃 + dev warn                                                                               |
| `geojsonSource` 结果 | 必须是 FeatureCollection（`type` + `features` 数组，条目为对象）；非法 → error 态，不渲染该层                                                          |

## 事件

| 事件      | payload                                                        | 说明                                                                                                                                                           |
| --------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onClick` | `{ type: "map:feature-click", mapType, name, value, feature }` | 仅点击命中 feature 时派发；空白区域不派发。`name`：`properties.name` → `properties.NAME` → feature id；`value`：`properties.value`；`feature`：完整 properties |

多成员 cluster 点击不派发本事件（按成员范围居中放大展开；无法定范围时居中并放大一级）。action 参数经 `${event.name}` / `${event.value}` 读取。

## 插槽

| 插槽    | 作用域参数 | 说明                                                                             |
| ------- | ---------- | -------------------------------------------------------------------------------- |
| `empty` | —          | 数据为空/全部无匹配时渲染（value-or-region；缺省无数据文案），此时不创建地图实例 |

## 进阶

- **视图同步无 remount**：显式 `center`/`zoom` 变化走 `view.setCenter/setZoom`；数据更新走图层管理器增量装配，地图实例不重建。
- **状态标记**：根节点 `data-slot="map"` + `data-state="loading"|"error"|"empty"` + `data-map-type`；`loading` 态 = 外部 `loading` 或 `geojsonSource` 在途。
- **schema 校验告警**：`mapType`/`cluster`/`geojsonName`/`height` 非法值在编译期发 `invalid-property-value` warning（不阻断），运行期回退缺省值（pin/true/china-provinces/400）。
- **主题**：OL 是 canvas 渲染，CSS 变量不会自动生效——渲染器解析 `--border`/`--background`/`--foreground`/`--primary` 四 token 为具体色值，并监听 `data-theme`/`data-mode` 属性翻转重解析重绘。
