# 3D 渲染（three-canvas）

> 权威契约:`packages/flux-renderers-3d/src/schemas.ts` + `packages/flux-renderers-3d/src/engine/`;
> 内部设计:`docs/components/threejs-integration/design-renderer.md`;
> 可跑示例:playground `#/three-gallery`(六示例画廊)、`#/three-canvas-demo`、`#/three-industrial-demo`。

three-canvas 是 three.js 的**薄桥接渲染器**:three 原生资产(SceneJSON、GLTF/GLB、
AnimationClip、OrbitControls)直接进,flux 负责「数据源 → 表达式 → 命名对象属性」注入
与事件回传。

## Props

| 属性          | 类型                               | 默认值    | 说明                                                                                                            |
| ------------- | ---------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------- |
| `scene`       | `ThreeSceneConfig`(source-enabled) | -         | 场景配置(camera/lights/environment/models 或 json),见「场景双形态」                                             |
| `bindings`    | `DataBinding[]`                    | -         | scope 表达式 → 模型属性的纯数据映射,见「绑定」                                                                  |
| `dataSources` | `IndustrialTagConfig[]`            | -         | 声明式工业数据源(id/url/tags/polling),经 `IndustrialAdapter` 接 `env.openSocket`;静态配置面,不支持 `${}` 表达式 |
| `events`      | `ThreeCanvasEvents`(整体 prop)     | -         | `onObjectClick`/`onObjectHover`/`onReady`/`onError`,见「事件」                                                  |
| `height`      | `string`(CSS 值)                   | `'400px'` | 容器高度(纯容器样式,不参与场景语义)                                                                             |

插槽:`loading`(装配中占位)、`empty`(场景为空占位)。通用属性见 `../README.md#5-跨组件共性`。

## 场景双形态

```json
{
  "type": "three-canvas",
  "height": "460px",
  "scene": {
    "camera": {
      "position": [6, 4, 7],
      "fov": 50,
      "controls": {
        "autoRotate": true,
        "autoRotateSpeed": 1.2,
        "minDistance": 4,
        "maxDistance": 14,
        "maxPolarAngle": 1.45,
        "enablePan": true
      }
    },
    "environment": {
      "background": "#101826",
      "toneMapping": "aces",
      "fog": { "color": "#0c1322", "near": 14, "far": 30 }
    },
    "lights": [
      { "type": "directional", "position": [5, 8, 4], "intensity": 1.4, "castShadow": true }
    ],
    "models": []
  }
}
```

二选一,`json` 存在时优先:

- **`models[]` 声明式图元**(兼容形态):`primitive: { geometry, material }` 或 `url`(GLTF/GLB),
  互斥双源时 primitive 优先。
- **`{ json: <SceneJSON> }` 原生形态**(薄桥接):three.js `Object3D.toJSON()` / three 编辑器
  导出的 SceneJSON 经 `THREE.ObjectLoader` 直接装配;场景内带 `name` 的对象自动注册为绑定
  目标(首名注册,重名诊断 `scene-json-duplicate-name`);`interactiveObjects: [name…]` 点名
  开启射线拾取(models 形态忽略);解析失败诊断 `scene-json-invalid` 并走错误 UI。
- 空态判别:`json` 存在即非空;models 形态按数组长度判。

## 图元与材质(8 种几何 × 4 类材质)

geometry `type`:`box` / `sphere` / `cylinder` / `plane` / `cone` / `torus` /
`tube`(管道:`path: [[x,y,z]…]` CatmullRom 样条 + `args.radius/tubularSegments/closed`)/
`capsule`(`args.radius/length`)。

material(standard 缺省):`color` / `opacity` / `transparent` / `wireframe` / `flatShading` /
PBR 通道 `metalness` / `roughness`(standard)/ 自发光 `emissive` + `emissiveIntensity`
(standard/lambert/phong;告警变色通道)。basic 材质无 PBR/emissive 字段,写入被安全忽略。

模型级字段(`ModelConfig`):`interactive`(射线拾取,缺省 false)、`label`(CanvasTexture
Sprite 标注,缺省锚定包围盒上方,`labelOffset: [x,y,z]` 显式定位)、`castShadow` /
`receiveShadow`、`initialAnimation`(GLTF clip 名,加载后自动播放)。

灯光 `lights[]`:`ambient` / `directional`(含 `target`)/ `point` / `spot` / `hemisphere`
(`groundColor` 为地面色)。

## 绑定(纯数据映射)

```json
{
  "bindings": [
    {
      "id": "level",
      "target": { "modelId": "tank-a-core", "path": "scale.y", "type": "scale" },
      "source": { "expression": "${tagTemp}" },
      "transform": { "range": { "input": [0, 100], "output": [0.15, 1] } }
    },
    {
      "id": "alarm",
      "target": { "modelId": "beacon", "path": "material.emissiveIntensity", "type": "material" },
      "source": { "expression": "${tagTemp}" },
      "transform": { "convert": "value > 80 ? 2.2 : 0.05" }
    }
  ]
}
```

