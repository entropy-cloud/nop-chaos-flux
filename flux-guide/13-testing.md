# 测试

> Flux 测试栈：**Vitest**（单元/组件）+ **flux-test**（自研 E2E runner：真实 Chrome + 页内内核驱动）。**所有测试默认开启 schema 严格校验**，schema 有 error 级 diagnostic 直接挂测试。仓库已无 Playwright。

---

## 测试栈

| 层               | 框架                                                                       | 环境                                 | 配置位置                                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 单元/组件        | Vitest                                                                     | `node`（纯逻辑）/ `happy-dom`（DOM） | `vitest.workspace.ts` + `packages/*/vitest.config.ts`                                                                                             |
| 共享配置         | —                                                                          | —                                    | `vitest.shared.ts` `createSharedVitestConfig({ environment, coverage })`                                                                          |
| 全局 setup       | —                                                                          | —                                    | `test-setup/strict-validation.ts`（注入两个 strict 开关）；happy-dom 另有 `test-setup/dom.ts`（jest-dom matcher + `afterEach(cleanup)` 自动清理） |
| E2E              | flux-test（`@nop-chaos/flux-test-server` + `@nop-chaos/flux-test-driver`） | 真实 Chrome（裸 CDP）内页运行        | `packages/flux-test-server/`（runner/gateway/CLI）、`packages/flux-test-driver/`（页内 `ft` API）                                                 |
| 变异测试（可选） | Stryker                                                                    | —                                    | `stryker.runtime.conf.mjs`（mutate `packages/flux-runtime/src/validation/`）、`stryker.formula.conf.mjs`（mutate `packages/flux-formula/src/`）   |

顶层脚本（`package.json`）：

- `pnpm test` = `turbo run test --concurrency=2`
- `pnpm test:coverage` = 加 `--coverage`
- `pnpm test:flux` = 构建 flux-test-server 并启动 flux-test CLI

单测过滤：`pnpm --filter @nop-chaos/flux-runtime test -- --grep "test name"`。

---

## 文件命名约定

| 命名                              | 位置                                                                                                               | 用途              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| `*.test.ts` / `*.test.tsx`        | 与源码同目录 colocated，或集中到包内 src 层的 `__tests__` 目录（如 `packages/flux-renderers-form/src/__tests__/`） | 单元/组件测试     |
| `*.flux-spec.ts`                  | 仅 `tests/e2e/flux/`                                                                                               | flux-test E2E     |
| `test-support.{ts,tsx}`           | 包根 src/（如 `packages/flux-renderers-form/src/`）                                                                | 顶层 helper       |
| `<feature>.test-support.{ts,tsx}` | feature 子目录                                                                                                     | feature 内 helper |

不约定统一的 `index.test.ts` 入口。

---

## 严格校验默认开启

`vitest.shared.ts` 在所有 Vitest 测试中注入：

```ts
env.__FLUX_STRICT_VALIDATION__ = 'true';
env.__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__ = 'true';
```

效果：schema 编译产生的 error 级 diagnostic 会直接抛 `Error('Schema compile diagnostics failed: ...')`，测试用例无需自己断言。判定逻辑见 `packages/flux-core/src/strict-mode.ts`（`shouldFailOnSchemaDiagnostics`：显式 global 开关 > process.env，缺省 `VITEST=true` 即生效；`PLAYWRIGHT` 探测已移除（2026-12-22 起），需要 fail-fast 的非 vitest 流程改用显式 `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__: 'true'`）。

---

## Mock helper 清单（按用途）

### Mock 渲染器 props（绕过完整编译）

`createMockRendererProps<S>(options)` 造完整的 `RendererComponentProps<S>`，公共源是 **`@nop-chaos/flux-react/test-support` 子路径导出**（`packages/flux-react/src/test-support/mock-props.ts`）：

```tsx
import { createMockRendererProps, stubRendererHelpers } from '@nop-chaos/flux-react/test-support';

const props = createMockRendererProps<MySchema>({ props: { msg: 'hi' } });
render(<MyRenderer {...props} />);
```

