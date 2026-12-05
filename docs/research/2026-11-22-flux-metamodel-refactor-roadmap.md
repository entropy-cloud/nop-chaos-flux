# Flux 元模型重构 Roadmap（React 19 架构下的目标态设计）

- 日期：2026-11-22
- 状态：**approved（META-R6 + REACT19-R2 双 PASS）**
- 前置：`docs/research/2026-11-22-flux-tiered-improvement-design.md`（r8 双评审 PASS）
- **执行终态（2026-12-02）**：M0（defd78f56）→ M1a（82e826344 + a260e64f6）→ M1b（ba916e822 + cc61abf4d）→ M2（a09815554）→ M3（eeb516908）→ M4（238f30d24 + 28752c493）→ M4b（fa3f7f970）→ M5（7da861f45 + 35b2205b5）→ M6（见 M6 plan 交付 commit）全部落地交付，各阶段落地对齐注见 §3；roadmap 使命完成。
- **前提：不考虑兼容性**，只求最合理、最自然。
- 版本沿革：
  - r1 被两名评审 FAIL（4→1 迫使 core 依赖 React；Slot 计数错；`PropsOf` 失效；`<Activity>` 破坏生命周期）
  - r2 修正方向但被元模型评审 FAIL 五项（**`satisfies` 键穷尽性不可表达**、`literal` 归属错、`unknownPropPolicy` 丢运行时覆盖、快照不足、`RendererBinding` 变异性仍存），React19 评审 PASS
  - r3 再被 FAIL 六项：`Partial<Record>` 仍漏检缺失键、`unknownPropPolicy` 公式不保真、**`ignored` 不能由 `unknownPropPolicy` 吸收**、`schema-def` 承载不了 `sourceKey`、5 处计数不可复现、漏掉第三处 component 读者
  - r4 又被 FAIL 八项：`SlotKey` 公式失效（`keyof Base & Partial<S>` 求值成字符串交集）、gate 漏两个合取项、`NodeInstance.component` 不存在（双绑定不可建）、漏第四读者 `node-renderer.tsx:89-90`、Slot 计数自相矛盾、`value-or-region` 68 处未裁定、`itemRegionKeyPrefix` 不是槽属性、shim 计数含注释行
  - **r5：全部按 `tsc6` 编译实证 + 精确 grep 修正；META-R5 与 REACT19-R2 双 PASS。**
  - r6（2026-11-22，用户显式授权的文档修订，review-only、不改代码）：基于 live 复核的定向增补，不动主干——① M0 后 `'use no memo'` 计数 **11→4** 勘误（selector fork 的 bail 已消除，剩余 4 处全部在 `react-compiler-bail-ledger.json` 登记）；② 补 `Slot.shape` 占位裁定 `{kind:'prop', shape:{kind:'unknown'}}`（`ValueShape.unknown` 已存在），消除 M1a spike「`{kind:'unknown'}`」与 7-kind 联合的类型矛盾；③ 钉定 M1 全局 WeakMap（bootstrap 缓存）↔ M2 快照 Map（权威）的归属过渡；④ M2 `error` 节点补 monitor/strict/占位三消费者验收；⑤ M5 前置基准合同（量化触发条件）；⑥ 新增 M6「架构文档机制层对齐 + 漂移门禁」工作项；⑦ 新增 §8 JSON 往返保真 Cross-Cutting。**审查记录见本文末尾「r6 共识审查」。**
- 计数口径：本节所有计数由作者本轮亲自 grep 复核，命令与结果见 §1.3。**凡不能复现的数字一律不写。**

---

## 0. 目标态

### 0.1 主干

```
JSON(schema) ──compile──► CompiledNode 树 ──render──► React 19 元素
     ▲                       ▲
   唯一编辑形态         唯一运行时真相
     │                       │
     └─ RendererDefinition ──┘   （唯一强化声明点，core 层，不含 React）
```

### 0.2 概念合并（最终只留这些）

| 概念                             | 职责                                                            | 合并掉                                                                                     |
| -------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **`RendererDefinition<S>`**      | JSON 语义声明（**无 component**），core 层                      | `RendererDefinitionShape` + `RendererDefinition` + `RegisteredRendererDefinition`（3 → 1） |
| **`RendererBinding<S>`**         | `{definition, component}`，**唯一知道 React 的一层**            | React 包同名 `RendererDefinition`                                                          |
| **`Slot`** / **`SchemaDefRule`** | 顶层槽判别联合（**7 种**）+ 嵌套子联合（含 `literal`/`action`） | `SchemaFieldRule`（12 值开放）+ 5 个 contract 类型                                         |
| **`ValueShape`**                 | 值形状语言（含 `literal`），移出 `manifest.ts`                  | `FluxValueShape` + `SchemaFieldRule.valueType`                                             |
| **`Capability`**                 | handle 型与 namespace 型统一                                    | 2 套能力系统                                                                               |
| **`CompiledNode`**               | 编译产物（含 Fragment / error / empty）                         | `TemplateNode` + `CompiledTemplate.root` 三态                                              |

**"Manifest" 一词从渲染器层移除**（现状一词两义，且 `ResolvedAuthoringContract` 把同一 manifest 输出三遍）。

### 0.3 React 19 基线（r3 计数修正）

| 项                 | 目标态                                                                       | 现状（实测）                                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| React Compiler     | 启用；`'use no memo'` **收敛为"有书面理由 + CI 判别器"的注册集合**，不追求 0 | M0 后 **4** 处生产指令（全部登记在 `scripts/baselines/react-compiler-bail-ledger.json`）；selector fork 的 bail 已由 M0 消除（详见 §1.2 S8） |
| 手写 memo          | **审计驱动收敛**，保留自定义比较器等                                         | `React.memo(` 8 + 裸 `memo(` 7 = **15**；`useMemo`/`useCallback` 以审计脚本输出为准，不在本文给出易漂移的总数                                |
| Context provider   | `<Ctx value>`；**自有文件 + shadcn 10 文件分列**                             | 见 §1.3 实测                                                                                                                                 |
| `forwardRef`       | 改 `ref` 属性                                                                | **5 处真实生产调用点**（其余为测试 mock，由 codegen 处理）                                                                                   |
| `useDeferredValue` | **用于表格过滤/搜索**                                                        | 仅 1 处（`nop-debugger/panel.tsx:162`）                                                                                                      |
| `useEffectEvent`   | 继续（唯一用好的 19 hook）                                                   | 16 处 / **5 文件**                                                                                                                           |
| 数据加载           | 保留 runtime 状态机；**不引入 Suspense / useOptimistic**                     | 手动状态机                                                                                                                                   |
| `<Activity>`       | **不使用**                                                                   | 0 处                                                                                                                                         |

---

## 1. 现状诊断

### 1.1 元模型

**S1. 4 个名字描述一个渲染器。** `RendererDefinitionShape`（renderer-definition-types.ts:114-146）→ `RendererDefinition`（renderer-core.ts:216-221）→ `RegisteredRendererDefinition`（:228-233）是纯 Optional→Required 精化，不加信息；`flux-react/src/react-contracts.ts:16-21` 是第四处同名（差异仅 `reactComponent`）。`ensureRendererComponent` 用 `as` 断言（auto-renderer.tsx:134）。

**S2. 字段槽 12 值开放字符串，18 个可选字段全 kind 共用**（`SchemaFieldKind` schema.ts:62-74；`SchemaFieldRule` :165-247）。`{kind:'region', required:true, compile:fn}` 可通过类型检查。

**S3. 六个 contract 类型描述同一件事**：`RendererPropContract`(:30) / `RendererFieldContract`(:52) / `RendererEventFieldContract`(:71) / `RendererEventContract`(:77) / `RendererCapabilityContract`(:83) / `HostCapabilityMethod`(manifest.ts:139)。

**S4. `.contract` 一身五职，且一项静默改校验模式。**

