# arm11 R1 — stream envelope `status` 语义统一修复报告（P1-MA2.1-001 / MA2.1 F-01）

> 日期：2026-12-10 · 执行：R1 修复 agent · 依据：`docs/audits/2026-12-10-arm11-MR1.0-adjudication.md` §一 R1 行 + `docs/audits/2026-12-10-arm11-MA2.1-open-audit-env-resource.md` F-01 · 状态：完成（先红后绿）

## 1. 修复裁决

**方向①：stream envelope 完全对齐全局 `status===0=成功` 语义。**

理由（择一裁决记录）：

- `StreamFetchResult.response` 类型上就是 `Omit<ApiResponse, 'data'>`（`packages/flux-core/src/types/renderer-api.ts:123`），与 fetcher 共享同一形状，不存在引入第二套码域的类型空间。
- 方向②（`{httpStatus, code}` 分离码域）会在同一字段名上再添一套解释，加剧 MA2.1 批评的"同名不同义"病根本身。
- `docs/architecture/api-response-envelope.md` 已明示 `status` 允许 HTTP 错误映射（`0=成功, -1=失败, 400/401/403/404/408=HTTP错误映射`），非 2xx 的 HTTP 码直接落进 `status` 即符合全局约定，无需新码域。

统一后码域（写进 `renderer-api.ts` 类型注释 + `renderer-env.md` §3.2 + `stream-impl.ts` 头注释，三处锚点同步）：

| 场景                         | `status`                | `code`            | `msg`          |
| ---------------------------- | ----------------------- | ----------------- | -------------- |
| HTTP 2xx 成功                | `0`（唯一成功值）       | —                 | —              |
| HTTP 非 2xx                  | `<HTTP 码>`（错误映射） | `'http-error'`    | statusText     |
| 连接级网络错误（DNS/断网等） | `-1`                    | `'network-error'` | fetch 错误消息 |
| 连接期 abort                 | `-1`                    | `'aborted'`       | abort 错误消息 |

附带收口 MA2.1 F-13 的一半：连接期 abort 从 `code:'network-error'` 分离出 `code:'aborted'`（F-13 的 envelope 表达部分；消费方区分语义仍属 Deferred 区，未扩 scope）。

## 2. 先红证据

新增 `apps/playground/src/env/stream-envelope-contract.test.ts`（5 用例，playground 层——缺陷本体层：真实 `stream-impl` × 真实 connector × 真实 engine 全链）：

| #   | 用例                           | 红·失败断言                                                                                         |
| --- | ------------------------------ | --------------------------------------------------------------------------------------------------- |
| 1   | 网络失败 envelope 非零 status  | `expected +0 to be -1`                                                                              |
| 2   | connector 对网络失败显式拒绝   | `promise resolved "undefined" instead of rejecting`（放行空 generator，即静默空回复的直接机制）     |
| 3   | 非 2xx HTTP 失败显式拒绝       | 修测试形状后为钉（401 路径修复前后均抛错，仅错误消息格式随修复变化）                                |
| 4   | 2xx 成功映射 envelope status 0 | `expected 200 to be +0`                                                                             |
| 5   | engine turn 终态               | `expected 'completed' to be 'error'` —— **缺陷本体现症直证：断网注入下 turn 以 completed 静默收尾** |

红运行输出（修复前，vitest run）：`1 failed (1)` / `Tests 4 failed | 1 passed (5)`。

## 3. 修复内容