- 默认 `helpers` 是 `strictRendererHelpers`：任何成员被调用即抛出带说明的 Error（测试失败得更响）。
- `stubRendererHelpers` 是恒等语义（evaluate 原样返回模板表达式），仅显式 opt-in。
- `packages/flux-renderers-mobile/src/test-support.ts` 与 `packages/flux-renderers-content/src/test-support.ts` 只是转发该子路径导出。

同子路径还导出：`TestRuntimeProvider` / `createTestRuntime(envOverride?)` / `createTestScope(data?)`（直接渲染组件但组件走 runtime hooks 时用）、`assertRendererRootAnchors`（渲染器根 DOM 锚点契约守卫）、`runContractHonestyGuardSuite`。

### Mock env / adapter / runtime / dispatcher（action 层一站式）

`packages/flux-action-core/src/__tests__/action-dispatcher-test-support.ts` 导出全套：

- `createMockEnv()` — `fetcher / notify / confirm / alert` 全 `vi.fn()`
- `createMockAdapter(overrides?)` — action adapter 三类调用全 `vi.fn()`
- `createMockRuntime(env?)` / `createMockScope()` / `createMockEvaluator()` / `staticCompiled(value)`
- `createActionCtx(overrides?)` — 构造 ActionContext
- `makeCompiledProgram(nodes)` — 构造编译好的 action 节点数组
- `createTestDispatcher(options?)` — 一站式装配 dispatcher + adapter + env + evaluator + runtime

runtime 层 adapter 测试在 `packages/flux-runtime/src/__tests__/action-adapter.*.test.ts`，用 `packages/flux-runtime/src/__tests__/action-adapter.test-support.ts` 的 `createAdapter()` / `createCtx()` / `createBuiltInInvocation()`。

### 各渲染器包的 test-support（每个包一份，包内相对路径 import）

| 包                                                 | 入口                                                                                                        | 关键导出                                                                                                                                                                        |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flux-renderers-basic`                             | `packages/flux-renderers-basic/src/test-support.tsx`                                                        | `env`（`createDefaultEnv()`：fetcher 固定返回 `{ status: 0, data: null }`、notify noop）、`formulaCompiler`、`scopeProbeRenderer`、`createBasicSchemaRenderer(extra)`           |
| `flux-renderers-form`                              | `packages/flux-renderers-form/src/test-support.tsx`                                                         | `env`（fetcher 把 scope 写入 `submitCalls`，notify 写入 `notifyCalls`）、`buttonRenderer`、`formStateProbeRenderer`、`formTestHarness`、`selectOption`、`sharedFormulaCompiler` |
| `flux-renderers-data`                              | `packages/flux-renderers-data/src/test-support.tsx`                                                         | `env`、`formulaCompiler`、`createDataSchemaRenderer(extra)`、`registerProbeNamespace`、一批 probe 渲染器（`rowScopeIdProbeRenderer` 等）                                        |
| `flux-renderers-layout`                            | `packages/flux-renderers-layout/src/test-support.tsx`                                                       | `env`、`formulaCompiler`、`createLayoutSchemaRenderer(extra)`（内联 wizard/grid/collapse 等渲染器）                                                                             |
| `flux-renderers-form-advanced`                     | `packages/flux-renderers-form-advanced/src/test-support.tsx`                                                | `baseEnv`、`formulaCompiler`、`installTestDomPolyfills`、`installFormAdvancedTestHooks`、`selectOption`、`submitCalls` / `notifyCalls`                                          |
| `flux-renderers-mobile` / `flux-renderers-content` | `packages/flux-renderers-mobile/src/test-support.ts`、`packages/flux-renderers-content/src/test-support.ts` | 转发 `createMockRendererProps`（见上）                                                                                                                                          |

DOM polyfills（happy-dom 缺失 API）：`packages/flux-renderers-form/src/test-dom-polyfills.ts` 给 `Element.prototype.scrollIntoView` 和 `globalThis.PointerEvent` 打补丁，import `test-support.tsx` 即自动启用。

---

## 渲染 schema 的标准做法

**flux 不提供顶层 `renderSchema`**。惯例：在测试文件或 test-support 里写一个本地 `renderSchema`，内部用 `createSchemaRenderer(toRendererBindings([...bindings]))`（均从 `@nop-chaos/flux-react` 导出）+ `@testing-library/react` 的 `render()`。

```tsx
// 标准模板（参考 packages/flux-renderers-basic/src/__tests__/surface-enhancements.test.tsx）
import { render } from '@testing-library/react';
import { createBasicSchemaRenderer, env, formulaCompiler } from '../test-support.js';

