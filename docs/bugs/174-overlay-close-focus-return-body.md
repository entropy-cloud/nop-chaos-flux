# Bug 174 — use-overlay-semantics 弹层关闭后焦点归还 body 而非触发元素（真机路径）

- **Status**: `open`（arm9 MV-LIVE-001；R2 successor 承接）
- **Date**: 2026-12-07
- **Severity**: P2（键盘可达性：关闭弹层后焦点丢失到 body，键盘用户需重新 Tab 定位）

## Symptom

arm9 MV 真机复测：number-keyboard / picker×4 / action-sheet 共 7/7 采样，Esc 关闭弹层后 `document.activeElement` 为 body 而非触发元素。同期 R2 单测（`overlay-semantics.test.tsx` 焦点归还断言）全绿——单测与真机行为存在口径差（疑似 synthetic keydown 派发路径 vs hook 归还时序）。

## Root Cause（待诊断）

`packages/flux-renderers-mobile/src/hooks/use-overlay-semantics.ts` 的关闭焦点归还逻辑在真机路径未生效或时序被覆盖；需真机指针/synthetic 双路径复核后定位（successor：R2 批，登记于 `docs/audits/arm9-index.md` §MV 真机复测新发现登记）。

## Tests

- 复测证据：`docs/audits/2026-12-07-arm9-MV-live-recheck.md` 发现 1（读数 7/7）
- 修复验收标准：真机 Esc 关闭后 `activeElement === 触发元素`，desktop/mobile 双路径一致
