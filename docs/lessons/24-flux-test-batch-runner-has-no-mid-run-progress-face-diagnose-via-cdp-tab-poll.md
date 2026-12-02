# 24. flux-test 批量 runner 无过程可观测面——"卡死"判定必须先有 tab 轨迹证据

> Date: 2026-12-02
> Severity: tooling-blind-spot (一次误判毁掉整轮 e2e 证据链：对健康推进的批量轮过早 kill Chrome，制造 148 例 cdp-closed 假失败并抹掉真实结果)

## Scenario

mmr M6 收口轮在本机自起 dev server（4181）跑 e2e flux dir 全量批（249 specs）。三份间接信号同时指向"卡死"：`ps -o pcpu` 显示 runner 0% CPU、批量 run 目录长时间无增长、spec 输出零 flush。基于这些信号判定挂起并 kill 了 runner/Chrome——冲刷出的完整日志证明批量其实健康推进（被中断时 101 passed / 1 在册 perf 真失败），kill 制造了 148 例 `cdp-closed` 级联假失败，真实失败谱系被毁。

## Root Cause

三个信号全部是**误导性读数**，叠加 flux-test runner 的两个已知盲区（11-27 在案：stdout 全缓冲；本轮实证：批量 run dir 以首个 spec 命名、整批共享、结果与 index 仅在运行结束落盘）：

1. `ps -o pcpu` 是**进程生命周期平均值**——长时间运行的 runner 在 spec 间隙读数必然趋近 0%，不代表当前不工作；
2. 批量 run dir 只有一个（以 specPaths[0] 命名），**dir 数量不随 spec 推进增长**；空 dir ≠ 首个 spec 挂死；
3. stdout 全缓冲 → 重定向到文件时全程 0 字节，无法当进度信号。
   浏览器 tab 的实际 URL 是唯一诚实的进度面，而当时没有对它采样。

## 正确做法

对 `packages/flux-test-server` 批量轮做"是否挂起"判定前，**必须先建立 tab 轨迹通道**：通过 Chrome DevTools HTTP 端点（`lsof` 找 Chrome 的 `remote-debugging-port` → `GET /json` 取 `type==='page'` 的 tab URL）每 20-30s 采样一次落盘。判定规则：

- tab URL 在不同 spec 路由间轮换 = 批量健康推进，任何 CPU/日志/dir 读数都不得作为 kill 依据；
- tab URL **同一路由静止 > 5 分钟**才构成挂起嫌疑，此时 kill 才有取证价值（且 kill 前先记录当前 URL = 精确到 spec 的卡点证据）；
- 查看进度/结果一律走 `runs-index.json` 与冲刷后的完整日志，不以 run dir 数量为准；
- 想要实时日志，运行时把 stdout 接 TTY（行缓冲）或改 runner 落盘逐 spec 进度（结构修复属 runner owner 面，不在消费侧 patch）。

## 判定规则

在以任何"看起来卡住了"的间接信号为依据终止一个批量测试进程之前，先问：**这个信号是过程性的还是平均值的？它有没有被缓冲语义或共享目录语义污染？** 没有连续两点的过程性观测（如 tab URL 轮换轨迹）支撑，不构成 kill 依据；单点静止读数只值一次"再等等 + 建轨迹通道"，不值一次 kill。

## Related Files / Docs

- 事故现场：`_tmp/mmr-m6-e2e-fluxdir-1202c.log`（148 例 cdp-closed 级联 + 冲刷后的真实谱系）、`_tmp/mmr-m6-tab-trace.mjs`（本轮补建的采样器）
- 已知盲区登记：`docs/logs/2026/11-27.md`（runner stdout 全缓冲可观测性缺口在案）
- 同族教训：lesson 22（vendor API 引用必须实测取证——同一"证据纪律"在 CDP 与进程观测两个面上的应用）