function renderSchema(schema, data?, overrides?: { env? }) {
  const SchemaRenderer = createBasicSchemaRenderer();
  return render(
    <SchemaRenderer
      schemaUrl="test://..."
      schema={schema}
      data={data}
      env={overrides?.env ?? env}
      formulaCompiler={formulaCompiler}
    />,
  );
}
```

---

## Mock `env.fetcher` / `loadDict` / `loadPage`

| 字段           | Mock 方式                                                                                                                                                                             | 范例位置                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `env.fetcher`  | 默认返回 `{ status: 0, data: null }`（`createDefaultEnv()`，`packages/flux-react/src/defaults.ts`）；记录型（fetcher 内把 scope 写 `submitCalls`）；`vi.fn()` 版（`createMockEnv()`） | `packages/flux-renderers-form/src/test-support.tsx`                       |
| `env.loadDict` | `vi.mock('@nop-chaos/flux-react', ...)` 替换 hook，再 `vi.mocked(useRendererEnv).mockReturnValue({ loadDict: mockLoadDict })`                                                         | `packages/flux-renderers-form/src/__tests__/select-dict-loading.test.tsx` |
| `env.loadPage` | 无专门 mock 入口；playground 的 `showcase-env.ts` 也未实现 `loadPage`，参考该文件整体 env 结构自行实现                                                                                | —                                                                         |

**整套 mock 后端范例**：`apps/playground/src/complex-pages/shared/showcase-env.ts` + `mock-backend.ts`（`createMockDatabase`、`MOCK_DICTS` 等）。

**整模块替换**：渲染器单测常 `vi.mock('@nop-chaos/flux-react', () => ({ useRenderScope: ..., useScopeSelector: ... }))` 把 React 集成层替换为 stub；重外部依赖（recharts / @tanstack/react-virtual / @dnd-kit/\* / @nop-chaos/ui）也常用 `vi.mock(...)`。

---

## Action / formula 测试

### Action 链（动作程序）

在 `packages/flux-action-core/src/__tests__/` 下，约定 `createTestDispatcher` + `makeCompiledProgram([...nodes])` + `createActionCtx({ runtime })`：

- `action-dispatcher-routing.test.ts` — 路由（built-in / component / namespaced）
- `action-dispatcher-control-flow.test.ts` — 顺序 / `continueOnError` / parallel / retry / timeout
- `action-dispatcher-error-guard.test.ts` / `cancelled-class-and-error-guard.test.ts` — 错误防护与取消类
- `contract-control-flow-*.test.ts` — 控制流契约
- `built-in-confirm-and-alert.test.ts` — 内置动作

### Formula / 表达式

在 `packages/flux-formula/src/` 下，直接用 `createFormulaCompiler()` + `createExpressionCompiler(createFormulaCompiler())`：

```ts
import { createFormulaCompiler, createExpressionCompiler } from '@nop-chaos/flux-formula';

const compiler = createExpressionCompiler(createFormulaCompiler());
const compiled = compiler.compileExpression('${1 + 2}');
const result = compiled.exec(scope, env).value; // 3
```

参考 `packages/flux-formula/src/index.test.ts`（`compileExpression` / `compileTemplate` / `hasExpression` 的最小用法）。

---

## E2E（flux-test：真实 Chrome + 页内内核驱动）

自研 runner 取代 Playwright：spec 以 **页内脚本** 形式在真实 Chrome 里执行（无外部进程驱动）。

- **前置**：playground dev server 跑在 `http://127.0.0.1:4175`，devtools 打开时暴露内核自动化 API `window.__NOP_DEBUGGER_API__`（`apps/playground/src/App.tsx` 的 `createNopDebugger({ exposeAutomationApi: true })`）。不同端口用 `--base-url` 指定。
- **运行**（runner 构建 + CLI，仓库根执行）：

```bash
# 全量 / 单 spec（AGENTS.md 约定形式）
pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/<spec>.flux-spec.ts

# 等价直跑形式（docs/references/e2e-test-diagnostic-guide.md）
node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/<spec>.flux-spec.ts --timeout 180000
```

