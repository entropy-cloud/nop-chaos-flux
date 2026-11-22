# Flux 分级改进设计（Tiered Improvement Design）

- 日期：2026-11-22
- 状态：**approved（R8 双评审 PASS，零阻断项）**
- 版本沿革：r1/r2 方向错 → FAIL；r3 证据失实 → FAIL；r4 R4-B PASS / R4-A FAIL(3)；r5 R5-B PASS / R5-A FAIL(6)；r6 引证全对但 P1a 排序自相矛盾（R6-A/B 独立同结论）→ FAIL；r7 R7-B PASS / R7-A FAIL(1)；r8 修正后**双评审 PASS**。
- **R8 终审结论**：R8-A 逐条确认 6 项 changelog 全部落实、"无残留退役判据、无 §0.3/T0-1/T0-4/T2-1/交付顺序矛盾"；R8-B 确认 6 项执行注记全部吸收，并独立复核 12 处 compiler throw + 2 处 nested-regions + 1 处 render-nodes 的全部 throw census 无遗漏。
- **遗留 executor 义务（非门禁）**：① `createTemplateRegion:74` 调 `validateRegionParams` 时未传 collector，缝存在但需接线；② T1-2 路径 B 的 strict 对等性方案须在交付步骤 4 内落测试（surface body 走 `:239` 短路会静默绕过 strict）。

### 评审收敛记录（8 轮对抗评审）

| 轮次   | 评审 A   | 评审 B   | 关键发现                                                                                      |
| ------ | -------- | -------- | --------------------------------------------------------------------------------------------- |
| r1-r2  | FAIL     | FAIL     | 新造 DSL 方向错误（既有 RendererDefinition 已是该层）；证据失实                               |
| r3     | FAIL     | FAIL     | 台账计数错（4 行非 7 处）；echarts 迁移目标不存在；scanner 无法观测违规；契约 getter 不可实现 |
| r4     | FAIL(3)  | PASS     | react-dom 引证错；T2-1 错误通道方案不足；I4 残余 throw 未分域                                 |
| r5     | FAIL(6)  | PASS     | "穷尽式 kind-switch 安全网"是幻觉；4 处行号错；skippedPropKeys 等 3 处 throw 漏列             |
| r6     | FAIL(1)  | FAIL(3)  | **P1a 排序自相矛盾**（T1-2 声称不依赖 T0 却必须依赖）；T0-4 规则与表格冲突                    |
| r7     | FAIL(1)  | PASS     | `:129`/`:168` 路径表述失实（path 变量可用但未入 message）                                     |
| **r8** | **PASS** | **PASS** | 全部闭合                                                                                      |

- 引证纪律：本版每条 file:line 均由本节亲自 `grep -n`/`sed -n` 复核；未亲验者标注 `〔未亲验〕`。

---

## 0. 不变量与范围

### 0.1 四条不变量

- **I1 JSON 单一权威**：JSON 是唯一编辑与传输形态，无强类型对象直接构建界面的第二通道。
- **I2 编译收口于 RendererDefinition**：JSON → 编译节点的强化规则由 `RendererDefinition`（或文档化 plugin 层）声明。
- **I3 编译产物是生产渲染路径的唯一真相**（范围见 §0.2）。
- **I4 局部内容错误不以抛异常或静默降级表达；契约错误允许抛，且两类必须在类型与文档上区分**（见 T0-4）。

### 0.2 I3 范围裁定

**范围内**：渲染器在**生产、非调试构建的渲染路径**中直接读 `templateNode.schema`/`props.schema` 做**解码**。

**不覆盖（合法边界）**：

| 通道                                         | 依据                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `#1`(3)/`#12`(4) 编译入口（schema-renderer） | 前门                                                                                      |
| `#8` `helpers.render(SchemaInput)`           | renderer-runtime.md:1544-1551 裁决保留                                                    |
| `#9` `dispatch(raw ActionSchema)`            | 同上；**M5 重放依赖**（recorder.ts:139 → replayer.ts:69）                                 |
| `#10`/`#11`                                  | 同上                                                                                      |
| `dynamic-renderer.tsx:101`                   | 服务端驱动 UI，运行时 JSON 是产品语义                                                     |
| `crud-renderer-schema-builders.ts:142`       | **#8 carrier 组装**，scanner 已豁免（rules.mjs:538-546）；但其"拆回 JSON"本身见 T1-2      |
| `#6` `use-node-debug-data.ts:34`             | 调试面，**须门控但不整段删**（`metaRules` 被 explanations.ts 的 `evaluateMetaRule` 消费） |