- `shape`/`required` → 编译期校验（shape-validation-node-fields.ts:43-96）✅
- `shape` → 嵌套 schema 提取（node-compiler-helpers.ts:437）✅
- `displayName`/`editorType`/`defaultValue` → inspector（inspector-schema.ts:196-216）
- 事件 `payload` → **从未被读取** ❌
- **`hasClosedPropModel`**（shape-validation-utils.ts:27-29）= `resolveRendererPropContracts` 非空。**注意精确语义**：只有 `kind:'prop'` 且 contract 带 `shape` 才计入（renderer-prop-contracts.ts:24-27），因此 `kind:'event'` 的 `{payload}` 不会触发闭集。

**S5. 两套能力系统 + 源码正则验证诚实性**（action-adapter.ts:610-646 vs host-action-provider.ts:79-118；contract-honesty.ts:90-128 用正则查"是否撒谎"）。

**S6. `CompiledRendererContract` 每节点复制 `fields`，而 `fields` 零运行时读者。** 实测 `component.fields` / `component.compilation` / `component.validationDefaults` 全仓零读取——纯浪费。

**S7. 死字段**：`TemplateNode.registryPlan`（node-identity.ts:170）零写入零读。`staticCapable` **不可删字段**——`static-analysis.ts:57` 有编译期读者；死的是它算出的 `isStaticContent` 输出链（零运行时消费者）。

### 1.2 React 19

**S8. 编译器在最热路径被 bail（M0 后已收敛）。** M0 前 11 处指令；`use-sync-external-store-with-selector.ts:57` 的 bail 已由 M0 消除（fork 现为 inst-pattern keyed invalidation，无该指令）。**当前 4 处生产指令全部在 `scripts/baselines/react-compiler-bail-ledger.json` 登记**：`node-renderer-resolved.tsx:66`、`render-nodes.tsx:314`、`dynamic-renderer.tsx:69`、`use-table-row-scope-cache.ts:7`。`markdown.tsx` 与 `vitest.config.ts` 的裸 grep 命中是注释文字（"no 'use no memo'"），非指令——计数不算它们。

**S9. `NodeRendererResolved` 订阅 8 个 context**（node-renderer-resolved.tsx:67-74）且被 bail（:66）。

**S10. selector 的真实分布（r3 修正）**：**1 个本地 fork**（`flux-react/src/use-sync-external-store-with-selector.ts`）+ 另有 5 个包 **直接 import npm shim**（**10 个文件**，非 11——裸 grep 会把本地 fork 的注释行计入）。**不是"13 份手抄副本"**——那 11 处是 npm 消费者，不是重复实现。M0 的整合目标是把这 5 个包迁到修好的本地实现。

### 1.3 计数实测记录（可复现）

```bash
# slot kind 分布（packages/*/src，排除 *.test.* / test-support / __tests__）
prop=1310 region=152 event=232 reaction=23 meta=10 ignored=10
value=16 action=3 literal=389 schema-array=1 schema=0
# 【勘误 2026-11-22，M1a plan draft review (agent_ad8ebd19) 实测复核】
# - ignored=10 中 2 处为注释行；真实声明 8 处（echarts:144、industrial:193/196/197、
#   variant-field ×3、fields.ts:41）。
# - action=3 为 grep 污染：3 处命中是 CompiledDataSource.kind（compilation.ts:265）、
#   SwipeReleaseDecision（swipe-cell-release.ts:23,71）、action-dispatcher 词汇
#   （built-in-actions.ts:30 / action-compiler.ts:38）的无关联合。顶层 kind:'action'
#   SchemaFieldRule 声明实测 0 处——"删除顶层 action kind" 是纯类型词汇收窄，
#   无声明迁移量。§2.2/§3 M1 的设计裁定不变。

# literal 真实归属（决定性）
grep -rE "kind: *'literal'" packages/*/src | grep -v test | grep -c "key:"   → 0
grep -rE "kind: *'literal'" packages/*/src | grep -v test | grep -c "value:" → 380

# selector 分布
grep -rl "from 'use-sync-external-store/shim/with-selector'" packages/*/src \
  --include='*.ts' --include='*.tsx' | grep -v '\.test\.' | wc -l   → 10 文件 / 5 包
  （注意：裸 grep 得 11 会把本地 fork 里的注释行算进去）
# useEffectEvent
grep -rln "useEffectEvent" packages/*/src --include='*.ts*' | grep -v test | wc -l  → 5 文件

# 'use no memo' 生产指令（r6 勘误 11→4 的复现）
grep -rn "'use no memo'" packages/*/src --include='*.ts' --include='*.tsx'
# → 6 命中；其中 markdown.tsx:48 与 dynamic-renderer.tsx:93 为注释（含 "use no memo" 字样），
#   真实指令 4 处：node-renderer-resolved.tsx:66 / render-nodes.tsx:314 /
#   dynamic-renderer.tsx:69 / use-table-row-scope-cache.ts:7
# 注：作用域放宽到整个 packages 得 7 命中——多的 1 处是 flux-react/vitest.config.ts:6
#     （配置注释，不在 packages/*/src 范围内），故本命令作用域内不计入。
node -e "const d=require('./scripts/baselines/react-compiler-bail-ledger.json'); console.log(d._header.count, d.entries.map(e=>e.file+':'+e.line))"
# → 4 且 file:line 与上面四处逐字吻合；selector fork 零命中（M0 已消除）
```

**结论一（r6 修正）：`literal` 有两种完全不同的语义，必须分开处理。**

| 语义                 | 定义                                                                          | 用途                                                                                                                                               | 处置                                                       |
| -------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `ValueShape.literal` | `{kind:'literal', value: string\|number\|boolean\|null}`（manifest.ts:72-75） | 形状语言里的**常量类型**，用于 `union.anyOf` 枚举校验（如 `anyOf:[{literal:'horizontal'},{literal:'vertical'}]`）                                  | **保留在 `ValueShape`**，与槽无关                          |
| `FieldRule.literal`  | nested `fieldRules` 条目（node-compiler-helpers.ts:351-370）                  | **值原样保留、不做表达式求值**（`__nopPreserveLiteral`）；真实用例 `flux-renderers-3d/src/renderer-definitions.ts:38-40` 的 `expression`/`convert` | **Slot 需保留 `literal` 成员，但仅限嵌套 `fieldRules` 层** |

上述 grep 统计（389 处）**只覆盖顶层声明**，带 `key:` 为 0 只说明顶层没有 `literal` 槽——**不能推出 `literal` 应被删除**。此前 r2–r5 的"`literal` 不属于 Slot"结论在此更正。

---

## 2. 目标态设计

### 2.1 `RendererDefinition`（core）+ `RendererBinding`（React）

```ts
// flux-core —— 不含 React
export interface RendererDefinition<S extends SchemaObject = SchemaObject> {
  readonly type: S['type'];
  readonly slots: Readonly<Record<SlotKey<S>, Slot>>; // Record 全必填，见 §2.5 双实验
  readonly compilesTo?: CompileArtifactDecl;
  readonly unknownPropPolicy?: 'open' | 'closed'; // 是否闭集；严重级见 §M1
  readonly capabilities?: readonly Capability[];
  readonly authoring: AuthoringMeta;
  readonly wrapping?: WrapDecl;
}

// flux-react —— 唯一知道 React 的一层
export interface RendererBinding<S extends SchemaObject = SchemaObject> {
  readonly definition: RendererDefinition<S>;
  readonly component: RendererComponent<S>;
}
export function install(runtime: RendererRuntime, bindings: readonly RendererBinding[]): void;
```

**4 → 2 的理由（评审已确认）**：`registry.ts:9` 在 core 层，让 `component` 必填会把 React 可调用体塞进 core；且 `as` 断言**因拆分而不可表达**（没有单一类型可 cast）。

**`install` 的语义（r4 补全）**：

- runtime 内部存 `Map<type, RendererBinding>`；`RendererRegistry.get()` 只返回 `definition`；
- `WeakMap<RendererDefinition, Component>` 归 `install` 持有，取代 `auto-renderer.tsx:47-49`；
- `createDefaultRegistry`（flux-react/src/defaults.ts:6-12）首要改造点；
- **擦除点**：`install` 的数组参数是唯一的 `S` 擦除位置（`RendererBinding<unknown>[]`）。

