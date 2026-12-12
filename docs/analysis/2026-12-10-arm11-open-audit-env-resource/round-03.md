# arm11 MA2.1 开放式对抗审计 —— Round 03：stream envelope 的 abort 语义与 4xx/5xx body 释放

> 日期：2026-12-10。承接 round-01/02。本轮聚焦 stream-impl 的连接建立阶段错误分类与 body 释放。
> 去重：F-01 报的是 status 语义冲突（0 的含义），本轮 F-13 是同一实现内另一条根因（AbortError 未分类），并入 F-01 的修复面但独立立案。

---

## F-13 [P2] `env.stream` 连接阶段把 abort 报成 `code:'network-error'`：消费方无法区分用户取消与网络失败

- **位置**：`apps/playground/src/env/stream-impl.ts:230-244`（catch 分支对一切 fetch rejection 统一返回 `{ status: 0, code: 'network-error', msg: err.message }`，未区分 `err.name === 'AbortError'`）。
- **是什么**：调用方在发起 stream 前已 abort 的场景（组件卸载竞态、新对话顶掉旧对话），`fetch` 以 AbortError 拒绝，落入 catch → envelope 报 `network-error`。契约（discussion 第 3 轮 Q3.1）只裁定"abort 时 chunks 迭代自然结束"，对**连接建立阶段的 abort 如何在 envelope 里表达**没有裁定，默认实现选择了与网络错误合并。后果：任何想做"网络失败重试 / 用户取消不重试"区分的消费方拿不到信息；与 F-01 叠加后，AI connector 的 `status !== 200 && !== 0` 判定对这三类情况（成功前的 abort、网络失败、以及未来 host 可能的 status-0-成功约定）一视同仁。
- **为什么值得关心**：envelope 是 host 契约面，字段枚举（code 的取值域）从未被任何文档定义——`'network-error'` 是 playground 实现私自发明的字符串， Flux 公共类型里没有 `code` 枚举约束。host 之间、host 版本之间的 code 值域漂移没有任何机制拦住。
- **信心水平**：确定（代码直证）。
- **严重度**：P2（与 F-01 同属"stream envelope 语义未收口"这一根因簇，建议合并修复）。

## F-14 [P3] stream 非 2xx / 无 body 路径不释放 response body：连接归还依赖 GC

- **位置**：`apps/playground/src/env/stream-impl.ts:252-276`（非 2xx 与无 reader 两个分支直接返回空迭代，未 `response.body?.cancel()`）。
- **是什么**：fetch 规范下 response body 未被读完/取消前，底层连接不会归还连接池。高频轮询式 stream 调用打到限流端点（连续 429/503）时，每个失败响应都挂着一个未释放的 body，连接池被占满后后续正常请求也开始排队——弱网 + 限流的组合下表现为"越失败越慢"。fetcher 的 playground 实现是否同样处理未查证（不在本轮范围），但 stream 分支是显式可见的漏点。
- **信心水平**：很可能（fetch 语义为通识；实际触发需要高频失败流）。
- **严重度**：P3。

## 附注（不立案）

- `StreamApiRequest` 已用 `params?: never` 类型钉把"params 必须预烘焙进 url"钉死（`renderer-api.ts:101`），但 `renderer-env.md` §3.2 "自动处理：URL 拼接（query/path 参数）"的表述会误导 host 实现者去实现 params 合并。文档措辞级问题，随 F-01/F-13 的契约收口顺带修正即可。

---

## 本轮总评

- stream envelope 的三个语义洞（F-01 status 相反、F-13 abort 未分类、code 值域无枚举）指向同一件事：**`StreamFetchResult.response` 从落地那天起就没有一次真正意义上的契约评审**——它借用了 fetcher envelope 的形状，但没有继承其语义文档。这是本轮审计最明确的"应该补一次小型 INV-2 式收口"的候选。

## 盲区自评

- fetcher 侧 playground 实现（mock / real）本轮未读，其 `status: 0` 约定与 `code` 取值域是否与 stream-impl 一致未验证。
- blob-download 的 `REVOKE_DELAY_MS = 40_000` 硬编码对大文件慢速下载（>40s 未完成）是否会提前 revoke 未深究（objectURL 在下载开始后 revoke 是否安全取决于浏览器实现，属有趣猜测）。
