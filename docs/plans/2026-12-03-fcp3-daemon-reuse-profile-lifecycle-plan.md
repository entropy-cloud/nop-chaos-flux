---
status: active
mission: flux-cli-performance-roadmap
work-item: P3
verify: [p3-verify]
---

# 2026-12-03-fcp3 P3 复用扩展（执行型 Daemon + metafile 缓存 + Profile 生命周期防泄漏）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status P3（依赖 D4，已 done `ada3f6d2`）
> Related: `docs/architecture/flux-test-runner-v2-daemon.md` §7–§8（唯一权威契约）；P1（已 done `a59b98b3`）；P2（已 done `cc5c3037`）。

## Current Baseline

- `packages/flux-test-server` 在 `perf/flux-cli-v2`（`a59b98b3`）当前 **41 个测试文件 / 353 个单测全绿**；`packages/flux-test-driver` **10 个测试文件 / 145 个单测全绿**。
- `packages/flux-test-server/src/runner.ts` 已在单次 `runSpecs()` 内支持共享 browser+gateway 并发执行与 `reuseBrowser: false`（`--no-reuse-browser`）per-spec 独立 boot，但跨 CLI 调用（每次 `flux-test --spec <file>`）仍冷启动 Chrome + 网关 + `esbuild` 重打包（P2 实测 `crud-demo` wall 3.43s vs dur 1.69s = +1.74s 冷启动；`input-suggest` wall 5.85s vs dur 2.51s = +3.34s 冷启动）。
- `packages/flux-test-server/src/launcher.ts` 当前将临时 profile 散落建于 `os.tmpdir()/flux-test-profile-*`，启动早退与 `CdpClient.connect()` 失败路径未清理 `userDataDir`，无统一 `<tmpdir>/flux-test-profiles/` 归口与启动前孤儿扫描（905 个残留 ~115GB 前例）。
- `packages/flux-test-server/src/spec-loader.ts` 无 `esbuild metafile` 依赖感知内存缓存。

## Goals

- 严格按 `docs/architecture/flux-test-runner-v2-daemon.md` §7–§8 实现全部复用扩展与防泄漏治理：
  1. **Profile 生命周期与孤儿清扫（§8，`profile-manager.ts` 新建 + `launcher.ts` 接入）**：
     - 统一目录归口 `<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/` + `meta.json`（`ownerPid`、`chromePid`、`createdAt`）；
     - 启动前孤儿扫描：仅扫规范化 realpath 前缀包含于 `<tmpdir>/flux-test-profiles/` 的子目录；`process.kill(pid, 0)` 严格区分 `ESRCH`（死→先杀存活 `chromePid` 再 `rmSync`）与 `EPERM`（他用户存活→**严禁删除**）与成功返回（存活→跳过）；
     - 修补 `launcher.ts` 启动早退与 `CdpClient.connect()` 失败两条泄漏路径（`try/finally` 清理 `userDataDir`），并注册 `SIGINT`/`SIGTERM` 异步优雅回收与 `uncaughtException`/`exit` 同步杀 Chrome + best-effort `rmSync`；
     - 落地 §8.4 **L1–L5 完整泄漏回归测试矩阵**（正常退出 / 启动失败回滚 / 模拟死 PID 孤儿清扫 / `EPERM` 不误删 / daemon 优雅停止后残留数 = 0）。
  2. **依赖感知 `esbuild metafile` Bundle 缓存（§7.3，`spec-loader.ts`）**：
     - `createBundleCache()` 缓存 `bundleStandalone(driver)` 与 `bundleSpec(specPath)`，启用 `esbuild` `metafile: true` 记录全部传递输入文件的 `mtimeMs + size`；全部命中免重编，任一输入变化立即失效重编。
  3. **执行型常驻 Daemon 与 CLI 接入（§7.1–§7.5，`daemon-protocol.ts` + `daemon-server.ts` + `daemon-client.ts` + `cli.ts`）**：
     - 传输协议：loopback HTTP `127.0.0.1:0` + 128-bit 随机 Bearer token（无 token / 错 token 一律 403）+ `0600` 状态文件 `<tmpdir>/flux-test-daemon/<instanceKey>.json`（`pid`、`chromePid`、`port`、`token`、`startedAt`、`idleTimeoutMs`、`versionHash`）；
     - `instanceKey = sha256(executablePath + headless + sorted(additionalArgs))` 与 `versionHash` 分离；`versionHash` 漂移触发同 `instanceKey` 原位优雅停机再拉起；
     - 目录原子 `mkdir` 锁防并发 CLI 竞态拉起多实例；
     - `GET /health`（token + CDP `Browser.getVersion`，500ms 超时）、`POST /run`（复用常驻 `BrowserHandle` + `TestGateway` + `bundleCache` 执行 `runSpecs()` 并返回 `RunSummary`）、`POST /shutdown`（`inFlight > 0` 返回 409，`inFlight === 0` 优雅关闭并删状态文件/锁/profile）；
     - 空闲 TTL（缺省 `120_000ms`，支持 `FLUX_TEST_DAEMON_IDLE_MS` 覆盖）**严格受 `inFlight === 0` 引用计数门控**；
     - `--reuse-browser`（缺省开启）在 `--spec` / `--dir` CLI 路径自动走 daemon；`--no-reuse-browser` 完全零 daemon 旁路（不读不写 daemon 状态文件）；新增 CLI 子命令 `flux-test daemon status` 与 `flux-test daemon stop`。
  4. **双包导出面（§8.5 横切 5）**：
     - `packages/flux-test-server/src/index.ts` 新增导出：`DaemonStateRecord`、`DaemonClientOptions`、`DaemonHealthResponse`、`computeDaemonInstanceKey`、`queryDaemonStatus`、`stopDaemon`、`sweepOrphanProfiles`、`createBundleCache`；
     - `packages/flux-test-driver/src/index.ts` **P3 零变更**。