**变异性（r4 实证修正）**：r2 曾称"可直接赋给 `RendererDefinition<Base>`"——**不能**（`authoring.defaultSchema?: Partial<S>` 让 `S` 处于逆变位）。但本轮用仓库 `tsc6` 实测发现：**该赋值在 TS 6 下实际通过**（可选属性上的 `Partial<S>` 未阻塞赋值）。故正确表述是：**变异性是真实存在的风险点，但在当前 TS 6 下不阻塞；拆分的价值在于把 `S` 的擦除收敛到 `install` 一处，而非"修掉"变异。**

**`reactComponent` 字段删除，`createAutoRendererComponent` 保留为独立工厂**（auto-renderer.tsx:130 唯一消费者）。

### 2.2 `Slot`（顶层 **7 种**）+ nested `SchemaDefRule`（含 `literal`/`action`）

```ts
type Slot =
  | {
      key: string;
      kind: 'prop';
      shape: ValueShape;
      lazyEval?: boolean;
      compile?: CompileFn;
      authoring?: SlotAuthoring;
    }
  | { key: string; kind: 'meta' }
  | {
      key: string;
      kind: 'region';
      regionKey?: string;
      params?: readonly string[];
      isolate?: boolean;
      allowSource?: boolean;
    } // 吸收 value-or-region
  | { key: string; kind: 'event'; payload?: ValueShape; authoring?: SlotAuthoring }
  | { key: string; kind: 'reaction' }
  | {
      key: string;
      kind: 'schema-def';
      shape: ValueShape;
      sourceKey?: string;
      regionKey?: string;
      regionKeySuffix?: string;
    }
  | { key: string; kind: 'raw' }; // ★ 取代 ignored，语义：已知键 + 保留 raw 不深编译

// 仅用于嵌套 fieldRules 的子联合（顶层不存在）
type SchemaDefRule =
  | Exclude<Slot, { kind: 'meta' }>
  | { key: string; kind: 'literal'; sourceKey?: string } // 值原样保留、不求值（3D expression/convert）
  | { key: string; kind: 'action' }; // nested 层 = event 同义
```

**`ignored` → `raw`（r4 关键修正）**：r3 声称"`ignored` 由 `unknownPropPolicy:'ignore'` 吸收"是**错的**，两者是**相反的轴**：

|                    | `ignored`（现）                                                                                                                                                       | `unknownPropPolicy:'ignore'`                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 键是否已知         | **已知**（在 `fields` 里声明）                                                                                                                                        | **未知**                                       |
| 行为               | 接受但**不深编译**，raw 原样留给渲染器                                                                                                                                | 抑制 `unknown-property` **诊断**，仍走正常编译 |
| 真实用例（已核实） | `echarts.events`（echarts-renderer-definition.ts:144）、SCADA `events`/`templateStorage`/`stationStorage`（renderer-definitions.ts:193-197）——**都是承重的 raw 通道** | 无                                             |

且 `onMount`/`onUnmount` 走 `LIFECYCLE_KEYS`（fields.ts:27）单独处理，与 `unknownPropPolicy` 无关。

因此：**保留该 kind 但改名为 `raw`**，语义显式化为"声明式 raw 穿透"。唯 3 处非承重（`variant-field.tsx:135-137`）可删。

**`schema-def` 的轴（r5 修正 r4）**：`sourceKey`/`regionKey`/`regionKeySuffix` 是**槽声明**（`resolveRegionSpec` node-compiler-helpers.ts:176-191 同时读 `regionKey` 与 `regionKeySuffix`）；而 **`itemRegionKeyPrefix` 不是槽属性**——它是 `classifySchemaDefinitionContainer` 的**遍历上下文参数**（:524 对数组传 `${input.key}.${index}`、:538 对对象传 `input.key`），不属于声明。r4 把它列为槽成员是错的。
另注：`sourceKey` **非 `schema-def` 独占**——真正读取它的是 `extractSchemaDefinitionRegion`（node-compiler-helpers.ts:224-231），被 `region`/`schema`/`schema-array`/`value-or-region`/`literal` 共用；`:355-357`/`:377` 是 `classifyTypedSchemaDefinitionItem` 的 switch 分支（父级分发点），不是消费点。
**额外迁移点（R5 评审指出）**：`classifyTypedSchemaDefinitionItem`（:470-482）为 nested region 抽取合成 `SchemaFieldRule` 时**丢弃 `sourceKey`**——合并后的 `region` slot 携带 `sourceKey`，该合成器因此成为迁移点，否则 `sourceKey` 会静默消失。

**`value-or-region` 的归属裁定（r5 新增，r3/r4 一直回避）**：实测 **68 处**声明，且有真实顶层分支（node-compiler.ts:215-217 `treatValueOrRegionAsRegion = kind==='value-or-region' && isSchemaInput(value) && !(allowSource && isSourceCarrier(value))`）。

裁定：**并入 `region`，用 `allowSource?: boolean` 区分**。理由：其唯一行为差异就是"值是 schema 时当 region，否则当普通值"，而这个判定已在运行时完成；把 `region` 扩展为 `{kind:'region'; regionKey?; allowSource?: boolean; ...}` 即可表达，无需第 8 种 kind。`allowSource` 与 `isSourceCarrier` 的交互（`allowSource` 为真时 source 载体不视为区域）仍留在编译期判定里。

**其余合并依据**：

- `value`(16) → `prop`：node-compiler.ts:189-260 无 `value` 分支。
- **`literal` 仅存在于 nested 子联合**（见 §1.3 修正：顶层 0 处、nested ≥3 处，语义为「原样保留不求值」）；`ValueShape.literal` 是另一回事，保留在形状语言里。
- `action`(3) 删除：顶层无分支；nested 层是 `event` 同义（node-compiler-helpers.ts:340-344 共享信封）。
- `reaction` **保留**：`node-compiler.ts:206` 写 `rawReactionPlans`（→`CompiledReactionPlan`），与 `event` 的 `CompiledActionProgram` 是不同产物与通道。

**`lazyEval` 保留原名。**

**形状占位裁定（r6 新增，消除 M1a spike 的类型矛盾）**：M1a Phase 5 原写"无 shape 的 prop 用 `{kind:'unknown'}` 形状占位"——`unknown` 不是 7 种顶层 Slot kind 之一，该对象类型非法。裁定为 **`{ kind: 'prop', shape: { kind: 'unknown' } }`**：`ValueShape` 已有 `unknown` 成员（`manifest.ts` 的 `FluxUnknownShape`，M1 改名后为 `UnknownShape`，kind 字面量不变），语义正是"形状未知、不做形状校验"。这样既保持顶层 7-kind 联合闭合，又保留"有 shape 契约才计入 `unknownPropPolicy:'closed'`"的现有语义——M1b 的穷尽 `Record` 不会把无形状 prop 悄悄翻转成 closed。**禁止**为此新增第 8 种 Slot kind，也**禁止**把 `prop.shape` 改为可选（会让 closed-model 语义漂移）。

### 2.3 `ValueShape`

移出 `manifest.ts` 到 `value-shape.ts`。**`literal` 在这里**（`{kind:'literal', value}`，380 处真实用法）。删除 `SchemaFieldRule.valueType`（5 成员影子）。

### 2.4 `Capability`

```ts
interface Capability {
  readonly id: string; // handle 名，或 namespace
  readonly method?: string; // 有值 = namespace 型；无值 = handle 型
  readonly args: ValueShape;
  readonly result: ValueShape;
  readonly deprecated?: boolean;
}
```

两条分发路径本就互斥（action-adapter 纯 handle / host-action-provider 纯 namespace）。**附带收益**：`Capability.id` 可受 handle `listMethods()` 返回类型约束，于是 `contract-honesty.ts` 的源码正则可以退役。

### 2.5 键覆盖检查：`Record` 可行，但**不能加 `Partial`**（TypeScript 双实验实证）

**这是 r4 的核心修正。r2 的 `satisfies`+数组 与 r3 的 `Partial<Record>` 都无效。**

