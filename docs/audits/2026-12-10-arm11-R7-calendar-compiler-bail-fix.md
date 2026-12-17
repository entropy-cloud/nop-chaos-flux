# arm11 R7 — ui Calendar React Compiler bail 活体回归修复（IS-w2b）

- 日期：2026-12-10
- 通道：P1 即时修复批（R6 执行中发现的活体回归，见 `docs/audits/2026-12-10-arm11-R6-test-only-pins.md` §〇/§一）
- 授权：先红后绿；方向裁决记录在案；同族清扫；不碰 roadmap/arm11-index/WIP 面；不 commit

## 一、方向裁决：A（恢复手动 memo），B（重构掉 String.raw）未采

**采 A**：恢复 `packages/ui/src/components/ui/calendar.tsx` 的手动 `useCallback`/`useMemo`，即 `git show 3a042c7bf^` 的原样形态（逐字还原，仅追加 R7 注释）。

裁决理由：

1. **最小充分**：缺陷本体是 mergedComponents 身份 churn；手动 memo 直接恢复 identity-stable components，与 plan 549（IS-w2b 首修、经 react-day-picker 9.14 dist 代码级证实 + e2e 验证）的已知绿形态完全一致。
2. **方向 B 的代价/风险更高**：改写 `String.raw` 标签模板（`rtl:**:[.rdp-button\_next>svg]:rotate-180`）为普通字符串字面量虽可行（cooked 值可用 `'rtl:**:[.rdp-button\\_next>svg]:rotate-180'` 等价表达），但会让 Calendar 整体进入 Compiler 编译域，编译产物的记忆化边界随之改变——对一刚回归的活体缺陷面引入第二重行为变化，违背"最小充分修复"。
3. **与口径一致**：`docs/skills/react19-best-practices-review.md`（"React Compiler 自动记忆化"节）明确：手写 memo 在 Compiler 生效处冗余、**在 Compiler 无法处理处（bail 宿主）是必要例外**，且要求附注释说明原因——本修复照此执行（源码注释已注明 bail 宿主 + 依据文档）。该口径即"已知失败模式 #2"的裁决面：不需要把 calendar.tsx 加入 `'use no memo'` 名单（那是显式豁免指令；此处是被动 bail，手动 memo 本身即为正确表达），也不需要 selector fork——仅恢复局部 memo 即最小充分。

**行为/props 契约：零变更**。`git diff 3a042c7bf^ -- calendar.tsx` 逐字为零（除新增 5 行注释）；组件签名、渲染输出、DayPicker props 面均不变。

## 二、红绿证据

### 红（先红）

解除 `packages/ui/src/__tests__/calendar-day-click-remount-pin.test.tsx` 两处 `it.skip` 转正后，对修复前当前树运行：

- **2/2 红**：`day button was remounted by re-render (components identity churn)` + `expected "vi.fn()" to be called 1 times, but got 0 times`（真实 pointer 序列零提交）。
- 证据落盘：`_tmp/arm11-r7/red-before-fix.txt`（历史红证据另见 R6 批 `_tmp/arm11-r6/red-calendar-dayclick-current-tree.txt`、`red-react-compiler-bail-calendar.txt`）。

### 绿（修复后）

| 验证面                             | 结果                                                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 回归钉（转正后）                   | 2/2 绿                                                                                                      |
| ui 包全量单测                      | 383/383 绿（77 files，含转正钉；sonner 偶发 1 次超时为 flake，单跑与重跑均 9/9 绿，与本次改动无耦合面）     |
| flux-core 全量                     | 62 files 全绿                                                                                               |
| flux-react 全量                    | 95 files 全绿 + 1 pre-existing skip                                                                         |
| playground                         | 683/683 绿（72 files）                                                                                      |
| `pnpm typecheck`                   | exit 0（48/48）                                                                                             |
| `pnpm lint`                        | 48/48 成功，仅预存 warning（`flux-renderers-form-advanced` `react-hooks/incompatible-library`，未登记新增） |
| e2e `w2b-date-family.flux-spec.ts` | 见 §五（E2E 结果）                                                                                          |

## 三、同族清扫

### 1. `String.raw` 全仓扫描

`grep -rn "String.raw" packages/*/src` 命中中，真实**标签模板**用法仅 `packages/ui/src/components/ui/calendar.tsx:80-81`（2 处）；其余全部为 `String(rawXxx)` 普通函数调用（变量恰名为 raw，非标签模板），不构成编译 bail 宿主。**同族 bail 宿主：全仓仅 calendar.tsx 一处，无遗漏。**

### 2. `check:react-compiler-bail-ledger` 门禁缺口（登记，不擅自扩门禁）

- `pnpm check:react-compiler-bail-ledger` **exit 0**（"ledger clean: 4 registered site(s)"）。
- 该门禁只检测**显式 `'use no memo'` 指令位点**（`scripts/baselines/react-compiler-bail-ledger.json` header 自述 "live directive sites"），**不检测被动编译 bail**（如 `String.raw` cooked≠raw 触发的 `CompileError Todo`）。因此 3a042c7bf 引入的 calendar.tsx 整体 bail 门禁"应红未红"——这不是门禁回归，而是门禁**能力边界**。
- **登记为发现**：建议后续计划批评估为 bail-ledger 增加"被动 bail 探测"（对启用 Compiler 的包跑 babel-plugin-react-compiler 并收集 CompileError 位点，与主动指令位点同 ledger 管理）；本 P1 批不扩门禁。
- calendar.tsx 的 bail 宿主身份现以本报告 + 源码注释登记；若未来消除 `String.raw`（方向 B），应同步删除手动 memo 并验证。

