---
status: active
mission: flux-cli-performance-roadmap
work-item: D4
verify: [doc-check]
---

# 2026-12-02-fcd4 D4 设计文档—Boot 复用、常驻 Daemon 与 Profile 生命周期治理

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status D4
> Related: D1（`docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md` 创建 `docs/architecture/flux-test-runner-v2.md`，为本 plan 硬前置）；D2/D3；本 plan 汇入 `docs/architecture/flux-test-runner-v2.md` §7–§8，作为 P3 复用扩展与泄漏回归测试的唯一契约。

## Current Baseline

- `packages/flux-test-server/src/runner.ts:147-150,324,327-400` 在单次 `runSpecs()` 调用内已实现单 `BrowserHandle` + 单 `TestGateway` + 单次 `bundleStandalone(driver)` 跨 spec 复用（`--dir` 模式受益），但单次 `flux-test --spec <file>` CLI 调用每次均重新 `launchBrowser()` + `bundleStandalone(driver)` + `TestGateway.listen()` + 退出销毁，带来 **~1.7–4.6s** 冷启动开销（H1 实测：`crud-demo` wall 12.09s vs dur 10.35s = +1.74s；`kanban-demo` wall 6.01s vs dur 3.57s = +2.44s；`input-suggest` wall 20.98s vs dur 16.36s = +4.62s）。
- `packages/flux-test-server/src/launcher.ts:96-153` 每次启动在 `os.tmpdir()` 创建 `flux-test-profile-*` 临时目录并在 `close()` 时 best-effort 删除；历史曾发生 **905 个残留 profile（~115GB，2026-11-19 清理，见 `launcher.ts:96-98` 注释）** 泄漏前例——且 live 代码 `launcher.ts:137`（browser 启动早退）与 `launcher.ts:143`（`CdpClient.connect()` 失败）均未清理 `userDataDir`，同时异常 SIGKILL/崩溃/daemon 异常退出时缺少启动前孤儿扫描与统一目录归口治理。
- `packages/flux-test-server/src/spec-loader.ts:15-57` 每次 CLI 调用无条件重新执行 `esbuild.build()` 打包 `flux-test-driver` 与目标 spec（含相对路径 import 与 `@nop-chaos/flux-test-driver`），无依赖感知缓存。
- `packages/flux-test-server/src/cli.ts:245-325` 有大量长耗时 spec 注册了 `120_000`–`300_000ms` 的 `specTimeouts`，daemon 空闲超时机制必须以在飞任务引用计数门控，绝不可在长 spec 执行中途误杀浏览器。

## Goals

