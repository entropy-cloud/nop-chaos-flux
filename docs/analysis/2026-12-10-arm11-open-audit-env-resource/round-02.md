# arm11 MA2.1 开放式对抗审计 —— Round 02：registry 全局态 / stream 协议矩阵 / decorator 串联

> 日期：2026-12-10。延续 round-01 的目录，按其盲区自评切入：registry 生命周期、协议矩阵细节、decorator 面。
> 去重：round-01 已报 F-01~F-08 不再重复；arm10 已报 dedup 键碰撞与 stopWhen 死亡不重复。

---

## F-09 [P2] source cascade guard 是模块级单例：跨 runtime/registry 实例共享同一个深度计数器，慢刷新可饿死无关页面的依赖刷新

- **位置**：`packages/flux-runtime/src/async-data/source-registry.ts:43`（`const sourceCascadeGuard = createCascadeGuard(MAX_SOURCE_CASCADE_DEPTH)` —— 模块顶层，非 registry 实例字段）；对照 `cascade-guard.ts:11-22`（depth 在 `tryEnter` → `leave` 之间保持，`leave` 挂在 refresh promise 的 finally 上，即**跨越整个异步刷新周期**）。
- **是什么**：级联防护本意是防"源 A 刷新→写 scope→触发源 B→再触发 A"的重入风暴，但实现上有两个偏差：(a) guard 是模块级单例，同一宿主里多个 runtime 实例（多页面共存、dialog 内嵌独立 SchemaRenderer、测试并行）共享同一个 100 深度计数器；(b) `tryEnter` 到 `leave` 覆盖整个异步刷新时长而非同步重入链段，深度实际计量的是"当前并发在途的依赖触发刷新数"。两者叠加：一个宽扇出 + 慢后端的页面（例如 dashboard 一轮 filter 变更触发 80 个 dependent source 刷新，每个 2s）会让深度长期贴近/到达 100，此时**无关页面/无关弹窗**里任何依赖触发的刷新直接被拒（仅一条 error 日志 `Source cascade depth limit exceeded`，该次刷新静默丢失且不重试）。语义上把"重入防护"实现成了"全局并发上限"。
- **为什么值得关心**：失败形态是"别的页面的数据悄悄不刷新"，定位时日志指向的是无辜的触发方。修复方向：guard 下放到 registry 实例（`createRuntimeSourceRegistry` 内创建）；或在文档明确"依赖触发刷新的全局并发上限 = 100"这一非预期契约。
- **信心水平**：确定（模块级单例与 leave 时序为代码直证；跨实例饿死场景为很可能）。
- **严重度**：P2。
- **发现来源视角**：10x 规模运维者。

## F-10 [P2] `streamProtocol:'text'` × 缺省 `streamChunkType:'json'` = 对每个 TCP 包做 JSON.parse：跨包消息必抛 `StreamChunkParseError`，且与 owner doc 矩阵自相矛盾

- **位置**：`apps/playground/src/env/stream-impl.ts:114-129`（text 分支：`coerceChunk(text, chunkType, ...)` 直接走 chunkType 管线，缺省 `'json'` → `JSON.parse(网络包片段)`）；owner doc `docs/architecture/renderer-env.md` §3.2 自动处理矩阵（`'text'` 行明确写 `String(chunk)`，即 chunkType 对 text 协议不生效）与 discussion 第 3 轮裁定第 6 条（"text: `TextDecoder.decode(chunk, { stream: true })`"）。
- **是什么**：调用方想用"按网络包到达分块"的消费模式时，通常只改 `streamProtocol: 'text'` 而不动缺省 `streamChunkType: 'json'`（缺省值的存在正是为了让"AI 对话零配置"）。结果：任何一次 TCP 分片落在 JSON 消息中间（弱网下分片是常态），`JSON.parse` 抛 `StreamChunkParseError`，流中断。三份文档（renderer-env 矩阵、discussion 裁定、impl 注释"每个 chunk 直接 decode"）与实现两两不一致：矩阵说返回 String，裁定说 decode 后直接 yield，实现做 JSON.parse。
- **为什么值得关心**：这是弱网敏感性最强的一类缺陷——测试环境（本机/快速网络，整消息恰好一包）永远测不出，生产弱网必炸；且抛出点在消费循环深处，上层只能看到"解析失败"，不会联想到是协议×缺省参数的组合问题。修复方向：text 协议下忽略 chunkType 的 json 语义（对齐文档矩阵），或至少在文档标注"text 协议必须显式配 `streamChunkType:'text'`"。
- **信心水平**：确定（实现直证；触发概率取决于包边界，弱网下很可能）。
- **严重度**：P2。

## F-11 [P3] `decorateRendererEnv` 的 hook 绑定策略不一致：fetcher/notify 用调用期活引用（`env.fetcher`），stream/openSocket/print 等用装饰期快照

- **位置**：`packages/flux-core/src/utils/renderer-env.ts:88-91`（fetcher hook 每次调用读 `env.fetcher`）vs `:83/:100-107`（`envStream`/`envOpenSocket`/`envPrint` 在装饰时解构快照）。
- **是什么**：同一函数内两种绑定语义并存。对快照组：若宿主在 decorate 之后替换/升级 `env.stream`（例如热更新、鉴权刷新后重建 env 的某个通道），decorated env 仍转发到旧实现；对活引用组则自动跟上。差异无注释解释，也无测试锁定，属低概率但难排查的行为分叉。
- **信心水平**：确定（代码直证）；实际影响为有趣的猜测（取决于宿主是否热替换 env 字段）。
- **严重度**：P3。

## F-12 [P3] `import-stack.ts:155` 共享模块加载的 `sharedSignal` 是一个永远不会 abort 的占位 controller

- **位置**：`packages/flux-runtime/src/import-stack.ts:150-178`。
- **是什么**：`const sharedSignal = signal ? new AbortController().signal : undefined;` —— new 了一个 controller 却从不 abort、也不把首个调用者的 signal 接上去。这个"信号"要么永远不触发、要么传给 loader 的 signal 参数形同虚设（动态 `import()` 本身也不接受 signal，所以大概率是死参数）。属死代码/误导性形状：后来者会以为共享加载有取消语义。零风险，但占据"abort 语义成对性"审计面上的一块假信号。
- **信心水平**：确定（代码直证）。
- **严重度**：P3。

---

## 本轮总评

- round-01 的判断得到加强：**fetcher 链路是"多轮审计打磨过的硬面"，stream/registry 周边是"功能已落地但异常路径未打磨的软面"**。本轮两条 P2（cascade guard 全局化、text 协议矩阵矛盾）都是"功能正确路径没问题、组合/异常路径翻车"的形态。
- 值得注意的模式：三份规范文本（契约 doc、discussion 裁定、实现注释）对同一行为给出三种说法（F-10）——在 env 这个"host 契约边界"上，文本漂移的成本比普通模块高，因为 host 实现者只读文档。

## 盲区自评（下一轮建议切入点）

- 未验证 debugger/monitor 对 stream chunk 的拦截是否真的可用（renderer-env.md §8 声称"监控盲区已消除"，仅指调用级 hook，chunk 级监控在 discussion 中被列为"留待后续"，文档未明示这一保留）。
- `formula-data-source-controller` 与 `request-in-flight-registry` 未深读。
- 弱网动态复现（flux-test-server 注入延迟）依然缺失。
