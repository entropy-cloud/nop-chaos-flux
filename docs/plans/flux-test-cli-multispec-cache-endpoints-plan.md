---
status: active
mission: standalone
work-item: local:flux-test-cli-multispec-cache-endpoints
verify: [test]
---

# flux-test CLI 多 spec 支持 + daemon 缓存观测端点

> Source: nop-app-erp flux-test e2e 迁移（295 specs）执行经验反馈——CLI 只认首个 `--spec`（重复传参静默忽略）；daemon bundle 缓存黑盒（无 stats/clear 观测面）。
> Related: `docs/analysis/2026-12-18-flux-test-cli-multispec-parallel-daemon-analysis.md`

## Current Baseline

- `collectSpecFiles` 返回 `[path.resolve(args.spec)]`；重复 `--spec` 后值静默覆盖前值。
- daemon 端点仅 `/health`、`/run`、`/shutdown`；`BundleCache.stats()` 存在但无暴露面。
- bundle 缓存已具 metafile 传递失效（`cdea1cf1a`），正常路径无需手动清理。

## Goals

1. `--spec` 可重复传参：`--spec A --spec B` 收集为多文件批（去重 + 排序），单值调用行为不变。
2. daemon 观测端点：`GET /cache/stats`、`POST /cache/clear`（Bearer 认证沿用），使"旧 bundle"争议可凭数据定位。

## Non-Goals

- 不引入 glob 语义（`--dir` 已覆盖目录场景）。
- 不改动 daemon 派发协议（`/run` 已 JSON 序列化 `RunnerOptions`，天然透传）。
- 不改变单会话认证策略（`allow-multiple-sessions-same-user` 由下游 e2e 启动参数按需开启）。

## Task Route

`docs/analysis/2026-12-18-flux-test-cli-multispec-parallel-daemon-analysis.md` → 本计划 → `packages/flux-test-server/src/{spec-discovery,cli,spec-loader,daemon-server}.ts` → `docs/logs/2026/12-18.md`。

## Phase 1 — --spec 可重复传参

- [x] Fix: `SpecDiscoveryArgs.spec` 接受 `string | string[]`；多值去重排序（`spec-discovery.ts`）
- [x] Fix: `CliArgs.spec` → `specs?: string[]`；`parseArgs` 收集重复 `--spec`，缺值报 malformed（`cli.ts`）
- [x] Fix: `deriveRunMode` 适配数组（`cli.ts`）
- [x] Add: parseArgs 多值/单值/缺值 + deriveRunMode 测试（`cli.test.ts`）
- [x] Add: collectSpecFiles 多值去重排序测试（`spec-discovery.test.ts`）
- [x] Fix: `run-history.test.ts` deriveRunMode 断言适配

## Phase 2 — daemon 缓存观测端点

- [x] Add: `BundleCache.clear()`（`spec-loader.ts`，重置两张缓存与计数器）
- [x] Add: daemon `GET /cache/stats`、`POST /cache/clear`（Bearer 认证沿用）（`daemon-server.ts`）
- [x] Add: 端点测试（`daemon.test.ts`：计数器存在、clear 归零、403 守卫）

## Draft Review Record

- 独立 draft review 未运行（本计划为用户直接指令"拟制修改计划在上游修改"的会话内执行；偏离指南独立性条款，见 Execution 注记）。验证门禁以真实命令输出代替。

## Verification

- [x] Proof: `npx tsc --noEmit`（包内）0 错误
- [x] Proof: `npx vitest run` 51 files / 456 tests 全绿（单次偶发并发抖动失败复跑消失，与本变更无关——失败用例与本次触达文件无交集）
- [x] Proof: `pnpm --filter @nop-chaos/flux-test-server build` + `lint` 通过

## Closure

- Closure audit 未运行（独立性不可用，按指南条款计划保持 open）；行为验证以 Verification 三条真实命令输出为证。

## Execution

- Executor: 本会话（用户直接指令"在上游修改"的同会话执行；偏离指南"独立子代理执行"条款，已如实登记）

## Deferred But Adjudicated

- `--spec` glob 语义：`--dir` 已覆盖目录场景，暂不引入。
- daemon "旧 bundle" 疑似过时经验的复验：属 nop-app-erp 侧动作（对照部署 JAR 构建commit 重放踩坑步骤），见分析报告第 3 节。
