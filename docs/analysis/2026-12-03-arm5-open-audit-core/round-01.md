# Round 1 — Open-Ended Adversarial Review (`flux-formula` & `flux-compiler` mmr M5 Surface)

- **Date**: 2026-12-03
- **Work Item**: `MA2.1` (`docs/backlog/audit-remediation-r5-roadmap.md`)
- **Starting Perspectives**: 恶意输入者（untrusted schema compile/eval sandbox）+ 契约考古学家（static folding vs runtime evaluator parity, compile-cache vs diagnostics）+ 跨边界信使（compiler ↔ formula ↔ renderer envelope contract）
- **Scope Explored**: `packages/flux-formula/src/{evaluator,evaluate,builtins,registry,bind-ast,scope,parser,lexer,template,date-helper}.ts`, `packages/flux-formula/src/compile/{formula-compiler,compile-node,static-eval,dependency-projection,symbol-diagnostics,pipe-syntax}.ts`, `packages/flux-compiler/src/{schema-compiler,action-compiler,compile-symbol-table}.ts`, `packages/flux-compiler/src/schema-compiler/{node-compiler,node-compiler-helpers,fields,static-analysis,runtime-value-compilation}.ts`.

---

## R1-1 [P0] `evaluateStaticAst` 绕过 `DANGEROUS_MEMBER_KEYS` 安全沙箱：编译期可篡改全局 `Math` / `$Date` 单例、泄漏 `Object` / `Object.prototype`，且破坏动态计算属性键 `{ [dynKey]: 42 }`

- **发现来源视角**: 恶意输入者 + 契约考古学家
- **在哪里**:
  - `packages/flux-formula/src/compile/static-eval.ts:86-166`（`ObjectExpression` / `MemberExpression` / `CallExpression`）
  - `packages/flux-formula/src/date-helper.ts:81`（全局单例 `dateHelper` 未冻结）
  - `packages/flux-formula/src/compile/formula-compiler.ts:218-223`（`staticValue` 直接缓存并返回可变对象/数组引用）
- **是什么**:
  运行时求值器 `evaluator.ts` 严格执行 `DANGEROUS_MEMBER_KEYS` 黑名单 + `Object.create(null)`，但编译期常量折叠器 `evaluateStaticAst` 自己重实现了一套迷你求值器，存在四重严重缺口：
  1. **编译期篡改全局对象（P0 安全漏洞）**：`CallExpression`（`static-eval.ts:120-166`）只检查根符号是 `builtin-namespace` 且不在 3 项 `IMPURE_NAMESPACE_MEMBERS` 中，直接通过 `(objectValue.value as Record<string, unknown>)[calleePath[1]]` 沿原型链取出 `Object.prototype.__defineGetter__` / `__defineSetter__` 并 `.apply(objectValue.value, args)`。`Math` 属性可写可配、`dateHelper` 全局导出单例未 `Object.freeze`，单次 `compileExpression` 即可在**编译阶段**（无需运行表达式）永久劫持整个 JS 进程/标签页的全局 `Math`、`$Date` (`dateHelper`) 和 `$JSON`。
  2. **`DANGEROUS_MEMBER_KEYS` 与 `Object.create(null)` 全绕过**：
     - `MemberExpression`（`:106-119`）无 `DANGEROUS_MEMBER_KEYS` 与 `hasOwnProperty` 守卫：`${ $Math.constructor }` 折叠为原生 `Object`，`${ $Date.__proto__ }` 折叠为 `Object.prototype`。
     - `ObjectExpression`（`:86-105`）用 `{}` 而非 `Object.create(null)` 且无 key 守卫：`${ { __proto__: { polluted: 1 } } }` 在运行时 `evaluator.ts:324` 抛错，但在编译期被静默折叠为原型被篡改的静态对象（`staticValue.polluted === 1`）。
  3. **动态计算属性键被静默常量折叠破坏（正确性缺陷）**：`ObjectExpression`（`:93-98`）完全未检查 `property.computed`。对于合法表达式 `${ { [dynKey]: 42 } }`（AST 中 `computed: true`, `key: Identifier('dynKey')`），`static-eval.ts` 将其当作字面键 `'dynKey'` 折叠为静态 `{ dynKey: 42 }`，运行时永远忽略 `scope.dynKey`！
  4. **可变静态产物跨调用污染 + 3 级命名空间索引错位**：
     - `ArrayExpression` / `ObjectExpression` 产出的可变数组/对象存入 `compileCache`，`exec()` 直接返回同一引用——任意调用方 `push`/写属性会全局污染后续所有求值（`${ [1, 2] }`：`a1.push(999)` 后 `a2` 变为 `[1, 2, 999]`）。
     - `CallExpression`（`:148`）取 `calleePath[1]` 而非 `calleePath[calleePath.length - 1]`，3 级宿主命名空间 `$Deep.nested.double(21)` 在 `static-eval` 中错查 `nested['nested']` 导致静态折叠失效。
