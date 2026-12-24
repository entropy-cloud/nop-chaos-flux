# 38 跨计划共享 worktree：基础设施激活切片必须排序在依赖订阅语义的计划落地之后

- Date: 2026-12-24
- Source: state-management-kernel roadmap WI5/WI7 并行执行（`docs/plans/state-management-kernel/2026-12-24-0200-1-wi5-locals-model-plan.md` / `2026-12-24-0300-1-wi7-derived-cell-migration-plan.md`）

## Problem Context

两个 accepted plan 在同一共享 worktree 上并行执行：WI5（locals 模型）想把 `$_crud.*`/`$_picker.*` 底层存储切到 kernel LocalCell；WI7（订阅迁移）同时把 `useScopeSelector` 从手写过滤迁到 kernel `watch`。两者各自独立验证都是绿的，但交错时 LocalCell 的同快照通知不再被 WI7 新订阅路径感知——picker 发布/确认流在组合树上变红。

## Wrong Judgment (plausible path)

按 WI 计划文本各自完整执行到底再集成：每个计划单独看都满足自己的验收命令，"并行 = 提速"的默认假设掩盖了**激活切片对另一计划订阅语义的隐式依赖**。

## Decisive Evidence

- 组合树上 `picker-schema-override` / `picker-crud-row-isolation` 红转绿仅随 LocalCell 生产激活回退发生（同 diff 内其余全绿）。
- 通道基础设施（`registerLocalsCell`/`__registerLocalsCell__` 幂等注册 + 空 cell 读透）先交付并由 `locals.test.ts` ④ 锁定后，回退不损失任何已验证能力。

## Decision Rule

1. **激活/切换类切片（把某机制"接到生产"）在计划排序时必须显式声明其依赖的语义面**；当依赖面属于另一个在飞计划（如订阅收集语义），激活项降级为该计划落地后的 Deferred 切片，并写明可执行的 replay 触发（本例：重放两处 `__registerLocalsCell__` 调用 + 复跑 picker/crud 套件）。
2. **共享 worktree 多计划并行的标准打法**：基础设施先行 + 测试锁定 + 显式 Deferred（named replay trigger）+ parity 红即回退生产接线——parity 红 ≠ 推翻设计，只是排序错误。
3. 共享面（日志、roadmap、基线 JSON、lockfile）在同一 worktree 多计划飞行时，任何一方发现冲突残留（UU/stash 丢失/基线漂移）必须立即上报协调者归零，不得自行 `stash drop`/`checkout` 吸收。

## Registration

- docs/lessons/README.md 一行索引（本文件）。