- **spec 结构**：文件默认导出一个页内入口函数，签名 `export default async function (ft: FtGlobal): Promise<...>`；用 `ft.test('标题', fn)` 分组用例（进入 runner 报告的 case 帧）。
- **执行链路**（`packages/flux-test-server/src/runner.ts`）：裸 CDP 启动真实 Chrome → 打开 `baseUrl` 页面 → 注入 driver IIFE 并 `installFt({ gateway: true })`（绑定 `window.__NOP_DEBUGGER_API__` + 本地 gateway WebSocket）→ esbuild 打包 spec → `page.evaluate` 页内执行 → 断言结果经 gateway 回传 runner 报告。
- **默认浏览器错误门**：spec 结束时页面记录到任何 `console.error` / 未捕获异常 / unhandled rejection 即失败（`installFt` 起记录）。按条目豁免需导出回调，且必须尽量窄：

```ts
export const ignoreConsoleErrors = (entry: {
  type: 'console.error' | 'uncaught-error' | 'unhandled-rejection';
  message: string;
}) => entry.message.includes('known third-party noise');
```

- 常用 CLI flag（`packages/flux-test-server/src/cli.ts`）：`--spec` / `--dir`（默认 `tests/e2e/flux`）/ `--base-url` / `--timeout`（默认 30s；`*-perf.flux-spec.ts` 自动 200s，另有命名 spec 覆盖：scada-perf 300s / scada-editor-perf 240s / performance-table 120s / gantt-keyboard-advanced 200s，见 `cli.ts`）/ `--workers` / `--serial` / `--retries` / `--shard i/n` / `--fail-fast` / `--expected-fail <spec>` / `--screenshot off|viewport|fullPage` / `--visual none|write|compare`（+ `--visual-threshold`、`--visual-baseline-dir`）/ `--runs-dir` / `--artifacts-dir` / `--no-screenshot` / `--reporter` / `--watch` / `--open`。
- **视觉快照**（opt-in，参与 pass/fail）：`--visual write` 显式录制基线到 `tests/e2e/__snapshots__/visual/<spec>/<tag>.png`（唯一入库 PNG 例外，需随代码变更一起提交）；`--visual compare` 用真实 CDP 像素对比；spec 侧 `await ft.expectVisualSnapshot(tag, { threshold?, maxDiffRatio?, ignoreRegions?, fullPage? })`。详见 `docs/references/e2e-test-diagnostic-guide.md` § Visual Snapshot Compare。

### `ft.*` 断言 / 交互 API（源码：`packages/flux-test-driver/src/`）

| 组别       | API                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 导航/用例  | `ft.goto(url)` / `ft.reload()` / `ft.test(name, fn)` / `ft.setViewportSize(w, h)` / `ft.addInitScript(src)`（页内 spec 导航即自毁，需 register→`ft.goto` bounce）                                                                                                                                                                                                              |
| 内核语义面 | `ft.byCid(id)`（inspect）、`ft.evalNode(cid, expr)`（节点 scope 表达式求值）、`ft.dispatch(cid, action)`、`ft.scope(path)`、`ft.snapshotAt(epoch)`、`ft.waitFor({ type: 'stability' \| 'scope' \| 'cid' \| 'event', ... })`、`ft.errors()`（内核跟踪的错误）                                                                                                                   |
| 内核断言   | `ft.expect.cid(id).{meta,prop,rendered,visible,hidden,not}` / `ft.expect.why(id).{verdict,part,evidenceType}`（归因报告）/ `ft.expect.meta/prop/scope(path).toEqual/event(name).ended/snapshotPath(path).writtenAtStep`                                                                                                                                                        |
| DOM 定位   | `ft.locator(sel)` / `ft.getByTestId` / `ft.getByText(text \| RegExp, { exact? })` / `ft.getByRole(role, { name?, level? })`；locator 链：`click / fill / type / press / hover / selectOption / check / uncheck / text / innerHTML / attr / inputValue / isVisible / isEnabled / count / nth / first / last / locator / boundingBox / waitFor('visible'\|'hidden'\|'attached')` |
| DOM 断言   | `ft.expectWeb(locator).{toBeVisible, toBeHidden, toContainText, toHaveText, toHaveAttribute, toHaveValue, toHaveCount, toBeEnabled, toBeDisabled}` + `.not`；批量 `ft.expectBatch([{ selector, kind, expected, ... }], { mode: 'all'\|'failFast' })`                                                                                                                           |
| 输入       | `ft.keyboard` / `ft.mouse` / `ft.touchscreen`（真实 TouchEvent）/ `ft.setInputFiles(sel, files)` / `ft.waitForDownload(trigger)`                                                                                                                                                                                                                                               |
| 环境控制   | `ft.clock.setFixedTime(t)` / `ft.clock.restore()` / `ft.setTimezone(tz)` / `ft.grantPermissions([...])`                                                                                                                                                                                                                                                                        |
| 可诊断捕获 | `ft.screenshot({ tag? })`（诊断通道，fire-and-forget，非 pass/fail 证据）/ `ft.axe.run({ withTags?, withRules? })` / `ft.expectVisualSnapshot(tag, opts?)`                                                                                                                                                                                                                     |