### 0.3 裁定：编译节点树（回答 null vs 数组 + Fragment 容器）

```ts
type CompiledNode =
  | RenderNode // kind:'render'
  | NodesNode // kind:'nodes' —— Fragment 容器：异构子节点集合，无自身 id/path
  | ErrorNode // kind:'error'  —— 局部失败，可带 fallback
  | EmptyNode; // kind:'empty'  —— 无内容，带 reason

interface NodesNode {
  kind: 'nodes';
  children: readonly CompiledNode[];
}

interface CompiledTemplate {
  readonly node: CompiledNode | null; // null = 无运行时内容
  readonly arity: 'single' | 'many'; // 【恒由 Array.isArray 派生】，绝不用 children.length===1 推断
}
```

**采纳 Fragment 容器的三条理由（均已核）**：

1. "节点或数组"三态现散落三处：`TemplateRegion.node`（node-identity.ts:59-74）、`CompiledTemplate.root`（:202-204）、`RenderNodeInput`（render-fragment-types.ts:37-43）。
2. 集合无自身 id 是现状事实：`templateNodeId` 在成员上，集合无 id → 催生 `getSingleRootNode`（schema-renderer.tsx:35-45）靠 `length===1` 猜，并在多根时**静默跳过** `validationPlan`（:157-160）与 `modalContainer`（:168-173）；`action-adapter.ts:101-105` 同样 `root[0]`。
3. `RenderNodes` 又按 `Array.isArray` 重拆（render-nodes.tsx:546-560）——每个消费者重复同一判别。

**`null` 诉求的答复**：顶层 `CompiledTemplate.node: CompiledNode | null` 保留 `null`（"没有运行时内容"）；**内部**用 `EmptyNode.reason`（嵌套 null 会丢"为什么空"）。两层各用最合适表示。

**r6/r7 修正（R5-A + R6-B 阻断项）**：

- `isCompiledTemplate` 现为 `return !!candidate.root`（render-nodes.tsx:65，本轮已验）→ 改存在性检查 `'node' in candidate`。
- **`isTemplateNode` 不接受 `NodesNode`（r7 新增，R6-B 阻断项）**：`isTemplateNode`（flux-core/src/utils/schema.ts:17-32）要求 `templateNodeId: number && templatePath: string && type: string && component && schema && regions` 六个字段；`NodesNode`（`kind:'nodes'` + `children`）**全部不满足 → 判 false**；`isSchema` 又要求 `type: string` → 同样 false。故 `RenderNodes` 会把它当"未识别输入"**渲染空白**（render-nodes.tsx:564-566）。
  **因此 T0-1 必须引入独立的 `isCompiledNode(input)` 判据，且必须与既有两个快路径判据统一排序（r8 修正）**：现 `normalizeNodeInput` 的判定顺序是"快路径优先"（`isTemplateNode` :239 → `isCompiledTemplate` :250 → `isSchema` :274）。新增 `isCompiledNode` 时**必须同时把 `isCompiledTemplate` 一并归位**，只移动其中一个会造成"容器节点能过、CompiledTemplate 过不了"的新不一致（R7-B 指出）。`render-nodes.tsx:239-241` 现有短路仅覆盖单个 `TemplateNode`，**须扩展为覆盖全部 `CompiledNode` 四种 kind**。同理 `dialog-host-surface.tsx:32-34,88` 的 `isTemplateNodeArray`（`every(isTemplateNode)`）也漏 array-of-CompiledNode，须一并扩展。
- `normalizeNodeInput` 返回类型（render-nodes.tsx:166）须同步为 `CompiledNode` 形状。
- r5 的 `RenderOutcome` 已删除（与 `why-report.ts:48-50` 重复且无生产者）。

---

## Tier 0 — 编译节点契约归一

**T0-1 `CompiledNode` 落地。** 消费点（含 R5-A 补充）：

