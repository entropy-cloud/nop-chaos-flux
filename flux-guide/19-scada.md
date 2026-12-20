# SCADA 工业组态（scada-canvas / scada-editor-canvas）

> 权威契约:`packages/flux-renderers-industrial/src/serialization/config-types.ts` +
> `packages/flux-renderers-industrial/src/symbols/`;
> 运行态/编辑态组件页:`design-patterns/scada.md` 与 `design-patterns/scada-editor.md`;
> 可跑示例:playground `#/scada-gallery`(三行业场景画廊)、`#/scada-demo`、`#/scada-editor-demo`。

本章是 SCADA 组态的概念指南:内置图元总表、点表/绑定/状态机/动画四层数据面与数据接入协议。
`scada-canvas` 的 Props/事件/组件方法与接线示例见组件页,此处不重复。

## 内置图元总表(37)

| 族(category)      | type                                                                                                                                                                                                                            | 说明                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| shape(10)         | `scada-rect` / `scada-round-rect` / `scada-ellipse` / `scada-line` / `scada-arrow` / `scada-pipe` / `scada-text` / `scada-polygon` / `scada-image` / `scada-video`                                                              | 基础形状与媒体占位                          |
| group(1)          | `scada-group`                                                                                                                                                                                                                   | 复合容器(`children` 嵌套)                   |
| device(9)         | `scada-device-motor` / `scada-device-pump` / `scada-device-valve` / `scada-device-fan` / `scada-device-tank` / `scada-device-heat-exchanger` / `scada-device-conveyor` / `scada-device-gate-valve` / `scada-device-check-valve` | 旋转/往复设备 + 储罐/换热器/输送/阀类变体   |
| instrument(6)     | `scada-instrument-gauge` / `scada-instrument-level` / `scada-instrument-thermometer` / `scada-instrument-progress` / `scada-instrument-trend` / `scada-instrument-numeric`                                                      | 表盘/液柱/温包/进度/趋势/LED 数值           |
| sensor-control(5) | `scada-sensor-control-sensor` / `scada-sensor-control-indicator` / `scada-sensor-control-switch` / `scada-sensor-control-button` / `scada-sensor-control-alarm-light`                                                           | 传感与操作件 + 声光警灯                     |
| electrical(2)     | `scada-elec-breaker` / `scada-elec-transformer`                                                                                                                                                                                 | 电气单线图件(断路器分合闸触桥/双绕组变压器) |
| pipe(4)           | `scada-pipe-junction` / `scada-pipe-elbow` / `scada-pipe-tee` / `scada-pipe-cross`                                                                                                                                              | 连接点 + 弯头/三通/四通管件                 |

设备/电气族惯例状态色(run/closed=绿、stop/open=灰、fault/trip=红+闪烁)内建在默认
`states` 中,绑定布尔点即得(stateSource 缺省取该图元首个绑定点);仪表族的量程换算由
`bindings.height`(液位/趋势)与 `bindings.rotation`(表盘)声明的 `scale: { k, b }` 与
`format` 消费。

部分图元有专属数据通道:

| 图元                               | 数据通道                                                                                                    | 说明                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `scada-device-tank`                | `bindings.height`(液柱像素)                                                                                 | 液柱 y 锚定罐底;`text` 绑定显示百分比                                                                              |
| `scada-device-gate-valve`          | `custom.openRatio`(0 关/1 开,缺省 1)                                                                        | 闸板线性升降;状态色照惯例                                                                                          |
| `scada-device-check-valve`         | `custom.openRatio`(缺省 1)                                                                                  | 阀碟铰接摆动(0=落座/1=顺流向摆开 70°)                                                                              |
| `scada-instrument-trend`           | `bindings.height` + `custom.capacity`(缺省 40)                                                              | 内部环形缓冲:每次绑定写入推入一个样本并重绘折线;height 为量程换算后的像素值(与 level 同语义),`text` 绑定显示当前值 |
| `scada-instrument-numeric`         | `bindings.text`(带 format)+ `custom.unit` + `textSize`                                                      | LED 数值面板                                                                                                       |
| `scada-sensor-control-alarm-light` | 布尔点(booleanMap true→alarm)                                                                               | alarm 态红罩 400ms blink                                                                                           |
| `scada-elec-breaker`               | `custom.closed`(缺省 true)+ 内建 booleanMap(true→closed/false→open);trip 态经显式 valueMap 声明(见画廊示例) | 分闸触桥翻转 -35°,trip 红闪                                                                                        |
| `scada-pipe-elbow/tee/cross`       | `flow: { enabled, speed, dash }` + 点值 run/stop                                                            | 管件流向动画与 scada-pipe/junction 同管线(dashOffset 驱动)                                                         |