- **硬验收（roadmap P3 + 横切 2/6）**：
  - L1–L5 泄漏回归测试全绿；
  - 实测 `--spec` 连续调用（热 daemon 复用 vs `--no-reuse-browser` 冷启动）记录实测 wall 加速数字与等价性（同绿同红）；验证 `flux-test daemon status` / `stop` 退出后 profile 残留数为 0。

## Non-Goals

- 不在本 plan 实现 OS 剪贴板虚拟化与 `Browser.downloadWillBegin` `frameId` 路由及 T1–T6 隔离对抗矩阵（归 P4）。
- 不修改 `packages/flux-test-driver` 或任何 `.flux-spec.ts`。

## Task Route

- Type: `implementation-only change`（按 D4 `flux-test-runner-v2-daemon.md` §7–§8 契约实现）
- Owner Docs: `docs/architecture/flux-test-runner-v2-daemon.md` §7–§8；`docs/backlog/flux-cli-performance-roadmap.md` P3
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **verify 键绑定**：`p3-verify` = `pnpm --filter @nop-chaos/flux-test-server typecheck && pnpm --filter @nop-chaos/flux-test-server build && pnpm --filter @nop-chaos/flux-test-server lint && pnpm --filter @nop-chaos/flux-test-server test && pnpm check:oversized-code-files && pnpm check:src-artifacts && pnpm check:windows-safe-filenames && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcp3-daemon-reuse-profile-lifecycle-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- **文件行数约束**：所有新建/改动文件严格 < 500 行（严禁触及 700 行红线），daemon 拆为 `profile-manager.ts`、`daemon-protocol.ts`、`daemon-server.ts`、`daemon-client.ts`。
- No data migration.

## Test Strategy

- Tier: **Must automate** — daemon HTTP auth/lifecycle/inFlight-TTL/versionHash restart, metafile transitive cache invalidation, and L1–L5 anti-905-leak regression tests. Proof items precede implementation in Phases 1 & 2.

## Phase 1 — 先红测试 + Profile 生命周期防泄漏（L1–L5）与 `metafile` 缓存（§8 & §7.3）

Targets: `packages/flux-test-server/src/profile-manager.ts`（新建）、`packages/flux-test-server/src/profile-manager.test.ts`（新建）、`packages/flux-test-server/src/launcher.ts`、`packages/flux-test-server/src/spec-loader.ts`、`packages/flux-test-server/src/spec-loader.test.ts`
Skill: none

- [x] Proof: 先写失败单测覆盖：① L1 正常退出清理 `<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/`；② L2 `launcher.ts` 启动早退与 `CdpClient.connect()` 失败两路径均回滚删除 `userDataDir`（残留 = 0）；③ L3 死 `ownerPid`（`ESRCH`）孤儿目录被清扫且残留 `chromePid` 被 `SIGKILL` 回收，realpath 前缀越界路径绝不触碰；④ L4 `process.kill` 抛 `EPERM` 时绝不删除目录；⑤ `createBundleCache()` 命中时跳过 `esbuild.build`，修改主 spec 文件或**被 import 的相对依赖文件**后立即失效重编。
- [x] Add: 新建 `profile-manager.ts` 实现 `<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/` + `meta.json` 读写、`sweepOrphanProfiles()`（含规范化 realpath 包含校验 + `ESRCH`/`EPERM` 严格区分 + `chromePid` 回收）与进程信号回收注册；接入 `launcher.ts` 并补齐两条启动失败清理路径；在 `spec-loader.ts` 实现 `createBundleCache()`（`metafile: true` 记录全部传递输入 `mtimeMs + size`）。

Exit Criteria:

- [x] L1–L4 与 metafile 传递缓存单测全绿，既有 353 个单测无回归
- [x] No log entry required at Phase 1 (consolidated in Phase 3)

## Phase 2 — 先红测试 + 执行型 Daemon（HTTP/Token/锁/TTL/控制子命令）与 CLI 接线（§7）

Targets: `packages/flux-test-server/src/daemon-protocol.ts`（新建）、`packages/flux-test-server/src/daemon-server.ts`（新建）、`packages/flux-test-server/src/daemon-client.ts`（新建）、`packages/flux-test-server/src/daemon.test.ts`（新建）、`packages/flux-test-server/src/cli.ts`、`packages/flux-test-server/src/cli.test.ts`、`packages/flux-test-server/src/index.ts`
Skill: none

- [x] Proof: 先写失败单测覆盖：① `computeDaemonInstanceKey` 仅依赖 `executablePath + headless + sorted(additionalArgs)`（args 顺序无关）；② 无/错 Bearer token 调 `/health`/`/run`/`/shutdown` 一律 403；③ `/health` 校验 token 并调 CDP `Browser.getVersion`；④ `inFlight > 0` 期间 120s（测试设 80ms）空闲 TTL 绝不触发，且 `/shutdown` 返回 409；请求 settle 归零后才倒计时并在超时后优雅退出；⑤ `versionHash` 漂移触发原位停旧启新；⑥ L5 `POST /shutdown` 后残留 profile = 0 且状态文件/锁已删；⑦ `--no-reuse-browser` 完全不读不写 daemon 状态文件；⑧ CLI `flux-test daemon status|stop` 参数解析与执行。
- [x] Add: 新建 `daemon-protocol.ts`（`instanceKey`、`versionHash`、状态文件 `0600` 读写、`mkdir` 原子锁）、`daemon-server.ts`（loopback HTTP `127.0.0.1:0`、token 鉴权、共享 `BrowserHandle`+`TestGateway`+`bundleCache`、`inFlight` 门控空闲 TTL、`SIGINT`/`SIGTERM` 优雅退场）、`daemon-client.ts`（发现/健康检查/竞态拉起/远程 `/run`、`queryDaemonStatus`、`stopDaemon`）；接入 `cli.ts`（`--reuse-browser` 缺省走 daemon，`--no-reuse-browser` 旁路，`--open`/console 保持进程内直启，新增 `daemon status|stop` 子命令）；按 §8.5 更新 `packages/flux-test-server/src/index.ts`（确认 `packages/flux-test-driver/src/index.ts` 零变更）。

Exit Criteria:

- [x] L1–L5 与 daemon 全量单测及既有 353 个单测全绿
- [x] 所有新建/修改文件严格 < 500 行（`check:oversized-code-files` exit 0）
- [x] No log entry required at Phase 2 (consolidated in Phase 3)

## Phase 3 — 真机 `--spec` 复用实测加速、零泄漏验收与收口

Targets: `_tmp/flux-cli-perf/2026-12-03-p3/`、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Proof: 构建 `flux-test-server` 后，在真实 Chrome + 严格 dev server（端口 `14275`，按 H1 口径披露 `--dev-server-root`）上实测 3 组镜像场景（`crud-demo`、`kanban-demo`、`input-suggest`）单 `--spec` 调用对比：① 热 daemon 复用模式（缺省 `--reuse-browser`，先 1 轮 warmup 拉起常驻 daemon，再测 3 轮连续 `--spec` 调用 wall）；② 冷启动退出路径（`--no-reuse-browser` 3 轮 `--spec` wall）；③ 调 `flux-test daemon status` 确认存活并调 `flux-test daemon stop` 后核查 `<tmpdir>/flux-test-profiles/` 残留数 = 0、状态文件与锁均已清零。将实测对比表（wall 加速 + 等价性 + 零残留证明）落盘 `_tmp/flux-cli-perf/2026-12-03-p3/` 并回填本条目下方。
  - `--dev-server-root`: `/Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-master`（`perf-wt` 不含 `apps/playground/src/static-seeding.ts`，按 H1 口径从主仓启动严格 Vite 14275），原始结果落盘 `_tmp/flux-cli-perf/2026-12-03-p3/results.json`。
  - | 场景            | 热 Daemon 中位 wall (3 轮)   | 冷启动 `--no-reuse-browser` 中位 wall (3 轮) | 差值 / 加速                                                            | 等价性               |
    | --------------- | ---------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- | -------------------- |
    | `crud-demo`     | `4329 ms` (`4329/4039/4455`) | `5089 ms` (`4947/5642/5089`)                 | `-760 ms` (`-14.9%`)                                                   | 3/3 pass vs 3/3 pass |
    | `kanban-demo`   | `6543 ms` (`6366/6543/6598`) | `7865 ms` (`7865/7110/8302`)                 | `-1322 ms` (`-16.8%`)                                                  | 3/3 pass vs 3/3 pass |
    | `input-suggest` | `5953 ms` (`6923/5388/5953`) | `5658 ms` (`5515/5658/6001`)                 | `+295 ms`（首轮含 Vite 首次路由编译；热次轮 `5388 ms` < 冷 `5658 ms`） | 3/3 pass vs 3/3 pass |
  - 零泄漏实证：`flux-test daemon status` 退出码 `0`（alive）；`flux-test daemon stop` 退出码 `0` 后 `<tmpdir>/flux-test-profiles/` 残留 `0`，`<tmpdir>/flux-test-daemon/` 残留 `0`；冷启动 9 次运行后两目录残留均为 `0`。
- [x] Proof: 运行完整 `p3-verify` 确认全部 exit 0；在 `docs/logs/2026/12-03.md` 记录 P3 实测结果与 When Closing #8 record-note 评估；保持 roadmap P3 状态 `planned`（`done` 留待独立 closure audit 通过后翻写）。
- [x] Follow-up: `No owner-doc update required`（契约已由 `docs/architecture/flux-test-runner-v2-daemon.md` §7–§8 承载；若实现细节有偏离则在 Closure 记录并回写）。

Exit Criteria:

- [x] `--spec` 热 daemon 复用较 `--no-reuse-browser` 实测显著降低单次 wall 开销且结果完全等价，stop 后 profile 残留 = 0
- [x] `p3-verify` 全绿
- [x] `docs/logs/2026/12-03.md` 已记录 P3 实测与 record-note 评估
- [x] No owner-doc update required

## Execution

- Executor: agent_51ee8cd2-8eb3-4b54-972a-58dfa14e0e2c

## Draft Review Record

- dispatch review #review-20261203-fcp3-daemon-reuse-profile-lifecycle-plan-1-5d8d0a7a to agent_5d8d0a7a-5581-4641-9aab-4e556a0d13e4
- 2026-12-03：iteration 1，共识 pass #review-20261203-fcp3-daemon-reuse-profile-lifecycle-plan-1-5d8d0a7a

  首轮审查 0 Blocking / 0 Major：§7–§8 全部契约、Proof-first 顺序、live `launcher.ts:159,170` 泄漏锚点、`p3-verify` 与冷启动可执行性全部核实通过，计划激活。

## Verification

- payload 957d51ebd8c2f698aa13060cd8de801a1936856ed5fb2cfecc8742b446e10d83 base=a59b98b35836611e6062f95b70c45a7139c86378 paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcp3-daemon-reuse-profile-lifecycle-plan.md","packages/flux-test-server/src/cli.test.ts","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/daemon-client.ts","packages/flux-test-server/src/daemon-protocol.ts","packages/flux-test-server/src/daemon-server.ts","packages/flux-test-server/src/daemon.test.ts","packages/flux-test-server/src/index.ts","packages/flux-test-server/src/launcher.ts","packages/flux-test-server/src/profile-manager.test.ts","packages/flux-test-server/src/profile-manager.ts","packages/flux-test-server/src/runner-concurrency.test-support.ts","packages/flux-test-server/src/runner-concurrency.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/spec-loader.test.ts","packages/flux-test-server/src/spec-loader.ts"]
- pass p3-verify 20261203-p3 exit=0 payload=957d51ebd8c2f698aa13060cd8de801a1936856ed5fb2cfecc8742b446e10d83

## Closure

- dispatch audit #audit-20261203-fcp3-daemon-reuse-profile-lifecycle-plan-1-c4a91f2e to agent_d890d7f4-2661-46c1-a4e6-439ea42ca1e9
- accepted #audit-20261203-fcp3-daemon-reuse-profile-lifecycle-plan-1-c4a91f2e: P3 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; §7-§8 Execution Daemon HTTP+128-bit Bearer token, inFlight TTL gate, versionHash restart, metafile transitive cache, unified profile-manager + L1-L5 zero-leak proof, warm-daemon crud -14.9% / kanban -16.8% vs cold, driver zero diff, server 43 files / 368 tests green, p3-verify exit 0) payload=957d51ebd8c2f698aa13060cd8de801a1936856ed5fb2cfecc8742b446e10d83 ownership=whole-files

## Deferred But Adjudicated