| #   | 位置                                         | 处置                                                    |
| --- | -------------------------------------------- | ------------------------------------------------------- |
| 1   | `schema-renderer.tsx:35-45`                  | 删 `getSingleRootNode`，改 `expectSingleNode` + `arity` |
| 2   | `schema-renderer.tsx:157-160,168-173`        | 接 `expectSingleNode`；多根按 `arity` 诊断              |
| 3   | `render-nodes.tsx:58-70`                     | **`isCompiledTemplate` 改存在性检查**（非 `!!root`）    |
| 4   | `render-nodes.tsx:198`                       | `finishCompile` 参数改 `{node}`                         |
| 5   | `schema-compiler.ts:151-153,191-192,218`     | 构造点改 `{node, arity}`                                |
| 6   | `schema-compiler.ts:155-157,195`             | `Array.isArray(template.root)` → `NodesNode`            |
| 7   | `flux-runtime/src/action-adapter.ts:101-105` | **生产路径**，`root[0]` 改 `expectSingleNode`           |
| 8   | `nop-debugger/src/adapters.ts:51-66`         | `afterCompile` 归一化改 `node`                          |
| 9   | `render-fragment-types.ts:37-43`             | `RenderNodeInput` 更新                                  |
| 10  | `render-nodes.tsx:166,211-218,239-241`       | `normalizeNodeInput` 返回类型与快路径同步               |
| 11  | `node-compiler.ts:233,299,360`               | region 编译点解包                                       |
| 12  | `flux-compiler` region 调用                  | `nested-regions.ts:86` 的 region throw 见 T0-4          |

**`root` 兼容**：不用 getter——**真实原因是** `afterCompile` 契约允许 plugin 返回替换对象（adapters.ts:51-66），getter 经 spread 即丢失（R5-B 已确认契约层面成立）。改用**冗余只读字段 + `@deprecated` + freeze + check 防双写**。

**region 语义**：`TemplateRegion.node` 改 `CompiledNode | null`；region 编译出 error 时 `render()` 返回 `null` 交由 node 级 error 边界接管。

**T0-2 根无效不再抛。**
`schema-compiler-helpers.ts:62`（**r6 修正：r5 误标为 schema-compiler.ts:60**）`throw 'Invalid schema root'` → 诊断。落点在 `compileSchemaToTemplateNodes`，经 `CompileSchemaToTemplateNodesFn` 传入 region 编译（node-compiler.ts:233,299,360），region 点须同步解包。唯一依赖测试：`schema-compiler-shape-validation-compile.test.ts:146`。

**T0-3 "preparing" 收口。** `schema-renderer.tsx:124-128` 改消费 error kind；**复用 `SchemaRootError`**（node-error-boundary.tsx，:502,506 已在用）；`:509-511` 合法异步门不在范围。

**T0-4 I4 分域：契约错误 vs 局部内容错误（R5-A 阻断项 4/5 的完整修正）。**

**全量 throw 枚举（本轮实测 `grep -rn "throw new Error" packages/flux-compiler/src` + nested-regions）**：

