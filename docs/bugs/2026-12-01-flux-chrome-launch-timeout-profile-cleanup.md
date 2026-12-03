# Chrome 启动超时被临时目录清理错误覆盖

## Problem

在 Windows 上，Chrome 未在 10 秒内报告 DevTools WebSocket 地址时，Flux runner 本应返回 `cdp-launch-failed`。如果 Chrome 此时仍锁着自己的临时 profile，Node 会抛出未捕获的 `EPERM` 并提前终止，导致 runner 不能正常报告启动失败。

## Reproduction

`pnpm --filter @nop-chaos/flux-test-server exec vitest run src/launcher-profile-cleanup.test.ts --cache=false`。测试用不会报告端点的模拟子进程触发超时，并令该次 profile 删除抛出 `EPERM`；无需 Chrome、真实锁文件或系统负载。

## Diagnostic Method

MES 联合验收预检先通过仅含静态 HTML 的真实 CDP 探针，再在启动 Playground 时看到 `rmSync` 的未捕获栈。静态页面能够加载和读 DOM，排除了 Chrome/CDP 完全不可用；失败发生在新 Chrome 进程报告地址之前，所以不能归因于 Schema、业务或 debugger 导入。用虚拟定时器还原同一顺序，复现同一个清理错误泄出。

## Root Cause

`launchBrowser` 的启动超时回调在拒绝原 Promise 后仍同步删除目录；该调用不同于正常关闭路径，未保护文件系统异常。在 timer callback 中抛出的异常不由已经被拒绝的 Promise 捕获。

## Fix

复用同一个 best-effort profile 清理函数，保证启动超时、同步启动异常及正常关闭的清理失败不覆盖原结果。没有改变 Chrome 的启动预算，也不把启动失败当成通过。

## Tests

单测断言锁住 profile 时仍调用清理和结束子进程，调用方收到原始 `cdp-launch-failed`，且定时器不再抛出 `EPERM`。

## Affected Artifacts

- [launcher.ts](../../packages/flux-test-server/src/launcher.ts)：Chrome profile 清理和启动超时。
- [launcher-profile-cleanup.test.ts](../../packages/flux-test-server/src/launcher-profile-cleanup.test.ts)：模拟超时和 Windows 锁文件。

## Notes For Future Refactors

- 调用 `reject()` 后的清理仍可能另行抛错；应保留类型化主故障，不能用清理异常替换它。
- 此修复不处理未能及时启动 Chrome 的原因。真实 MES 预检与回归仍需另行通过。