- 在 `docs/architecture/flux-test-runner-v2.md` 编写 **§7 跨 CLI 常驻 Daemon 与 Boot 复用协议** 及 **§8 Profile / 临时目录生命周期与防泄漏不变量**：
  1. **Daemon 进程形态、传输与发现协议（单一确定方案）**：
     - **传输协议**：跨 macOS/Linux/Windows 统一使用 **loopback HTTP JSON API（`127.0.0.1:0` 动态端口）+ 128-bit 随机本地鉴权 token（`Authorization: Bearer <token>`）**；状态文件 `<tmpdir>/flux-test-daemon/<instanceKey>.json`（权限 `0600`，含 `pid`、`chromePid`、`port`、`token`、`startedAt`、`idleTimeoutMs`、`versionHash`）。放弃 Unix domain socket（备选方案记入 Decision 理由：macOS `/var/folders/...` 逼近 104 字节 `sun_path` 上限且 Windows 需双栈维护）。
     - **边界与并发归属（单一确定模型）**：采用**执行型 Daemon（Execution Daemon）**——daemon 进程常驻持有单个 `BrowserHandle` + `TestGateway` + 依赖感知内存 bundle 缓存（driver + spec），直接接收 CLI 发来的 `POST /run` 执行 `runSpecs()` 并返回 `RunSummary`（支持多 CLI 并发请求共享同一浏览器、各自创建独立 `BrowserContext` 对齐 D2 隔离契约；单浏览器内总并发槽位受 `--workers` / 全局上限门控）。
     - **实例键与版本失效分离**：实例键 `instanceKey = sha256(executablePath + headless + sorted(additionalArgs))`（仅反映浏览器进程启动形态，不因 driver 源码改动多开 300MB 冗余 Chrome）；`versionHash` 校验 `flux-test-server` 自身协议/构建指纹，漂移时对同 `instanceKey` 执行原位优雅停止后重启；`driverCode` 与 `bundleSpec` 缓存通过 `esbuild` `metafile` 记录全部传递输入文件的 `mtimeMs + size`（命中则免重新打包，任一输入变化立即失效重编）。
  2. **完整生命周期与在飞门控**：
     - 缺省开启复用（`--reuse-browser` 缺省 `true`）：首次 `--spec`（或短批量 `--dir`）若无存活 daemon 则通过目录原子锁（`mkdir` lock）拉起 detached 后台 daemon；`--no-reuse-browser` 完全旁路 daemon（不读不写 daemon 状态文件，进程内直启并在结束时销毁）。
     - 健康检查：CLI 调 `GET /health`（校验 token + daemon 内部探活 CDP `Browser.getVersion`，总超时 500ms）；失败或 PID 失效时清理状态文件与孤儿进程后重建。
     - 空闲 TTL（缺省 `120_000ms`，可由 `FLUX_TEST_DAEMON_IDLE_MS` 覆盖）：**严格受在飞引用计数 `inFlight` 门控**——仅当 `inFlight === 0` 时启动倒计时，任何新 `POST /run` 立即清除计时器并 `inFlight++`，请求 settle 后 `inFlight--` 归零才重新开始 120s 倒计时，绝不误杀 120s–300s 长 spec。
     - 显式控制：`POST /shutdown` + CLI 子命令 `flux-test daemon status|stop`。
  3. **Profile 生命周期与防 905 泄漏不变量（§8）**：
     - 统一目录归口：`<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/`，目录内写入 `meta.json`（含 `ownerPid`、`chromePid`、`createdAt`）。
     - 启动前孤儿扫描：仅扫描 `<tmpdir>/flux-test-profiles/` 规范化 realpath 内部子目录（严格前缀包含校验，绝不碰 tmpdir 其它目录）；检测 `ownerPid` 存活时严格区分 `ESRCH`（已死）与 `EPERM`（他用户存活，严禁删除）；确认 `ownerPid` 已死后，若 `chromePid` 仍存活先 `SIGKILL` 回收残留 Chrome 子进程，再 `rmSync(..., { recursive: true, force: true })`。
     - 补齐现有启动失败泄漏路径：`launcher.ts:137`（早退）与 `launcher.ts:143`（`CdpClient.connect()` 抛错）必须清理 `userDataDir`；`SIGINT`/`SIGTERM` 走异步优雅关闭（停浏览器 + 删 profile），`uncaughtException`/`exit` 走同步杀 Chrome + best-effort `rmSync` + 下次启动孤儿清扫兜底。
     - P3 自动化泄漏回归测试矩阵：覆盖正常退出、启动失败回滚、模拟死 PID 孤儿清扫（含 `EPERM` 不误删单测）、daemon 优雅停止后残留数 = 0。
  4. **P3 涉及的 `packages/flux-test-server/src/index.ts` 导出面变更清单**（遵循 roadmap 横切 5）。

## Non-Goals

- 不修改任何运行时代码（实施在 P3）。
- 不要求跨主机/远程浏览器集群调度（仅本机开发者与 CI 机器）。

## Task Route

- Type: `architecture change`（daemon 复用与 profile 生命周期治理设计）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md` §7–§8；`docs/backlog/flux-cli-performance-roadmap.md`
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置依赖**：D1（`docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`）必须先完成并创建 `docs/architecture/flux-test-runner-v2.md`（含 §7–§8 占位节）；本 plan 按顺序在 D1（及 D2/D3）落盘后填充 §7–§8。
- **verify 键绑定**：`doc-check` = `pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcd4-boot-reuse-daemon-design-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- No other infra prereqs beyond existing baseline.

## Test Strategy

- Tier: **Not applicable** — pure architecture design documentation with zero runtime behavioral change; verified by `doc-check`.

## Phase 1 — 编写 `docs/architecture/flux-test-runner-v2.md` §7–§8

Targets: `docs/architecture/flux-test-runner-v2.md`
Skill: none

- [x] Decision: 定稿执行型 Daemon 契约——① loopback HTTP（`127.0.0.1:0`）+ 128-bit Bearer token（放弃 Unix socket 记入替代方案与理由）；② daemon 持有 `BrowserHandle` + `TestGateway` + `esbuild metafile` 依赖感知缓存并执行 `POST /run`，多 CLI 请求共享浏览器且按 D2 独立 `BrowserContext` 并发隔离；③ `instanceKey` 与 `versionHash` 分离；④ 120s 空闲 TTL 严格受 `inFlight === 0` 门控；⑤ `--no-reuse-browser` 零 daemon 旁路；⑥ `<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/` + `ESRCH`/`EPERM` 区分与 `chromePid` 回收协议。
- [x] Add: 在 `docs/architecture/flux-test-runner-v2.md` 填充 §7（daemon 架构图、目录原子锁启动防竞态、HTTP API `/health` `/run` `/shutdown` 协议、健康检查与失活重建、metafile 依赖感知缓存、显式控制子命令）与 §8（profile 目录与 `meta.json` 规范、孤儿扫描安全边界与 `chromePid` 回收、`launcher.ts:137,143` 启动失败泄漏修补要求、信号钩子分工、P3 泄漏回归测试矩阵、P3 `src/index.ts` 导出面增量清单）。
- [x] Proof: 核对 `launcher.ts:96-153`、`spec-loader.ts:15-57`、`runner.ts:147-150,324,327-400`、`cli.ts:245-325` 锚点准确；校验 §7–§8 与已落盘章节交叉引用闭合；若 `docs/architecture/flux-test-runner-v2.md` 总大小逼近 40–50 KB 软上限则按 AGENTS.md 拆出子文档并在主文档留导航链接。