| 位置                            | 现行守卫（本轮实测）                                                                            | 裁定                                                                                                                                                                                                                 |
| ------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema-compiler.ts:60`         | `throwIfSchemaDiagnosticsFailed`（:48-66）                                                      | **契约**（strict 聚合）→ 保留抛                                                                                                                                                                                      |
| `schema-compiler.ts:74`         | `MAX_COMPILE_DEPTH`                                                                             | **契约** → 保留                                                                                                                                                                                                      |
| `schema-compiler.ts:129`        | 守卫 `if (diagnostics.enabled && diagnostics.continueOnError) return undefined`（:125-127）     | **局部 → ErrorNode**。**r8 修正**：throw message 只内插 `item.type`，**不含路径**；但同作用域 `:120` 已算出 `const path = ...`。故改诊断时须**同时把 `path` 写入 message/诊断**，否则按判据应为契约。                |
| `schema-compiler.ts:168`        | 同构守卫（:164-166）                                                                            | 同上；`path` 已算于 `:161`（`options.basePath ?? '$'`），同样须写入                                                                                                                                                  |
| `schema-compiler.ts:247`        | **无守卫**；所在 `validateSchemaInput` 未构造 path，且 `canonicalSchema` 已收窄为 `BaseSchema`  | **契约** → 保留抛                                                                                                                                                                                                    |
| `action-compiler.ts:102`        | `MAX_ACTION_COMPILE_DEPTH`                                                                      | **契约** → 保留（r5 漏列）                                                                                                                                                                                           |
| `schema-compiler-helpers.ts:62` | 无守卫                                                                                          | 由 T0-2 改为诊断；**region 侧入参已经 `isSchemaInput` 校验，故该分支在 render 路径防御性不可达**（R6-B：若真可达则每次 region 编译都会抛）                                                                           |
| `node-compiler.ts:326`          | 守卫 `if (!diagnostics.continueOnError) throw`（:325）；否则 `createCompileFailureNode`（:329） | **局部 → 统一 ErrorNode**；`:317-323` 已带 `path: ${path}.${key}`，path 现成（r5 漏列）                                                                                                                              |
| **`nested-regions.ts:60`**      | `validateRegionParams` 聚合 throw；**已支持可选 `collector`（:13-16）并在 `regionPath` 落诊断** | **局部 → r6 漏列，r7 纳入**；**降级缝已存在，非从零建设**；且**仅从 region 分支 `node-compiler.ts:213-259` 可达**（R7-B），需决定 `createCompileFailureNode`（node-compiler-helpers.ts:46-51）承载 raw-params 的形状 |
| **`nested-regions.ts:86`**      | 无守卫（region 必含 schema input），带 `${path}`                                                | **局部**；同上仅 region 分支可达                                                                                                                                                                                     |
| **`render-nodes.tsx:202-205`**  | `failOnDiagnostics`（:179 = `runtime.strictMode && shouldFailOnSchemaDiagnostics()`）           | **契约（strict 聚合）→ 保留**                                                                                                                                                                                        |

**第四条静默降级通道（r8 新增，R7-B 指出）**：`skippedPropKeys`（**非 `stopPropKeys`**）——`shape-validation-node-fields.ts:257-270` 在 `severity === 'error'` 时 `skippedPropKeys.add(key)`，随后 `node-compiler.ts:190` `if (fieldInspection.skippedPropKeys.has(key) || ...) continue` **静默丢弃该 key，不抛也不产出 ErrorNode**。
**这直接使 I4 的"不以静默降级表达"在现状下为假**，故必须纳入 T0-4：要么该 key 同样产出 ErrorNode（推荐，语义一致），要么在文档中显式登记为"范围外已知静默降级"并说明理由。**不得沉默略过。**

**I4 措辞（r8 最终，与上表严格自洽）**：

- 判据**单一**：**该错误是否携带可定位的 schema 路径。** 带路径 → 局部内容错误 → ErrorNode；不带路径（深度超限、编译器自身不变量、strict 汇总）→ 契约错误 → 保留抛。
- **判据的可执行性要求（r8 新增）**：判据成立的前提是"路径确实进入错误载体"。实测 `:129`/`:168` 的 message **只内插 `type`，不含路径**，尽管同作用域 `:120`/`:161` 已算出 `path` 变量。因此 T0-4 改这两处时**必须同时把 `path` 写入错误载体**，否则按判据它们应归契约，分类不成立。
- 按此判据结论：`:60`/`:74`/`:247`/`action-compiler.ts:102`/`render-nodes.tsx:202-205` → 契约；`:129`/`:168`（补路径后）/`node-compiler.ts:326`/`nested-regions.ts:60,86`/`skippedPropKeys` 通道 → 局部。

## Tier 1 — 子节点直接执行 + I3 收口

### T1-0 census

| 标记       | 位置                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| `#7`       | 4 行/3 文件：`echarts-renderer.tsx:93`、`:94`、`scada-editor-canvas.tsx:79`、`node-renderer-resolved.tsx:390`            |
| `#6`       | `use-node-debug-data.ts:34`（无条件执行，须门控）                                                                        |
| `#1`/`#12` | 前门合法                                                                                                                 |
| **未标记** | `command-palette.tsx:458`、`variant-field-helpers.ts:72`、`crud-renderer.tsx:443-444`（现有 scanner 三形态均漏检，实测） |
| `#8` 登记  | `crud-renderer-schema-builders.ts:142`                                                                                   |

### T1-1 扩展现有门禁（不新建）

`check:audit-runtime-raw-schema-reads` 已存在已强制（find-runtime-raw-schema-reads.mjs:11-13、rules.mjs:467-495、package.json:18,34）。扩展 pattern 覆盖三形态。**显式记录盲区**：行级正则无法观测间接（CRUD carrier 两跳），**"门禁零命中"≠ I3 达成**。

### T1-2 子节点直接执行（**本设计最高价值项**）

**能力已存在**：`TemplateRegion.node` 存编译后节点（node-identity.ts:59-74），编译全急编译（nested-regions.ts:92 → node-compiler.ts:232-258），`normalizeNodeInput` 对 `TemplateNode` 短路（render-nodes.tsx:239-241）。

**两处主动降级回 raw 再重编译**：

