# arm8 MA2.2 开放式对抗审计 — Round 01（生命周期追踪者 / 异常路径侦探 / 时序攻击者）

- **日期**: 2026-12-06 · **工作项**: arm8 MA2.2
- **对象**: 提交 `1cbc8e1e9`（R1–R5 修复面）+ `e8083d11c`（record.resume）/ `b7c6c8b88` / `cc2b14be9`（plan 2608）
- **方法**: open-ended-adversarial-review-prompt + workaround-code-smell-audit-prompt（兄弟追踪）
- **去重基线**: `docs/audits/2026-12-05-arm7-MA2.1-infra-core-adversarial.md`（9 项）、`docs/audits/2026-12-05-arm7-MA2.2-security-smell-adversarial.md`（6 项）、arm7-index。只读审计，未改任何代码。

## 发现清单（本轮 7 项：P1×2 / P2×3 / P3×2）

### F-01 [P1] `record.resume` 协议面分裂：schema 18 方法 vs `PROTOCOL_METHODS` 17 方法，无对账门禁

- **位置**: `packages/nop-debugger/protocol/methods.schema.json:703-731` 与 `protocol/fixtures.json:134-140`（methods enum 17→18）vs `packages/nop-debugger/src/protocol/methods.ts:13-33`（`PROTOCOL_METHODS` 仍为 17 项，`ProtocolMethodMap` 无 `record.resume`，`protocol/types.ts` 无 `RecordResumeParams/Result`）
- **是什么**: `e8083d11c` 把 `record.resume` 加进冻结协议 JSON（schema + fixtures，commit 声明"两端逐字节同步"），但 flux 侧运行时声明面（methods.ts 的方法注册表 + ProtocolMethodMap 类型映射 + types.ts 参数/结果类型）完全没有跟上。`codec.encodeRequest('record.resume', …)` 会按 `PROTOCOL_METHODS` 抛 `ProtocolError`——协议 schema 明文允许的方法，本仓 codec 拒绝编码。
- **为什么值得关心**: 这是 workaround-audit J 类"双声明通道"的典型新实例：`methods.schema.json` 的 methods enum 与 `methods.ts` 的 `PROTOCOL_METHODS` 是同一事实的两处声明，`protocol-conformance.test.ts` 只 join 了 fixtures↔schema，从不 join schema↔methods.ts，类型系统与门禁都不拦。面板侧（或未来 Java→flux 互操作方）按协议文档发起 resume 会在 codec 层静默失败。本轮执行时双面已经漂移兑现（17≠18）。
- **信心**: 确定（已逐文件核对）。
- **发现来源视角**: 契约考古学家 + 声明面取证（J 类 declarator/join 协议）。
- **裁定**: 立即修复：methods.ts/types.ts 补齐 `record.resume`；补一条"schema methods enum 与 PROTOCOL_METHODS 集合相等"的对账测试作为门禁。

### F-02 [P1] `recordStatusResult.state` enum 无 GRACE，而 `record.resume` 的存在本身预设 GRACE 态

- **位置**: `packages/nop-debugger/protocol/methods.schema.json` `recordStatusResult.state`（enum: ACTIVE/DRAINING/SEALED/EXPORTED/ABORTED/EXPIRED）vs `recordResumeResult.state`（自由 `type: string`，无 enum）
- **是什么**: commit message 说 resume 语义是"GRACE 态会话在宽限内 resume 回 ACTIVE"——即协议状态机新增了一个 GRACE 态；但 `record.status` 的冻结结果 enum 不含 GRACE（`grep -rn GRACE packages/nop-debugger` 全仓零命中）。同时同一 commit 里 `recordResumeResult.state` 用自由字符串而不是与 `recordStatusResult` 同步的 enum——同一次提交内部就出现两种声明粒度。
- **为什么值得关心**: 两种故障模式都成立：(a) 若 Java 网关在宽限期真实处于 GRACE 并照实回报 `record.status`，schema 校验直接拒绝（冻结协议里合法状态报不出来）；(b) 若网关被迫把 GRACE 报成别的值，resume 的前置条件在协议层不可观测，客户端无法判断"能否 resume"。`recordResumeResult.state` 的自由字符串则是漂移温床——Java 端可以回任何字串，flux 端永远校验通过。
- **信心**: 很可能（flux 侧无 GRACE 概念是确定的；Java 端实际实现是否引入 GRACE 超出本仓可见范围，但 protocol 的 resume 语义注释已自证该态存在）。
- **发现来源视角**: 契约考古学家（同一 commit 内互相矛盾的声明面）。