Exit Criteria:

- [x] §7–§8 完整覆盖 roadmap D4 全部要求（`--spec` 与跨 CLI 执行型 daemon 协议/健康检查/在飞门控退出语义 + profile 生命周期与防 905 泄漏治理）
- [x] §7–§8 与已落盘章节交叉引用一致（若 D1–D3 均已落盘则整份 §1–§9 结构闭合且体积 < 40 KB，超限按拆分规则处理）

## Phase 2 — Roadmap 同步与文档静态门禁

Targets: `docs/backlog/flux-cli-performance-roadmap.md`、`docs/logs/2026/12-02.md`
Skill: none

- [x] Add: 更新 roadmap Phase Status D4 行与 `docs/logs/2026/12-02.md` D4 决策条目。
- [x] Proof: 运行 `doc-check` 全链确认 exit 0。

Exit Criteria:

- [x] `doc-check` 全绿
- [x] `docs/logs/2026/12-02.md` 已记录 D4 关键决策（执行型 daemon 协议、inFlight TTL 门控与防泄漏不变量）

## Draft Review Record

- dispatch review #review-20261202-fcd4-boot-reuse-daemon-design-plan-1-a8772ed5 to agent_a8772ed5-2100-43c3-baa7-25f312278e5d
- 2026-12-02：iteration 1，共识 revised #review-20261202-fcd4-boot-reuse-daemon-design-plan-1-a8772ed5

  采纳全部 2 Blocking / 3 Major / 2 Minor：B-1 统一传输为 loopback HTTP + 128-bit token 并移除 Unix socket 矛盾；B-2 定稿执行型 Daemon 归属 + 多 Context 并发 + `inFlight === 0` 空闲 TTL 门控；M-1 分离 `instanceKey`（含 `additionalArgs`）与 `versionHash` 并采用 `esbuild metafile` 传递依赖缓存失效；M-2 明确 `ESRCH` vs `EPERM`、`chromePid` 回收、realpath 包含校验及 `launcher.ts:137,143` 启动失败泄漏修补；M-3 声明 D1 硬前置依赖与 40–50 KB 拆分回退；m-1 补齐 `input-suggest` +4.62s 构成；m-2 锚点修正为 `launcher.ts:96-153`。

- dispatch review #review-20261202-fcd4-boot-reuse-daemon-design-plan-2-a8772ed5 to agent_a8772ed5-2100-43c3-baa7-25f312278e5d
- 2026-12-02：iteration 2，共识 pass #review-20261202-fcd4-boot-reuse-daemon-design-plan-2-a8772ed5

  iter-1 全部 7 项修订经逐条复核闭合（0 Blocking / 0 Major / 0 Minor），计划激活。

## Execution

- Executor: agent_e2c83dec-becc-462d-ac27-8d9ee1f2d277

## Verification

- payload 65589391d01dcb2b0424b05b01b1f3da74c0b1a69e6a1d3ab4e7e53cc6a5d21b base=ee2ea81860d76e80c2323e6108204d2b564561a3 paths=["docs/architecture/README.md","docs/architecture/flux-test-runner-v2-daemon.md","docs/architecture/flux-test-runner-v2.md","docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-02.md","docs/plans/2026-12-02-fcd4-boot-reuse-daemon-design-plan.md"]
- pass doc-check 20261202-d4 exit=0 payload=65589391d01dcb2b0424b05b01b1f3da74c0b1a69e6a1d3ab4e7e53cc6a5d21b

## Closure

- dispatch audit #audit-20261202-fcd4-boot-reuse-daemon-design-plan-1-7c3e91b4 to agent_ce6f30c7-b7ce-46fb-a60d-042d27ce7424
- accepted #audit-20261202-fcd4-boot-reuse-daemon-design-plan-1-7c3e91b4: D4 independent closure audit accepted (0 Blocking / 0 Major / 3 Minor; Minor-1 typo fixed before snapshot; flux-test-runner-v2-daemon.md 10.0KB + flux-test-runner-v2.md 45.7KB both under 50KB split line; Execution Daemon HTTP+token, inFlight TTL gate, metafile cache, anti-905-leak profile sweep & L1-L5 matrix; doc-check exit 0) payload=65589391d01dcb2b0424b05b01b1f3da74c0b1a69e6a1d3ab4e7e53cc6a5d21b ownership=whole-files

## Deferred But Adjudicated