| 违规点                    | 机制（已核）                                                                                                                                           | 修法                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. CRUD carrier**       | `extractRegionSchema`（crud-renderer-schema-builders.ts:137-146）`nodes.map(n => n.schema)`；carrier 于 crud-renderer.tsx:509-522,531 **每次渲染重建** | 保留编译 `TemplateNode`，**每渲染绑定新 `{scope, data}`**（走 render-nodes.tsx:239-241 短路），**不是**重渲 region handle                      |
| **B. dialog/drawer body** | surface-runtime.ts:144-157 存 raw；renderSurfaceNode（dialog-host-surface.tsx:76-106）遇 raw → `RenderNodes` 重编译                                    | `openDialog` 时**一次性编译并缓存 `CompiledNode`**（`action-adapter.ts` 已持 runtime，无需新管道）；`renderSurfaceNode` 增 `CompiledNode` 分支 |

**关键澄清（R5-B 强制）**：`normalizedInputCompileCache`（render-nodes.tsx:137-158）是**按输入对象身份的 WeakMap**，A 路径每次新建 carrier 字面量 → **必 miss，缓存救不了**。设计必须显式写明，避免读者误以为已受保护。
**量化**：A 在 cards/list 模式**每次 CRUD 渲染**全量编译（含分页/选中/父重渲）；同时是**正确性陷阱**（同一节点两次编译代，靠 templatePath 调和）。B 每次打开一次编译。

### T1-3 逐点迁移

| 消费点                        | 可迁目标                                 | 判定                                                                                                                                                                                                                   |
| ----------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `command-palette.tsx:458`     | `fields[].lazyEval` → `structuralFields` | ✅                                                                                                                                                                                                                     |
| `variant-field-helpers.ts:72` | `templateNode.id` + `metaProgram`        | ✅                                                                                                                                                                                                                     |
| `crud-renderer.tsx:443-444`   | region handle 编译元数据                 | ✅                                                                                                                                                                                                                     |
| `scada-editor-canvas.tsx:79`  | `propsProgram` + `structuralFields`      | ⚠️ 部分                                                                                                                                                                                                                |
| `echarts-renderer.tsx:93-94`  | ~~`eventPlans`~~                         | ❌ **不存在**：`events` 是 `kind:'ignored'`（echarts-renderer-definition.ts:144，位于 :147 的 prop 之前，`.find()` 首匹配获胜，fields.ts:30），`eventPlans` 只对 `kind:'event'` 填充（node-compiler.ts:189-203）→ T3-3 |

**T1 验收**：未标记 3 处迁完 + `#7` 4 行 → 2 行。

## Tier 2 — 失败一等化

**T2-1 `ErrorNode` + 错误通道（R5-A 阻断项 1/2/3 修正）。**

**缺陷**：`compile-node.ts:92-95,121-124` 失败时把原始字符串当静态值返回。

**改动集（精确行号，本轮实测）**：

1. `CompiledNode.error` 变体；
2. `ValueEvaluationResult`（compiled-value-types.ts:104-108）加 error 判别；
3. **`evaluateLeaf`（evaluate.ts:81）是 error 态的产生点**——必须在其中产出 error；
4. **`evaluateArray`（:132-154）与 `evaluateObject`（:157-192）** 在 `return result.value`（:151、:189）处**向上传播** error；
5. `evaluateValue` **实现**在 `expression-compiler.ts:58-69`（`.value` 于 :68）加 error 出口——**r5 误标为 compiled-value-types.ts:132-138，那是接口声明**；
6. `ResolvedNodeProps`（resolved-node-types.ts:1-5）加 error 字段；`ResolvedNodeMeta`（:7-21）**不需要**（meta 走 `metaProgram`，非 props 求值）；
7. `commitCompositeState`（commit-state.ts:4-34，签名 `(state, nextValue, anyChildChanged, isEqual?)`）承接 error；
8. `resolveNodeProps`（node-runtime.ts:286-426）扩展承接。

**r5 的"穷尽式 kind-switch 安全网"是错的（R5-A 阻断项 1）**：`createStateFromNode`（evaluate.ts:25）与 `evaluateNode`（:56）判别的是 **`CompiledValueNode.kind`**，与 `ValueEvaluationResult` 是**不同类型**——给后者加判别**不会**让前者报错。修正为：

