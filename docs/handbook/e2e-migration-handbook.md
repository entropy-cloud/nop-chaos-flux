# E2E 迁移 handbook（Playwright → flux-test 定稿）

> 状态：E4 定稿（plan `docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md` Phase 4）。权威来源 = `docs/research/2026-11-17-flux-test-backend-design.md` §5.1/§5.2（本文件为其操作面收敛定稿）；批次台账 = 设计文档 §5.5（批次 1–14）。
> 适用面：`tests/e2e/flux/*.flux-spec.ts`（Playwright 依赖已于 E4 删除，本 handbook 保留 API 映射作为历史语义对照 + 新增用例写法规范）。

## 1. 运行面

- runner：`pnpm test:flux -- --spec <file> | -- --dir tests/e2e/flux`（单飞 / 全量；超长 spec 预算注册在 `packages/flux-test-server/src/cli.ts` specTimeouts，实测超默认 30s 才注册）。
- Console：`http://127.0.0.1:<port>/__flux_test__`（Launchpad / Runner 结果流 / Command Log / Watch / 断言详情抽屉；E4 起另有历史 run 与视觉 diff 画廊）。
- dev server：runner 假定 playground 已在 4175 运行（`cd apps/playground && npx vite --port 4175 --strictPort`）；runner 自持 dev server 生命周期是已登记 infra finding（Wave 14，E4 未承接——reopen 事件 = 后继 runner infra plan）。
- Node 侧验证面（E4 起归 vitest harness，入 `pnpm test:scripts`）：`scripts/__tests__/e2e-legacy-flux-bundle-built-dist.harness.test.ts`（2 用例）、`scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts`（5 用例）——自孵化自清理（构建/服务/浏览器/端口全自持；共享 driver `scripts/__tests__/lib/legacy-e2e-browser.ts` 复刻旧 fixtures.ts 错误监视语义）。

## 2. API 映射表（历史对照；Playwright 已删除，仅语义参照）

| Playwright                          | flux-test                                         | 备注                                                                                                 |
| ----------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------- |
| `page.goto`                         | `ft.goto`                                         | hash 路由同 URL goto 是 no-op → `/#/` bounce                                                         |
| `page.getByTestId` / `page.locator` | `ft.getByTestId` / `ft.locator`                   | **不支持链式** `.nth().locator()`/`.getByTestId()`（静默退化为全文档查询）→ 扁平 CSS + `.nth(i)`     |
| `page.evaluate`                     | 优先白盒 API；无法替换走 `ft.evaluate`            | evaluate 债务逐 site `TODO(migrate-debt)` 登记（现值 361，只减不增）                                 |
| `page.keyboard/mouse`               | `ft.keyboard` / `ft.mouse` / Locator 真实输入通道 | 真实 CDP Input（trust 事件）；点击前 scrollIntoView(block+inline:center) + 视口 clamp                |
| `page.waitFor` / `waitForTimeout`   | `ft.waitFor({type:'stability'})` / retry helpers  | networkidle+sleep → stability 门 + settle                                                            |
| `page.screenshot`                   | `ft.screenshot`（M2 capture）                     | visual 走 hash 断言                                                                                  |
| `test.use({timezoneId})`            | `ft.setTimezone(id)`                              | Wave 14：Emulation.setTimezoneOverride                                                               |
| `page.clock.setFixedTime`           | `ft.clock.setFixedTime(ms)` / `restore()`         | Playwright 官方语义：Date 冻结、timers 真实运行、performance.now 锚定推进                            |
| `locator.setInputFiles`             | `ft.setInputFiles(selector, files)`               | Buffer/base64 载荷；多文件需 input[multiple]；File.name=basename                                     |
| `@axe-core/playwright` AxeBuilder   | `ft.axe.run({withTags                             | withRules                                                                                            | rules})` | axe-core 纯注入（per-spec 复位）；violations[].id + nodes.length 棘轮 |
| `hasTouch` 手势                     | `ft.touchscreen.tap/drag`                         | 真实 TouchEvent；drag 线性插值；touchstart target 决定手势路径（起点必须在目标元素内 + hit-test 门） |
| `addInitScript`                     | `ft.addInitScript`（bounce 模式）                 | factory-time 读取的 hooks 需 seed + `/#/` bounce 重挂载；per-request 惰性读取可 post-boot 注入       |

