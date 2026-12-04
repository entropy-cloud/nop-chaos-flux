# arm7 MA2.2 · Round 02：全仓安全残差（原型污染 / XSS / 动态执行 / IO 边界）

> 方法：信号驱动 grep（dangerouslySetInnerHTML / outerHTML / srcdoc / DOMParser / document.write、eval / new Function / with、new RegExp、Object.assign、for-key-copy、postMessage、window.open / location 赋值）→ 逐个 live 复核。只报 arm6 未登记、且未被 R6–R10 硬门禁覆盖的残差。

## 发现

### [F-2-1][R6 违约] `org-data-protocol` 对服务器数据的两路键拷贝未做危险键守卫，`Object.assign` 触发 `__proto__` setter 造成局部原型注入

- **位置**: `packages/flux-renderers-form/src/renderers/org/org-data-protocol.ts:60-67`（消费方：`packages/flux-renderers-form/src/renderers/org/region-renderer.tsx:184`）
- **证据片段**:
  ```ts
  const extra: Record<string, SchemaValue> = {};
  if (entry.extra && typeof entry.extra === 'object' && !Array.isArray(entry.extra)) {
    Object.assign(extra, entry.extra as SchemaObject);
  }
  for (const key of Object.keys(entry)) {
    if (!ORG_NODE_KEYS.has(key)) {
      extra[key] = entry[key] as SchemaValue;
    }
  }
  ```
- **严重度**: P2
- **现状**: `normalizeOrgNode` 处理组织树接口/`parseOrgNodePage` 信封的服务器数据（`input: unknown`）。两条路径均无 `__proto__`/`constructor`/`prototype` 守卫：
  1. `Object.assign(extra, entry.extra)` 走 `[[Set]]`，`JSON.parse` 产物上自有的 `__proto__` 键会触发继承自 `Object.prototype` 的 `__proto__` setter，把 `extra` 的 `[[Prototype]]` 改写为攻击者对象；
  2. `extra[key] = entry[key]` 对顶层同名键同样是 setter 触发（computed 赋值不等同于 createDataProperty）。
- **问题与后果**: `node.extra` 携带攻击者控制的原型进入渲染数据面；`region-renderer.tsx:184` 的 `node?.extra?.path` 在自有键缺失时会解析到攻击者原型上的 `path`，可劫持区域跳转路径；若后续任何消费方对 `extra` 做展开/合并/`hasOwnProperty` 判定均可被原型值混淆。与 R6 的措辞精确对撞："Any code that copies or merges keys from externally supplied data ... into objects must skip `__proto__`, `constructor`, `prototype`"。
- **与 arm6 的去重**: 已核对 arm6 MA2.2 全部 22 个 finding（005 只覆盖 report-designer-core / industrial / pivot 三处深合并；017 只覆盖 debugger/code-editor/tree-patch 读侧）及 arm6 全部报告文件——org-data-protocol 无任何登记；`docs/audits/missing-components/` 两个命中与本文件无关。
- **误报排除复核**: 非 scope 链路——已核对 `scope.ts` merge/replace 与 `scope-composite.ts:41` 的 `Object.assign(safeCreate(...), ownSnapshot)`：scope 快照入口（`scope-store.ts:114`、`scope.ts:213/252`、`render-nodes.tsx:452`、`schema-renderer.tsx:373`）全部先过 `sanitizeSnapshot`（含 `__proto__` 递归剥离），因此 scope 链路**不受此影响**；org 协议解析器是独立入口，未接 sanitize 通道。
- **修复方向**: 两条路径加 `DANGEROUS_PATH_SEGMENTS.has(key)` 跳过（import flux-core 单源，见 round-01 F-1-1）；回归测试：`JSON.parse('{"extra":{"__proto__":{"path":"x"}}}')` 归一化后 `Object.getPrototypeOf(extra) === Object.prototype`。
- **信心水平**: 确定（机制为 ECMAScript 规范行为，`Object.assign` 使用 `[[Set]]`）。

### [F-2-2][P3 残差] rehype 树过滤的 URL 属性集不含 `srcSet` 与 `style`（探测定案：无脚本执行向量，记观察）

- **位置**: `packages/flux-renderers-content/src/sanitize.ts:89-97`（`URL_HAST_PROPERTIES` 与 `stripUnsafeHastProperties`）
- **证据**: 探针实测（`_tmp/arm7-ma22/sanitize-probe.mjs`，unified + remark/rehype-raw + `rehypeStripUnsafeHtml` live 代码）：
  - `<img srcset="javascript:alert(1)" src="x">` → 树中保留 `props: {"srcSet":"javascript:alert(1)","src":"x"}`
  - `<div style="background:url(javascript:alert(1))">x</div>` → 树中保留完整 `style` 属性
  - 对照组 A/C/D/E/F/G/H/J（xlink:href、svg+animate、use、form action、iframe srcdoc、tab 混入 javascript:、object data、meta refresh）全部被正确清除。
- **严重度**: P3
- **问题与后果**: 现代浏览器对 `srcset` 与 CSS `url()` 中的 `javascript:` 均不执行，**当前无可证实的执行向量**；残余风险为 CSS 外连信标 / UI 伪装（`style` 属性），与 DOMPurify 默认放行 `style` 属性的行为一致（首道 DOMPurify 闸门同样放行）。故按 calibration 定为观察项而非缺陷立案：仅当未来 sink 扩展（如打印/导出消费 markdown HTML）时需回看。
- **按住的根因 / 违约基准**: R8 树过滤与 DOMPurify 默认策略对齐性缺口（弱）；不构成 W1–W6 违约。
- **ROI 裁定**: 挂账观察（登记于台账即可；若后续给树过滤加 `srcSet`/style URL 校验，成本一行）。
- **误报排除复核**: 明确写了"为什么这次不是误报也不是缺陷"——探针证实属性幸存，但无执行向量，不夸大为 P1/P2。

## Round 02 其余信号面清点（无发现，留档防重复立案）

- `eval` / `new Function` / `with(`：产品代码仅 `flux-test-driver/src/ft.ts:146`（测试驱动器在页面上下文 eval JS，属测试工具契约）——无 R2 违约。
- `new RegExp` 全量 18 处逐一核对：4 处 schema/user-pattern sink 已全部前置 `isBacktrackingSafePattern`（见 round-01）；其余为内部常量源（date-utils regexSource、markdown fence、slash-command/mention 内部 trigger、contract-honesty、test-server 转义后栈解析等），无 R7 违约。
- `postMessage` / window.open / location 赋值：产品代码零命中（命中均为 flux-test-server/driver、playground demo 演示跳转），无发现。
- `flux-print-core` IO 边界：`mountPrintFrame` sandbox 属性、`render-html.ts` 全部数据绑定 sink 逐个核对（table/image/barcode/qrcode/line），除已登记的 `P2-MA2.2-015`（`cssSafe` 允许 `url(...)`）外无新未转义 sink。
- `flux-react/src/bindings/flux-eval.ts:48`、`flux-runtime/src/async-data/request-runtime-adaptor.ts:57`、`page-designer-core/src/round-trip.ts:91`：读侧危险键守卫均在位。