- **新增显式 review 清单**（不依赖编译器兜底）：`CompiledRuntimeValue` 的 `isStatic` 二元判断会静默漏过第三变体，受影响点约 20 处（`source-registry.ts:119,131,178,331`、`formula-data-source-controller.ts:44-45`、`reaction-runtime.ts:106`、`action-compiler.ts:175,181,185`、`reaction-compiler.ts:98`、`source-compiler.ts:228` 等〔未亲验，取自 R5-B 清单〕）；
- 真正与本次改动相关的 kind-switch：`expression-compiler.ts:32`、`source-registry.ts:121`。r5 列的 `node-runtime.ts:126`（`leaf-state` 检查）与 `runtime-value-compilation.ts:73`（state-root 构造）**与 error 通道无关，删**。

**错误态身份契约（R5-A 阻断项 3）**：`ResolvedNodeProps.error` 若每次求值新建对象，会击穿 `reusedReference` 门（node-runtime.ts:404-410 浅比较、node-renderer-resolved.tsx:127-128）。规则：**同一 error node 实例的 error 载体必须是稳定引用**（按 state 缓存，与 `EMPTY_NODE_PROPS`（node-runtime.ts:83）同类处理）；**且 `transform`（compile-node.ts:31-32 `applyTransform`）对 error 节点必须跳过**（否则 transform 可把 error 标记重新变成貌似合理的值）。

**T2-2 严格 / 降级双模式（回答"局部降级怎么做最好"）。**

**实际门（本轮实测）**：`render-nodes.tsx:179` `const failOnDiagnostics = runtime.strictMode && shouldFailOnSchemaDiagnostics()`，其 throw 在 `:203`（`finishCompile` 内）。`shouldFailOnSchemaDiagnostics`（strict-mode.ts:81-108）在 VITEST/PLAYWRIGHT 下默认 true（:107）。

| 模式                                   | 门                                                      | 行为                                                                                                                |
| -------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **严格**                               | `runtime.strictMode && shouldFailOnSchemaDiagnostics()` | 编译后**抛**（render-nodes.tsx:203），外部测试工具（debugger 内建 Cypress 级能力）拿到确定性失败                    |
| **非严格（生产，`strictMode=false`）** | 默认                                                    | **局部降级为 `ErrorNode`**：原地渲染带 `data-flux-compile-error` 的占位元素，可渲染 optional fallback；父子兄弟照常 |

**必须写明（R5-A 阻断项 6 + R5-B）**：

- 生产若 `runtime.strictMode === true`，`:203` 的抛**绕过任何 ErrorNode 降级**——"生产总是降级"仅在 `strictMode=false` 时成立。
- **逃生门已存在**：`setFailOnSchemaDiagnosticsGlobal(false)`（strict-mode.ts:89-105 全局标志优先级高于环境探测）。**逐测试生效，不得移除默认**，否则会有人为"修"掉预期内的测试失败而废掉 T2-2。
- 占位元素必须可被选择器断言（这是降级态可测试的唯一方式），携带 `path`/`code` 供 M4 新增第五类归因。
- 默认 `'fallback'` = ErrorNode 占位（新行为，显式）；旧"渲染原始字符串"改名 `'legacy-text'` 并 `@deprecated`。

**T2-3 eval 期诊断接通 + debugger 观测化。**
`createExpressionMonitorReporter` noop（formula-compiler.ts:72-75），eval 期诊断丢失；编译期已通（node-compiler.ts:391,409）。**且渲染路径未收集**（render-nodes.tsx:183-196 只设 reporter 无 collector）→ 这是 T2-1 的独立前提。三项工作：`NopDebugEventKind`（types.ts:126-139）新增类别 + M4 归因类别 + M7 关键帧规则（diagnostic-bundle.ts:32-40 现只按 `assertion`/`why:` 选帧）。
**排序风险（R5-B）**：T2-2 与 T2-3 **应作为一次原子变更落地**，否则中间态有未被测试覆盖的破页 UX。

**T2-4 `static-eval` 分型。** static-eval.ts:186-192 全吞；`{static:false}` 是 `onUndefinedVariable` 回退承重结构，仅编程错误类上报。

## Tier 3 — RendererDefinition 元模型补缺