本轮用仓库编译器 `node_modules/.bin/tsc6`（6.0.3）+ `--noEmit --strict --ignoreConfig` 做了对照实验：

```ts
type Page = { type: 'page'; body: unknown; footer: unknown };
type Slot = { key: string; kind: 'prop' } | { key: string; kind: 'region' };
type SlotKey = Exclude<keyof Page, 'type'>;

// 形式 A（r2 方案）：satisfies + 数组，故意缺 footer
const a = { type: 'page', slots: [{ key: 'body', kind: 'region' }] } satisfies Def<Page>;
// → EXIT 0，无报错          ← satisfies 查不了"缺元素"

// 形式 B（r3 方案）：Partial<Record<...>>
type D1 = { slots: Readonly<Partial<Record<SlotKey, Slot>>> };
const d1a: D1 = { slots: {} }; // → EXIT 0，无报错 ← 仍漏检缺失键
const d1b: D1 = { slots: { nope: { key: 'x', kind: 'prop' } } }; // → TS2353 ← 但能抓 typo

// 形式 C（r4 方案）：Record 不加 Partial
type D2 = { slots: Readonly<Record<SlotKey, Slot>> };
const d2a: D2 = { slots: {} };
// → TS2739: missing properties: 'body', 'footer' ← 正确报缺
```

**结论**：

- `satisfies`+数组：**完全无效**（缺元素不报）。
- `Partial<Record>`：**抓 typo，却漏缺失**——r3 的方案不够。
- **`Record<SlotKey, Slot>`（无 Partial）：两者都抓**。

因此 §2.1 的 `slots` 定为 `Readonly<Record<SlotKey, Slot>>`，且：

```ts
type SlotKey<S> = Exclude<keyof (BaseSchema & S), keyof BaseSchema | MetaKey | 'type'>;
```

**代价与取舍（如实标注）**：`Record` 全必填意味着**每个 schema 键都要显式声明 slot**，对 1310 处 prop 是一次性大迁移。若某些渲染器的 schema 有大量纯透传键，可用**局部 `Partial` + 显式白名单**换取灵活性，但**必须逐个说明**，不得默认 `Partial`。**这一点需在 M1 首个渲染器上做 spike 量化。**

**撤回**：r2 曾承诺"typecheck 自动兜住全部覆盖缺口"——只有在全部渲染器都改成 `Record` 全必填时才成立。

### 2.6 `CompiledNode`

```ts
type CompiledNode =
  | {
      kind: 'render';
      id: NodeId;
      type: string;
      props: CompiledValue<Record<string, unknown>>;
      meta: CompiledMeta;
      slots: CompiledSlots;
    }
  | { kind: 'nodes'; children: readonly CompiledNode[] } // Fragment 容器，无自身 id
  | { kind: 'error'; path: SchemaPath; diagnostics: readonly Diagnostic[]; fallback?: CompiledNode }
  | { kind: 'empty'; reason: 'no-input' | 'authored' | 'pruned' };

interface CompiledSchema {
  readonly node: CompiledNode | null;
  readonly arity: 'single' | 'many';
}
```

**快照不变量：四处读者，全部读 `TemplateNode.component`（r5 修正）**

| #   | 位置                                     | 读什么                                                               |
| --- | ---------------------------------------- | -------------------------------------------------------------------- |
| 1   | `node-renderer-resolved.tsx:401`         | `templateNode.component.component`（可调用体）                       |
| 2   | `node-renderer-resolved.tsx:445-446,464` | `.wrap` / `.frameWrap` / `.actionScopePolicy`                        |
| 3   | `node-frame-wrapper.tsx:88`              | `.frameRootTag`                                                      |
| 4   | **`node-renderer.tsx:89-90`**            | `.actionScopePolicy` / `.componentRegistryPolicy`（r4 漏，生产路径） |

**r5 重要更正**：r3/r4 称第 2 处"来自 `NodeInstance.component`"——**`NodeInstance` 没有 `component` 字段**（node-identity.ts:216-222 只有 `cid/instancePath/templateNode/scope/state`）。**四处全部读 `TemplateNode.component`**。因此 r4 的"`templateNode` 与 `NodeInstance.component` 双绑定"**不可建**，现更正为：

- 快照 id 挂在 `TemplateNode` 上（`NodeInstance.templateNode` 指向同一对象，天然一致）；
- runtime 持 `Map<SnapshotId, Map<type, RendererBinding>>`，四处读取统一走 `snapshot.get(templateNode.snapshotId, type)`；
- **`SnapshotId` 必须随编译产物一起进入 `TemplateNode` 字面量**（node-compiler 构造点），否则运行时无从查。

**诚实标注**：`register({override:true})` 无生产调用点（仅测试，如 registry.test.ts:83），该回归是**潜在的**非活跃的；修它成本低故保留。

**component 解析归属：M1 WeakMap ↔ M2 快照 Map（r6 新增）**。M1 的模块级 `WeakMap<RendererDefinition, Component>`（§2.1）是 **bootstrap 缓存**——用于无 `snapshotId` 的回退路径（注册装配期、测试、未挂快照的手工树）；M2 的 `Map<SnapshotId, Map<type, RendererBinding>>` 是**权威**。两阶段并存时四处读者必须统一经**单一 accessor** `resolveRendererComponent(definition, snapshotId?)`：有 `snapshotId` 时**只查快照 map，未命中即 fail-fast**——不回退 WeakMap（回退会跨快照解析、掩盖快照不一致）；仅在**无 `snapshotId`** 的 bootstrap 路径才走全局 WeakMap。M1a 的全局 `resolveRendererComponent(definition)` 是这个 accessor 的单参数形态，M2 计划必须写明 WeakMap 的**退役或降级条件**（建议：所有生产节点都带 `snapshotId` 后，WeakMap 降级为仅装配期可用，读路径不再回退）。禁止两套解析各自被读者直接调用——那会产生两个真相源。
**M2 落地对齐注（2026-11-27 执行轮）**：快照 map 落地为 flux-core `snapshot-index.ts` 的 `Map<SnapshotId, RendererRegistry>`（编译器 `compile()` 单点生成 id 并记录产物 registry，react 侧 accessor 经 registry→definition 恒等校验→install WeakMap 取 component——绑定值不按快照复制，registry 恒等校验承担防串语义）；fail-fast 两分支（未知快照 / registry 漂移）见 `resolveRendererComponent`，WeakMap 降级条件已落 renderer-binding.ts 注释与 renderer-runtime.md。

---

## 3. 阶段路线

### **M0 — 预重构热修（先于一切）**

- **selector bug 形态修复**：不换 npm（npm 1.6.0 是同一 bug 形态），改为 `useRef` + 在既有 effect 中随 `selector`/`isEqual` 身份变化显式重置。目标：消除 `use-sync-external-store-with-selector.ts:57` 的 bail。
- **5 个包从 npm shim 迁到修好的本地实现**（10 个文件；**不是"去重 13 份副本"**）。
- **其余 10 处 bail 审计**：可证可删的删；不可删的**登记入册**。已知难点 `use-table-row-scope-cache.ts:7`（模块级可变 + version 计数，bisect 证明）。
- **bail 台账必须有强制机制**：现有 `check:audit-react19-optimization-candidates` 是 `[info]` 级、结构性无法充当台账；需**独立 registry（按 file:line 键）+ CI 门禁**。
- **`useDeferredValue` 用于 CRUD 查询表单 / 表格过滤**。

**退出判据**：selector bail 消除且原 CI 判别器仍绿；bail 台账 + 门禁就位；`useDeferredValue` 接入且有测试。

### **M1 — 元模型收口**

- 引入 `RendererDefinition`（core）+ `RendererBinding`（react）+ `Slot`（7）+ `ValueShape` 独立 + `Capability` 统一。
- 删除：`RendererDefinitionShape`/`RegisteredRendererDefinition`/React 同名 `RendererDefinition`/`RendererRendererClass`/5 个 contract 类型/`registryPlan`/`valueType`/顶层 `action` kind。**`ignored` 改名为 `raw` 保留**；**`literal` 保留于嵌套 `SchemaDefRule`**（§1.3、§2.2）。
- `unknownPropPolicy` 取代 `hasClosedPropModel`，**必须精确复刻现存行为**：

