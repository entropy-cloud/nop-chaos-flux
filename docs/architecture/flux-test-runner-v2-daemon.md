# flux-test-runner v2 daemon — 跨 CLI 常驻 Daemon 与 Profile 生命周期契约

Status: normative companion owner doc of `flux-test-runner-v2.md` §7–§8（D4 authored，2026-12-02；source plan `docs/plans/2026-12-02-fcd4-boot-reuse-daemon-design-plan.md`，roadmap `docs/backlog/flux-cli-performance-roadmap.md` P3）。主文档 `flux-test-runner-v2.md` 因 40–50 KB 拆分规则仅保留本两节的摘要与导航；**本文件是 §7（跨 CLI 常驻 Daemon 与 Boot 复用协议）与 §8（Profile / 临时目录生命周期与防泄漏不变量）的唯一权威契约**，P3 实施验收以本文件为准。对账基线：`perf/flux-cli-v2` HEAD，2026-12-02。

## §7 跨 CLI 常驻 Daemon 与 Boot 复用协议

现状（live 对账）：单次 `runSpecs()` 内已有单 `BrowserHandle` + 单 `TestGateway` + 单次 `bundleStandalone(driver)` 跨 spec 复用（`packages/flux-test-server/src/runner.ts:147-150,324,327-400`），但每次 `flux-test --spec <file>` CLI 调用仍重新 `launchBrowser()` + bundling + `TestGateway.listen()` 后销毁，冷启动开销 H1 实测 **+1.74s（crud-demo）/ +2.44s（kanban-demo）/ +4.62s（input-suggest，其中含 §6/P2 快路径尚未消除的负向等待份额）**。`packages/flux-test-server/src/spec-loader.ts:15-57` 每次 CLI 调用无条件 `esbuild.build()` 重打包 driver 与 spec，无依赖感知缓存。

### §7.1 执行型 Daemon 边界与并发归属

- **形态**：执行型 Daemon（Execution Daemon）。daemon 进程常驻持有单个 `BrowserHandle` + 单个 `TestGateway` + 依赖感知内存 bundle 缓存（`driverCode` + `bundleSpec` 产物），直接接收 CLI 的 `POST /run` 执行 `runSpecs()` 并回传 `RunSummary`。
- **并发**：多 CLI 并发请求共享同一浏览器；每个 spec 按主文档 §5/D2 契约创建独立 `BrowserContext`（`Target.createBrowserContext` / `disposeBrowserContext`），单浏览器内总并发槽位受 `--workers` / 全局并发上限门控。daemon 内部调度复用主文档 §3 的 worker 池模型（daemon 即常驻 runner 进程）。
- **零 daemon 旁路**：`--no-reuse-browser`（主文档 §4 `reuseBrowser: false`）完全不读、不写 daemon 状态文件，进程内直启浏览器并在结束时销毁（v1 兼容面，含 `--open` console 与 `overrides.browser` 测试桩）。

### §7.2 传输与发现协议

- **传输**：跨 macOS/Linux/Windows 统一 loopback HTTP JSON API，监听 `127.0.0.1:0`（动态端口）。鉴权为 128-bit 随机 token，所有请求带 `Authorization: Bearer <token>`。
- **状态文件**：`<tmpdir>/flux-test-daemon/<instanceKey>.json`，权限 `0600`，字段：`pid`、`chromePid`、`port`、`token`、`startedAt`、`idleTimeoutMs`、`versionHash`。
- **放弃 Unix domain socket（记录为已否决替代方案）**：macOS 临时目录 realpath（`/var/folders/...`）逼近 104 字节 `sun_path` 上限；Windows 需 AF_UNIX/命名管道双栈维护，跨平台成本高于 loopback HTTP。残余风险：loopback 端口被本机其它进程探测——由随机 token 鉴权兜底（无 token 请求一律 403）。

### §7.3 实例键、版本失效与 metafile 依赖感知缓存