**T3-1 `compilesTo` 声明**（把"钩子→编译物"从隐式约定变单一事实源）。
**T3-2 清死字段**：`registryPlan`（node-identity.ts:170）零写入 → 删；`staticAnalysis`（:182）编译期有消费者（static-analysis.ts:101）→ 保留，`collectDependencies`（:26-28）交 T4-1。
**T3-3 对象容器字段条目编译（解除 echarts 阻塞）**：`schema.ts:62-74` 加 `kind:'event-map'`；`echarts-renderer-definition.ts:144,149` 合并重复 key；`node-compiler.ts:189-203` 逐条 `compileActions` 落 `TemplateNode.eventMaps`（:576 baseNode 同步）；`node-renderer-resolved.tsx:243-275` 暴露（`helpers.dispatch` 已对 `isCompiledActionProgram` 短路，program-utils.ts:26-27）；校验侧 `node-compiler-helpers.ts:440+`、`shape-validation-node-fields.ts:222,260`、`flux-value-shape-validation.ts:51,438`；`echarts-renderer.tsx:93-94,302-358` 改读编译 map。
**T3-4 运行时默认值归一器（第四缺口）**：`normalizeCrudSchema`（crud-schema.ts:339-356）、`table-renderer.tsx:66-103` 运行时填默认，未在 definition 声明 → 折入 `contract.defaultValue` 或显式登记。
**T3-5 类型收窄**：`InferFieldProps<typeof def.fields>`；拒绝 schema 端到端推断。
**T3-6 表单路径类型化（受限）**：`createFormStore<TValues>` + `Paths<TValues>`。
**T3-7 I2 carve-out**：plugin `beforeCompile` 合法（xui-roles-plugin.ts:112-119、edit-assembly.ts:36-46）。

## Tier 4 — 静态依赖分析 + 性能

**归因修正**：缓存 miss 由 options 身份参与键（formula-compiler.ts:105-120）+ `withSourcePath` 克隆（compile-node.ts:14-29）造成，**非** `collectDependencies` 缺失。

- **T4-1** 填 `collectDependencies`：消费者仅 debugger M4 依赖图读边（roadmap:157 Deferred）与"空集 ⇒ 跳过 collector"。**静态集必须是运行时流敏感集（scope.ts:33-66，evaluator.ts:350/:392）的超集**。成本 2-4 天；1-2 周属证明超集。
- **T4-2** 缓存键改 `{libraryNames 值序列, symbolTable 身份}`（闭包值只能按身份，formula-compiler.ts:45-53）。
- **T4-3** `evaluateAst`（evaluator.ts:245-248）闭包复用 → `WeakMap<ast, fn>`。
- **T4-4** 信号投影 gate 后另立计划。**修正措辞（R5-B）**：`NodeRenderer` 带 `'use no memo'`（node-renderer-resolved.tsx:66），故 `React.memo` 是**新机制**而非现有能力的复述。gate：bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%。若启动，props 容器不可变 per-epoch，epoch pinning 为一等章节。

## Tier 5 — 明确不覆盖

| 轴                            | 证据                                                                                                      | 立场                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| SSR/hydration                 | `hydrateRoot` 允许（frontend-baseline.md:51）                                                             | 不在范围；T0 的 error/empty 改变失败渲染内容，实施时须评估 |
| role 依赖 empty 水合          | xui-roles-plugin 客户端剪枝                                                                               | 不在范围                                                   |
| streaming/部分编译            | 全同步整树 + `MAX_COMPILE_DEPTH`                                                                          | 不在范围                                                   |
| 多框架挂载                    | `flux-bundle/src/index.tsx:1` 仅 `import React from 'react'`；`react-dom` 仅见 index.test.tsx:35 依赖断言 | 结论保留，理由为"无需求证据 + 破坏面大"                    |
| React Compiler 与 `node` 身份 | `'use no memo'`（node-renderer-resolved.tsx:66）                                                          | T0-1 须保证编译缓存命中时 `node` 复用同一引用              |
| M5 重放与 `#9`                | recorder.ts:139 → replayer.ts:69                                                                          | **`#9` 是 M5 支撑边界，不得关闭**                          |

---

## 交付顺序（r7 修正：撤回 P1a）

**r6 的 P1a 排序是错的，本版撤回。** 两位评审独立证实：T1-2 路径 A 需要 `RenderNodeInput` 接受 region 的节点联合，而该联合正是 T0 要替换的 `TemplateNode | readonly TemplateNode[]`；路径 B 明确要求"增 `CompiledNode` 分支"，直接引用 T0 类型。因此"T1-2 不依赖类型迁移"不成立，P1a 不可执行。

**修正后的顺序（严格依赖正确）**：