**现存行为（shape-validation-node-fields.ts:240-252，本轮逐字核对）**——gate 是**四重合取**，不是二选一：

```ts
if ((closedModel || strictMode)
    && !acceptedKeys.has(key)
    && !key.startsWith('data-')                                  // ← r4 漏
    && diagnostics.validation.unknownBarePropertyPolicy !== 'ignore')  // ← r4 漏
```

严重级仅在前两支被使用：`closedModel ? (strictMode ? 'error' : policy==='warn' ? 'warning' : 'error') : 'warning'`。
**关键推论**：`unknownBarePropertyPolicy === 'ignore'` 是 **gate 的合取项**（policy=ignore 时任何组合都不发诊断），不是 gate 内的分支。r4 写的"`closedModel && strictMode → 'error'`"在 policy=ignore 时**为假**。

**显式化后的设计**：`unknownPropPolicy` 只替代 `closedModel` 这一项，其余三项原样保留：

```ts
// 'open' | 'closed' —— 只表达"是否闭集"，即 hasClosedPropModel 的显式版
const closedModel = definition.unknownPropPolicy === 'closed';
// 其余 gate 合取项与严重级完全沿用现有代码，不改
```

**r5 最终裁定**：r3 的 `'ignore'|'warn'|'error'` 与 r4 的 `gate = closed || strictMode` 都错——前者混淆"结构事实"与"诊断策略"，后者漏掉两个合取项。`unknownPropPolicy` 必须是二元 `'open' | 'closed'`，**且只能替换 gate 的第一项**。

**关键**：`diagnostics.validation.unknownBarePropertyPolicy`（schema-validation-types.ts:23）与 `diagnostics.validation.strictMode`（:28，**非 :24**）**不动**。`ignored` kind 与本案**无关**（见 §2.2）。

**⚠ `fields.ts:41` 必须同步**：`LIFECYCLE_KEYS`（:27 的 `onMount`/`onUnmount`）分支当前 `return { key, kind: 'ignored' }`——`ignored` 改名 `raw` 时**这一行也是迁移点**（r4 漏列）。

- **键覆盖检查做 spike**（§2.5），不预先承诺效果。
- **nested region 合成器同步**：`classifyTypedSchemaDefinitionItem`（node-compiler-helpers.ts:470-482）当前丢弃 `sourceKey`，合并后须补。
- 全部渲染器包迁移；`fields` → `slots`、`lazyEval` 保留、`kind` 判别联合驱动编译报错。

### **M2 — 编译产物归一**

- `CompiledNode` 替换 `CompiledTemplate.root`；`isCompiledNode` 唯一判据。
- **快照绑定：`SnapshotId` 进 `TemplateNode` 字面量；四处读取统一走快照**（§2.6，r5 更正了 r4 的 `NodeInstance.component` 误述）。
- 错误分域：**带可定位路径 → `error` 节点；不带 → 契约错误保留抛**；纳入 compiler throw + render-nodes + `skippedPropKeys` 静默通道（shape-validation-node-fields.ts → node-compiler 跳过编译）。（M2 执行勘误 2026-11-27：拟制计数 "12 处 compiler throw + 2 处 nested-regions" 以 live 为准勘误——compiler throw 实测 9 处、nested-regions 位点零 throw[诊断通道]，详见 M2 plan Phase 3 裁定）
- 严格/降级：`runtime.strictMode && shouldFailOnSchemaDiagnostics()`；prod 渲染 `data-flux-compile-error` 占位。
- **`error` 节点消费者契约（r6 新增）**：`kind:'error'` 不得成为无消费者的死产物（先例：`registryPlan` 零读、`staticCapable.isStaticContent` 零运行时消费者）。验收需同时满足三条——① 每个 error 节点经 `RendererMonitor` 现有 `error` 变体 emit，且携带可定位 `path` + diagnostics；② dev/strict 路径按 `shouldFailOnSchemaDiagnostics()` fail-fast；③ prod 渲染 `data-flux-compile-error` 占位并保留诊断附属数据。缺任一条不收口。

### **M3 — 运行时去 JSON 化**

- 修两处"拆回 JSON 再编译"：CRUD carrier（crud-renderer-schema-builders.ts:142）、dialog body（surface-runtime.ts:156-157）。
- `#7`（4 行/3 文件）+ 未标记 3 处迁移；`#6` 门控（保留 `metaRules`，只删 `schema.name` 回退）。
- 扩展 `check:audit-runtime-raw-schema-reads` 覆盖三形态（可选链 / 断言包裹 / 多级链）。
- `props.schema` 公开契约直接删除。
- **CRUD carrier key 策略重设**（crud-renderer.tsx:606）。
- **M3 落地对齐注（2026-11-27 执行轮）**：① `#7` live 裁定 = 三文件（echarts-renderer.tsx `events`、scada-editor-canvas.tsx `events`/`templateStorage`/`stationStorage`/`previewMock`、node-renderer-resolved.tsx 装配行）——本节「4 行/3 文件」为拟制口径；② `:142`（`extractRegionSchema` 的 `(n as TemplateNode).schema`）为 scanner 窄豁免、RM-8 register 缺席的未标记位点——M3 收敛为模板构建期单次调用并升格 register 正式行；`flux-bundle/src/index.tsx:82` 为显式排除项（bundle 自身 React props 透传，非 RendererComponentProps 通道）；③ raw 通道显式化工艺 = definition 级 `slot.compile` + `captureVerbatimValue`（verbatim 静态求值、authored JSON 形态零变化）；④ scanner 扩形落为别名传播规则 `runtime-raw-schema-alias-read`（绑定/解构/templateNode 中段别名三形态，绑定级豁免制，`schema.name` 回退已删、`metaRules` 保留）；⑤ `RendererComponentProps.schema` 公开契约成员已删，`TemplateNode.schema` 编译产物字段保留（canonical copy 合法读取面不变）。

### **M4 — React 19 机械收敛**

**仅限机械改动**：

- `.Provider` → `<Ctx value>`：**自有文件一批，shadcn 10 文件单列**（一次性 pass + guard 脚本防上游 drift）。
- `forwardRef` → `ref` 属性（**5 处真实生产点**）。
- memo 审计驱动收敛，**保留**：① 自定义比较器 `memo(fn, areEqual)`（5 处已验证）② 作为 hook 依赖的稳定引用 ③ `render-nodes.tsx:518` 的 fragment 身份保证。

**移出 M4（r3 修正）**：`NodeRendererResolved` 的 8 context 收敛**不是机械改动**——合并成一个聚合 provider 会改变所有子树的订阅粒度。移至 **M4b**，退出判据为 profiler 曲线（非 bail 台账）。

**M4b 落地对齐注（2026-11-28 执行轮）**：① 聚合成员准入判据由"页面生命周期稳定"细化为 **provider 边界形状**——live 拓扑复核证明六候选中 form（form.tsx:617 per-form）/ pickerRuntime（picker-renderer.tsx:518 per-picker content）/ validationScope（form-advanced 六处复合域）的 provider 坐在 renderer-node 边界，页面级摊平会静默错配最近边界语义（B-1 同类风险，Phase 1 拓扑证据 + 判别网⑤守护）；终集 = runtime/page/surfaceRuntime 三成员 layered merge（`PageAmbientProvider`，页面 + dialog surface 边界），消费侧每节点 context 注册 10 → 6。② instancePath/classAliases 深度通道排除维持（判别网④逐层等价守护）。③ 退出判据以 profiler 曲线兑现：同页 before/after 三连跑（performance-table `?diagnostics=1` 档、固定交互脚本 filter×20/scope×10/pagination×5、`<Profiler>` commit-duration 口径 P8）——duration 无回归（scope-write 49.0→43.9ms min，filter -2.5%/pagination +1.2% 同噪声带内），六通道交互期 identity 零变化在案。④ per-node providerPlan 三通道裁定**不合并**（fiber 静态计数 1978 大但交互期零热点证据 + Non-Goals 已裁尾栈出界）。⑤ bail 台账 node-renderer-resolved 位点 `'use no memo'` **已消除**（判别网先绿 + eslint react-compiler 判别绿 + 编译面 dev-server e2e 轮绿——台账 4 → 3，只减语义兑现）；详见 plan Phase 3。

