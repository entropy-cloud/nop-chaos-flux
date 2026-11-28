# 18 交付快照前先对 payload 文件跑 prettier——husky 钩子会在 commit 时改写内容致 digest 漂移

> Date: 2026-11-29 · Source: TR1–TR5 五连交付（ea5fa6185/5ff8371cf/97fa3183a/153f1a74f/9e21282ff）全部触发 commit-exists-stop-and-reconcile + 5 次 docs(plans) 重绑定提交

## Problem Context

`tools/commit-plan.mjs` 交付流程要求 payload 快照 digest 达到固定点后才 commit；仓库 husky pre-commit 钩子（lint-staged → prettier --write）会对 staged 的 md/json 再格式化。TR1–TR5 每次交付都在 `--commit` 时报 `delivered-content-differs`（roadmap 或 plan 文件被钩子重排了表格/空白），于是每次都要走「重绑定裁定 + fresh snapshot + docs(plans) 重绑定提交」的收尾往返（M7-WI2/d7bfd8a14 确立并连续复用 5 次的先例）。

## Why The Wrong Judgment Was Plausible

快照固定点校验在**提交前**的工作树上做两次一致（此时文件尚未被钩子格式化），所以「固定点复验一致」完全成立——直到钩子在 commit 中途改写文件。这不是流程执行错误，而是两个都正确的机制（digest 固定点 × 提交时格式化）在交互上必然产生漂移；先例文档只写了「发生了怎么收尾」，没写「怎么一开始就避免」。

## Decisive Evidence

TR1–TR5 五次交付的 `Delivery blocked: delivered-content-differs` + 对应五次 `docs(plans): TRx 交付后收据重绑定` 提交（df8622fc9/6bfc9f82e/5f560f51f/3d710af51/6a165ab40），漂移文件均为 roadmap/plan（prettier 表格列对齐敏感面）。

## Decision Rule

- **取交付快照之前**，先对全部 payload 路径手动跑 `prettier --write`（与 husky 钩子同一配置），再 `--snapshot` 到固定点——钩子随后应为 no-op，digest 不漂移。
- 若仍遇 delivered-content-differs 且 commit 已落（AGE-Plan 回执在案）：按 commit-exists-stop-and-reconcile 先例做 digest-exempt 重绑定 + 重绑定裁定落 Closure + 单独 docs(plans) 提交；**不要** amend 或 force。
- 收据语法敏感行（payload/pass/accepted）保持单物理行——prettier 对超长行不换行时此纪律与格式化兼容；若 prettier 引入换行需重取快照再验证固定点。
