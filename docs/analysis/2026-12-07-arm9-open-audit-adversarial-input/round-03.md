# arm9 round-03 — 静态能力校验的绕过面与覆盖率

- 日期：2026-12-07
- 承接 round-02 尾声的两个切入：capability publication 子树判定、args 契约 `unknownKeys:'reject'` 覆盖率。
- 去重：manifest 文档-实现矛盾（AR9-08）与 arm8 AR8-02（result shape 死契约）同属"manifest 一半是死文档"主题，但根因/方向不同（AR8-02 是通道不消费；本条是文档承诺的门控被实现反向默认），独立立案。

## 发现清单

### [MA2.1-AR9-07] `unknownKeys:'reject'` 在已发布 host args 契约中覆盖率极低：spreadsheet-core 7/33、report-designer 0、word-editor 2、flow-designer 1——AR8-01 的根因（契约不拒绝未知键）在 R2 点修复后依然全面开放（P3 / 确定）

- 在哪里（统计基准 `grep "kind: 'object'"` vs `grep "unknownKeys: 'reject'"`，2026-12-07 实测）：
  - `packages/spreadsheet-renderers/src/spreadsheet-host-method-contracts-core.ts`：33 个 object 形状 / 7 个 reject
  - `packages/report-designer-renderers/src/report-designer-manifest.ts`：object 形状若干 / **0** reject
  - `packages/word-editor-renderers/src/word-editor-manifest.ts`：2 reject（chartShape/codeShape）
  - `packages/flow-designer-renderers/src/designer-manifest.ts`：1 reject
- 是什么：R2 修复（`host-action-provider.ts` delete `type` 后 re-assert）只是把"最大的那个键"点状堵住。契约层面的默认姿态仍是 allow-unknown-keys，因此任何 payload 键（除 `type` 外）都可以随命令对象进入下游 dispatch。今天下游按字段提取所以无害；但这个类问题的复发条件是"下一个被下游特殊解释的键"（例如未来给 command 加 `source`/`actor`/`txnId` 路由字段时，同样一行防御都不会有），且没有任何 lint/测试断言新契约默认 reject。
- 为什么值得关心：R2 修复验证了污染向量真实存在；根因（ValueShape object 默认 allow + 无门禁统计）未动，同类问题只需一个新保留键即可复活。无机制性防线（schema-file-validator.md 的 strict profile 也未规定 host args 契约必须 closed）。
- 信心水平：确定（计数实测；"当前无害、演进即复发"的判断基于下游逐字段提取的现状）。

### [MA2.1-AR9-08] manifest.ts 承诺"capabilityPublication 省略则编译器不执行 host 校验"，实现却把省略默认成 whole-owner 全树校验——soundness 门控被反向默认（P2 / 确定）

- 在哪里：
  - 承诺方：`packages/flux-core/src/schema-diagnostics/manifest.ts:214-219`（"`capabilityPublication`... **If omitted, the compiler will not perform host-family action validation for this host**, because it cannot prove which descendants are valid validation targets."）
  - 实现方：`packages/flux-compiler/src/schema-compiler/host-action-validation.ts:21-23`（`capabilityPublication: hostContractContext.capabilityPublication ?? { mode: 'whole-owner', transitiveInheritance: true }`）+ `shape-validation-traversal.ts:151`（把 `hostContract.capabilityPublication`（可能 undefined）直接传入该函数）
- 是什么：类型文档把 capabilityPublication 定义为编译器 host 校验的 **soundness 前置条件**（"Required for compiler-owned host-family action validation to be enabled"）；实现的省略默认值恰是文档警告禁止的 whole-owner 全树模式。实际后果：省略该字段的 host（现状：`dashboard-editor-manifest.ts`、`scada-editor-manifest.ts` 均省略，且有注释承认省略）会对**整个子树**执行 host 契约校验——包括那些运行时实际拿不到 host actionScope 的区域（`region-scoped` 语义完全失效）。反向危害是误报：严格模式下（fail-on-diagnostics），在能力范围之外合法使用同名 namespace 动作的 schema 会被 error 级诊断拒绝编译。dashboard/scada 的 manifest 注释与文档各说各话，没有任何一方引用另一方。
- 为什么值得关心（契约考古）：这是与 AR9-04 同类型的"文档-实现方向性背离"，但方向相反——AR9-04 是承诺了没实现，本条是实现了一个文档明确禁止的默认值。manifest 的 attribution 模型（`CapabilityPublicationAttribution` 整套类型 + 大段文档）因此目前只有两个消费者真正生效（spreadsheet/report/word/flow），dashboard/scada 走的是被文档判为 unsound 的回退。以该模型为基础做的任何安全性推理都会得出错误结论。
- 信心水平：确定（代码与文档逐行核实；危害方向为误报/语义不可信，而非放行）。

### [MA2.1-AR9-09] schema 可通过 `xui:version` 指向不支持的版本使其整个子树退出 host 动作校验：error 级诊断在非严格宿主仅打印，lowering 与运行时派发完全不受影响（P3 / 很可能）

- 在哪里：`packages/flux-compiler/src/schema-compiler/shape-validation-traversal.ts:99-119`（`schema['xui:version']` 为 schema 可控输入；resolveManifest 失败时返回 `{ hostContext: undefined, startsHostBoundary: true }`）；诊断 severity 走 `emitSchemaDiagnostic` 默认（`shape-validation-predicates.ts` → `diagnostics.ts:327` `severity ?? 'error'`）；非严格宿主的消费方式见 `schema-renderer.tsx:78-96`（`continueOnError: true`，仅 reporter 打印）。
- 是什么：被校验对象（schema 作者）可以通过一个版本字符串把自身子树的 host 契约校验置为 off（`hostContext: undefined` 传播给全部后代区域），同时节点照常 lowering、运行时 provider 照常接受派发（运行时不感知版本）。非严格生产宿主上，唯一的信号是一条 console error。
- 为什么值得关心（恶意输入者视角）：校验范围的开关握在被校验输入手里；结合 AR9-01（环境开关）形成同一主题的第二实例——"静态校验的存在性承诺"在两条路径上都可被输入方或环境翻转。危害上限受"校验只是诊断、运行时不设防"这一架构现实约束（诊断被绕过≠获得新执行能力），故 P3。
- 信心水平：很可能（代码路径确定；实际危害取决于宿主是否把 error 级诊断升级为 fail——非严格宿主确实不升级）。

## 负向证明

- `resolveNodeHostContext` 对 family 不匹配（`unknown-host-contract-family`）保留 hostContext 继续校验（只警告版本不同族）——非退出路径。
- `createChildTraversalState` 仅在 `startsHostBoundary` 时更新 `currentRegion`：region-scoped 的 capableRegions 判定（`isInsideCapableRegion`）对嵌套 region 的降级方向是"少校验"（false→不校验），非放行方向——与本 round 的反向默认问题独立，不构成额外漏洞。

## 总评与下一轮切入

静态能力校验面的事实图景：**编译期 host 校验的"何时生效"由三个未对齐的开关决定**（ambient strict 全局、capabilityPublication 反向默认、xui:version 子树退出），而"校验多严"由 unknownKeys 覆盖率决定（普遍 allow）。三条都可以归入同一根因：校验边界没有被当作"不可信输入对抗面"来设计，而是当作 authoring 辅助。下一轮做收敛扫：contract-honesty.ts / renderer-prop-contracts 的 finite-prop 门禁是否同样存在"输入可控的退出通道"，若无新高价值发现即收敛。
