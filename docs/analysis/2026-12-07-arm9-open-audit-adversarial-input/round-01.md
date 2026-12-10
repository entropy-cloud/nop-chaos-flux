# arm9 round-01 — 恶意输入者 + 契约考古（schema 校验/编译边界）

- 日期：2026-12-07
- 视角：恶意输入者（schema 来自不可信来源时我能做什么坏事）+ 契约考古学家（文档/签名承诺 vs 实现）
- 去重基线：arm5 core、arm6 infra-core + renderers-security、arm7 infra-core + security-smell、arm8 pipeline + lifecycle 全部轮次已扫标题与发现列表；本round发现与 arm8 AR8-01（dispatch type 劫持）/AR8-03（evaluationBindings 回落）同族不同点，已标注。
- reopen 校验：`docs/references/reopened-design-decisions-and-audit-adjudications.md` 无 host/strict/validation 相关条目命中。

## 发现清单

### [MA2.1-AR9-01] schema 校验严格性可被 URL 参数/localStorage 环境开关翻转，且 compiler core 自身读取 ambient 全局——直接违反 schema-file-validator.md 的 "Do Not Use Global Switches" 主规则（P2 / 确定）

- 在哪里：
  - `packages/flux-core/src/strict-mode.ts:26-45`（`readGlobalFlag` 读取 `window.localStorage['__FLUX_STRICT_VALIDATION__']` 与 `window.location.search` 的 `strictValidation` 查询参数）
  - `packages/flux-compiler/src/schema-compiler.ts:54`（compiler core 内部调用 `shouldFailOnSchemaDiagnostics()`，后者读 `globalThis` 键与 `process.env.VITEST/PLAYWRIGHT`）
  - 消费面：`packages/flux-react/src/schema-renderer.tsx:94,289,555`、`packages/flux-react/src/render-nodes.tsx:200,615`
- 是什么：`docs/architecture/schema-file-validator.md` §"Main Rule" 与 §"Do Not Use Global Switches" 明文规定：编译/校验行为必须由显式 per-call options 控制，"Do not make validation behavior depend on an ambient global variable read directly by the compiler"，宿主应在应用边界包装 `compileSchema` 注入默认值。实现却是三层环境回退：显式 prop → `globalThis` 键 → `process.env` → `localStorage` → **URL 查询参数 `?strictValidation=`**；且 fail-on-diagnostics 判定（`shouldFailOnSchemaDiagnostics`）被直接埋进 compiler core 的 `schema-compiler.ts:54`。
- 为什么值得关心（恶意输入者视角）：
  1. 任何能控制渲染页 URL 的人（深链、schemaUrl 参数拼接、广告/重定向）可以 `?strictValidation=false` 把宿主未显式传 `strictValidation` prop 的 SchemaRenderer 的结构诊断与 fail-fast 通道整体静音——不可信 schema 的 import 门禁被 URL 翻转，这恰恰是"校验器自己有一个没有管住的输入面"。
  2. 反向 `?strictValidation=true` 叠加 VITEST 形态的 fail-on-diagnostics 环境可让正常页面变错误卡（低危 DoS/可用性开关）。
  3. 文档与实现矛盾本身是契约考古命中：设计文档给出的安全姿态（"compiler core should only read the options for the current invocation"）与 shipped 代码相反，后续任何人按文档推理会得出错误的安全结论。
- 信心水平：确定（代码逐行核实；URL 参数在浏览器宿主真实生效，`readGlobalFlag` 顺序在显式 prop 之后但显式 prop 为 `undefined` 时即落到环境读取）。

### [MA2.1-AR9-02] `matchesValueShape` 对数据深度无递归上限，`validateHostMethodPayload` 调用位于 `createHostActionProvider.invoke` 的 try 块之外——深嵌套 payload 可抛 RangeError 且不进入统一错误归一化（P3 / 很可能）

