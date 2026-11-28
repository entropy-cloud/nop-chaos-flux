# 17 扫描器增量归因必须用全列表对比，不可用 scoped 扫描推断

> Date: 2026-11-29 · Source: TR1 交付轮 duplicates 归因勘误（plan 2026-11-28-tr1-report-data-model-plan Closure；并行 M4b 会话日志条目）

## Problem Context

`pnpm check` 的 numeric-baseline 门禁（scanner-baselines / duplicates-baseline）在多会话共享工作树上运行：某次交付发现计数超基线时，交付方需要回答「+N 是我的还是并行 WIP 的」。TR1 交付轮（2026-11-28）中，协调者用 **scoped jscpd 扫描**（只扫 flux-test-driver/flux-test-server 两包）归因 duplicates +2，得出「本 plan 零贡献、余额为并行会话瞬态」的结论并据此登记基线；同窗并行的 M4b 会话用 stash A/B 归因出相反结论（+2 落在 TR1 自己的 expect.ts WIP）。

## Why The Wrong Judgment Was Plausible

scoped 扫描确实在两包内只找到 2 对克隆，且都能对到已登记形态（input↔types 镜像、types Axe 区↔axe-runner）——「本包无新克隆」在该扫描视野内是真的。漏洞在于：**新增克隆对是 intra-file 的**（expect.ts 内部 why 判定三分支加计时改写后 part/evidenceType 两个 try 块自相似成对），scoped 扫描按文件对聚合时它就在视野里，但归因者只核对「涉及本包的克隆对是否都是已登记形态」，没有把 scoped 列表与全仓列表的差集做比对——新对属于本包却不与任何已登记对对应。

## Decisive Evidence

M4b 会话的 stash A/B（不含其 WIP 时计数回落）+ 交付复核时 `pnpm check:duplicates:detail` 全列表中出现的 expect.ts [137:16-144:5] ↔ [153:5-160:6] 新对（7 行/99 tokens，与 TR1 计时改写 diff 精确对应）。修复走真实去重（whyCheck 共享 helper）后驱动包克隆回落至已登记单对。

## Decision Rule

- **归因基线增量（duplicates/scanner/knip/deps 任一门禁）时，必须用该门禁的全量明细列表做差集比对**（如 `pnpm check:duplicates:detail` 全列表 grep 本 plan 触碰文件），scoped/子集扫描只能作为辅助证据，不得作为归因结论的唯一依据。
- 两个会话对同一增量给出矛盾归因时，以能展示**逐条目**差集的一方为准；无法逐条时按「可能是自己的」保守处置（真实修复优先于登记）。
- 登记基线后发现归因错误的，勘误注记必须写明「谁对、原注错在哪、修正动作」（TR1 duplicates-baseline \_note 勘误即此格式）。