### F-03 [P2] R2-01 修复只收口 `listen()`：`attachToServer` 路径无 token 维度，Origin 姿态两路分叉（arm7 P2-MA2.1R2-05 修复残差兄弟）

- **位置**: `packages/flux-test-server/src/gateway.ts:88-118`（attachToServer：仅 Origin==Host 相等，无 token 选项，签名根本不接收 options）vs `gateway.ts:129-168`（listen：verifyClient 里 loopback 白名单 + token 校验）
- **是什么**: `1cbc8e1e9` R1 的 P1-MA2.1R2-01 修复把 per-gateway token 加在 `listen()` 的 verifyClient 里；同族的 `attachToServer` 升级路径（console-server.ts:455 在用）没有接收 token 的通道，也没有 loopback 校验。且 `listen()` 里注释声称"daemon main path must match attachToServer's Origin posture"，实际两路姿态不同（loopback 白名单 vs host 严格相等）。
- **为什么值得关心**: arm7 MA2.1 的 P2-MA2.1R2-05（host 相等可被 DNS rebinding 绕过）在本轮 live code 复核仍原样存在——它登记在 arm7-index 的 deferred 区，但 R2-01 修复做"凭据维度"收口时把唯一能一次性治好两条路径的机会只用在了一条上。任何未来宿主复用 `attachToServer` 暴露 kernel 面 gateway，会静默回到无凭据姿态（正是 P1-MA2.1R2-01 描述的可顶替攻击面）。这是修复面的"同族站点未同步修复"。
- **信心**: 确定（代码级直证；arm7 已登记 05，本条为其新增"修复残差"维度）。
- **发现来源视角**: 生命周期追踪者（同一防御机制的两个实例，只销毁了一个）+ 兄弟追踪。

### F-04 [P2] quick-edit `$slot.record` 整体更新路径未同步 changedPaths 发布——V5 cancel 修复的同族漏点

- **位置**: `packages/flux-renderers-data/src/table-renderer/use-row-quick-edit-draft.tsx:150-157`（对照已修复的 `cancelEditing`，同文件 :211-228）
- **是什么**: V5 修复给 `cancelEditing` 补了"publish 每个被回滚字段"的逻辑，理由（注释原文）是"field-level subscribers listen on their own paths — publish every reverted field, not just `$slot.record`"。但同文件上方的 `update` 回调里 `path === '$slot.record'`（外部整体重放 record 对象）的分支依旧只 publish `['$slot.record']`，不逐字段 publish——按修复自己的因果模型，这条路径上字段级订阅者同样会停留在旧值。
- **为什么值得关心**: 修复只治了被发现的那条症状路径（cancel），没有把"字段级订阅需要字段级发布"上升为该 hook 的不变量。任何通过 `$slot.record` 整体写入的更新（schema 动作、外部刷新重放）都会复现"编辑器显示陈旧值"。根因（发布粒度与订阅粒度不匹配）仍在。
- **信心**: 很可能（因果模型由修复注释自证；`$slot.record` 整体写入路径的实机触发未复现）。
- **发现来源视角**: 兄弟追踪（同文件同根因第二站点）。

### F-05 [P2] plan 2608 span 归属查询是单发快照：span 迟到永不呈现，且 fetch-effect 双副本

