# ARM7 MA2.1 — Round 03：run-history 并发索引更新丢条目（arm6 盲区自评点名区）

- **Date**: 2026-12-05
- **Method**: 信号驱动。本轮信号：arm6 MA2.1 报告盲区自评明确点名"flake-stats/run-history 持久化竞态"未审；逐文件核查 flake-stats（纯计算，无写面）/run-history/run-dir/download-router/bridges 生命周期。
- **Dedup**: arm6 16 项 + round-01/02 十项均未触及本文件。

### [MA2.1R2-09] `runs-index.json` 读-改-写无锁无重试：并发收尾的两次 run 互相丢历史条目，且无自愈

- **文件**: `packages/flux-test-server/src/run-history.ts:239-262`
- **证据片段**:
  ```ts
  // Incrementally upsert into runs-index.json when valid; otherwise rebuild from disk ...
  const existing = readRunsIndex(runsDir);
  const nextEntries = existing
    ? [...existing.filter((e) => e.runId !== runId), toHistoryEntry(record)]
    : scanRunHistoryEntries(runsDir);
  writeRunsIndexAtomic(runsDir, nextEntries, now);
  ```
- **严重程度**: P3
- **现状**: `persistRunHistory` 的索引更新是裸读-改-写（原子单写，但两次并发写基于同一旧快照）。结果目录 `results.json`（per-run 子目录）不丢，但索引 upsert 丢失后**没有任何自愈**：`readRunsIndex` 只在索引文件损坏/版本不符时才走 `scanRunHistoryEntries` 全量重建；丢条目的合法索引会一直被增量 upsert 延续。
- **风险**: 触发面现实存在：`cli.ts:505` 与 `console-server.ts:494` 都在 run 收尾时持久化，默认共享同一 runsDir；两个终端同时跑 CLI、或 CLI 与 console 并行收尾，后写者把先写者的条目整体覆盖掉。下游消费面随即失真：`worker-plan.ts:203` 用 `loadRecentRunRecords` 做历史加权派发（丢的 run 不参与权重）、console 的 flake 窗口分类（`loadRecentRunRecords` → `computeFlakeStats`）会把一个真实 flaky spec 的窗口序列缺一格，`transitions` 判定可从 flake 滑成 transient-red/persistent-red。索引原子写注释"Atomic single-process"只保证单次写原子，未覆盖并发写——注释本身构成轻微文档误导。
- **建议**: upsert 失败后用内容寻址重试（读-合并-写 + `renameSync` 前后比对 mtime），或在丢失检测点（`listRunHistory` 发现磁盘 run 目录不在索引时）触发重建；至少把注释改为"atomic per-write, concurrent writers may lose entries"。
- **误报排除**: daemon 主路径的 `/run` 不写历史（persist 仅 CLI/console 收尾），故非 arm6 006（daemon busy）族；文件写入本身原子，非 torn-read 问题。
- **Confidence**: 确定（逻辑直证）；影响为本地历史数据完整性，故 P3。

## 本轮其余核查（无发现）

- `flake-stats.ts`：纯内存计算，无持久化写面。
- `run-dir.ts`：runId 含毫秒级 startedAt + spec slug，碰撞需同毫秒同 spec 集，实际不可达。
- `download-router.ts`：`disposeTarget`（waiter reject + 目录清理）、`disposeAll`、`syncFrames` 错误吞没均有意设计且闭合；crash 路径 `disposeSpecContext` 覆盖 per-target 清理。
- `bridges.ts`：`disposeBridgeState` 清 uploadDir + router；rebuild 路径（`ensureHealthyBrowser`）先 dispose 旧 bridgeState。
- CDP 帧隔离：`wireSpecCapture` 全部事件经 `isCurrent`（sessionId 相等）过滤（artifacts.ts:283,291,310,323,356,398,410），screencast/网络/console 均无跨会话泄漏；`pendingRequests` ledger 仅收本 session 请求。
- 状态文件 `writeDaemonState`：tmp+rename + 0o600 + 0o700 目录，无 torn read。

## 下一轮切入

最后扫一遍 flux-react 的 dispatcher dispose / 节点级 abort 与 round-01 02（健康分类）的连带面（CLI 层对 `blocked` 错误的处理），若无新高价值发现即收敛。