- 绑定契约的权威类型是 `packages/flux-renderers-3d/src/schemas.ts` 的
  `DataBinding`（`flux-types/schema.d.ts` 里 `bindings` 只标为
  `Record<string, unknown>[]`，完整结构以此处与源码为准）。
- `id`:绑定标识;`target.modelId` 在 models 形态是模型 id、在 json 形态是对象 `name`;
  `target.path` 为点分路径(`position` / `rotation.y` / `scale` / `visible` /
  `material.color` / `material.emissiveIntensity`…);`target.type` ∈
  `position` / `rotation` / `scale` / `material` / `visible` / `custom`。
- `source.expression`:唯一入口,`${expr}` 平台语法(scope 变量或
  `dataSources.<tagName>` 标签值)。
- `transform`(绑定内字段):`range` 线性映射(input/output,clamp)、`convert`
  flux 表达式(注入 `value` 变量),二者可选其一。绑定级 `condition`(与
  `transform` 平级的字段,`{ expression, trueValue, falseValue }`)真值二选一。
  皆**即时写**(纯数据映射,无过渡插值)。
- **时间线/插值动画不在此层**:绑定只做数据映射,动画统一走 three 原生体系——GLTF
  clip(`initialAnimation` 按名自动播放)与 SceneJSON 自带动画资产。「数据变化触发场景
  反应」用绑定表达(告警变色、液位联动、随值旋转)。

## 数据源接入(数字孪生)

`dataSources[]` 每条对应一次 `IndustrialAdapter.connect(cfg)`:
`{ id, url, tags: [{ name, address, type: 'bool'|'int16'|'float32' }], polling? }`。
adapter 经 `env.openSocket` 订阅帧 + `{address: value}` 数据帧(解码后 NaN 丢弃,
断线指数退避重连),把每个标签值写入 scope 的 `dataSources.<tagName>`——绑定表达式直接
引用 `${dataSources.<tagName>}` 即成数字孪生链路。数据源诊断(socket-unavailable /
socket-connect-failed / reconnect-give-up 等)经 `events.onError` 上报
(`type: 'datasource:error'`),不翻转画布错误态。完整链路示例见 playground
`#/three-gallery` 的「数字孪生泵站」。

## 事件

| 事件            | payload                                                                                           | 说明                                                |
| --------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `onObjectClick` | `{ type: 'object:click', modelId, point: {x,y,z} }`                                               | 点击 `interactive`/`interactiveObjects` 对象        |
| `onObjectHover` | `{ type: 'object:hover', modelId, hovered }`                                                      | 悬停进出(hover 自带 emissive 高亮 + pointer cursor) |
| `onReady`       | `{ type: 'scene:ready' }`                                                                         | 场景就绪(每 engine 生命周期至多一次)                |
| `onError`       | `{ type: 'scene:error' \| 'datasource:error', code, message }`(adapter 诊断可含 `error` 原始异常) | 场景错误与数据源诊断                                |

## 错误与诊断

| 诊断码                                               | 触发                                   |
| ---------------------------------------------------- | -------------------------------------- |
| `webgl-unavailable`                                  | WebGL 上下文创建失败(错误 UI 无 Retry) |
| `model-load-failed`                                  | GLB url 加载失败(错误 UI + Retry)      |
| `scene-json-invalid`                                 | SceneJSON 解析失败                     |
| `scene-json-duplicate-name`                          | 场景 JSON 内重名对象,首名注册          |
| `primitive-invalid-config` / `primitive-dual-source` | 图元配置缺源/双源                      |

## 示例画廊导览(playground `#/three-gallery`)

| 示例               | 覆盖能力                                                                               |
| ------------------ | -------------------------------------------------------------------------------------- |
| 图元与材质         | metalness×roughness 球格、tube/capsule、emissive、toneMapping aces、label              |
| 灯光与阴影         | ambient/directional/point/spot 四类灯 + 阴影 + 相机 controls(autoRotate/距离/极角限制) |
| 原生 three.js JSON | `{ json }` 装配 + name 寻址绑定(吊车臂摆动/吊钩升降/状态灯发光)                        |
| GLB 加载           | GLTFExporter 现场导出组合场景 → url 喂第二画布(零外部资产的全链路)                     |
| 交互与标注         | 数据驱动自旋/热度变色(纯数据映射)+ hover 高亮 + 点击事件 + label 标注                  |
| 数字孪生泵站       | IndustrialAdapter 标签帧端到端:泵转速/罐液位/信标告警/点击详情                         |