- **位置**: `packages/nop-debugger/src/panel/gateway-failure-attribution.tsx:20-36`、`panel/gateway-lanes.tsx:11-35`
- **是什么**: 两个组件各自在 `(gateway, interactionId, snapshotState)` 变化时**单次** `spansQuery`，catch 后置 null 静默不渲染。服务端 span 恰恰是"节点失败后才可能完成"的数据（FT5.2 的动机就是异步归因）；失败瞬间查询多半拿不到 span 或拿到空集，此后组件不再重查——归因区块在该用例下永久空白，用户无从区分"无服务端归因"与"还没到"。另外两组件的 fetch-effect 约 17 行逐字节同构（H 类双副本，均为本次新造）。
- **为什么值得关心**: 静默降级（无连接/查询失败不渲染）本身是合理防御，但"空结果 + 不再重试"叠加后，该功能在其目标场景（失败后归因）大概率静默失效，且观测不到（没有"span 未到"占位）。时序攻击者视角：事件以"节点失败 → span 迟到"这个**预期顺序**到达时功能即失效。
- **信心**: 很可能（组件行为确定；实际 span 到达时序取决于 Java 网关）。
- **发现来源视角**: 时序攻击者 + 异常路径侦探。

### F-06 [P3] token 修复给 gateway 新增主动关闭码（4003/403），kernel 无 onclose 处理，runner attach 报告仍报 gatewayConnected=true

- **位置**: `packages/flux-test-driver/src/kernel.ts:164-191`（connectGateway 构造即返回 true，无 close 监听）+ `packages/flux-test-server/src/gateway.ts:281-287`（新增 4003 targetId mismatch）、`:148-154`（403 token）
- **是什么**: R1 修复引入了"gateway 会在握手后主动关连接"的两种新失败模式；kernel 侧 WebSocket 没有 close/error 监听，`connectGateway` 同步返回 true，runner 的 attach-status 报告（WT1，注释自述用途是"annotate degraded specs"）将把实际已被立即关闭的会话标成 `gatewayConnected: true`。日志流（startLogEmit）静默空转。
- **为什么值得关心**: 修复让失败更早发生（好事），但失败不可观测（坏事）——调试者看到的是"command tree 空了"而不是"握手被拒"。属旧问题（无 close 处理）被新失败模式激活的新实例。
- **信心**: 确定（代码路径直证）。
- **发现来源视角**: 异常路径侦探。

### F-07 [P3] plugin-loader 模块级缓存无逐出路径；跨 job 复用同一 plugin 实例（含其可变内部状态）

- **位置**: `flux-guide/scripts/delivery/plugin-loader.mjs:9,32`
- **是什么**: `pluginLoads` 是模块级 Map，只在进程死亡时销毁。修复（id+realpath 键 + 命中后 verifyContract）解决了"同 id 不同实现"的错配，但有意让同 id+同路径的多 job 复用**同一**工厂产物实例——plugin 模块内的可变单例状态（计数器、注册表、memo）会在 job 之间泄漏；且单 worker 长寿场景下 Map 无界增长。
- **为什么值得关心**: 生命周期追踪者视角：创建的复用关系没有对应的隔离/逐出机制。当前 locked input tree 保证同路径同内容，风险被输入树契约兜住——一旦"rename migration"类场景再次扩大（同 realpath 不同内容在锁定树上不可能，但同 id 不同 hooks 声明已可发生，verifyContract 只重验形状不重验状态），状态泄漏面会先于任何人注意而扩大。
- **信心**: 有趣的猜测（现约束下无 live 错误行为，属设计余量评估）。
- **发现来源视角**: 生命周期追踪者。

## 未报候选（主动排除）

- **ChartRenderer 同步测宽 + window resize 兜底**（`chart-renderer.tsx:74-124`）：ref 回调同步测量 + RO + window resize 三通道互补，清理路径完整（observer.disconnect / removeEventListener 均在 effect cleanup）；occluded webview 场景 getBoundingClientRect 仍有布局宽度，修复逻辑自洽。不报。
- **inline-edit cancel 的 changedPaths 漏"saved 有而 draft 无"的键**：`record` 变化会经 effect 重置双 ref，该窗口实际不可达。不报。
- **daemon-server close 生命周期**（gateway.close / unwireGateway / disposeBrowser 均有路径，TDZ 窗口不可达）：不报。
- **F-04 若 `$slot.record` 整体写入在生产 schema 中无调用方**：降级为设计余量项；本轮按"hook 契约自证"保留 P2，后续可复核 quickEdit body 的实际用法再定级。
