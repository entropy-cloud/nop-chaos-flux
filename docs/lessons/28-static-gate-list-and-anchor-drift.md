# 28 清单/锚点类静态门禁双漂移：grep 命中≠指令本体、路径+regex 锚随拆分批量过期

- Date: 2026-12-07（arm9 MA1.1-008 + MR0.1 治红）
- 关联: `scripts/check-finite-prop-contracts.mjs` · `docs/skills/README.md §已知失败模式` · arm9 MR0.1 报告

## 两个实锤

1. **'use no memo' 清单漂移**：文档清单按 grep 命中维护，把"注释里提到该指令"（2 处，明示无 pragma）当成了指令本体——清单 3 → live 实测 4 个真实 pragma 文件，两个版本都"有 grep 证据"。
2. **finite-prop-contracts 锚点过期**：断言以文件路径+regex 锚定 definition 字段；GV-4b-D1 把 6 个声明表拆成 21 个分部模块后，6 条断言批量失配（门禁红），重锚才发现锚的是文件而非符号。

## 为什么 plausible

grep 命中是可复现的机械证据；路径锚在建库时与源码一一对应。两者都在结构变化（拆分/注释调整）时静默失真——且是**批量**失真，不是单点。

## 规则

- 维护"指令/注记存在性"清单时，必须以**指令本体**（pragma 行、AST 节点）为准，grep 命中只是候选池；登记时逐条回读上下文。
- 新建静态门禁优先锚定**稳定符号**（导出名、definition key、AST 形状）而非文件路径+regex；已存的路径锚门禁在声明表/组件拆分 plan 中必须列为受影响面并随波次重锚（GV-4b 后续波次 checklist 项）。