## 组态 JSON 骨架

`config` 承载整幅场景(`version` 恒为 1):`variables`(点表)、`symbols`(图元树)、可选
`viewport { x, y, scale }` 与 `background { color, grid: { size, color } }`。图元节点公共
几何/样式字段:`x`/`y`(缺省 0)/`width`/`height`/`rotation`/`scale`/`visible`/`opacity`/
`fill`/`stroke`/`strokeWidth`/`strokeDash`/`dashOffset`/`cornerRadius`/`shadow`/文本类
`text`/`textColor`/`textSize`/`fontFamily`/`fontWeight`/`align`,以及每图元
`bindings`/`states`/`animations`/`events`/`custom`/`children`。全部字段由运行时
`parseScadaConfig`/`validateScadaConfig` 校验。

## 点表(variables)

点表是画布的数据源声明,每条点声明一个 `id`;绑定与状态机通过点 id 消费数据。

| 声明形态               | 字段                        | 数据来源                                                     |
| ---------------------- | --------------------------- | ------------------------------------------------------------ |
| `source: 'static'`     | `value`(或 `init` 作初始值) | 组态内自包含;`component:setPointValue` 句柄/dev 注入通道写入 |
| `source: 'flux'`       | `flux`(flux 表达式)         | 页面 scope 数据经桥接轨注入(见「数据接入协议」)              |
| `source: 'expression'` | `expression`(画布内表达式)  | 在点表求值语境中计算(可引用其它点)                           |

点声明可选字段:`scale`(量程换算 `{ k, b }` 或 `{ expression }`)、`deadband`(死区)、
`unit`、`format`(格式化)。`flux` 表达式只认 `${expr}` 平台语法;裸路径(如
`tankLevel`)经规范化兜底包裹为 `${tankLevel}`,`$xxx` 简写不再支持。

## 绑定(bindings)

绑定把点值/表达式结果写到图元属性。可绑定属性(`BINDABLE_PROPERTIES`,13 个):
`fill` / `stroke` / `strokeWidth` / `opacity` / `visible` / `text` / `textColor` /
`rotation` / `x` / `y` / `width` / `height` / `flow`。

每条绑定(`bindings.<property>`)可选:

| 选项         | 说明                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------- |
| `point`      | 数据源点 id                                                                               |
| `expression` | 画布内表达式(可读点 id 与 scope 成员)                                                     |
| `map`        | 值→值映射表                                                                               |
| `scale`      | 量程换算 `{ k, b }`(线性 y=kx+b)或 `{ expression }`;常用于把工程量换算成像素/角度         |
| `format`     | 仅对文本/颜色类属性(`text`/`fill`/`stroke`/`textColor`)生效,把值字符串化;其余属性原值透传 |

## 状态机(states)

`states` 把点值翻译成命名状态,状态携带样式补丁与动画:

| 字段          | 说明                                                                         |
| ------------- | ---------------------------------------------------------------------------- |
| `states`      | `Record<状态名, { style?, animations? }>`                                    |
| `ranges`      | 数值区间映射 `[{ min?, max?, state }]`                                       |
| `booleanMap`  | `{ true: 状态名, false: 状态名 }`(布尔点直译,如 alarm-light)                 |
| `valueMap`    | `Record<点值字符串, 状态名>`(如 `{ "1": "run", "0": "stop", "2": "fault" }`) |
| `stateSource` | 显式 state-driver:`"pointId"` 或 `"pointId.property"`;缺省取该图元首个绑定点 |

## 动画(animations)

图元级 `animations` 与状态级 `animations` 同构,四种内建 `kind`:

| `kind`   | 参数                 | 说明                      |
| -------- | -------------------- | ------------------------- |
| `rotate` | `period`/`from`/`to` | 旋转(泵/风机/输送 run 态) |
| `blink`  | `period`             | 闪烁(fault/alarm 态)      |
| `flow`   | `period`/`dash`      | 管线流向(dashOffset 驱动) |
| `move`   | `from`/`to`(`{x,y}`) | 平移                      |

`when: 'always' | { state: 状态名 }` 控制启停(缺省常开),`loop` 控制循环次数。

## 图元事件(组态内)