- **亲自核证（Node 探针直跑 `packages/flux-formula/dist/index.js`）**:
  ```text
  staticValue: { dynKey: 42 } exec with dynKey=price: { dynKey: 42 }
  protoObj staticValue.polluted: 1
  $Math.constructor staticValue === Object: true
  $Date.__proto__ staticValue === Object.prototype: true
  $Date mutated at compile time: true
  global Math mutated at compile time: true
  a2 after mutating a1: [ 1, 2, 999 ]
  ```
- **为什么值得关心**:
  - 在多租户 SSR / 设计器预览 / 不可信 schema 渲染场景下，仅编译一条含 `${ $Math.__defineGetter__(...) }` 或 `${ $Date.__defineGetter__(...) }` 的 schema 即可污染全局内建对象，直接突破表达式沙箱边界。
  - 合法计算属性表达式 `${ { [dynKey]: 42 } }` 静默产出错误键名且零报错，极难排查。
- **信心水平**: 确定（已探针复现全部路径）。

---

## R1-2 [P1] `compileNode` 对「全静态子项」对象/数组直接丢弃常量折叠结果与 `__nopPreserveLiteral` 解包，原样吐出未求值表达式字符串

- **发现来源视角**: 跨边界信使 + 架构深挖
- **在哪里**:
  - `packages/flux-formula/src/compile/compile-node.ts:127-168`（数组 `:132-136`、对象 `:156-160`）
  - 对照正确实现：`packages/flux-compiler/src/schema-compiler/runtime-value-compilation.ts:112-117, 176-184`
  - 下游被迫引入的补丁面：`packages/flux-react/src/preserve-literal.ts` 及 8 个渲染器文件（`button-group` / `dropdown-button` / `resizable` / `collapse` / `wizard` / `responsive` / `variant-field` / `flux-renderers-3d`）
- **是什么**:
  `compileNode` 递归编译数组/对象的所有子项后，如果所有子项都是 `static-node`，直接返回：
  ```ts
  return { kind: 'static-node', value: applyTransform(input, options) };
  ```
  它使用了**原始未编译的 `input`**，而不是子项编译后的 `items.map(i => i.value)` / `Object.fromEntries(keys.map(k => [k, entries[k].value]))`！
  导致两类连锁后果：
  1. **静默丢弃常量表达式求值**：任何对象/数组型 prop 或 action args 中，若所有表达式恰巧可常量折叠（如 `{ count: "${ 1 + 2 }", label: 'hi ${ "world" }' }` 或 `["${ 1 + 2 }"]`），编译器直接返回原始字符串 `'${ 1 + 2 }'` 与 `'hi ${ "world" }'`，完全不求值！一旦同对象里多加一个动态字段（如 `dyn: "${ name }"`），`count` 立刻变成数字 `3`——删掉无关兄弟字段，数值又退化回源码字符串。
  2. **泄漏 `__nopPreserveLiteral` 信封并制造跨包浅层补丁生态**：`compile-node.ts:67-76` 原本负责解包 `{ __nopPreserveLiteral: true, value }`，但在全静态父容器下被 `:135 / :159` 原样退回未解包的信封，而在含动态兄弟的容器下又会被解包。正是这一不一致迫使 `flux-react` 暴露 `unwrapPreservedLiteral` 并在 8+ 渲染器里到处防守；且 `resizable-renderer.tsx:104-108` 直接 `unwrapPreservedLiteral(entry.defaultSize)`（未加 `?? entry.defaultSize`），当 panel 对象含任意动态兄弟时解包函数反而返回 `undefined`。
