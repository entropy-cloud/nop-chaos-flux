# 注释文本内 `*/` 序列终止块注释：文档化通配符模式（`cell-*/gallery-*`）会让 .flux-spec 构建恰红

## Problem Context

E5 T4 Phase 2 批量语义改写（plan `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md`，2026-11-28）要求每个 spec 文件头落"裁定性零改写注释档"，描述残留 DOM 句柄的形态与理由。注释里自然会用通配符描述族群——如 `bs-*/lp-* testid`、`cell-*/gallery-*/cal-event .first() gates`。

## Initial Judgment

"这只是注释，内容不影响构建；按 Wave 9 的注释档格式把残留面写清楚即可。"

## Why It Looked Plausible

- 同批 20 个 spec 大多注释成功且 runner 绿，模板看起来是安全的；
- 波注记/daily log 里早已大量使用 `data-slot ai-\* 族` 这类转义写法，但转义的必要性没有被提炼成显式规则——只有"runner stdout 门禁计数"一个 hazard 在册（Wave 2 注记：注释字面提及 `ft.evaluate` 等会被门禁误计数），`*/` 是另一种、且会直接**破坏构建**的形态，未被识别。

## Why It Was Wrong

- `cell-*/gallery-*` 内含 `*/`——正是 JS/TS 块注释的终止序列。注释在通配符处被提前闭合，剩余文本变成裸 token，esbuild 解析报 `ERROR: Unexpected "*"` / `Unexpected "}"`，spec 恰红（构建失败，不是断言失败）；
- **同会话两次独立踩中**：Wave 10 `landing-bisheng-replica`（`bs-*/lp-*`，esbuild `Unexpected "*"`）与 Wave 13 `notion-replica-visual`（`cell-*/gallery-*`）——每次都要 runner 一轮才暴露，单飞成本 ~分钟级；
- 波注记本身也中招过一次（Wave 13 注记里 `cell-*/gallery-*` 字面进 markdown 倒无碍，但说明写作者没有形成肌肉记忆）。

## Decisive Evidence

- `pnpm test:flux -- --spec …` 报 `Build failed with 1 error: …N:NN: ERROR: Unexpected "*"`，行号指向注释行；
- 两处修复相同：改述措辞规避 `*/`（`bs-/lp-`、`the cell-/gallery-/cal-event … gates`），复跑即绿（landing-bisheng 3.3s、notion-replica-visual 17.5s）；
- grep 复核全仓 `.flux-spec.ts` 注释块内不再有 `*/` 序列（除注释自身的闭合）。

## Correct Decision Rule

**在块注释内书写族群/通配符描述时，禁止出现 `*/` 字符序列**：用改述（`cell- 与 gallery- 族`、`cell-/gallery-`）或转义占位（`ai-\* 族`）表达；落笔后自查一次"注释文本中不含 `*/`"。同族守则：注释里提及门禁计数 token（`ft.evaluate`/`getByTestId` 字面）会被 `check:e2e-dom-assertion-gate` 误计数（Wave 2 在册 hazard）——注释措辞同样要避开计数 token 字面。

## Preventive Checklist

- 新写/修改 spec 文件头注释档时，写完立刻 `grep -n '\*/' <file>` 确认首个 `*/` 就是注释闭合；
- 注释档模板里描述族群一律用"X- 与 Y- 族"顿号改述，不用 `X-*/Y-*` 斜杠串联；
- PR/commit 前对改动 spec 做一次单飞（哪怕注释-only 改动）——构建错误只在 runner 路径暴露，语法检查（eslint）对块注释闭合不报错。

## Related

- `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md` Wave 2 注记（注释 token 误计入门禁的同族 hazard）；
- lesson 11（扫描器假阳性盲区：注释文本影响门禁面——本条是其"影响构建面"姊妹形态）。
