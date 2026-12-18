# flux-test CLI 多 spec / 并行 / daemon 缓存分析报告

> 日期：2026-12-18
> 触发来源：nop-app-erp flux-test e2e 迁移（295 specs, 2026-12-16/18）执行经验反馈
> 结论：三项痛点中，一项为真实缺口（已修复）、一项为上游已具备但下游未用（补文档）、一项为疑似过时经验（需下游重验）

## 背景

nop-app-erp 将 295 个 Playwright spec 迁移到 flux-test 运行器（2026-12-16/18）。迁移执行经验登记了三条 CLI/daemon 层痛点：

1. CLI 只认第一个 `--spec` 参数，多 spec 批跑脚本被迫逐 spec 调用 CLI；
2. 批跑/复跑前必须 `daemon stop`，否则 daemon 回喂旧 bundle；
3. 多 worker 并行执行受限（同账号登录互踢 + 外部并行脚本）。

本报告逐条对照上游 `packages/flux-test-server` 源码（master @ ce829b5cb）核实。

## 逐项分析

### 1. `--spec` 单值语义 —— 真实缺口，已修复

**现状（修复前）**：`spec-discovery.ts` 的 `collectSpecFiles(args)` 返回 `[path.resolve(args.spec)]`；`cli.ts parseArgs` 对重复 `--spec` **静默覆盖**（后值覆盖前值，且无告警）。

**影响**：批跑脚本传 `--spec A --spec B --spec C` 时，B/C 被静默丢弃，每个 CLI 实例只跑 A；脚本却按退出码 0 报"批完成"——是**静默错误**，比报错更危险。

**修复（本提交）**：

- `parseArgs` 将 `--spec` 收集为 `specs: string[]`（可重复传参）；
- `collectSpecFiles` 接受 `string | string[]`，多值时去重 + 排序；
- `deriveRunMode` 按数组判空；
- 重复传参与 glob 语义保持最简（不引入 glob，`--dir` 已覆盖目录场景）。

**向上兼容**：原单值调用（`--spec A`）行为不变；daemon `/run` 派发走 `RunnerOptions.specPaths: string[]` JSON 序列化，天然支持多值，无需协议变更。

### 2. 并行执行 —— 上游已具备，下游未用

上游 runner 已内建完整并行能力，nop-app-erp 的外部并行脚本（`run-flux-parallel.sh` 起 N 个独立 CLI 进程）是不必要的：

- `--workers N`：进程内 worker 池（默认 `min(4, max(2, cpu/4))`），LPT 加权派发 + 历史时长感知排序（`worker-plan.ts`）；
- 每个用例独立浏览器上下文（`isolatedContext: plan.multiInstance`）；
- `--serial` / `--no-multi-instance` / `--retries` / `--shard i/n` / `--fail-fast` 完整执行控制；
- bundle 预编译阶段同样按 worker 并行（`preBundleSpecs`）。

**同账号登录互踢**（roles=[] no-permission）不是并行能力的缺陷，而是平台认证的单会话策略：`nop.auth.login.allow-multiple-sessions-same-user=false`（默认）。开启后（e2e 启动参数 `-D` 注入）进程内 `--workers` 并行即可直接使用，外部并行脚本可退役。

**遗留注意**：`--spec` 多值修复后，`flux-test --spec A --spec B --workers 2` 即为推荐的下游批跑形态；negative/orchestration 等重度登录家族建议 `--workers` 低并行（2）或 `--serial` 以最大化确定性（已实证更稳）。

### 3. daemon 旧 bundle —— 现行上游已具自动失效，下游经验疑似过时

**上游机制（已实证存在于部署 JAR）**：`spec-loader.ts createBundleCache`（`cdea1cf1a` 引入，部署 JAR 构建于 2026-12-16 18:06 已包含）使用 esbuild `metafile: true` 记录**全部传递依赖输入**的 `mtimeMs+size` 指纹；任意传递依赖（含 `_shared.ts` 等 helper）变更即失效重建。`isCacheEntryValid` 逐指纹比对，相对输入路径按 `process.cwd()` 解析——与 esbuild 的 absWorkingDir 默认值一致，无解析错位。

**下游经验矛盾**：nop-app-erp roadmap 登记"helper 变更不改 spec mtime，daemon 回喂旧 bundle（batch1/2/3 三次踩坑）"。与现行实现矛盾，可能解释：

- 下游当时使用的 JAR 早于 `cdea1cf1a`（待下游核对 JAR 构建 commit）；
- 或"旧 bundle"症状实为页内残留状态（同 target 重用导致 `window.__FLUX_*` 全局未清），被误判为 bundle 陈旧；
- 或 daemon 分派链路的 `Target.createTarget`+`attachToTarget` 会话复用把上一 spec 的 evaluate 残留暴露给了下一 spec。

**处置**：登记为待下游复验项——用现行 JAR 复现步骤重放一次；若复现则向上游提 bug（附 daemon `/cache/stats` 命中率证据）；若不复现则更正下游 roadmap 经验条目。**本提交同时为 daemon 增加观测端点**（见下），使此类判断有数据可依。

### 4. 缓存观测/清空端点 —— 本提交新增

daemon 原有端点仅 `/health`、`/run`、`/shutdown`，bundle 缓存完全黑盒（仅 `stats()` 计数器存在但无暴露面）。本提交新增：

- `GET /cache/stats`：返回 `{ specs: {entries, hits, misses}, standalone: {…} }`——定位"旧 bundle"争议时可直接对比命中率与重建次数；
- `POST /cache/clear`：显式清空 bundle 缓存——调试辅助（正常路径不需要，metafile 自动失效已覆盖）。

认证沿用既有 Bearer token 机制。

## 修改清单（本提交，packages/flux-test-server）

| 文件                | 变更                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------- |
| `spec-discovery.ts` | `spec?: string \| string[]`，多值去重排序                                               |
| `cli.ts`            | `CliArgs.spec` → `specs: string[]`；`parseArgs` 收集重复 `--spec`；`deriveRunMode` 适配 |
| `daemon-server.ts`  | 新增 `GET /cache/stats`、`POST /cache/clear`                                            |
| `spec-loader.ts`    | `BundleCache` 接口补 `clear()`                                                          |
| 测试                | parseArgs 多值收集、collectSpecFiles 多值去重、daemon cache 端点                        |

## 下游（nop-app-erp）跟进项

1. `run-flux-parallel.sh` 可退役：改为 `flux-test --spec A --spec B … --workers 2`（重度登录家族）或 `--dir … --workers 4`；
2. roadmap 中"daemon 旧 bundle"经验条目待复验更正（见第 3 节处置）；
3. `docs-for-ai`（nop-entropy）e2e 指南同步更新：CLI 多 `--spec` 支持自本提交起可用（标注上游版本）。

## 相关文档

- `docs/logs/2026/12-18.md`（上游当日日志）
- nop-app-erp `docs/backlog/flux-test-e2e-migration-roadmap.md`（下游经验登记源）
- `packages/flux-test-server/src/worker-plan.ts`（并行派发机制）