- **亲自核证（Node 探针）**:
  ```text
  objNode: {"kind":"static-node","value":{"count":"${ 1 + 2 }","label":"hi ${ \"world\" }"}}
  arrNode: {"kind":"static-node","value":["${ 1 + 2 }","hi ${ \"world\" }"]}
  litNode: {"kind":"static-node","value":{"raw":{"__nopPreserveLiteral":true,"value":"${ a }"}}}
  mixedObj count child: {"kind":"static-node","value":3}
  ```
- **为什么值得关心**: 低代码 schema 中 `{ style: { width: "${ 100 + 20 }" } }`、静态常量数组/配置对象是极常见写法；静默把表达式当字面字符串传递会让业务渲染出错且毫无诊断提示。修复时必须同步核查 `unwrapPreservedLiteral` 的所有下游调用点（避免破坏把 envelope 当唯一形态的调用方）。
- **信心水平**: 确定（已探针复现）。

---

## R1-3 [P1] `formula-compiler` 的 M5 `compileCache` 在共享 reporter 下静默吞掉重复表达式诊断，在 `node-compiler` 属性循环中又因每属性新建闭包导致 0% 命中与 LRU 颠簸

- **发现来源视角**: 契约考古学家 + 10x 规模运维者
- **在哪里**:
  - `packages/flux-formula/src/compile/formula-compiler.ts:114-144, 201-214, 253-278`
  - `packages/flux-compiler/src/schema-compiler/node-compiler.ts:182, 290, 414, 429-439`
  - `packages/flux-compiler/src/action-compiler.ts:62, 118, 125, 132`（同源路径缺陷）
- **是什么**:
  mmr M5 T4-2 引入了语义化 `cacheKey`（包含 `reporterId`、故意排除 `sourcePath`），但 `emitSymbolDiagnostics(ast, resolvedOptions)` 留在 cache miss 之后执行，形成**双面撕裂**：
  1. **共享 `reportDiagnostic` 路径静默丢诊断**：在 `compile-node.ts:withSourcePath`（同一对象/数组 prop 内部）及 `node-compiler.ts:429`（同一节点的所有 `eventPlans`/`reactionPlans`/`lifecycleActions`/`namedActionPlans` 共享 `compileOptions`）中，`reportDiagnostic` 身份相同但 `sourcePath` 不同。同一错误表达式（如 `${ $Math.typo() }`）第二次出现时命中 `compileCache`，直接跳过 `emitSymbolDiagnostics`，第二处及之后所有位置的诊断全部消失！
  2. **逐属性新建闭包击穿缓存**：在 `node-compiler.ts:414`（及 `:182, :290`）的 `for (const key of Object.keys(schema))` 循环内，每个属性传入全新内联箭头 `reportDiagnostic: (issue) => diagnostics.emit(issue)`。`formula-compiler.ts:133-139` 为每个新闭包分配单调递增 `R:<id>`，导致跨属性、跨节点的相同表达式在 `schemaCompiler.compile()` 主路径中 **0% 缓存命中**，反把 1024 槽位 LRU 塞满永不再命中的一次性 `R:<id>` 死条目。
  3. **附带兄弟缺陷（`action-compiler.ts`）**：`compileActionNode` 接收 `basePath`（如 `$.onClick`），但传给 `compiler.compileValue` 的 `options` 仍保留外层 `sourcePath: "$"`，导致 action args/when 诊断路径错报为 `$.a` 而非 `$.onClick.args.a`。
- **亲自核证（Node 探针）**:
  ```text
  diagnostics emitted for 2 identical bad exprs in object: [ { code: 'unknown-builtin-member', path: '$.props.a' } ]
  schemaCompiler diagnostics: [
    { code: 'unknown-builtin-member', path: '$.items[0].label' },
    { code: 'unknown-builtin-member', path: '$.onClick.args.a' },
    { code: 'unknown-builtin-member', path: '$.a' }
  ]
  ```
  （`$.items[1].label`、`$.onClick.args.b`、`$.onChange.args.a` 均被静默吞掉；且出现错误路径 `$.a`。）
