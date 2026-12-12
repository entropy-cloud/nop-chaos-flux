# arm11 MA2.1 开放式对抗审计 —— Round 01：RendererEnv host 面（fetcher/stream/openSocket/polling）资源生命周期与网络退化

> 日期：2026-12-10。执行依据：`docs/skills/open-ended-adversarial-review-prompt.md`。
> 本轮起步视角：资源泄漏侦探 + 弱网/离线用户。
> 去重背景：arm8 lifecycle 只扫 R1–R5 修复 diff（debugger gateway socket）；arm10 scale-failure 已报 `cancel-previous` 去重键碰撞（stableStringify）与 `stopWhen` 抛错杀死轮询链。本轮不重复上述两条；本轮发现的轮询问题是**另一条**（interval × cancel-previous 的弱网 livelock），根因与影响面均不同。

---

## F-01 [P1] stream 连接级失败的 envelope 语义与 fetcher 相反，网络错误被 AI connector 吞成"静默空回复"

- **位置**：
  - 契约声明 `docs/architecture/renderer-env.md` §3.2（"连接级元信息（与 fetcher envelope 同构，无 data）"）
  - `packages/flux-runtime/src/async-data/request-runtime.ts:436`（fetcher 侧：`const isOk = response.status === 0;` —— status 0 = 业务成功）
  - `apps/playground/src/env/stream-impl.ts:233-244`（stream 侧：网络错误 → `status: 0, code: 'network-error'`；成功 → `status: 200`）
  - `packages/flux-renderers-ai/src/adapters/ai-connector-factory.ts:54`（`if (response.status !== 200 && response.status !== 0)` → throw）
- **是什么**：两套 envelope 的 `status` 语义相反。fetcher 的 ApiResponse 走业务码约定（status 0 = 成功，HTTP status 塞在别处）；playground 的 stream 实现走 HTTP 约定（200 = 成功，0 = 网络错误）。owner doc 宣称两者"同构"，实际是**同名不同义**。AI connector 的 `!== 200 && !== 0` 判定正好把"网络失败（status 0）"当成合法情况放行：DNS 失败/断网时 `env.stream` 返回 `status: 0` + 空 chunks generator，connector 不抛错，engine `runOnce` 的 for-await 立即自然结束，`firstChunkReceived === false` → vacuous assistant 残留被 `commitOrDropResidue` 删除 → **turn 以 `kind: 'ok'`、无 finishReason 收尾**。用户在弱网/离线下发起 AI 对话，看到的是消息静默消失（无 toast、无 lastError、无重试提示）。
- **为什么值得关心**：这是 host 面两条主干 IO 通道在同一个字段名上的语义冲突，任何新写 stream host 实现或 stream 消费方都要重新猜一遍 0 是成功还是失败；而当前唯一的生产消费者（AI connector）已经在 0 上猜错方向，把连接失败变成 UX 静默失败。修复方向：(a) 契约层明确 stream envelope 的 status 语义（建议与 fetcher 对齐或明确 HTTP 语义），(b) connector 对 `status === 0 && code === 'network-error'` 显式抛错。
- **信心水平**：确定（全部为代码直证路径，无推测环节）。
- **严重度**：P1（跨包契约漂移 + 当前错误行为；未到 P0 因为不涉及数据损坏/安全，但属"当前错误行为"边缘，建议尽快立案）。
- **发现来源视角**：契约考古学家（同名异义）+ 弱网用户。

## F-02 [P2] `createChunkGenerator` 无 try/finally：消费方提前退出 for-await 时底层 HTTP 流永不关闭