- **`instanceKey = sha256(executablePath + headless + sorted(additionalArgs))`**：仅反映浏览器进程启动形态（可执行文件、headless、排序后的附加 Chrome args），driver/spec 源码改动不触发冗余多开 Chrome。
- **`versionHash`**：`flux-test-server` 自身协议/构建指纹，与 `instanceKey` 分离存放于状态文件。CLI 读取状态文件时校验 `versionHash`：漂移即对同 `instanceKey` 执行原位优雅停止（`POST /shutdown` 等价路径）后重新拉起，避免旧协议 daemon 与新 CLI 互操作。
- **bundle 缓存失效**：daemon 内 `driverCode` 与 `bundleSpec` 缓存以 `esbuild` `metafile` 记录全部传递输入文件的 `mtimeMs + size`；全部命中则免重新打包，任一输入变化立即失效重编该 bundle（对应主文档 §9 O10）。

### §7.4 生命周期、防竞态与在飞门控

- **缺省开启**（`--reuse-browser` 缺省 `true`）：首次 `--spec`（或短批量 `--dir`）若无存活 daemon，则通过目录原子锁（`mkdir` lock，`<tmpdir>/flux-test-daemon/<instanceKey>.lock`，幂等 `rmdir` 释放）防止并发 CLI 同时拉起多个 daemon；抢锁失败方轮询等待健康检查通过后直接复用。
- **健康检查**：CLI 调 `GET /health`（校验 token；daemon 内部经 CDP `Browser.getVersion` 探活浏览器），总超时 500ms。失败或状态文件 `pid` 失效时：清理状态文件与孤儿进程后重建。
- **空闲 TTL**：缺省 `120_000ms`，可由 `FLUX_TEST_DAEMON_IDLE_MS` 覆盖。**严格受在飞引用计数门控**：仅当 `inFlight === 0` 时启动倒计时；任何新 `POST /run` 立即清除计时器并 `inFlight++`，请求 settle 后 `inFlight--`，归零才重新开始 120s 倒计时。依据：`packages/flux-test-server/src/cli.ts:245-325` 注册了大量 `120_000`–`300_000ms` 的 `specTimeouts`（如 `playground-entry-pages` 300s），绝不允许在长 spec 执行中途误杀浏览器。
- **显式控制**：`POST /shutdown`（优雅：等 `inFlight === 0`、停浏览器、删状态文件与锁）+ CLI 子命令 `flux-test daemon status|stop`。

### §7.5 HTTP API 协议

| 端点             | 鉴权  | 语义                                                                                       |
| ---------------- | ----- | ------------------------------------------------------------------------------------------ |
| `GET /health`    | token | daemon + CDP `Browser.getVersion` 探活，500ms 总超时；返回 `{ ok, inFlight, versionHash }` |
| `POST /run`      | token | body 携带 spec 路径集与 runner 选项；daemon 执行 `runSpecs()`，流式/最终回传 `RunSummary`  |
| `POST /shutdown` | token | 优雅停止（见 §7.4）；`inFlight > 0` 时返回 409 由 CLI 决定等待或强制                       |

### §7.6 Decision（取舍 / 替代方案 / 残余风险）

- 执行型 daemon 而非「每次 CLI 直连已存浏览器」：后者无法常驻 gateway/bundle 缓存且多 CLI 竞争无仲裁；残余风险：daemon 崩溃面新增，靠 `GET /health` 失活重建 + 孤儿扫描（§8.2）兜底。
- loopback HTTP + token 而非 Unix socket：见 §7.2。
- `instanceKey` 不含 driver 版本：避免源码改动即多开 300MB 冗余 Chrome；driver 漂移由 metafile 缓存失效与 `versionHash` 重启承接。

## §8 Profile / 临时目录生命周期与防泄漏不变量

