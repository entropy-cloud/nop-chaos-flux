# 100 — ItemScope 全局缓存跨 page runtime 键碰撞（crud-selection-parity list-mode 红根因）

## 1. Problem

playground `crud-selection-parity` list-mode 用例（WI12 2026-12-24 登记、WI9 复核同签名的既有红）："counter tracks actual toggled-on items" 断言 `expected 0 to be greater than 0`——点击两个 `list-mode-toggle` 后没有任何按钮 label 翻转为 "✓ Selected"（计数器本身可变）。cards-mode 同构用例恒绿。单包套件（flux-renderers-data `crud-list-mode`）全绿，红仅在多 scenario 组合页出现。

## Reproduction

`pnpm --filter @nop-chaos/flux-playground test -- crud-selection-parity` → list-mode case 红；stash 清树（基线 457db892a / 1afc6d2a3）同红，与在途 diff 无关。

## Root Cause

`packages/flux-runtime/src/state-kernel/item-scope.ts` 的 ItemScope 缓存是 **模块级全局 Map**，键为 `ownerScope.id::segmentKey::collectionPath::itemKey`。而每个 page runtime 都把页面 scope 命名为固定 id `page-root-validation`（`runtime-owned-factories.ts`），owner scope id 字符串并不全局唯一。`crud-lab-page.tsx` 中 cards scenario 先挂载、list scenario 后挂载，两者 records 的 itemKey（`m1…`）与 collectionPath（`items`）完全相同 → list carrier 的 `ListItemView`（`createItemScopeOn` → `acquireItemScope`）对全部 10 行命中 **cards scenario 创建的缓存项**（实测 10/10 `created:false`）。被复用的 item scope 携带 cards 的父链：行内 `$slot.item.id` 仍可解析（frame 走 locals channel 按行写入），但 `$selList` 被解析到 cards 的 page scope（该处永远不存在）→ `ARRAYINCLUDES($selList, $slot.item.id)` 恒 false，label 永不翻转。单包套件因从不共现两个键碰撞的 page runtime 而全绿——典型的"看起来是 playground 组合问题，实际是 runtime 缓存身份定义问题"。

## Fix

缓存改为 **per owner-scope 实例**：`WeakMap<ScopeRef, Map<tripleKey, ItemScope>>`；dispose / releaseItemScope 从属主实例的 map 删除；live-entry 计数保留 `__getItemScopeCacheSizeForTests` / `__resetItemScopeCachesForTests` 语义。同 owner 内复用语义不变；跨 runtime 的 id 字符串碰撞从结构上不可能。

## Regression Protection

`packages/flux-runtime/src/state-kernel/__tests__/item-scope.test.ts` 新增 ⑥a："owner-instance identity: identical owner id strings across page runtimes never share cache entries"——两个不同 owner 实例使用相同 id 字符串 `'owner'` 必须得到独立 item scope（不同引用、cache size 2、eviction 归 0）。既有断言零削弱。

## Verification

- playground crud-selection-parity 800/800 绿（含原红用例）
- flux-renderers-data 全包绿；flux-runtime 1800 passed | 1 skipped
- `pnpm typecheck` 全仓 exit 0

## Lessons

- 以"id 字符串"作全局身份的缓存/注册表，必须确认 id 的生成域全局唯一，否则应绑定实例引用（WeakMap）而非字符串。
- 单包绿 + 组合红 = 怀疑跨实例共享状态；插桩 `created:false` 命中率是定位缓存碰撞的高效手段。