- **位置**：`apps/playground/src/env/stream-impl.ts:86-178`（generator 本体）、`:278-302`（abort listener 与 reader 生命周期）；对照 `docs/discussions/2026-07-21-env-stream-and-websocket-extension.md` 第 3 轮裁定第 7 条（"abort 时关闭底层 stream (reader.cancel())"——只覆盖了 abort 路径，未覆盖 consumer 提前退出路径）。
- **是什么**：generator 内没有任何 `finally { reader.cancel() }` 形态的清理；reader 的关闭只系于两条路径：(a) `ctx.signal` abort listener 触发 `reader.cancel()`；(b) 自然读完 EOF。当消费方通过 `break` / `.return()` 提前终止迭代（AsyncIteratorClose 会终结 generator，但不执行任何清理块——因为没有），`reader` 保持打开：HTTP 连接与 response body 持续占用，直到服务器主动断开（SSE 场景可能几分钟都不关）。当前 AI engine 消费循环没有提前 break（只在 abort 时 break，abort 有 listener 兜底），所以今天未爆；但契约层的 `chunks: AsyncGenerator<T>` 是公共面，任何"取满 N 个 chunk 就停"/"收到 finishReason 就停"的合法消费模式都会踩中。
- **附带**：自然完成路径上 `abortListener` 从不被移除（`onAbort` 只在"循环顶先看到 aborted"这一支才执行；abort 实际触发时走 `reader.cancel()` → `readChunk` resolve done → generator return，`onAbort` 不执行）。listener 是 `{ once: true }`，单条泄漏有限；但若 host 复用长生命周期 signal（页面级 scope signal），每次 stream 调用都在同一 signal 上累积一个永不清除的 listener。
- **为什么值得关心**：这是 env.stream 抽象层承诺"abort 语义统一"后留下的第三个未成对资源（connection、reader、listener 三者只有 abort 一条配对路径）。10x 使用密度下（多 AI 对话 + 日志流页面）连接池耗尽/移动端电量问题是典型后果。
- **信心水平**：确定（generator 无清理块为代码直证；实际连接保持时长取决于服务器行为，很可能）。
- **严重度**：P2（真实维护成本 + 潜在高概率回归：下一个提前退出的消费者必然踩中）。

## F-03 [P2] playground `openSocket` 默认实现静默丢弃 `options.headers`——契约承诺的鉴权通道无实现无告警

- **位置**：契约 `packages/flux-core/src/types/renderer-api.ts`（`WebSocketOptions.headers?: Record<string, string>`）与 `docs/architecture/renderer-env.md` §3.3；实现 `apps/playground/src/env/socket-impl.ts:106-124`（`openSocket` 只消费 `protocols` 与 `signal`，`headers`/`binaryType` 中 headers 完全未读）。
- **是什么**：接口契约声明 headers 是 `WebSocketOptions` 的一等字段，host 责任表也承诺"代理浏览器原生 WebSocket"。但浏览器 `WebSocket` 构造器本身不支持自定义 header——playground 默认实现选择**静默忽略**而非报错或告警。依赖 headers 做鉴权（`Authorization: Bearer ...`）的 schema 作者在 playground 上会得到一个不带鉴权头的连接，服务器侧表现为 401/匿名会话，客户端侧表现为 onclose(1006)，无任何一方提示"header 被丢了"。
- **为什么值得关心**：capability check 语义只覆盖"字段是否存在"，不覆盖"字段是否兑现"。这是 host 默认实现与接口契约之间的静默违约；至少应在实现内 `console.warn` 或在契约文档标注"浏览器 host 下 headers 不生效，鉴权请走 URL token / subprotocol"。
- **信心水平**：确定（代码直证）。
- **严重度**：P2（契约漂移，诊断成本高——失败形态在两跳之外）。

## F-04 [P2] 轮询 × `cancel-previous`（默认 dedup）在弱网下的 cancel-relaunch 活锁：interval < 请求延迟时数据永远发布不出去