背景前例：`packages/flux-test-server/src/launcher.ts:96-153` 每次启动在 `os.tmpdir()` 建 `flux-test-profile-*` 目录并在 `close()` 时 best-effort 删除；2026-11-19 曾清理 **905 个残留 profile（~115GB，见 `launcher.ts:96-98` 注释）**。且 live 代码存在两条启动失败泄漏路径：`launcher.ts:137`（browser 进程早退 `reject`，未清理 `userDataDir`）与 `launcher.ts:143`（`CdpClient.connect()` 抛错，未清理 `userDataDir`）。

### §8.1 统一目录归口

- 所有 profile 统一放 `<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/`（取代散落的 `flux-test-profile-*`）；目录内写 `meta.json`（字段：`ownerPid`、`chromePid`、`createdAt`）。
- daemon 与 `--no-reuse-browser` 直启路径共用同一归口与 `meta.json` 规范。

### §8.2 启动前孤儿扫描（防 905 复发的不变量）

- **安全边界**：仅扫描 `<tmpdir>/flux-test-profiles/` 的规范化 realpath **内部**子目录（严格前缀包含校验，`realpath(child)` 必须以 `realpath(<tmpdir>/flux-test-profiles/)` 为前缀）；绝不触碰 tmpdir 其它目录。
- **存活判定**：读 `meta.json.ownerPid`，`process.kill(pid, 0)` 严格区分：
  - `ESRCH` → owner 已死，进入回收；
  - `EPERM` → 他用户存活进程，**严禁删除**（跳过该目录）；
  - 未抛错（返回成功）→ owner 仍存活，跳过。
- **Chrome 回收**：确认 owner 已死后，若 `meta.json.chromePid` 仍存活，先 `SIGKILL` 回收残留 Chrome 子进程，再 `rmSync(dir, { recursive: true, force: true })`。
- 触发时机：daemon 与直启路径每次浏览器启动前执行（幂等、best-effort，扫描失败不阻塞启动）。

### §8.3 启动失败泄漏路径修补与信号钩子分工

- **必须修补**：`launcher.ts:137`（早退）与 `launcher.ts:143`（`CdpClient.connect()` 失败）两条路径均须清理 `userDataDir`（try/finally 包裹整个 launch 流程）。
- **信号钩子分工**：
  - `SIGINT` / `SIGTERM` → 异步优雅关闭：停浏览器 + 删 profile + 删 daemon 状态文件/锁；
  - `uncaughtException` / `exit` → 同步杀 Chrome + best-effort `rmSync`，删除失败由**下次启动孤儿扫描兜底**（§8.2）。

### §8.4 P3 泄漏回归测试矩阵

| #   | 场景                | 断言                                                                       |
| --- | ------------------- | -------------------------------------------------------------------------- |
| L1  | 正常退出            | 结束后 `<tmpdir>/flux-test-profiles/` 残留数 = 0                           |
| L2  | 启动失败回滚        | `launcher.ts:137`/`:143` 两路径注入失败后残留数 = 0                        |
| L3  | 模拟死 PID 孤儿清扫 | 伪造死 `ownerPid` 目录 → 下次启动被清扫；伪造 Chrome 残留被 `SIGKILL` 回收 |
| L4  | `EPERM` 不误删      | `process.kill` 返回 `EPERM` 的目录单测断言**不被删除**                     |
| L5  | daemon 优雅停止     | `POST /shutdown` 后残留 profile 数 = 0 且状态文件/锁已删                   |

### §8.5 P3 导出面增量清单（横切 5）

- `packages/flux-test-server/src/index.ts`：新增 daemon 相关导出（类型面如 daemon 状态文件类型、`RunSummary` 已有；新增 daemon client/handle 与 `daemon status|stop` 子命令所需的显式导出），具体符号清单在 P3 实施 plan 中冻结。
- `packages/flux-test-driver/src/index.ts`：**P3 零变更**（daemon 协议完全位于 server 侧，driver 不感知）。
