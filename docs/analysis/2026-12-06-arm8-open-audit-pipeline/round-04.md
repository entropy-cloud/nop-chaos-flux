# ARM8 MA2.1 — Round 04：收敛轮（自由扫残余小模块 + 前三轮同根因复核）

本轮为收敛轮：复核前 3 轮发现无同根因需合并者，并对尚未覆盖的小模块做最后一轮自由扫。

## 本轮唯一新发现

### [MA2.1-AR8-12] `i18n-sink` 模块级单例未做 globalThis 锚定：flux-core 双模块实例时验证消息静默退化为原始 key（P3 / 很可能）

- 位置：`packages/flux-core/src/i18n-sink.ts:21-23`（裸 `let formatter` 模块级单例）；对照组：`packages/flux-runtime/src/scope-store.ts:5-16`（同仓库对同类问题已用 `__NOP_FLUX_STORE_WRITE_REGISTRY__` globalThis 锚定，注释明言"host pages can load multiple copies of this module"）
- 是什么：flux-i18n 在 `initFluxI18n()` 时向**它解析到的那个 flux-core 副本**写 formatter；flux-runtime/validation 从**它解析到的那个副本**读。pnpm workspace 下通常去重为单副本，无问题；但 scope-store 的注释证明本仓库已承认"宿主页面可能加载多份模块副本"是真实场景（flux-bundle 的 vite alias、宿主 npm 树双版本）。一旦双副本成立，写读分家，所有 validation 消息静默退化为 i18n key 原文——无报错，只表现为界面上一堆未翻译 key。
- 为什么值得关心：这是仓库已知问题类（store-write registry 已修）的未修孪生实例；且失败模式（全部 key 直出）与"宿主未初始化 i18n"的失败模式一模一样，诊断时会先怀疑接入方而不是双副本。
- 信心水平：很可能（机制确定；触发依赖双副本场景，与 store registry 当时的触发条件同级）。
- 严重程度：P3。

## 本轮核查排除（自我否定记录）

- `commit-state.ts:8-11` 的 `state.lastValue` truthiness 短路：怀疑 falsy 稳定值（0/''/false）会被判 `changed:true`。核对全部 4 个调用点（`flux-formula/src/evaluate.ts:154,192`、`flux-compiler/src/schema-compiler/runtime-value-compilation.ts:164,243`）——均只传数组/对象节点产物，恒 truthy，**不立案**；若未来用于标量 composite 会变成 changed 风暴，留档。
- `format-registry.ts`、`contract-honesty.ts`：509 行契约表，模式与 manifest 类型一致，未发现形状漂移。
- `hook-subscriptions.ts` 已在 Round 03 立案（AR8-11），无新实例。
- 前三轮 11 条发现根因互异（契约展开顺序 / 结果校验不对称 / payload 回落语义 / 可见性语义分叉 / 全局单例 provider / 默认值时序 / DnD 状态残留 / 安全扫描扇出 / scope 全量物料化 / 订阅回落 / i18n 单例），无需合并。

## 收敛判断

连续两条主线（组合爆炸、规模）的信号密度已明显下降，Round 04 自由扫仅产出 1 条 P3。按"价值收敛优先于凑数"规则，**本执行到此收敛**，共 11 条判级发现（P2×5、P3×6）+ 1 条不判级观察项（AR8-08）。