- **位置**：`packages/flux-runtime/src/async-data/api-data-source-controller.ts:62-79`（schedulePoll）；`api-data-source-controller-runtime.ts:215-227`（in-flight 时 `cancel-previous` → `mutable.abortController?.abort(); return DEFERRED_RUN`）；`:515-517`（finally `relaunchPendingRefresh`）。
- **是什么**：dedup 默认 `cancel-previous`（`api-data-source-controller-state.ts:35`）。当轮询间隔小于网络往返延迟（弱网、慢后端），每个 poll tick 到来时上一个请求仍在途 → 新 runRequest abort 旧请求 → 返回 deferred → 旧请求 settle 的 finally 里 `relaunchPendingRefresh()` 立即发起新请求 → 下一个 tick 再 abort……无限循环。后果：该数据源**永远没有任何一次请求活着走完**，data 永不发布，状态机在 fetching/aborted 间抖动，每 tick 都真实消耗一次连接（服务器侧看到的全是半途夭折的请求）。与 arm10 已报的"stopWhen 抛错杀死轮询"互为镜像：那边是"轮询死了"，这边是"轮询活着但永远空转"。两条路径都没有 backoff 或"让在途请求至少活过一个完整周期"的保护。
- **为什么值得关心**：dashboard/监控类页面是轮询的主要使用场景，也正是弱网/高延迟最常发生的地方；schema 作者无法从 UI 上分辨"数据没变"和"数据永远来不了"。修复方向：in-flight 时 tick 直接跳过（等当前请求结束后由既有 finally 链排下一轮）、或对同一源连续 N 次 superseded 后升格为 `ignore-new`。
- **信心水平**：很可能（代码路径确凿；触发条件 interval < RTT 在真实弱网下常见，但未做动态复现）。
- **严重度**：P2。

## F-05 [P2] stream 通道无任何超时/停滞看门狗：fetcher 有 withTimeout，流式请求 stall 时 UI 无终态

- **位置**：`packages/flux-runtime/src/async-data/request-runtime.ts:125-177`（`executeRequestWithControl` 只服务 fetcher 路径：timeout/retry/control 全链）；stream 契约 `StreamApiRequest`（`renderer-api.ts`）无 timeout 字段；消费方 `flux-renderers-ai/src/engine/create-engine.ts:404-543`（runOnce 消费循环依赖 generator 结束/抛错才落终态）。
- **是什么**：fetcher 路径有完整的 timeout + retry + shouldStop 编排；stream 路径完全没有对应物。弱网典型形态——连接建立成功（2xx）后 TCP 停滞（无数据、无 FIN）——会让 `reader.read()` 永久挂起：AI 侧 assistant 停在 `loading:true` / `processingState:'completing'`，无 lastError，直到用户手动 abort。SSE 心跳注释帧能缓解检测，但 playground 实现把无 `data:` 的帧直接跳过，也不做"N 秒无 chunk 判死"。
- **为什么值得关心**：断流终态缺失是"弱网用户"视角下最痛的一类失败——不是报错，而是永远转圈。至少 engine 层（或 env.stream 契约层）需要一个可选 stall timeout；现状是契约里连挂载点都没有。
- **信心水平**：很可能（代码直证"无超时路径"；"TCP 停滞不报错"是网络层通识，未在本仓复现）。
- **严重度**：P2。

## F-06 [P3] `socket-impl` abort listener 关闭后不移除；`onerror` 把原始 DOM 事件当 `error` 透传

- **位置**：`apps/playground/src/env/socket-impl.ts:114-121`（abort listener `onAbort` 注册后无任何移除路径，连接正常 close 后仍挂在 signal 上）；`:83-85`（`connection.onerror?.({ type: 'error', error: err })` 中 `err` 是原生 DOM `Event` 对象而非 Error/结构化信息）。
- **是什么**：与 F-02 附带问题同族的监听器不成对；以及结构化 event 契约里 `error: unknown` 在默认实现里退化为"不可序列化的 DOM Event"，消费方（如 xlang-debug-client 对 error 的日志化）拿到的调试信息为零。单独危害小，合并立案。
- **信心水平**：确定（代码直证）。
- **严重度**：P3。

