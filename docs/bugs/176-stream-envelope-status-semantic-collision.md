# Bug 100: stream envelope `status` 与全局 ApiResponse 语义同名冲突（弱网静默空回复）

- **日期**: 2026-12-10（arm11 MA2.1 发现，R1 修复）
- **严重度**: P1（弱网/离线下 AI 对话被吞成静默空回复：无 toast、无 lastError、turn 以 ok 收尾）
- **状态**: fixed（arm11 R1，回归钉 `apps/playground/src/env/stream-envelope-contract.test.ts`）

## 根因

两份契约对 `status` 字段使用同名不同义：

- `docs/architecture/api-response-envelope.md` 全局约定 `status === 0 = 成功`（fetcher 通道语义）；
- `apps/playground/src/env/stream-impl.ts` 却按 HTTP 语义填充（2xx→`status: 200`，网络错误→`0`），而 `docs/architecture/renderer-env.md` §3.2 宣称两通道"同构"。

消费点 `packages/flux-renderers-ai/src/adapters/ai-connector-factory.ts` 用 `status !== 200 && status !== 0` 判错——网络失败（status=0）恰好落在放行集合内，失败被静默吞掉。

## 修复裁决

方向①：stream envelope **完全对齐** `status===0=成功`（`StreamFetchResult.response` 类型本就是 `Omit<ApiResponse,'data'>`，方向②（HTTP 码分离）会加剧同名不同义）。2xx→`status:0`；非 2xx→`status:<HTTP码>, code:'http-error'`；网络错误→`status:-1, code:'network-error'`；连接期 abort 分离 `code:'aborted'`。契约锚点三处同步（renderer-api.ts 注释、renderer-env.md §3.2、stream-impl 头注释）。

## 同族清扫

stream 通道 10 处错判（含 4 个 mock host `status:200` 假成功）全部收口；fetcher 通道 8 个判定点核对零错判。

## 防回归

`stream-envelope-contract.test.ts`：真实 stream-impl × connector × engine 全链 + mock fetch 注入网络失败，修复前 4 断言红（断网 turn 静默 completed），修复后绿。

## 教训

同一字段名在跨通道契约中的语义必须单向引用同一权威文档；"同构"类措辞在 env 边界上会放大为跨包行为错位（MA2.1 总评）。