**明确不在 M4**：`<Activity>`、`useOptimistic`、`useActionState`（理由见 §7）。

**M4 落地对齐注（2026-11-28 执行轮）**：① forwardRef 5 处生产点清零（两 dingflow overlay 改直函数、list-item-view 内层 ref 入 props、gantt 经 `ref?: Ref<GanttHandle>` 保持 useImperativeHandle 通路、shadcn dialog.tsx vendored 迁移并带本地迁移注）——调用面 JSX `ref={...}` 零改动；② `.Provider` 生产面清零：自有 24 文件 171 occurrence（"168 sites" 起草数为 grep 行数口径）+ shadcn 10 文件 26 occurrence（tooltip.tsx 的 `TooltipPrimitive.Provider` 为 base-ui provider part 组件而非 context，以解构别名保持组件身份）；③ guard = `check:react19` 双判别（forwardRef 调用 + JSX `X.Provider` 三形态，字面 `*.test.*`/`__tests__` 豁免集、不含 test-support）+ 判别自证 10/10；④ memo 审计裁定表 17/17 keep（比较器 7 处全留，remove 集空——per-site 理由与 render-parity 判别缺口如实落 plan；M4b/性能面不受影响）；⑤ bail 台账 4 锚零漂移（tag 改写不改行数）；⑥ 本节比较器计数"5 处已验证"与 `render-nodes.tsx:518` 锚已由执行轮 live 勘误为 7 处/`'use no memo'` 台账行（roadmap 侧计数以 plan Phase 4 裁定表为准）；⑦ 8 context 收敛归 M4b（profiler 判据）不变。

### **M5 — 静态分析 + 性能（条件触发）**

`collectDependencies` 填实 → 表达式缓存键修复 → 求值闭包复用 → 信号投影（仅前两项 + memo 后仍不达标才启动）。

**M5-prereq 基准合同（r6 新增）**：拒绝清单 #19 正确地推迟信号重写，但"仍不达标"必须有可测量触发条件，否则 M5 启动退化为直觉判断。M5 执行前先落基准合同（依据 `docs/architecture/performance-design-requirements.md`）：① p95 每节点刷新延迟；② 大表格滚动帧率；③ 单次 scope 变更唤醒的订阅者数量（对应 P7 的 O(1) 唤醒契约）。三项的 before 数据由同一基准页采集、记入 `docs/logs/`；信号投影仅在越线时启动，未越线则 M5 以"前三项静态优化 + 基准复测达标"收口。**在基准合同落字前不得启动信号投影。**

**M5 落地对齐注（2026-11-29 执行轮）**：① 基准合同落 owner doc `performance-design-requirements.md`（三指标 + 采集口径 + 越线判据 ×1.10 噪声带 / fps ≥40 / p95Δ ≤40ms / wake 观测），先于一切优化代码落字（红线兑现）；before/after 各三连跑于 sub-40 合同带采集（before load 23.8/21.8/17.6 = HEAD `fa3f7f970` worktree bitwise 同 harness，after load 12.2/13.5/16.1），min 口径三 bracket 全负向改善 0.3%–3.7%、fps 58.57 ≥ 40、wake 恒等 65、commits 逐 bracket 全同（81/26/20 渲染 parity）——**未越线，信号投影不启动**，T4-4 保持 Deferred（reopening event = 越线判据命中 + T4-4 gate 四条件）。② T4-1 `collectDependencies` 填实：flux-core `CompiledExpression`/`CompiledStringTemplate` 增只读 `projectDependencies?()` 投影句柄（flux-formula `dependency-projection.ts` 逐规则镜像运行时 recordPath 发射语义、root-normalized 排序闭包缓存），`collectDependencies` 遍历 props/meta 动态值树逐叶并集（surface 裁定 = props/meta——生产 `LeafValueState.dependencies` 唯一写入面），超集判别 64 语料全量 65/65 先红（56F/737 violation）后绿；消费者接线 §8.4 兑现 = nop-debugger `static-seeding.ts` 首查期播种（idempotent、EDGE_LIMIT/degraded 语义不变、queryImpact 匹配语义零变化）。③ T4-2 缓存键语义化 `kind\0source\0epoch\0L:<libraryNames 序列>\0S:<symbolTable 身份>\0R:<reportDiagnostic 身份>`（sourcePath 不入键〔仅诊断面，withSourcePath 克隆 miss 消除〕、transform 不入键〔编译期无关〕、reportDiagnostic 按身份入键〔re-emit-on-miss 保持〕；先红 3F→后绿 10/10）。④ T4-3 `evaluateAst` per-AST 闭包复用（`buildAstEvaluator` + WeakMap；per-call 量 context/registry/reportError/onUndefinedVariable/depth 经 EvalCallState 逐调用传入，registry 零闭包捕获——突变-under-复用判别在案；MAX_EVAL_DEPTH 语义不变；先红 2F→后绿 4/4，全包 275/275）。

### **M6 — 架构文档机制层对齐 + 漂移门禁（r6 新增）**

> 依据：原则 7「声明单源与零漂移」（`flux-design-principles.md:343-356`）的管辖范围包含声明面元数据；在 JSON-as-DSL 体系中架构文档属于声明面的一部分，机制层漂移会削弱差量可组合性。本项不是文档美化。

**工作项**：修复下列已 live 核实的机制层漂移，并沉淀可执行门禁：

| #   | 漂移位点                                                        | live 事实                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `dependency-tracking.md:31-34,100-113`                          | Proxy scope 追踪已删除（`flux-formula/src/scope.ts:131-134` 明确记录零生产调用点，改由编译产物求值管线在运行时发射 `collector.recordPath()`——`evaluator.ts:350,392`），文档仍以 trap 表描述                                                                                                                                            |
| 2   | `dependency-tracking.md:170-192,613-624`                        | `trackApiRequestDependencies` 源码零命中；`data-source-runtime.ts` 是 4 行 barrel；:593 行号 73 vs 实际 110；:13 引用不存在的章节标题                                                                                                                                                                                                  |
| 3   | `flux-formula.md`                                               | 仍描述已删除的 `createFormulaScope`、不存在的 `ExprFeatures` 8 位掩码/`features.ts`、不存在的 `parser(source,{evalMode})`（实际 `parseFormula`）；`ROUND` 等内置函数实际已注册（`builtins.ts:188`）但文档称不是顶层内置。注：`monitor?.onError` 在 live `expression-env-types.ts:13-17` 仍存在，文档该处表述**不属漂移**，不在本项范围 |
| 4   | `capability-contract-model.md:124-137`                          | 仍描述 RM-4 已删除的 `propContracts` 通道                                                                                                                                                                                                                                                                                              |
| 5   | `field-binding-and-renderer-contract.md:408-417`                | 冻结的 `META_FIELDS` 为 **8** 项（id/className/frameClassName/when/visible/hidden/disabled/testid），与 live `constants.ts:1` 的 **10** 项（多 `frameWrap`/`contextMenu`）、`check-schema-prop-coverage.mjs:28` 的 **6** 项三方不一致（8/10/6）——且被当作"可执行不变量"引用                                                            |
| 6   | `scoped-render-slots.md:58-65,135-155`                          | 用未来时/"推荐方向"描述已落地的 `params`/`isolate`/`$slot`                                                                                                                                                                                                                                                                             |
| 7   | `static-analysis.md:19-23`                                      | 声称 `StaticAnalysisResult.dependencies` 有依赖路径，实际 `static-analysis.ts:26-28` 的 `collectDependencies` 返回 `[]`                                                                                                                                                                                                                |
| 8   | `project-vision.md`/`system-baseline.md`/`module-boundaries.md` | 空模板却挂在"curated final-state architecture baseline"目录，应填充或显式标注为 stub                                                                                                                                                                                                                                                   |