## F-07 [P3] `industrial-adapter` 重连回调内 `env.openSocket` 同步抛错会以未捕获异常形式打断重连链

- **位置**：`packages/flux-renderers-3d/src/data-source/industrial-adapter.ts:78`（connect 直接调用）、`:98`（openSocketConnection 在 ReconnectionManager timer 回调内调用）；`reconnection-manager.ts` timer 回调无 try/catch。
- **是什么**：浏览器 `new WebSocket('bad-url')` 会同步抛 `SyntaxError`。connect() 路径该异常直接冒给调用方（可接受）；但重连 timer 回调路径（ReconnectionManager `timer(() => ...)` 内）抛出后：`pendingTimer` 已清、`retryCount` 已自增，异常无人接 → 该连接的重连链**静默终止**（不重连、不 onGiveUp、无 onError），3d 画面的数据通道从此无数据且无诊断。
- **为什么值得关心**：网络退化场景恰恰是 invalid-url 之外的"环境性失败"高发期；把一次同步抛错升级为"永久失联且无诊断"与该适配器自己声明的"耗尽诊断"目标（onGiveUp）相悖。
- **信心水平**：确定（代码路径直证；invalid url 是否真实出现取决于 schema 输入，很可能）。
- **严重度**：P3。

## F-08 [P3] `resolvedDictCache` 达 64 上限时整表 `clear()`：一次批量表单渲染即可把热字典缓存全量击穿

- **位置**：`packages/flux-renderers-form/src/renderers/use-dict-options.ts:81-90`（`if (byDict.size >= RESOLVED_DICT_CACHE_LIMIT) { byDict.clear(); }`）。
- **是什么**：缓存上限策略是"满了全清"而非 LRU/逐出最旧。超过 64 个不同 dict 的复杂页面，或动态表单反复挂载不同 dict 字段时，每次越限都会把所有已解析字典打回网络重取——恰好发生在用户正在交互的渲染路径上。顺带：该缓存 key 为 `(loadDict 函数身份, dictName)`，不含 locale——依赖 host 通过更换 loadDict 身份表达 locale 切换才正确，契约上 `loadDict(name)` 无 locale 参数，跨 host 容易做出"locale 切了字典不换"的实现。
- **信心水平**：确定（clear 行为）；locale 部分为有趣猜测（取决于 host 约定）。
- **严重度**：P3。

---

## 本轮总评

1. **stream/openSocket 是 env 面上生命周期配对最薄弱的区域**：fetcher 路径经过多轮审计已高度工程化（dedup、timeout、retry、dispose 全链），而 2026-07 才落地的 stream/openSocket 只有"abort 一条"配对路径，且唯一生产消费者已经踩中 envelope 语义错位（F-01）。建议把"stream/socket 的资源三方（connection/reader/listener）配对 + envelope status 语义"作为一次专项收口。
2. **轮询的弱网行为值得一次语义裁定**：F-04（cancel-relaunch 活锁）与 arm10 已报的 stopWhen 死亡共同构成"轮询在异常路径下要么死要么空转、都无 backoff"的完整图景。
3. **契约文档的"同构/同形"措辞在制造语义错觉**：renderer-env.md 多处用"同构"描述 fetcher↔stream envelope，实际 status 语义相反——文档层面的一个词放大成了跨包的行为错位。

## 盲区自评（下一轮建议切入点）

- 未覆盖：`request-in-flight-registry` / `source-registry` 的跨 owner 生命周期（本轮只看了 controller 内部）；`loadPage` 预编译缓存链；debugger 包对 stream/socket 的 decorator 拦截面（monitor 盲区声称已解决，未验证 chunk 级）。
- 未覆盖：flux-renderers-ai 之外是否有第三个 stream 消费方（grep 结果只有 3d/xlang/ai，已粗扫，但 xlang-debug-client 的重连/心跳细节未深读）。
- 动态复现缺失：F-04/F-05 均为静态推演，未用 flux-test-server 做弱网注入验证。
