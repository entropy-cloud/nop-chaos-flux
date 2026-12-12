# arm11 R5：Dialog×Drawer 栈互破修复（AR10-01）

- 日期：2026-12-10
- 来源：`docs/audits/arm10-index.md` P2-MA2.2-AR10-01 → `docs/audits/2026-12-10-arm11-MA1.3-deferred-adjudication.md`（立项候选，转 MR1.0 R 行）→ `docs/audits/2026-12-10-arm11-MR1.0-adjudication.md` §二 R5
- 状态：已完成（先红后绿）

## 1. 现症（live 证据，修复前）

- `packages/flux-react/src/dialog-host.tsx:142-148`：topmost 计算只认 `kind === 'dialog'`。drawer 压在 dialog 上时，底层 dialog 仍被判定为 topmost。
- `DrawerView`（原 :395-498）：不接收 `isTopmost`，也不向 `SurfaceChromeShell` 传 `shouldClose`——drawer 自身的 Esc/outside-press 无栈仲裁，且它压着 dialog 时 dialog 的仲裁把 drawer 视为不存在。
- 实际后果：drawer 开启后按 Esc / 遮罩点击，静默关掉底层 dialog（用户从未请求关闭）。

## 2. 先红：契约测试

文件：`packages/flux-react/src/__tests__/dialog-host-close-behavior.test.tsx`（沿既有先例文件追加 describe `DialogHost mixed Dialog×Drawer stack arbitration (AR10-01 / R5)`），钉住四条契约：

1. drawer 在栈顶时 Esc 关 drawer、不关 dialog（topmost 仲裁覆盖两种 kind）。
2. dialog 后开压在 drawer 上时 Esc 关 dialog、不关 drawer（反向）。
3. drawer 在栈顶时 dialog 的 outside-press 必须失效；drawer 自身 outside-press 正常关闭。
4. 非栈顶表面的显式 close-press 仍可用（surface close 路径直调 `surfaceRuntime.close`，绕过仲裁）。

红阶段运行结果：3 failed（契约 1/2/3，drawer 无 shouldClose 且 dialog 被误判 topmost）/ 契约 4 修复前即绿（直调路径本就绕过仲裁）。

## 3. 修复（`packages/flux-react/src/dialog-host.tsx`）

1. topmost 计算改为 kind 无关：`topmostSurfaceId = surfaces[surfaces.length - 1]?.id`（栈序末尾即交互顶层，dialog/drawer 一视同仁）。
2. `DrawerView` 新增 `isTopmost` prop，并向 `SurfaceChromeShell` 传入与 `DialogView` 相同语义的 `shouldClose`：非栈顶时 `outside-press` / `escape-key` 拒绝关闭；`close-press` 及 `surfaceRuntime.close` 直调路径不受影响。
3. `Drawer` 原语补 `modal={isTopmost}`，与 `DialogView` 的 `modal={isTopmost}` 对齐（非栈顶 drawer 不再以 modal 态抢焦点/事件）。Base UI `Drawer.Root` 原生支持 `modal?: boolean | 'trap-focus'`（@base-ui/react 1.3.0 DrawerRoot.d.ts）。
4. dialog 侧行为零回归：`DialogView` 的 `isTopmost` 现在包含 drawer 在上的情形（此前 drawer 在上时 dialog 被误判 topmost），`stackIndex` 仍按 dialog 计数（顶部锚定偏移语义不变）。

## 4. 同族清扫

- kind 全集：`packages/flux-core/src/types/runtime.ts:194` 定义 `kind: 'dialog' | 'drawer' | 'sheet'`。
- `'sheet'` 全仓 grep（flux-react / flux-renderers-\*，排除测试）无任何生产方/消费方——仅类型联合中的合法值，当前无 sheet 表面实例化。若未来出现，DialogHost 的 else 分支会走 DrawerView 壳，已自动纳入 kind 无关仲裁。
- 栈生产方核对：`packages/flux-renderers-basic/src/use-surface-renderer.ts` 仅产出 `dialog`/`drawer` 两种 kind，且都写入同一 `surfaceRuntime` 栈、由唯一宿主 `DialogHost`（`packages/flux-react/src/dialog-host.tsx`）渲染——全部被本次修复覆盖。
- 独立弹层实现（不走 dialog-host 栈，豁免）：flux-renderers 中的 Popover / DropdownMenu / Tooltip / HoverCard / ContextMenu 等均为 `@nop-chaos/ui` 原语直用，无栈序交互语义（不叠加、不互斥），不适用本仲裁；`grep isTopmost|topmost` 确认仓库内无其它栈仲裁实现。

## 5. 验证

- 新契约测试：先红（3 failed）→ 后绿（`vitest run -t "AR10-01"`：4 passed）。
- flux-react 全量单测：95 passed / 1 skipped（文件），659 passed / 1 skipped（用例）。
- `pnpm --filter @nop-chaos/flux-react typecheck`：通过。
- `pnpm --filter @nop-chaos/flux-react lint`：通过。
- 未 git commit（按任务约束）。

## 6. 变更文件清单

- `packages/flux-react/src/dialog-host.tsx`（仲裁扩全 kind + DrawerView isTopmost/shouldClose/modal 接线）
- `packages/flux-react/src/__tests__/dialog-host-close-behavior.test.tsx`（新增 AR10-01 契约 describe）
- 本报告
