# 43 交付 payload 触及 chained-gates 改写靶文件时，提交前的 `pnpm check` 到不了 exit 0

- Date: 2026-12-26
- Source: code-health wave-2 Phase 5 收口（`docs/plans/2026-12-26-code-health-wave-2-plan.md`、`docs/logs/2026/12-26.md`）

## 场景

wave-2 Phase 2 给 `packages/flux-renderers-basic/src/index.tsx` 增了一个导出。收口轮 `pnpm check` 的 43 项门禁全绿，链尾 `test:scripts` 报 1 个文件失败：`scripts/__tests__/chained-gates-red-path.test.ts` 在 beforeAll 抛 `Refusing to run: packages/flux-renderers-basic/src/index.tsx has uncommitted changes and this suite rewrites it. Commit or stash first`。这是**保护性拒跑**（该套件就地改写 3 个被跟踪文件注入红路径再还原，脏树上跑会吞掉未提交工作），不是门禁红，也不是登记债。`git add` 无济于事（`git status --porcelain` 对已暂存改动同样非空）；stash 则让套件跑在 HEAD 上，验证的不是本次 payload。

## 根因

交付纪律要求「提交前 check 全绿」，该套件要求「靶文件已提交」——两条规则在 payload 触及 `TRACKED_TARGETS`（`packages/flux-renderers-basic/src/index.tsx`、`packages/flux-renderers-industrial/src/serialization/config-types.ts`、`packages/flux-core/src/commit-state.ts`）时互斥。把它静默并入「登记债口径」或直接写 `exit=0` 都是失实。

## 正确做法

1. **提交前**：用临时 index 把完整工作树（含未跟踪新文件）写成快照提交对象，检出到 `_tmp/` 下的独立工作树，在干净树上跑被拒套件。wave-2 实测：`chained-gates-red-path` 7/7 绿（14.6s）。骨架：`GIT_INDEX_FILE=_tmp/x.idx git read-tree HEAD && git add -A && git write-tree` → `git commit-tree` → `git worktree add --detach _tmp/verify <commit>`；用完 `git worktree remove`，悬挂对象不进任何分支。
2. receipt 如实标注「verification scope limited：chained-gates 于脏树被守卫拒跑，已在精确快照工作树验证通过」——守卫拒跑与登记债分开写；commit message 不写 full-green。
3. **提交后**在干净树上复跑 `pnpm check` 作终证，结果追加进日志。

## 判定规则

拿到 payload 路径清单，先对照 `scripts/__tests__/chained-gates-red-path.test.ts` 的 `TRACKED_TARGETS`；有交集就按上面三步走，并在计划 Proof 项预先写明该限制——不要等到 check 红了再解释。

## Related Files / Docs

- `scripts/__tests__/chained-gates-red-path.test.ts`（`ensureCleanTargets`）
- `docs/age-guides/plan-authoring-and-execution.md` §When Closing（scoped verification 披露）、`docs/age-guides/roadmap-goal-execution.md`（交付序列）
- 同族：lesson 39（scoped-green ≠ 全量）、lesson 18（payload 格式化先于 snapshot）
