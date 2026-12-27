# 45 load-bearing memoization 本身就是 scanner 计数对象——性能修复计划的基线预期方向必须先对表规则面

- Date: 2026-12-27
- Source: code-health wave-3 Phase 3（PF-07/08 cards/tree 行级 bailout）实测 react19 候选 617→620（+3），计划写作时预期「收缩」为方向估计错误

## Rule

为「该 memo 而未 memo」缺口补 `React.memo`/`useMemo`/`useCallback` 的性能修复，**必然同时**成为 `find-react19-optimization-candidates` 的命中对象（redundant-use-\* 规则不区分 load-bearing 与冗余包裹）——修复的本质就是把渲染契约从 Compiler 隐式接管改为显式 memo 化，规则面看到的正是这个显式形态。因此：

1. 性能修复计划在写基线预期前，必须先对表目标 scanner 的规则面：修复形态与命中形态是否同构。同构时，Exit Criteria 的基线预期应写「裁决性上升 +N（附同桶先例）」而不是「收缩」。
2. 修复交付时的升回写必须附三要素：逐命中归因（file:line）、同桶先例引用（如 list-item-view:15 / list-renderer:422）、判别测试或语义论证（证明 memo 是行为契约而非冗余包裹）。
3. 同理适用于任何「修复动作的副产物会被门禁计数」的场景（如归并重构产生的新同构克隆对会计入 duplicates——wave-3 ref-stable handleSelect 对齐 list 先例形态即为 +1 实例）：基线预期 = 机械推演门禁规则，不是直觉。