图元节点 `events` 数组声明交互(声明优先于画布级兜底钩子):

```json
{
  "on": "click",
  "action": { "action": "openDialog", "args": { "title": "电机详情" } }
}
```

`on` 枚举:`click` / `dblclick` / `hover`。载荷经 `createNormalizedActionEvent` 规范化:
`symbolId` / `symbolType` / `pointValues`(该图元绑定点的当前值)/ `world`(画布世界坐标)
/ `viewport`。动作写法(`ajax`/`openDialog`/链式 `then`…)见 `04-action-system.md`。

## 数据接入协议

- **static 点**:宿主经 `component:setPointValue({ pointId, value })` 或批量注入通道
  (`window.__flux_scada_<cid>` 的 `setPointValues`)写值;写入走点表 + 刷新流水线。
- **flux 点**:桥接层扫描全部 `source: 'flux'` 声明(以及 `bindings[].expression` 直连
  scope 的路径,`normalizeFluxExpression` 对裸路径兜底包裹后依赖收集订阅,
  `use-scada-points-bridge.ts`),经 `useScopeSelector` 订阅 scope 数据流 → flux 编译求值 → 批量注入
  点表 → 刷新流水线合帧(万点批量注入渲染增量 = 1,不逐点 setState 直刷 React)。
  点 id 与 scope 成员同名冲突时 scope 胜出;表达式编译/求值失败只降级上报诊断
  (`flux-compile-failed` / `flux-evaluate-failed` / `flux-deps-empty`),不翻转画布错误态。
- **expression 点**:在画布求值语境中计算(求值时统一按 `${expr}` 包裹编译),可引用
  其它点与 scope 成员,适合派生量(如 `tankLevel * 2`)。
- **外部协议接入**:宿主把自定义协议(WS/轮询/模拟器)写入页面 scope 或直接
  `setPointValue`;playground 画廊用 `createSignalSimulator`(sine/randomWalk/square
  三类 tag 源)驱动(见 `apps/playground/src/pages/scada-industrial-simulator.ts`)。

## 组合范式(来自 scada-gallery 场景)

- **泵站工艺链**:储罐(`device-tank`)→ 吸水干管(`scada-pipe` + flow)→ 三通分路
  (`scada-pipe-tee`)→ 泵(`device-pump`,run 态叶轮旋转)→ 止回阀(`check-valve`)
  → 出水总管 → 弯头爬升(`scada-pipe-elbow`)→ 清水池;压力越限(页面按点值计算)
  → 声光警灯(`alarm-light`) + DOM 告警横幅联动。
- **配电单线图**:进线电缆(`scada-line`)→ 进线断路器(`elec-breaker`,分/合/跳闸
  三态)→ 变压器(`elec-transformer`)→ 母线(`scada-round-rect`)→ 三回馈线断路器
  → 负荷(motor/fan);馈线负荷用 `instrument-progress` 宽度绑定,绕组温度用
  `instrument-trend`。
- **灌装产线**:供料罐液位锯齿循环(消耗-低限报警-补料回升,页面模拟器驱动)
  → 灌装阀(`device-valve`)→ 传送带(`device-conveyor`,run 态滚筒旋转)
  → 光电传感器计数(`sensor` + flux 计数点)。

完整可抄配置见 playground 源码 `apps/playground/src/pages/scada-gallery-*-schema.ts`
(水处理 `scada-gallery-water-schema.ts` / 配电 `scada-gallery-power-schema.ts` /
产线 `scada-gallery-filling-schema.ts`)。

## 编辑器

palette 按 `category` 自动分组(形状/设备/仪表/传感控制/电气/管道),新增内置图元零
配置进 palette;模板/站点/undo-redo/连线等编辑态能力与 `scada-editor-canvas` 的
Props/事件/方法见 `design-patterns/scada-editor.md` 与
`docs/components/industrial-hmi-editor/`。

## 诊断与调试

- 调试通道:`data-slot="scada-canvas"` + `data-status` + `data-cid`;config 校验/构建
  失败诊断码(`config-parse`/`config-invalid`/`symbol-not-found` 等)见
  `docs/components/industrial-hmi/design-renderer.md`;运行态数据错误不升级为画布错误。
- 测试句柄:`window.__flux_scada_<cid>`(`engine`/`getPointValue`/`setPointValues`,
  全表见组件页「测试句柄」节);画廊页另暴露 `window.__scadaGallery.set(tag, value)`
  供 e2e 注入信号值。
