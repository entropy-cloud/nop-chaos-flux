# 多会话共享工作树的遗弃冲突解除纪律：内容级回退优先于代笔合并（2026-11-24，E3 Wave 12/13 执行期）

## Problem Context

E3 Wave 12/13 在同一工作树执行期间，另一个并行会话（visual-quality mission，plans 477–484）先置入 staged 变更、随后一次针对 3 天前 WIP（stash@{0}，161 文件 +6746/−831）的 `git stash pop` 在已演进 3 天的 HEAD 上大规模冲突：135 个冲突 hunk / 71 条未合并路径 / 40+ 源文件带 `<<<<<<< Updated upstream` 标记，且该会话 ~2.5h 零活动（遗弃态）。flux-i18n locale 冲突导致全仓 vitest/tsc transform 失败，playground vite 编译失败——**波次交付的全部运行时门禁物理不可执行**。

## Initial Judgment

两条歧路，都走不通：

1. **代笔语义合并**：106/135 hunk 为双方实质分歧（stash 侧旧功能 vs HEAD 侧 M1a/wave11/12 之后的演进），逐 hunk 合并等价于替另一个 mission 做工程决策——执行者没有该 mission 的意图上下文，合错了比不合更糟。
2. **等待对方恢复**：不可控；用户缺席，等待无上限地阻塞 roadmap 目标。

## Why It Looked Plausible

- 「合并掉」表面上是唯一能让树变绿的办法，且 hunk 粒度上多数并不复杂；
- 「等待」符合不干预他他会话的保守直觉。

## 正确路径：三条判据先于任何动作

1. **所有权判别**：冲突文件集 ∩ 本 mission 文件集 = 0（stash-files.txt 与 wave12/13 名单 grep 交叉为 0）——冲突\_mass 全部属于另一 mission，我的 mission 只需要"树能编译"，不需要那些文件的任何特定内容。
2. **可逆性判别**：stash 条目在 pop 冲突时**保留**（git 行为），stage 1/2/3 blob 均在对象库（`git ls-files -u` 可复原）——即"回退 pop"不销毁任何人的工作，对方会话复活后可重新 pop 或拣选。
3. **活动判别**：文件 mtime + gitdir 状态（MERGE_HEAD/AUTO_MERGE 消失）+ 时长（>2h 零变化）→ 遗弃而非暂停。

三条全满足后，采取 **Policy B（内容级回退 pop）**：全量快照（`git ls-files -u`、status、diff 到 /tmp）→ stash 名单内 149 文件工作树内容写回 HEAD blob、11 个 stash 新增文件移出工作树 → index 条目仅对名单内路径复位 HEAD。结果：冲突标记清零、typecheck exit 0、stash 完整保留。

## Why It Was Right（事后验证）

- Wave 12/13 随后全部收口交付（5c285fb8、cc7c9e00c），无一并入任何 visual-quality 内容；
- 对方 mission 的 WIP 零损失（stash 仍在，随时可重放）；
- 唯一越界操作是第一棒 executor 为解阻 pnpm 解析改了 2 个 package.json 的 tiptap 版本侧——事后核对恰与 HEAD 内容一致，无损。

## 可复用的模式（How To Recognize Next Time）

共享工作树上遇到他人遗弃的 git 冲突态时，按序问三个问题：**这些路径归谁？回退是否可逆（stash/对象库留存）？对方是否真的停了（mtime/gitdir/时长）？** 三票齐才允许"内容级回退"；永远不要：代笔语义合并、`git add -A`/`checkout .` 级别的清扫、或替对方会话"完成"其 staged 工作（Wave 12 收口审计即由此裁决 print-designer.spec.ts 暂留——并行 plan 479 对它有 staged 变更，宁可改台账数字 38→23 改 38→24 也不覆盖）。

配套纪律（本仓已实证有效）：交付一律 **path-scoped commit**（`git commit -- <paths>`，HEAD+路径构造，绕开共享 index 的相互污染）；验证轮内每小时复查 `git status` 计数与关键文件 mtime，树面异动即暂停证据轮（Wave 13 flux-dir R4 被并行编辑污染，逐红 solo 归因在册后如实记"未达成"，不伪造 pass 线）。

## Evidence

- 干预全记录：`docs/logs/2026-11-24.md`「并行 stash-pop 冲突解除」节；快照在 /tmp/w13-recovery/（unmerged-stages.txt 含 stage sha）。
- Wave 12 收口审计对 print-designer 暂留的裁决与三处台账勘误（38→24）。
- Wave 13 flux-dir 污染轮的逐红 solo 归因记录（plan ## Verification 与 §5.5 记账 2）。