- 在哪里：`packages/flux-core/src/schema-diagnostics/value-shape-runtime.ts:84-137`（`matchesValueShape` 对 `record`/`array`/`object`/`union`/`schema-definition` 无限递归）+ `packages/flux-core/src/host-action-provider.ts:83-93`（校验调用在 `try` 之前）。
- 是什么：host args 契约声明 `record`/`array` 形状时，校验器按 **数据** 的实际深度递归。编译期 schema 深度有 `MAX_COMPILE_DEPTH`（`schema-compiler.ts:78`）保护，但 action payload 经表达式求值后可来自任意深度的运行时数据（API 返回、行数据、级联 JSON），不受该门控。深嵌套对象使 `matchesValueShape` 抛 `RangeError: Maximum call stack size exceeded`；由于该校验位于 `invoke` 的 `try` 之外，异常绕过 `toHostActionError` 归一化与 `onInvokeError` 观察钩子，直接以原始 RangeError 形态冒泡到 action-adapter。
- 为什么值得关心：恶意/劣质数据源可让任意 host 命令派发路径未处理崩溃；且失败绕过了 provider 自己承诺的"统一 `{ ok:false, error }` 形态"契约（HostCommandResult/ActionResult 错误归一化路径对校验阶段不生效——provider 的错误处理承诺只覆盖 dispatch 阶段，签名语义与实现覆盖面不一致）。
- 信心水平：很可能（递归无上限与 try 边界为代码事实；实际触发需要深嵌套 payload 跨过契约校验，通常数据深度不足以打穿栈，但"统一错误形态"缺口是结构性的）。

### [MA2.1-AR9-03] `matchesSchemaDefinitionShape` 对 `fieldRules` 只做"声明键存在性"检查，对 schema-def 值上的其余键（含 `__proto__`/`constructor` 自有键）零约束——schema-definition 校验是形状检查而非 sanitize 边界，但 manifest 命名与文档措辞让人以为它是（P3 / 确定，定级为契约澄清）

- 在哪里：`packages/flux-core/src/schema-diagnostics/value-shape-runtime.ts:54-82`（`shape.unknownKeys` 概念在 `schema-definition` 分支完全不存在，也未检查自有危险键）；对照 `object` 分支（:109-116）有 `unknownKeys:'reject'`。
- 是什么：`schema-definition` ValueShape 只验证 `fieldRules` 声明的键的值形态，不拒绝额外键；`matchesSchemaDefinitionField` 对 `prop/literal/raw/region` 恒 `true`，对 `schema-def` + `sourceKey` 恒 `true`。也就是说一个通过 "schema-definition 校验" 的对象可以携带任意附加键。下游 `host-action-provider` 的 `validateHostMethodPayload` 若 args 契约用 schema-definition 形状，未知键全放行（与 AR8-01 的根因同源：契约校验器没有"拒绝未知键"的默认姿态，但该处是 schema-definition 分支连 unknownKeys 概念都没有，属同族第三实例、不同分支）。
- 为什么值得关心：错误边界的安全感——manifest 类型注释称 "static contract layer"，schema-file-validator.md 称校验回答 "known fields shaped correctly"；实际对"字段之外还有什么"零承诺。恶意 schema 作者可用合法形状的字段夹带任意扩展键进入 host 命令参数。
- 信心水平：确定（行为确定；是否算缺陷取决于 schema-definition 是否被任何 host args 契约实际使用——grep 到 flux-value-shape-validation.ts 使用同语义，runtime 侧 host args 契约当前均用 object 形状，故暂为契约澄清级）。

## 本轮核查排除（负向证明）

- 编译期递归：`compileSchemaToTemplateNodes` 有 `MAX_COMPILE_DEPTH`（`packages/flux-compiler/src/schema-compiler.ts:78,311`）——非问题。
- json-merge 危险键：`packages/flux-core/src/json-merge/merge-json.ts:27,114` 已守 `DANGEROUS_PATH_SEGMENTS`——非问题。
- `object` unknownKeys:'reject' 分支能拒绝 JSON.parse 产生的自有 `__proto__` 键（`Object.keys` 含自有枚举 `__proto__`）——非问题。
- `matchesValueShape` 的 `record` 分支 `Object.values` 不受原型键影响（只遍历自有枚举值）——非问题。

## 总评与下一轮切入

校验/编译边界本身（递归深度、危险键、json-merge）经过历轮修复已较扎实；本轮最大命中是 **环境开关面**（AR9-01）：文档承诺的"无全局开关"姿态在 shipped 代码里是三层 ambient 回退 + URL 参数，属于文档-实现方向性背离而非孤立 bug。下一轮按任务指定切入 designer 命令路由的 "payload 键污染"兄弟路径：word-editor / flow-designer 的 bespoke invoke body（`createHostMethodValidator` 消费方）是否也做了 `type` 键剥离（arm8 R2 只修了 factory），以及 `namespace` 键、`method` 键、`args` 键等同族判别/路由键是否同样可被 payload 污染。
