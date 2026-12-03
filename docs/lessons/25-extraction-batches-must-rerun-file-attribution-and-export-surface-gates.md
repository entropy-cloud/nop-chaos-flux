# Lesson 25: 结构抽取/重构批次必须在收口前重跑其可影响的静态门禁

## 背景

arm5 收官期（2026-12-03），`duplicates`/`oversized` 门禁治理批次对 6 个超限文件做组件/函数抽取（如 `picker-renderer.tsx` → `picker-tags.tsx`、`action-execution.ts` → `action-failure-utils.ts`）。抽取后该批次仅验证了 duplicates/oversized 两项目标门禁与包测试；结果在**独立 closure audit 进行中**才暴露：

- knip-baseline 新增 3 个未登记死导出（抽取时为透传而保留的 `export`）；
- ui-consistency 新增 2 个未登记裸控件实例（原 `picker-renderer.tsx` 的 2 个已裁决 raw chip 按钮随抽取**迁移**到新文件，豁免登记按文件归属失效）。

两类都曾在批次开始前为绿——是「重构动作本身让门禁回红」，且发生在全量验证声明之后。

## 规则

任何执行结构抽取/文件拆分/符号搬家的批次，收口清单必须包含**全部按文件归属或按导出面判定的静态门禁**的重跑，而不只是本轮目标门禁：

- 按文件归属判定：`check:audit-ui-consistency-gaps`（raw-control / hardcoded-color 豁免登记）、`check:oversized-code-files`；
- 按导出面判定：`check:knip-baseline`、`check:duplicates-baseline`；
- 抽取产物的豁免迁移必须**同步更新登记条目**（path 改名 + count 不变 + 迁移注记写入 reason/source），并在返回摘要中显式声明「实例迁移，总量不变」。

## 判别信号

「我抽取了一个组件/helper 到新文件」 ⇒ 立即跑 `knip-baseline` + `ui-consistency-gaps`（+ `duplicates-baseline` 若跨文件复制了实现）。

## 关联

- `docs/audits/2026-12-03-arm5-closure-audit.md` Non-blocking minor 4（事故记录）
- `docs/lessons/22-cdp-method-existence-must-be-probed-against-real-chrome-before-plan-wiring.md`（同类「绿门禁掩盖瞬时回红」家族）
