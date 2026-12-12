# Lesson 31: 删除手动 memo 前必须核实 React Compiler 对该组件真实编译成功

- **日期**: 2026-12-12（arm11 R6/R7 发现）
- **来源**: commit `3a042c7bf`（2026-12-07）删除 `packages/ui/src/components/ui/calendar.tsx` 的 4×useCallback + 1×useMemo，声称由 React Compiler 兜底；但 `babel-plugin-react-compiler` 对 `Calendar` 组件**编译 bail**（`String.raw` 标签模板 cooked≠raw 触发 CompileError Todo），仅内层 `CalendarDayButton` 被编译。组件对象身份失去保障 → 重渲染时 day button DOM 节点被替换 → 真实指针序列（pointerdown→focusin→mouseup→click）零提交——即 IS-w2b"日选全灭"根因在产品构建链复活。arm11 R6 的根因本体回归钉（`packages/ui/src/__tests__/calendar-day-click-remount-pin.test.tsx`）对缺陷树 2/2 红、R7 恢复手动 memo 后 2/2 绿。

## 规则

1. **bail 宿主是手动 memo 的合法必要例外**（`docs/skills/react19-best-practices-review.md` failure-mode #2 家族）：在删除任何手动 useMemo/useCallback 前，必须确认该组件确实被 React Compiler 编译（无 bail）。**"文件里没有 `'use no memo'` 指令"≠"Compiler 已覆盖"**——被动 bail（如 String.raw CompileError、Todo 判定）静默使组件回到未记忆化基线。
2. **门禁盲区（已登记不扩）**：`check:react-compiler-bail-ledger` 只检测显式 `'use no memo'` 指令，不检测被动编译 bail。后续批次可评估"被动 bail 探测"（如对 strip 候选组件跑 babel 编译断言）。
3. **全仓核查结论**：`String.raw` 标签模板在组件文件中唯一宿主即 calendar.tsx（其余命中为 `String(raw)` 普通调用），无其它同型 bail 宿主。
4. **恢复形态**：恢复的 memo 位点按 bail 宿主必要例外登记 scanner-baselines（react19 candidates 615→620 + notes），组件内附注释说明 bail 依据。

## 关联

- failure-mode #2（`docs/skills/README.md`）与 `docs/references/deep-audit-calibration-patterns.md` 的 memo 相关裁定。
- 回归钉转正条件与 e2e 补跑台账见 `docs/audits/arm11-index.md` 簿记注记 ②。
