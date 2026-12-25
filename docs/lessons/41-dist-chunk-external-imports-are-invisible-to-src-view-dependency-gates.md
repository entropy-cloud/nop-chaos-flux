# 41 dist chunk 的外部导入对 src 视图依赖声明与 src-only 依赖门禁不可见

- Date: 2026-12-25
- Source: WI11 闭包审计（flux-bundle zustand peer 保留裁定；`docs/plans/state-management-kernel/2026-12-24-0900-1-wi11-signal-kernel-switch-plan.md`）

## Rule

包的依赖面有两个视图：**src 视图**（package.json deps/peer + src import 扫描，knip 等门禁的视野）与 **dist 视图**（构建产物实际打包/引用的运行时导入）。当某包的 dist 捆绑了范围外子系统的 chunk（如 flux-bundle dist 内的 flux-xlang-debug editor chunk，其以 host-owned-external 形态 import zustand/vanilla）时：src 视图显示"该依赖可移除"，dist 视图上移除它会直接破坏构建/运行时。**宣称移除一个 peer/deps 前，必须对 dist 产物做一次 import 扫描**（`grep "from \"zustand" packages/*/dist/**/*.js` 级别），并把"dist chunk 外部导入"作为 src-only 门禁的已知盲区记录在裁决里。knip 的 src-only 视图给出的 shrink 建议在这类包上是不可信的。
