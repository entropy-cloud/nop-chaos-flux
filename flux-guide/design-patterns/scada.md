# Scada Canvas 组态画布（`scada-canvas`）

> 运行态工业 HMI/SCADA 画布：设备图元 + 管道/仪表 + 点表绑定 + 事件联动（leafer 引擎，
> `@nop-chaos/flux-renderers-industrial`）。组态 JSON 的点表/绑定/状态机/动画/内置图元等
> 数据面概念见 `../19-scada.md`；编辑态组件见 `scada-editor.md`。

> 源码：`packages/flux-renderers-industrial/src/renderer/scada-canvas.tsx` · 契约：`packages/flux-renderers-industrial/src/renderer-definitions.ts`

## 最小示例

```json
{
  "type": "scada-canvas",
  "id": "scada-canvas-1",
  "width": 900,
  "height": 480,
  "viewport": { "fit": "contain" },
  "config": {
    "version": 1,
    "variables": [{ "id": "tankLevel", "source": "static", "value": 55 }],
    "symbols": [
      { "id": "pump-1", "type": "scada-device-pump", "x": 210, "y": 210 },
      {
        "id": "level-1",
        "type": "scada-instrument-level",
        "x": 60,
        "y": 110,
        "width": 60,
        "height": 140,
        "bindings": { "height": { "point": "tankLevel", "scale": { "k": 1.4 } } }
      },
      { "id": "pipe-1", "type": "scada-pipe", "x": 120, "y": 245, "width": 90, "height": 0 }
    ]
  },
  "loading": { "type": "text", "text": "场景加载中…" },
  "empty": { "type": "text", "text": "场景构建失败" }
}
```

> `config` 是组态 JSON 单一字段（可内嵌对象或 JSON 文本、可挂表达式，source-enabled）；
> `version` 恒为 1。`config` 缺省或非法时 renderer 兜底空场景/错误态，不会永久 loading。

## Props

| 属性       | 类型                                              | 默认值     | 说明                                                                           |
| ---------- | ------------------------------------------------- | ---------- | ------------------------------------------------------------------------------ |
| `config`   | `string \| object`（支持表达式）                  | 空场景     | 组态 JSON 单一字段（`version`/`variables`/`symbols`，结构见 `../19-scada.md`） |
| `width`    | `number`                                          | 容器自适应 | 画布宽度 px                                                                    |
| `height`   | `number`                                          | 容器自适应 | 画布高度 px                                                                    |
| `viewport` | `{ fit?: 'contain' \| 'fill'; center?: boolean }` | -          | 初始视口策略（挂载时应用；容器尺寸变化时按声明重新适配）                       |
| `events`   | `ScadaCanvasEvents`（整体 prop）                  | -          | 画布级事件钩子，见下表                                                         |

通用属性见 `../README.md#5-跨组件共性`。

## 插槽

| 插槽      | 作用域参数                     | 说明                                                   |
| --------- | ------------------------------ | ------------------------------------------------------ |
| `loading` | -                              | 加载态模板（缺省轻量占位）                             |
| `empty`   | `${error}`（`code`/`message`） | 空态/错误态模板；config 校验失败与引擎创建失败走此区域 |

## 事件

| 事件               | payload                                                     | 说明                                       |
| ------------------ | ----------------------------------------------------------- | ------------------------------------------ |
| `onSymbolClick`    | `{ symbolId, symbolType, pointValues?, world?, viewport? }` | 点击图元（图元级 `events` 声明优先）       |
| `onSymbolDblClick` | `{ symbolId, symbolType, pointValues?, world?, viewport? }` | 双击图元                                   |
| `onSymbolHover`    | `{ symbolId, symbolType, pointValues?, world?, viewport? }` | 指针进入图元（sky 层高亮覆盖物反馈）       |
| `onReady`          | -                                                           | 场景构建完成；空 diff 重跑不重复触发       |
| `onError`          | `{ code, message }`                                         | config 校验/构建失败；运行态数据错误不升级 |

payload 字段：`symbolId`/`symbolType` 为图元标识；`pointValues` 为该图元绑定点的当前值
（`Record<pointId, value>`）；`world`/`viewport` 为画布世界坐标与视口坐标 `{ x, y }`。

图元级事件声明（组态内 `events: [{ on: 'click'|'dblclick'|'hover', action }]`）声明优先，
画布级 `events` 作兜底；`on` 枚举与载荷语义见 `../19-scada.md`（「图元事件」节）。

## 组件方法（`component:<id>`）

| 方法            | 参数                 | 返回                     | 说明                                 |
| --------------- | -------------------- | ------------------------ | ------------------------------------ |
| `fit`           | -                    | -                        | 视口适配场景边界                     |
| `center`        | -                    | -                        | 当前缩放比下居中场景                 |
| `getSymbols`    | -                    | `{ id, type }[]`         | 场景树只读快照                       |
| `getSymbol`     | `{ id }`             | 单图元解析后 props       | 按 id 读图元                         |
| `exportConfig`  | -                    | 序列化 config            | 当前场景导出                         |
| `importConfig`  | `{ config }`         | -                        | 解析 + 校验 + 应用（整场景重建）     |
| `setPointValue` | `{ pointId, value }` | -                        | 写点值（走点表 + 刷新流水线）        |
| `getPointTable` | -                    | `Record<pointId, value>` | 点表快照（全部声明点当前值）         |
| `destroy`       | -                    | -                        | 命令式销毁引擎（画布/事件/测试句柄） |

## 进阶

- **事件接线**：图元事件与画布级钩子均接标准动作系统（`ajax`/`openDialog`/链式
  `then`…），payload 经 `event.symbolId` / `event.pointValues` 等模板变量读取。
- **画布浏览**：滚轮缩放/指针拖动平移（缩放钳制 [0.1, 20]）；初始视口用 `viewport`，
  运行中复位用 `component:fit` / `component:center`。
- **数据注入**：宿主高频写点用 `component:setPointValue`（或 e2e 用测试句柄批量
  `setPointValues`），桥接层自动合帧刷新——不要绕过点表直接改 React state。
- **测试句柄（e2e 程序化断言）**：`window.__flux_scada_<cid>`（恒开，生产裁剪属 host
  配置）：`engine.getSymbols()` / `engine.getSymbol(id)` / `engine.getSymbolProps(id)`
  （`ScadaSymbolProps` schema 键名，如 text 节点 `textSize`）/ `engine.getViewport()` /
  `engine.setViewport` / `engine.getViewportPoint(world)` / `engine.fit` / `center` /
  `reset`；`getPointValue(pointId)` / `setPointValues(values)` 批量注入；
  `tree.on('render')` 帧事件；`app.sky` hover 覆盖物断言。
- **性能口径**：1 万点批量注入渲染增量 = 1（刷新流水线合帧）；10 万图元首屏 <2s /
  拖动 ≥45fps / 内存 ≤320MB（`docs/analysis/industrial-hmi/benchmark-report.md`）。