- **为什么值得关心**: 诊断系统是 schema 校验、设计器报错定位和 strictMode 门禁的基石；静默漏报会让同一 schema 中多处错误只报第一处。正确解耦方式应是把**纯编译产物（AST/绑定/静态折叠/依赖投影）**按语义键缓存（不含 `reportDiagnostic`），而 `emitSymbolDiagnostics` 永远针对当前 `sourcePath` 与 `reportDiagnostic` 对缓存的 AST 重放（零重新 lex/parse/bind 成本，且跨属性 100% 命中缓存、零漏报诊断）。
- **信心水平**: 确定（已探针复现）。

---

## R1-4 [P1] `evaluator.ts` 函数调用仅按名字查 `functionMeta.invoke === 'lazy'`，导致对象方法 `api.IF(...)` 与遮蔽 lambda 参数 `(IF) => IF(...)` 错误收到 thunk 函数而非实参值

- **发现来源视角**: 契约考古学家 + 组合爆炸测试者
- **在哪里**:
  - `packages/flux-formula/src/evaluator.ts:439-479`（`resolveCallable` 与 `evaluateCall`）
- **是什么**:
  `resolveCallable` 对 `MemberExpression` 返回 `{ receiver, fn, name: resolved.name }`，对普通 `Identifier` 返回 `{ receiver: undefined, fn, name: node.name }`。随后 `evaluateCall`（`:470-476`）仅用 `callable.name` 查询 `state.registry.functionMeta[callable.name]?.invoke`，**完全不校验 `callable.fn` 是否真的来自 `state.registry.functions[callable.name]`（以及 `receiver === undefined`）**！
  因此：
  - 任意对象/库方法恰好与 lazy 内建函数同名（如 `api.IF(1, 2)`、`$custom.SWITCH(x, y)`，或宿主注册的任意自定义 lazy 函数同名方法），调用时参数全部被错误包装成 `() => evaluateNode(...)` thunk 闭包传入！
  - lambda 参数或 scope 变量遮蔽内建函数名（如 `((IF) => IF(1, 2))(fn)`），同样收到 thunk 函数数组。
- **亲自核证（Node 探针）**:
  ```text
  api.IF(1, 2) received: [ 'function', 'function', [Function (anonymous)], [Function (anonymous)] ]
  lambda shadowed IF(1, 2) received: [ 'function', 'function' ]
  ```
- **为什么值得关心**: 宿主导入库（`xui:imports`）或业务对象方法命中内建/自定义 lazy 函数名时，调用方拿到未求值闭包而非值，出现极难定位的静默错误（如把函数对象当作 truthy 值或拼接成 `"() => ..."` 字符串）。只需在 `evaluateCall` 判断 `callable.receiver === undefined && callable.name !== undefined && callable.fn === state.registry.functions[callable.name]` 即可根除。
- **信心水平**: 确定（已探针复现）。

---

## R1-5 [P1] `evaluator.ts` 多参箭头函数帧使用普通 `{}` + `registry` 快照未用 null-prototype 且 `evaluateIdentifier` 用 `in` 查询，导致 `((a, __proto__) => __proto__)` 直接泄漏 `Object.prototype`

- **发现来源视角**: 恶意输入者 + 边界考古
- **在哪里**:
  - `packages/flux-formula/src/evaluator.ts:343-350`（`ArrowFunctionExpression` 多参分支 `const values: Record<string, unknown> = {}`）
  - `packages/flux-formula/src/evaluator.ts:369-376`（`if (node.name in registry.namespaces)` / `in registry.functions`）
  - `packages/flux-formula/src/registry.ts:53-57`（`Object.fromEntries(...)` 继承 `Object.prototype`）