约定：**等待靠 `ft.waitFor({ type: 'stability' })` 或契约属性**；断言优先内核语义面（`ft.byCid` / `ft.evalNode` / `ft.expect.*`），DOM locator 只用于真实输入交互。

### 字段定位契约（简化 E2E 定位与取值）

Flux 渲染器对外暴露一组**生产常驻**的 DOM 契约属性，E2E 可按契约直读字段，无需从 `id`/`data-slot`/`role`/`tagName` 反推——后者在不同控件间碎片化，且 checkbox/switch 的 `${name}-control` id 不在交互元素上（在 wrapper label 上）。

**属性速查**

| 属性                         | 位置                                         | 用途                                                                                                               |
| ---------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `data-field="name"`          | 字段根 `.nop-field`（所有 wrap 字段）        | 按字段名定位，**含 checkbox/switch**。替代 `input[name]`/`#${name}-control`/`#${name}-control-label` 三套 selector |
| `data-renderer="input-text"` | 字段根 `.nop-field`                          | 控件类型（schema type）。确定性分派填写逻辑，不再运行时探测 tagName/role                                           |
| `data-value="1"`             | `[data-slot="combobox-item"]`（select 选项） | 按 **value** 精确选择选项。注意选项可见文本仍是 `option.label`（非 value）                                         |
| `data-field="colName"`       | 表格 `<td>`                                  | 按列名定位单元格。替代 `td:nth-child(N)` + 占位空表头的列索引偏移修正                                              |

**填字段（按 `data-renderer` 分派）**

```ts
const field = ft.locator('[data-field="gender"]');
const type = await field.attr('data-renderer');

switch (type) {
  case 'checkbox':
  case 'switch': {
    const w = ft.locator(
      '[data-field="gender"] [data-slot="checkbox"], [data-field="gender"] [data-slot="switch"]',
    );
    if ((await w.attr('aria-checked')) !== 'true') await w.click();
    break;
  }
  case 'select': {
    await ft
      .locator(
        '[data-field="gender"] [data-slot="combobox-trigger"], [data-field="gender"] [role="combobox"]',
      )
      .click();
    // 按 value 选，不再按文本模糊匹配 "1-男"
    await ft.locator('[data-slot="combobox-item"][data-value="1"]').click();
    break;
  }
  default:
    await ft.locator('[data-field="gender"] input, [data-field="gender"] textarea').fill('值');
}
```

**读表格单元格（按列名，不按索引）**

```ts
// after：按列名直读
const cell = row.locator('td[data-field="email"]');
```

**要点**

- 这四个属性是**稳定契约**，由 `packages/flux-renderers-form/src/__tests__/field-controls-dom-contract.test.tsx` 与 `select-combobox-dom-contract.test.tsx` 冻结；变更必须在这些契约测试显式更新（规约见 `docs/architecture/renderer-markers-and-selectors.md` Layer 2）。
- 纯新增：现有 `data-slot`/`${name}-control` 仍保留，E2E 可渐进迁移。
- 生产常驻、**不走调试开关**——E2E 测的就是生产行为，gate 在调试态会脱离真实 DOM。
- `meta.testid` 落在渲染器**根元素**，与根 `data-slot` 同元素：`ft.locator('[data-testid="x"][data-slot="ai-bubble"]')` 同元素匹配；后代选择器只对 region 子元素正确。速查表见 `docs/references/e2e-data-slot-selectors.md`。