**机器化门禁**：扩展 `check:active-doc-code-anchors`，在现有锚点存在性之外新增三类检测——(a) 文档引用的符号在 `packages/*/src` 零命中；(b) 文档冻结的常量集合与 live 常量集合不一致；(c) 机制关键词 ↔ 已删除实现的配对（如 `createFormulaScope`）。新增漂移即红；存量登记裁决白名单，只减不增。

**流程约束**：把"改动机制必须在同一变更里更新 owner doc"写为 Cross-Cutting 条款（见 §8.2）；M1a Phase 1 的 "No owner-doc update required" 逃逸口已在该 plan 的 Phase 1 Exit Criteria 中落字收紧（理由必须是"本阶段不触碰任何机制层文档"，而非"暂无时间"），M6 只需核对执行是否遵守。

**验证**：8 项漂移逐条 live 复核归零；门禁三类检测各有 1 例判别变异自证（注入漂移→红，恢复→绿）；`pnpm check` 零新增红。

**M6 落地对齐注（2026-12-01/12-02 执行轮）**：① 三类检测门禁落地 = `scripts/baselines/active-doc-drift-config.json`（symbolAnchors 10 项 / constantSets 1 对〔META_FIELDS 8/10/6 裁定文档+检测配置双向冻结 live 10 真相、`check-schema-prop-coverage.mjs` 6 项行为面不动〕/ retiredMechanisms 1 对〔createFormulaScope，tombstoneFiles = scope.ts + scope.test.ts 两处移除注释〕）+ `check-active-doc-code-anchors.mjs` 扩形（(file,kind,key) 键白名单吸收、stale-entry 强制清理、count 对账只减不增、NOP_DRIFT_CONFIG/NOP_DRIFT_SRC_ROOTS 测试注入口）；判别变异自证 `scripts/__tests__/check-active-doc-code-anchors.test.ts` 5/5 绿。② 8 项漂移归零兑现：M6-2/M6-3/M6-4/M6-5/M6-7 于 12-01（flux-formula 五处+ROUND、propContracts 段、META_FIELDS 8→10、scoped-render-slots 时态、stub 三文默认填充）；M6-6 moot-裁定（M5 payload 已改述 §dependencies Contract）；M6-1a/1b 于 12-02（M5 交付 commit `7da861f45` 落库后续批兑现——Proxy trap flow 块改述双发射点管线、trackApiRequestDependencies 改述 api-data-source-controller-runtime :164/:278 live 通道、barrel 锚换真实 controller owner、行号 73→110、:13 章节引用改锚 §依赖传播）。③ 白名单终态 7→1（上线 7 → 12-01 兑现 4 → 12-02 兑现 2，每次收缩同变更改 count 对账；唯一 residual = dep-tracking:104 createFormulaScope provenance 留置，理由复核通过）；`check:active-doc-code-anchors` 381 active docs 0 unregistered。④ M1a 逃逸口核对完成：M1~M5 owner-doc 同步逐一 live 抽查 PASS，无缺漏需补修位点（结论落 M6 plan Execution 节）。⑤ driftLedger status 全部翻面（fixed/moot-裁定 + 兑现日期）。

---

## 4. 序依赖

```
M0 热修 ──► M1 元模型 ──► M2 编译产物 ──► M3 去 JSON ──► M4 机械收敛 ──► M4b context ──► M5 ──► M6
```

M0 先行：selector 是**已证实的活 bug**（有 CI 判别器 `use-sync-external-store-with-selector.test.tsx`），不该排在两次破坏性重构之后。M6 置末：文档对齐依赖前面各阶段的最终代码形态，提前修订会二次漂移。防漂移分两段——**§8.2 流程约束 + 现有 `check:active-doc-code-anchors` 从 M1 起生效**；**M6 的三类新检测（符号零命中/常量集合比对/关键词-删除实现配对）是 M6 交付物**，M1~M5 不得声称已有这三类门禁。

---

## 5. 与 r8 的关系

| r8 Tier                    | 本 roadmap                                                                     |
| -------------------------- | ------------------------------------------------------------------------------ |
| T0 编译节点契约            | **M2**（取消兼容 + 双快照不变量）                                              |
| T1 去 JSON                 | **M3**                                                                         |
| T2 失败一等化              | **M2**                                                                         |
| T3 RendererDefinition 补缺 | **M1**（直接重构）                                                             |
| T4 静态分析/性能           | **M5**（含 M5-prereq 基准合同）                                                |
| —                          | **M0**（React 热修）、**M4/M4b**（React 收敛）、**M6**（文档机制层对齐）为新增 |

---

## 6. 验证矩阵

| 阶段 | 主验证                                               | 辅助                                 |
| ---- | ---------------------------------------------------- | ------------------------------------ |
| M0   | selector CI 判别器绿 + profiler                      | bail 台账 + 门禁                     |
| M1   | `pnpm typecheck`（**kind** 判别驱动报错）            | 已删类型名 grep=0；键覆盖 spike 结论 |
| M2   | 单测（4 kind + null 根 + 严格/降级）+ 快照双绑定测试 | e2e 全绿                             |
| M3   | `compile` 调用计数器=0                               | scanner 扩形后零新增                 |
| M4   | profiler + compiler badge                            | 快照回归                             |
| M5   | 基准页 before/after（M5-prereq 合同先落字）          | 超集性质证明                         |
| M6   | 8 项漂移 live 归零 + 门禁三类判别变异自证            | `pnpm check` 零新增红                |

每阶段结束：`pnpm typecheck && build && lint && test && check` 全绿，记入 `docs/logs/`。

---

## 7. 拒绝清单

1. ❌ 任何兼容层。
2. ❌ `component` 合进唯一 `RendererDefinition`（4 → 2）。
3. ❌ **用 `satisfies` + 数组做键穷尽检查**（已实证无效：缺键不报错；必须 `Record` 形式）。
4. ❌ **把 `literal` 放进顶层 Slot**（顶层 0 处）；也 ❌ **整体删除 `literal`**（nested ≥3 处真实语义「原样保留不求值」）。正确处置：`ValueShape.literal` 留形状语言、`FieldRule.literal` 留嵌套子联合。
5. ❌ `reaction` 并入 `event`（不同编译产物与运行时通道）。
6. ❌ **用 `unknownPropPolicy` 吸收 `ignored`**（相反轴：已知键的 raw 穿透 vs 未知键的诊断抑制；改名为 `raw` 保留）。❌ 保留 `action` kind（与 `event` 同义）。
7. ❌ `PropsOf<D>` 类型推导（编译失败 + 显式注解使其退化 + 多数 prop 无 shape）。
8. ❌ 用静态字段替换 `hasClosedPropModel` 而不保留 `strictMode` / `options` 覆盖优先级。
9. ❌ 用源码正则验证契约诚实性（改 `Capability.id` 类型级绑定）。
10. ❌ **`<Activity>`**：隐藏时销毁 effect，而 `data-source-renderer.tsx:18-36` 清理时 `registration.dispose()`，`source-registry` 注册时立即 `controller.start()` → 切 tab 会中断在途请求并重发 autoLoad；tabs 已有 `keepMounted`。
11. ❌ **`useOptimistic`**：CRUD 数据在 store 而非 React state，引入需镜像，违反"唯一运行时真相"。
12. ❌ **use-selector 换 npm**：npm 1.6.0 同一 bug 形态，`getServerSnapshot` 早已可选（动机不成立）。
13. ❌ 追求手写 memo 归零（自定义比较器不可替代；仓库审计脚本列为 `[info]` 候选）。
14. ❌ zod 作为形状层。
15. ❌ schema 字面量端到端类型推断（TS 实例化上限）。
16. ❌ RSC / `'use server'`（客户端 runtime）。
17. ❌ React `cache()` 替代 `api-cache.ts` LRU。
18. ❌ 数据加载改 Suspense。
19. ❌ 在 M5 数据前启动信号重写。
20. ❌ 把 context 收敛标为"机械改动"（会改变订阅粒度）。

---

## 8. Cross-Cutting 约束（r6 新增）