## 3. 单文档 session 适配守则（批次 1–14 收敛）

1. **`/#/` bounce 隔离**：hash bounce 卸载 showcase → mock session 重置（branch 闭包态）；window 全局计数器存活 → 计数断言用 before/delta。
2. **bounce 必须 unmount-poll**：目标页 title `toHaveCount(0)` 后再入场（goto 同 URL 是 no-op）。
3. **sonner toast 是文档全局**：用例前排空（`[data-sonner-toast]` 归零重试）。
4. **case 顺序**：clean（有 expectNoPageErrors 门）在前、expected-noise 在后；pristine 断言前插 bounce。
5. **kernel 门控升级**：逐 case 尾 `expectNoPageErrors`（旧 allowConsoleErrors 语义 → 预期噪声 case 豁免）。
6. **语义降级登记**：确需降级/适应处写 `TODO(migrate-debt)`，收口时全量计数（统一口径入 §5.5 记账）。
7. **断言强度不降级**：每 spec ≥1 升级点（kernel 门 / stability 门 / skip 转硬断言 / delta 强于 atLeast）。

## 4. 白名单终态（E5 T4 Phase 3 终态裁定，2026-11-28）

- **终态无 DOM 判断（限定口径）**：`ft.expect`（含 `ft.expect.cid(...)` 语义面）是内核语义断言的唯一入口；到达/可见门已全量走 `ft.expect.cid('<testid>').visible()` 语义重试（repo 实测 185 处语义门调用 @2026-11-28）。
- **永久白名单通道**（Waves 1–13 逐 site 实测裁定，非待清零债务）：① 视觉截图（`ft.screenshot` hash 断言）；② axe（`ft.axe`）；③ 真实输入句柄（locator/`ft.getByTestId` 的 click/fill/hover/keyboard 通道——句柄面按 Wave 8 门/句柄二分规则保留）；④ 跨 tab 编排；⑤ `ft.evaluate` 探针面（计时/计算样式/焦点走查/第三方内部/剪贴板等无内核语义等价物）；⑥ 条件挂载 dialog/drawer 与 scenario/lab/designer shell（data-cid 覆盖实测 0 或条件态不可达——内核语义锚扩展已登记为 deferred kernel plan，落地前诚实留白）；⑦ `.first()` 重复 testid 门与复合 selector 后代链（裸 cid 化属断言强度降级，不转）。
- **门禁终态**：`check:e2e-dom-assertion-gate` 五类目基线（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734）只减不增，永久生效。
- **历史债务口径**：`TODO(migrate-debt)` 计数 361（2026-11-25 批次 14 收口值）随终态裁定转为在册白名单证据，不再作为清零目标；新增长预算/降级仍须逐 site 登记。
- Node 侧不可浏览器内等价面 → vitest harness 承接（flux-bundle 构建/服务、xlang mock server 控制面——批次 9 Failure Path 与 Wave 11 裁决的 E4 落地）。
- `tests/e2e/__fixtures__/`（axe/adjacency 基线 JSON）**保留**——flux spec 直接模块导入，非 Playwright 生态残留；其余旧资产（fixtures.ts/helpers/select-helpers/component-lab/exploratory/\_debug-lab.mjs/xlang-debug-mock-server.mjs）已随 E4 Phase 2 删除，mock server 迁至 `scripts/__tests__/fixtures/`。

## 5. 台账指针

- 批次 1–14 明细：设计文档 §5.5 及其续表（`docs/research/2026-11-17-flux-test-backend-design.md`）。
- 在册基线漂移/瞬态归因：`docs/testing/e2e-baseline-ledger.md`（含增补节）。
- 长预算注册表：`packages/flux-test-server/src/cli.ts` specTimeouts。