- **是什么**:
  四处小疏漏串联成沙箱逃逸通道：
  1. `bind-ast.ts:79-81` 对 lambda 参数保持 `node.binding === undefined`；
  2. `evaluator.ts:344-346` 多参箭头函数创建普通对象 `{}` 并用 `values[params[i].name] = args[i]` 赋值——当参数名为 `__proto__` 且实参为原始值（如 `42`）时，JS 对普通对象 `__proto__` 赋原始值是 no-op，不创建自有属性；
  3. `lookupFrame` 用 `hasOwnProperty` 查不到 `__proto__`，返回 `FRAME_NOT_FOUND`；
  4. `evaluateIdentifier` 命中 `node.binding === undefined`，用 `'__proto__' in registry.namespaces` 查询 `Object.fromEntries` 生成的普通对象，命中 `Object.prototype.__proto__`，直接返回 **`Object.prototype`**！同样地，任何未经 `bindAst` 的 AST 传给 `evaluateAst`（如公开导出 `evaluateAst(parseFormula('constructor'), ...)`）都会因 `'constructor' in registry.namespaces` 直接返回原生 `Object` 构造函数。
- **亲自核证（Node 探针）**:
  ```text
  ((a, __proto__) => __proto__)(1, 42) = [Object: null prototype] {}
  ```
- **为什么值得关心**: `registry.ts` 改用 `Object.assign(Object.create(null), Object.fromEntries(...))`、`evaluateIdentifier` 用 `Object.prototype.hasOwnProperty.call`、以及 `ArrowFunctionExpression` 帧对象用 `Object.create(null)`（或禁止危险参数名）是零成本的纵深防御基线。
- **信心水平**: 确定（已探针复现）。

---

## R1-6 [P1] `buildMetaProgram` 编译全部元属性（`visible`/`hidden`/`disabled`/`when`/`className`/`contextMenu` 等）时完全不传 `symbolTable`、`sourcePath` 与 `reportDiagnostic`

- **发现来源视角**: 契约考古学家 + 异常路径侦探
- **在哪里**:
  - `packages/flux-compiler/src/schema-compiler/fields.ts:59-96`（`buildMetaProgram`）
  - `packages/flux-compiler/src/schema-compiler/node-compiler.ts:118`（在构建 `symbolTable` 之前就调用了 `buildMetaProgram`！）
- **是什么**:
  `node-compiler.ts:118` 在计算节点 `symbolTable`（`:131-155`）之前即调用 `buildMetaProgram(schema, renderer, expressionCompiler)`，且 `fields.ts:88-90` 仅传 `{ transform }`，完全不传 `symbolTable`、`sourcePath`、`reportDiagnostic`。
  造成三重后果：
  1. **语法错误静默吞没**：`visible: "${ broken(( }"` 在 `compile-node.ts:49` 调用 `options?.reportDiagnostic?.(...)` 为 no-op，降级为静态字符串 `"${ broken(( }"`，再经 `normalizeBooleanLikeCandidate` 变为 `undefined`——节点在**零诊断、零告警、零失败**下静默保持可见！
  2. **符号诊断全面盲区**：meta 字段内的 `$Math.nonExistent()`、`$slot` 越界、未知 `$unknown.foo`、错误参数个数调用全部跳过诊断，绕过 `strictMode` / `shouldFailOnSchemaDiagnostics()` 门禁。
  3. **导入符号绑定错位**：meta 字段引用 `xui:imports`（如 `visible: "${ $auth.canEdit() }"`）时因缺少 `symbolTable`，`bindAst` 将 `$auth` 误绑为 `'scope'` 而非 `'library'`，污染 `staticAnalysis.dependencies` 与运行时依赖采集。
- **亲自核证（Node 探针）**:
  ```text
  sc.compile({ type: "box", visible: "${ $Math.nonExistent() }", className: "${ broken(( }" }, { diagnostics: { enabled: true, ... } })
  => metaDiags count: 0 []
  ```
- **为什么值得关心**: `visible`、`hidden`、`disabled`、`when` 是低代码页面权限控制、条件显示、按钮防误触的核心元属性。语法写错或调用不存在的 `$auth` 方法时静默退化为「始终显示 / 始终可点击」且编译诊断全绿，是高危生产陷阱。
- **信心水平**: 确定（已探针复现）。

---

## R1-7 [P2] `rewriteFilterPipeSyntax` 无条件劫持右侧为标识符的位或运算 `${ flags | MASK }` 为函数调用 `MASK(flags)`

- **发现来源视角**: 组合爆炸测试者
- **在哪里**:
  - `packages/flux-formula/src/compile/pipe-syntax.ts:1-98`
  - 对照：`packages/flux-formula/src/parser.ts:258-260` 与 `evaluator.ts:201-202`（显式支持位或 `|` 运算符）