1. **T1-0 census**（只读，无依赖）
2. **T0-1 类型引入 + T0-2/T0-3/T0-4**（编译产物契约与错误分域）——T0-1 必须先行，因为 T1-2 与 T2-1 都落在它定义的类型上
3. **T2-1 + T2-2 + T2-3 作为一次原子变更**（错误通道 + 双模式 + eval 诊断；拆分会导致中间态破页 UX 无测试覆盖）
4. **T1-2 路径 A + B**（此刻 `CompiledNode` 与 `ErrorNode` 均已就绪）
5. **T1-1/T1-3 迁移与门禁扩展**
6. **T3 → T4**

**关于"最高价值项被串行阻塞"的取舍（R6-B 提出，r7 采纳部分）**：
T1-2 确实是最高价值项，但它对 T0 类型是**真依赖**，不是可以靠重排绕开的顺序问题。可做的局部优化是：**T0-1 先落 `CompiledNode` 类型 + `TemplateRegion.node` 改型（r8 补：路径 A 消费 `props.regions.*.templateNode`，不改型则 A 落不下）+ `isCompiledNode` 判据 + `normalizeNodeInput` 扩展**（不含消费点 1/2/6/7 的 executor 迁移），即可让 T1-2 落地；其余消费点（`getSingleRootNode` 删除、`action-adapter` 改造、`afterCompile` 更新）随后补齐。这样 T0 内部切成"类型先行 / 消费点后补"两段，缩短 T1-2 的等待。

**T1-2 路径 A 的额外约束（R6-B 指出 r6 遗漏）**：

- `crud-renderer.tsx:606` 以 `carrier-${page}-${pageSize}-${rows.length}` 作 key；改为保留编译节点后须**同步重新设计 key 策略**，否则会产生比现状更多的重挂载。
- 路径 B 的 `renderSurfaceNode` 缺 `surfaceRuntime` 回退，`surface.title/actions` 会以 `basePath = ${ownerTemplatePath}.fragment` 编译；且单节点编译在 `render-nodes.tsx:239` 短路，**先于 `finishCompile`（:198）**，故不过 strict 检查。设计须显式声明该形状的 strict 对等性方案。

## 拒绝清单

1. ❌ 新造 `defineRenderer` + 自制 DSL。
2. ❌ zod 强制层。
3. ❌ schema 字面量端到端 TS 推断。
4. ❌ "可空单节点"作主表示；改 `CompiledNode` + `NodesNode` + **Array.isArray 派生 arity**；顶层空值仍 `null`。
5. ❌ `RenderOutcome` 平行类型（与 why-report.ts 重复且无生产者）。
6. ❌ 新增 raw-schema scanner（应扩既有）。
7. ❌ "禁止 `.schema` 作 render 实参"门禁（实测无法观测全部违规，假保证）。
8. ❌ 关闭 `#8/#9/#10/#11`（`#9` 是 M5 支撑；dynamic-renderer 是产品语义）。
9. ❌ 自行移除 `props.schema` 公开契约（RM-0 人类裁决项）。
10. ❌ 整段删 `readMetaRule`（只门控 + 删 `schema.name` 回退）。
11. ❌ 迁移 Solid/preact-signals。
12. ❌ 沙箱黑名单改白名单。
13. ❌ 全 scope 类型化路径。
14. ❌ 一次性清空 raw 台账；推翻 P14 移除 prod DFS 安全网。
15. ❌ T4-3 前启动信号重写；无 profile 数据前落地浅比较。
16. ❌ 把局部内容错误做成抛（掩盖局部缺陷）；把契约错误降级（掩盖系统性缺陷）。
17. ❌ 依赖"`ValueEvaluationResult` 加判别会让 kind-switch 报错"这一**不存在**的安全网（该网是幻觉，改用显式 review 清单）。
18. ❌ 移除 `shouldFailOnSchemaDiagnostics` 的 VITEST/PLAYWRIGHT 默认（会废掉严格模式）。
19. ❌ **把"T1-2 先于 T0"当作可行排序**（r6 错误，r7 撤回）：T1-2 对 `CompiledNode` 类型是真依赖。
20. ❌ **用"continueOnError 能否降级"作 I4 分类判据**（r6 错误，r7 撤回）：该条件随诊断开关变化，导致同一逻辑两处不同分类。改用"是否携带可定位 schema 路径"。
21. ❌ **假设 `isTemplateNode` 能识别 `NodesNode`**（r7 新增）：其六字段判据不接受容器节点，须独立 `isCompiledNode` 且置于 schema 判据之前。
22. ❌ 以"T0 类型迁移整体完成"为 T1-2 前置（过度串行）：T0 内部切成"类型先行 / 消费点后补"两段即可。