### 等待契约速查（async 加载/关闭就绪）

Flux 渲染器暴露生产常驻的机器可读 DOM 状态，E2E 直接等契约属性：

| 场景                   | 等待目标                                            | 契约属性    | 契约测试（真实路径）                                                           |
| ---------------------- | --------------------------------------------------- | ----------- | ------------------------------------------------------------------------------ |
| 表单加载完成           | `[data-load-state="loaded"]`（或 `"error"`）        | Form 根     | `packages/flux-renderers-form/src/__tests__/form-load-state-contract.test.tsx` |
| CRUD 加载完成          | `[data-load-state="ready"]`（或 `"error"`）         | CRUD 根     | `packages/flux-renderers-data/src/__tests__/crud-load-state-contract.test.tsx` |
| 表格加载中             | `[data-loading]` / `[aria-busy="true"]`（presence） | Table 根    | 同上（table-renderer 发 `data-loading` + `aria-busy`）                         |
| 弹层关闭完成           | popup **detach**（`toHaveCount(0)`）                | —           | `packages/ui/src/components/ui/overlay-close-lifecycle-contract.test.tsx`      |
| 弹层打开中             | popup 带 `data-open`                                | popup 根    | 同上                                                                           |
| AlertDialogAction busy | `[data-loading]` + `aria-busy="true"` + `disabled`  | action 按钮 | `packages/ui/src/components/ui/alert-dialog-action-loading-contract.test.tsx`  |

**词汇表差异**：Form 的成功 settle 值是 `loaded`；CRUD 的是 `ready`。不要统一，各自有独立契约测试。

---

## 推荐参考的 3 个测试范例

| 排序 | 范例                                                                                                                             | 学什么                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1    | `packages/flux-renderers-basic/src/__tests__/surface-enhancements.test.tsx`                                                      | 最干净的 `renderSchema(schema, data?, { env? })` 全渲染 + DOM 断言模板，覆盖 dialog/drawer 行为                       |
| 2    | `packages/flux-action-core/src/__tests__/action-dispatcher-routing.test.ts` + 配套 `action-dispatcher-test-support.ts`           | action 动作链测试标准入口；配套 test-support 是 `createMockEnv` / `createMockAdapter` / `createTestDispatcher` 的源头 |
| 3    | `packages/flux-renderers-form/src/__tests__/markdown-editor.test.tsx` + 配套 `packages/flux-renderers-form/src/test-support.tsx` | 表单类渲染器测试：i18n 初始化、schema 工厂、stub 渲染器避免跨包依赖、通过 `formTestHarness.submitCalls` 断言提交值    |

可选补充：

- 公式测试最简范例：`packages/flux-formula/src/index.test.ts`
- E2E 内核语义面入口：`tests/e2e/flux/boolean-control-value-contract.flux-spec.ts`（`ft.byCid` / `ft.evalNode` / `ft.expect.cid` / `ft.errors()` 全走一遍）
- E2E 视觉快照范例：`tests/e2e/flux/style-system-baseline.flux-spec.ts`（33 路由基线、固定时钟）

---

## 测试惯例速查

| 维度            | 惯例                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 断言风格        | 偏 marker / data-attribute / data-testid（如 `.nop-markdown-editor`、`.nop-field`、`[data-slot="dialog-surface"]`），**不用快照**（单测全仓无 `toMatchSnapshot`） |
| 清理            | happy-dom 包由 `test-setup/dom.ts` 自动 `afterEach(cleanup)`；老包手动 `afterEach(() => { cleanup(); vi.restoreAllMocks(); })`                                    |
| i18n 隔离       | test-support 顶层或 `beforeEach` 调 `resetFluxI18n(); initFluxI18n({ lng:'en-US', fallbackLng:'en-US' })`（`@nop-chaos/flux-i18n`）                               |
| 表单 scope 记录 | 通过 fetcher 把 scope 写入 `submitCalls` 数组再断言（见 `packages/flux-renderers-form/src/test-support.tsx`）                                                     |
| 覆盖度          | 多数包 vitest.config.ts 配 `thresholds: { branches/functions/lines/statements: 80 }`                                                                              |