- **是什么**:
  `pipe-syntax.ts` 在词法/语法分析前对顶层单 `|` 做纯字符串拆分，只要右侧片段匹配 `/^[A-Za-z_$][A-Za-z0-9_$.]*$/` 就改写为 `RHS(LHS)`。合法位或运算 `${ flags | MASK }` 被改写为 `MASK(flags)`，运行时抛出 `Call target is not a function`；而 `${ flags | 1 }` 不匹配标识符所以又走位或——语义分裂。
- **亲自核证（Node 探针）**:
  ```text
  flags | MASK threw: Expression evaluation failed for: ${ flags | MASK } cause: Call target is not a function
  ```
- **为什么值得关心**: 语法层宣称支持位运算（`|`, `^`, `&`, `<<`, `>>`, `>>>`），但 `|` 在最常见的命名掩码常量场景下崩溃。至少应检查 RHS 是否是已注册函数/命名空间成员或要求特定分隔/上下文，或在语法层显式消歧。
- **信心水平**: 确定（已探针复现）。

---

## R1-8 [P2] `emitSymbolDiagnostics` 与 `bindAst` 对非计算对象字面量键 `{ $foo: 1, record: 2 }` 误报符号诊断

- **发现来源视角**: 契约考古学家
- **在哪里**:
  - `packages/flux-formula/src/compile/symbol-diagnostics.ts:195-200`
  - `packages/flux-formula/src/bind-ast.ts:45-50`
  - 对照正确实现：`packages/flux-formula/src/compile/dependency-projection.ts:110-115`（正确守卫了 `if (property.computed)`）
- **是什么**:
  `ObjectExpression` 遍历时未判断 `property.computed` 直接 `walk(property.key)`。当表达式构造含 `$` 前缀键或表格槽位同名键的对象字面量（如 `${ { $foo: 1, $slot: 2 } }` 或表格单元格内 `${ { record: $slot.record.id } }`）时，`emitSymbolDiagnostics` 将纯属性名当作变量引用，误报 `ambient-dollar-reference` / `slot-used-outside-region` / `unknown-slot-param` 错误或警告（在 strictMode 下可直接阻断合法 schema 编译）。
- **亲自核证（Node 探针）**:
  ```text
  diagnostics on { $foo: 1, $slot: 2 }: [
    { code: 'ambient-dollar-reference', msg: 'Unclassified dollar reference $foo will resolve at runtime only.' },
    { code: 'slot-used-outside-region', msg: '$slot can only be used inside a parameterized region.' }
  ]
  ```
- **为什么值得关心**: 对象字面量常用于 action args / API payload（例如 `{ $filter: ... }` 或 `{ record: $slot.record }`），误报 error 级别 `slot-used-outside-region` 会直接破坏合法 schema。
- **信心水平**: 确定（已探针复现）。

---

## R1-9 [P3 / Architecture Deepening] `evaluator.ts` 的 `astEvaluators` WeakMap + `buildAstEvaluator()` 是无状态假特化，每个 AST 仍重复分配 7 个完全相同的闭包

- **发现来源视角**: 架构深挖（`architecture-deepening-review-prompt.md` Deletion Test）
- **在哪里**:
  - `packages/flux-formula/src/evaluator.ts:245-272, 485-491`
- **是什么**:
  mmr M5 T4-3 将原本每次 `evaluateAst` 重建闭包改为 `astEvaluators` WeakMap 每 AST 建一次。但 `buildAstEvaluator()` 接收**零参数**、不绑定任何 AST 结构信息——每个 AST 缓存的 7 个闭包（`evaluateNode` / `evaluateIdentifier` / `evaluateMemberTarget` / `evaluateMember` / `resolveCallable` / `evaluateCall` / 外层 lambda）在功能与内存结构上 **100% 彼此相同**。
  - **Deletion test**: 删除 `astEvaluators` WeakMap 与 `buildAstEvaluator()` 工厂，直接把这 6 个函数提升为模块顶层函数，复杂度直接消失，且消除每次 `evaluateAst` 的 WeakMap 查询及每个新 AST 7 个闭包的堆分配与 GC 压力。
- **信心水平**: 确定（直接代码事实）。