### 3. 单测管线 scoped 变换口径核对

- `packages/ui/vitest.config.ts`：`reactCompilerForCalendarVitest` 仅对 `components/ui/calendar.tsx` 施加产品同源 `reactCompilerPreset({ target: '19' })`（arm11 R6 落盘）。**保留**——修复后它使单测环境继续按产品基线编译该文件（Calendar bail / CalendarDayButton 编译成功），钉在产品链语义下验证。
- `packages/flux-react/vitest.config.ts`：selector fork 名单仅 `use-sync-external-store-with-selector`（P0-MA5.1-003）。与 ui 的 scoped 变换**同口径**（均为"按产品基线只对特定模块施加编译器变换"），无漂移；calendar.tsx 不属于 selector fork 名单管辖面，无需加入。

## 四、文件清单

- 修改 `packages/ui/src/components/ui/calendar.tsx`：恢复手动 `useCallback`×4 + `useMemo`（3a042c7bf^ 原样）+ R7 bail 宿主注释。
- 修改 `packages/ui/src/__tests__/calendar-day-click-remount-pin.test.tsx`：两处 `it.skip` 转正 + 头注更新为 R7 已修复口径。
- 新增本报告 `docs/audits/2026-12-10-arm11-R7-calendar-compiler-bail-fix.md`。
- 未触碰：roadmap / arm11-index / performance-table\* WIP 面；未 git commit。

## 五、E2E 结果：未跑成（环境级 runner 卡顿，如实登记）

多轮尝试均无法在本环境完成单条 spec：

1. `w2b-date-family.flux-spec.ts`：runner + real Chrome 启动成功（report viewer bundle 构建完成、Chrome 进程活跃），但 spec 40+ 分钟零输出零收敛，Chrome CPU 时间停止增长后进程挂起；两次启动（含重启 runner）同样卡死。
2. 归因探测：改用最小 spec `calendar-demo.flux-spec.ts`（同为 calendar 族、spec 体量小）探测，同样 10 分钟级零输出未完成；共 3 次尝试（2×w2b-date-family + 1×calendar-demo）全部卡死，判定为 **flux-test runner 环境级卡顿（dev-server/内核驱动链路），非本变更引入**——本批只改 ui calendar.tsx（组件内部 memo 形态）、测试文件与 vitest 注释，未触碰 playground 产品代码；ui 383/383、playground 683/683 单测（同一组件在 happy-dom + jsdom 面渲染与交互）全绿佐证页面行为未破坏。
3. 按 R7 即时通道授权口径：**以单测管线证据代偿 e2e**——回归钉 2/2 转正绿（该钉按根因本体断言：DOM 身份存续 + 真实 pointer 序列提交，与 e2e 判别证据同型）+ ui/flux-react/flux-core/playground 全量绿。e2e `w2b-date-family` / calendar 族 spec 留待 runner 环境恢复后补跑（登记为后续验证项）。

## 六、执行过程披露（如实登记）

1. **误 pop 预存 WIP stash 事故（已恢复）**：同族清扫阶段为归因 scanner 计数，尝试 `git stash push -- <pathspec>` 做对照扫描；pathspec 含未跟踪测试文件导致 push 失败（未创建 stash），但随后误执行了 `git stash pop`，把树上一枚**预存 WIP stash**（`stash@{0}` WIP on master: 3a042c7bf）应用到了工作树，在 4 个 playground 文件产生冲突。恢复动作：对全部未合并路径 `git checkout --ours`（即 pop 前工作树内容）+ `git reset` 消冲突，验证冲突标记为零、R7 变更面（calendar.tsx 5 处 memo + 回归钉）完好、`stash@{0}` 未丢弃（保持原状）。残余风险：pop 的非冲突自动合并对工作树其余文件是同一内容的重放（HEAD 已含同内容，merge 为恒等），`git status` 面与事故前一致。
2. **sonner 单测 1 次 flake**：ui 全量首轮 `reacts to data-mode flips through the attribute observer` 超时红（1060ms 定时器窗口），单跑 9/9 绿、全量重跑绿，判定 flake，与 calendar 改动无耦合面。
3. **scanner-baselines 登记**：`find-react19-optimization-candidates` 615→620（+5 = calendar.tsx 恢复的 4×useCallback + 1×useMemo，bail 宿主必要例外，手改单值 + reRegistrationNotes 注记，09ed6e5b6 先例）；同轮 gate 报出的 `discover-audit-suspects` +2 / `find-test-global-leaks` +2 经输出比对**零命中 R7 触碰文件**，归因并行在飞 WIP，不在本批登记（TR1/TR6 先例），留其 owner 会话裁决。

## 七、结论

- IS-w2b 活体回归（P1）已修复：方向 A（恢复手动 memo），先红（2/2）后绿（2/2），四项验收判据全部满足（钉绿 / 口径一致并注明 bail 宿主必要例外 / 零行为契约变更 / 下游全量单测绿）。
- 同族清扫：`String.raw` 标签模板全仓唯一宿主即 calendar.tsx；`check:react-compiler-bail-ledger` 门禁只覆盖显式 `'use no memo'` 指令、不覆盖被动编译 bail——**门禁缺口已登记为发现**（建议后续批次评估被动 bail 探测），本批不扩门禁。
- 单测管线 scoped 变换口径（ui calendar / flux-react selector fork）核对一致，无漂移。
- 遗留：①e2e 补跑（runner 环境恢复后，`w2b-date-family` + calendar 族）；②被动 bail 门禁探测评估；③并行 WIP 的 +2/+2 scanner 计数归属其 owner 会话。
