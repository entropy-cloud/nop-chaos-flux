# Round 4 — Open-Ended Adversarial Review (Form Array Remapping, Host Action Providers & Surface Helpers)

- **Date**: 2026-12-03
- **Work Item**: `MA2.1` (`docs/backlog/audit-remediation-r5-roadmap.md`)
- **Starting Perspectives**: 表单数组状态机破坏者（`prepend`/`insert`/`swap`/`move` 对 `validationRuns`/`pendingValidationDebounces`/`validationAbortControllers` 的重映射不变式）+ 宿主契约与表单发布边界审查
- **Dedup Baseline**: Checked `round-01.md`..`round-03.md` and `docs/audits/2026-12-03-arm5-MA1.1-core-formula-compiler-deep.md` — zero overlap.
- **Scope Explored**: `packages/flux-runtime/src/{form-runtime-array,form-path-state,form-runtime-owner-external-errors}.ts`, `packages/flux-react/src/{slot-frame,form-publication,dialog-host-surface}.ts(x)`, `packages/flux-core/src/host-action-provider.ts`.

---

## R4-1 [P1] `remapValidationRunState` 原地改写 `validationRuns` / `pendingValidationDebounces` / `validationAbortControllers` 三个 `Map`，导致 `prepend`/`insert`/`swap`/`move` 覆写并丢失几乎全部移位项的校验运行态与防抖/取消句柄

- **发现来源视角**: 表单数组状态机破坏者
- **在哪里**:
  - `packages/flux-runtime/src/form-runtime-array.ts:24-109`
  - 对照同文件正确实现：`remapInitialFieldState`（`:111-137`）、`remapHiddenFields`（`:139-159`）与 `remapFieldStates`（`form-path-state.ts:95-129`）均构造新集合再替换
- **是什么**:
  `remapValidationRunState` 在执行数组项移位（`prependValue`、`insertValue`、`swapValue`、`moveValue`）时，按插入顺序遍历 `Array.from(map.keys())`，对每个路径原地执行 `map.delete(path); map.set(nextPath, value)`：
  1. **`prepend` / `insert`（`i => i + 1`）链式踩踏**：设原 `Map` 为 `{ 'items.0.name': 10, 'items.1.name': 20, 'items.2.name': 30 }`。第 1 步把 `0 → 1` 覆写了原来的 `1`（`20` 永久丢失）；第 2 步读取 `1` 时拿到刚写入的 `10` 并删除 `1` 再写到 `2`（覆盖 `30`）；第 3 步删除 `2` 再写到 `3`。循环结束时 `Map` 中**仅剩 `{ 'items.3.name': 10 }`**——`items.1.name` 与 `items.2.name` 彻底蒸发，原 `items.0.name` 被搬到了 `items.3.name`！
  2. **`swap(0, 1)` 互相删除**：`0 → 1` 覆写 `1`，随后 `1 → 0` 删除 `1` 并把 `0` 的旧值写回 `0`，最终只剩 `{ 'items.0.name': 10 }`，`items.1.name` 彻底消失！
  3. **对 `pendingValidationDebounces` 与 `validationAbortControllers` 的直接危害**：被覆写的 `pendingValidationDebounces` 定时器与 Promise resolver 成为孤儿句柄，后续 `cancelValidationDebounce` / `reset` / `dispose` 无法再清理它们；被覆写的 `AbortController` 失去索引，无法在后续字段编辑或表单提交/销毁时中止在飞的异步校验请求，进而允许过期的异步校验结果写回错位索引。
- **亲自核证（Node 探针直跑 `packages/flux-runtime/dist/form-runtime-array.js`）**:
  ```text
  after prepend (i => i + 1):
    validationRuns: { 'items.3.name': 10 }
    pendingValidationDebounces: { 'items.3.name': { id: 'd0' } }
    validationAbortControllers keys: [ 'items.3.name' ]
  after swap(0, 1):
    validationRuns: { 'items.0.name': 10 }
  ```
- **为什么值得关心**: 动态明细表（`input-table` / `array-field` / `combo`）的头部插入、中间插入、拖拽排序（`move`）、交换行（`swap`）全部走 `executeArrayMutation` → `remapValidationRunState`。改为先将全部非前缀条目保留、受影响条目收集到临时数组后再统一删除旧键并写入新键（两阶段写入），即可彻底消除原地踩踏。
- **信心水平**: 确定（已探针复现）。