1. **JSON 往返保真不得回退**：JSON 是唯一编辑形态（`flux-design-principles.md:13-28` 原则 1）。M3「运行时去 JSON」只针对**执行路径**，不得改变 `page-designer-core/src/round-trip.ts` 的 `xui:sid` 注入/剥离、源码位置、别名与编辑器元数据的往返契约；原则 1 的"移除编写态元数据不得改变运行时行为"在 M1~M5 全程成立。M3 验收须含设计器 edit→save→load→edit 往返测试，非仅编译器测试。
2. **机制变更同步 owner doc**：任何改动本 roadmap 所列机制的工作项，必须在同一变更里更新其 owner doc（§6/M6 漂移清单为基线）；"No owner-doc update required" 仅在能证明本阶段完全不触碰机制层文档时可用，不得作为省事逃逸口。
3. **component 解析单入口**：M1~M2 过渡期所有读者经 §2.6 的单一 accessor，不得各自直读 WeakMap 或快照 map（防止两个真相源）。
4. **静态产物必须有消费者**：新增的编译产物（如 M2 `error` 节点）在引入时必须同时定义消费者与验收，禁止再产生 `registryPlan`/`isStaticContent` 式零读通道。

---

## r6 共识审查

> 按 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 步骤 4：独立 fresh session、review-only、executor 不自审；修订与审查记录逐轮追加于此，直至 `approved`。

- **R1 `revised`**（独立 fresh session `ses_dfc9a37fbffeYgODH7cBWKwY6R`，review-only）：0 Blocker / 2 Major / 6 Minor。Major ① §8/M6 声称收紧 M1a Phase 1 逃逸口但未落到目标 plan（M1a:68 原仍为笼统措辞）；② M6 #5 META_FIELDS 计数写 6 项、致"三方不一致"前提失真（live 为文档 8 / `constants.ts:1` 10 / `check-schema-prop-coverage.mjs:28` 6）。Minor 含"编译期发射"措辞不精确、monitor 子项无 live 支撑、§4 门禁时序冲突、快照未命中回退空档、§1.3 缺复现命令、M1a importer 22/21 不一致。
- **修正（executor，纯文档）**：M1a Phase 1 Exit Criteria 落字收紧逃逸口并要求本阶段必须更新 `flux-core.md`；M6 #5 改 8/10/6 并补成员清单；M6 #1 改"编译产物求值管线在运行时发射 `collector.recordPath()`（`evaluator.ts:350,392`）"；M6 #3 剔除 monitor 子项并加注 `expression-env-types.ts:13-17` 仍存在；§4 区分"§8.2 流程约束 + 现有 check 从 M1 生效"与"M6 三类新检测为 M6 交付物"；§2.6 改快照未命中 fail-fast、不回退 WeakMap；§1.3 补复现命令；M1a importer 22→21 勘误。
- **R2 `revised`**（新 fresh session `ses_dfc95e7c4ffeW4FBre0yn3w6Br`，未复用 R1）：2 Major + 5/6 Minor 修正经 live 复核全部通过；残留 1 Minor——§1.3 `'use no memo'` 复现命令作用域/命中数/注释位点与 live 不符：命令作用域 `packages/*/src` 实得 6 命中（文档写 7），注释命中为 `markdown.tsx:48` + `dynamic-renderer.tsx:93`（文档误写 `vitest.config.ts:6`，该文件在 src 范围外）；4 处真实指令与 ledger `count=4` 正确，不影响 11→4 结论。
- **修正（executor，纯文档）**：§1.3 改为"6 命中；注释 `markdown.tsx:48` + `dynamic-renderer.tsx:93`"，并注明放宽到整个 `packages` 得 7、多出者为 `flux-react/vitest.config.ts:6`（配置注释、src 范围外，不计入）。
- **R3 `approved`**（新 fresh session `ses_dfc936893fferW5JRxddglP64d`，未复用 R2）：5 单点全部 PASS——live grep 恰 6 命中、两条注释位点与四条真实指令逐字吻合；文档 §1.3 注释块与 live 一致；ledger 对账 `count=4` 且 file:line 吻合；三个数字 6/7/4 均可复现、符合 line 14；两文无残留错误断言。零 Blocker / 零 Major / 零 Minor。

**共识达成**：META-R6 PASS（REACT19-R2 沿用）。本轮仅文档修订，未触碰代码；上述三会话均为 review-only。

## 执行收口（2026-12-05）

> 本节由 `docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` Phase 1 追加（独立 draft review R1 fail→R2 pass-with-minors 后执行）。作用：对齐 `docs/backlog/renderer-metamodel-roadmap.md`（RM 波）的收口宣告形态，将头部"执行终态"一行升格为正式收口记录；本文件编排层职责至此终止，后续维护看各 owner doc 与门禁。

### 交付提交链（逐 milestone，git 可核对）

| Milestone                  | 交付提交                                                                | Closure audit                           |
| -------------------------- | ----------------------------------------------------------------------- | --------------------------------------- |
| M0 React hotfix            | `defd78f56`                                                             | approved 0B/0M/3Minor                   |
| M1a 元模型核心             | `82e826344`（代码）+ `a260e64f6`（收口闭环）                            | approved                                |
| M1b slots Record 全量迁移  | `ba916e822`（交付）+ `cc61abf4d`（收口）                                | approved + re-accepted                  |
| M2 CompiledNode/SnapshotId | `a09815554`                                                             | approved 0B/0M/4Minor                   |
| M3 运行时去 JSON           | `eeb516908`                                                             | approved 0B/1M-repair/2Minor            |
| M4 React19 机械收敛        | `238f30d24`（交付）+ `28752c493`（收据重绑定收口）                      | accepted（机械修复后）                  |
| M4b context 订阅收敛       | `fa3f7f970`                                                             | approved 0B/0M/3Minor                   |
| M5 静态分析+性能           | `7da861f45`（交付）+ `35b2205b5`（收据重绑定收口）                      | accepted 0B/0M/2Minor                   |
| M6 文档机制对齐+漂移门禁   | `45be3204c`（头部终态行"见 M6 plan 交付 commit"所指即此哈希，本节补齐） | accepted 0B/1M/1Minor（Major 当批修复） |

### 遗留挂起项指针（收口时点台账）

- M5 T4-4 signal projection：Deferred / watch-only，重开条件四条见 M5 plan `Deferred But Adjudicated`。
- M4b context 聚合三项残余：各带 profiler 触发器，见 M4b plan Closure。
- M0 CRUD query-form deferral：2026-12-05 裁决（维持 watch-only、触发器改写）见 M0 plan `Deferred But Adjudicated`（裁决轮：`docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` Phase 2）。
- M3 retained 通道面（#1/#6/#12 契约保留）：`docs/architecture/renderer-runtime.md` Retained channel register 钉面 + scanner 守卫。
- M6 单条白名单 tombstone（dep-tracking:104 createFormulaScope 溯源注）：`scripts/baselines/active-doc-drift-config.json` whitelistBaseline。
- M1b slots 声明表拆分：2026-12-05 裁决为 4 份声明表文件需拆分，successor plan `docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（draft）承接；variant-field 测试文件 watch-only 维持（同上 plan Phase 2）。
- 治理面全面复核：`docs/analysis/2026-12-05-post-metamodel-refactor-architecture-analysis.md`（含 P1-1 勘误——frontmatter status 值域不含 completed、`--unfinished` 排除 deliveryReady，MMR 计划未污染在飞路由）。

### 收口声明

- 终态定义（头部"执行终态"行，2026-12-02）经 2026-12-05 独立复核确认成立：`pnpm check` 全链 exit 0（39 门禁 + test:scripts）；MMR 全部收口声明经 live 树逐项复核成立（旧通道符号生产码零残余、SlotKind 恒 7 值、residue/raw-schema 扫描器零未裁决命中）。
- 本 roadmap 自此进入历史档状态（append-only），不再作为活编排层；e2e flux-dir 有效口径与全量单测的在案全绿记录见 `docs/logs/2026/11-26.md` ~ `12-02.md` 各里程碑条目。
