# 40 错误消息字符串会进入 style-ratchet 扫描面：避免 `[x:y]` 形态的标签串

- Date: 2026-12-25
- Source: WI8 CF-2（`check:style-system-ratchet` arbitraryUtilityTokens +1，根因是 `flux-renderers-content/src/item-scope.ts` 错误串 `[cards:item-scope]`）

## Rule

在 `packages/*/src` 写运行时错误/日志字符串时，避免 `[tag:subtag]` 形态的方括号标签——style-ratchet 扫描器把带结构性标记（`:`）的方括号段计为 Tailwind arbitrary utility token，产生假阳性 +1 并级联污染 `test:scripts`（ratchet 门禁测试）。需要前缀标签时用无括号形态（`tag:subtag: message`）。修复口径：改字符串，不改 ratchet/scanner。