| 文件                                                                 | 变更                                                                                                                                                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/playground/src/env/stream-impl.ts`                             | 成功路径 `status: response.status(200)` → `status: 0`；非 2xx `code: String(status)` → `'http-error'`；网络错误 `status: 0` → `status: -1`；abort 从 network-error 分离出 `code:'aborted'`；头注释同步码域表 |
| `packages/flux-renderers-ai/src/adapters/ai-connector-factory.ts:59` | 判定 `status !== 200 && status !== 0` → `status !== 0`（唯一成功值）；错误消息带 `status=` / `[code]` / msg；附注释指向 F-01                                                                                 |
| `packages/flux-core/src/types/renderer-api.ts`                       | `StreamFetchResult` 类型注释补码域契约（"不得用 HTTP 200 语义判定"）                                                                                                                                         |
| `docs/architecture/renderer-env.md` §3.2                             | 错误模型行重写：`status===0` 唯一成功值 + 失败码域表 + 日期注记                                                                                                                                              |

修复路径到用户可见失败的链路：connector `status !== 0` 抛错 → engine `runOnce` catch（`create-engine.ts:570`）写 `state.lastError`（非 abort 时）→ turn 终态 `kind:'error'` / `requestState:'error'` → error-state 消费者（error bubble）可见。abort 路径保持静默（engine `aborted` 分支：`kind:'aborted'`、不写 lastError）。

## 4. 同族清扫表（全仓 stream/socket/fetcher envelope `status` 判定点）

grep 模式：`response.status !== 200` / `=== 0` / `!== 0` / `=== 200`，覆盖 `packages/*/src` + `apps/playground/src`。

| 文件:行                                                                               | 通道                                                     | 判定语义                                    | 处置                                                                                                                                    |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/flux-renderers-ai/src/adapters/ai-connector-factory.ts:59`                  | stream                                                   | 旧：`!==200 && !==0`（放行网络失败）        | **修复**（本缺陷）                                                                                                                      |
| `apps/playground/src/env/stream-impl.ts:237-266,304`                                  | stream 生产者                                            | 旧：HTTP 语义                               | **修复**                                                                                                                                |
| `apps/playground/src/ai/mock-ai-env.ts:145`                                           | stream mock                                              | `status:200`（旧语义假成功）                | 改 `status:0`                                                                                                                           |
| `apps/playground/src/ai/tool-mock.ts:77`                                              | stream mock                                              | `status:200`                                | 改 `status:0`                                                                                                                           |
| `apps/playground/src/ai/coverage-connectors.ts:56/75/98`                              | stream mock                                              | `status:200`（成功）/`500`（失败）          | 成功改 `status:0`；`500` 为非零失败两语义下行为一致，保留                                                                               |
| `packages/flux-renderers-ai/src/__tests__/ai-test-support.tsx:118/143`                | stream mock（喂给 connector）                            | `status:200`                                | 改 `status:0`                                                                                                                           |
| `packages/flux-renderers-ai/src/adapters/__tests__/ai-connector-factory.test.ts`      | 测试                                                     | cannedStream 默认 `200` / `/HTTP 401/` 断言 | 默认改 `0`；断言改 `/status=401/`                                                                                                       |
| `packages/flux-core/src/utils/env-stream-socket.test.ts:25/210`                       | 测试                                                     | `status:200`                                | 改 `status:0`                                                                                                                           |
| `apps/playground/src/env/stream-impl.test.ts:234/269`                                 | 测试                                                     | 2xx→期望 200；网络失败→期望 `status:0`      | 分别改 `0` / `-1`                                                                                                                       |
| `packages/flux-runtime/src/async-data/request-runtime.ts:436`                         | fetcher                                                  | `status===0`                                | 核对一致，无需改                                                                                                                        |
| `packages/flux-runtime/src/runtime-action-helpers.ts:372/388/407`                     | fetcher                                                  | `!==0`                                      | 核对一致                                                                                                                                |
| `packages/flux-renderers-content/src/markdown.tsx:65`                                 | fetcher                                                  | `!==0`                                      | 核对一致                                                                                                                                |
| `packages/flux-xlang-debug/src/assembly/compile-service.ts:36`                        | fetcher                                                  | `!==0`                                      | 核对一致                                                                                                                                |
| `packages/nop-debugger/src/adapters.ts:230/253`                                       | fetcher monitor                                          | `===0`                                      | 核对一致                                                                                                                                |
| `packages/flux-renderers-scheduling/src/barcode-input/utils/prepare-wasm-utils.ts:28` | fetcher（经 `barcode-input.tsx:207` 包装 `env.fetcher`） | `===0`                                      | **语义正确**（fetcher 通道）；附注：`lastErr` 消息 `HTTP ${status}` 对网络失败路径（status 未定义场景）措辞不准，非语义缺陷，未扩 scope |
| `packages/flux-runtime/src/async-data/request-runtime.ts:150`（stopWhen 缺省）        | fetcher                                                  | `result.status === 0`                       | 核对一致                                                                                                                                |

结论：stream 通道生产者/消费者/mock 共 10 处同型错判全部收口；fetcher 通道 8 处判定点全部已是全局语义，零同型错判。socket（`openSocket`）无 envelope `status` 面（F-03 headers 问题属 Deferred 区，未动）。

## 5. 绿证据与测试清单

| 套件                                                       | 结果                       |
| ---------------------------------------------------------- | -------------------------- |
| `apps/playground` vitest `src/env/`（含新契约测试 5 用例） | 3 files / 36 tests 全绿    |
| `apps/playground` 全量 vitest                              | 71 files / 681 tests 全绿  |
| `pnpm --filter @nop-chaos/flux-renderers-ai test`          | 107 files / 878 tests 全绿 |
| `pnpm --filter @nop-chaos/flux-core test`                  | 62 files / 876 tests 全绿  |
| `pnpm --filter @nop-chaos/flux-renderers-ai typecheck`     | 通过                       |
| `pnpm --filter @nop-chaos/flux-core typecheck`             | 通过                       |
| `pnpm --filter @nop-chaos/flux-playground typecheck`       | 通过                       |

未执行 e2e（缺陷回归面已由 playground 全链单测覆盖；e2e 弱网注入通道见 §6）。未 git commit（按任务指示）。

## 6. MA2.1 盲区自评建议评估

MA2.1 自评指出"动态复现缺失：F-04/F-05/F-10 立项须先配弱网注入用例"。本 R1 已交付的回归测试即 F-01 的弱网注入用例（mock fetch 注入 `TypeError: Failed to fetch` 网络失败，全链断言 turn 终态），F-01 不再需要额外交付注入用例。F-04（cancel-relaunch 活锁）/F-05（停滞看门狗）/F-10（text×json chunk 分片）各自仍需按其缺陷本体另配注入用例（延迟挂起/包分片 byte provider），建议维持"先配用例再立项"门槛。`stream-envelope-contract.test.ts` 的 mock-fetch 注入模式可作为这三个 Deferred 项立案时的注入用例模板。

## 7. 范围纪律

- 未修改 roadmap / arm11-index.md（状态回填留给主 agent）。
- 未触碰 performance-table / dialog-edit-locality WIP 面。
- 未 git commit。
