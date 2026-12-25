---
status: active
mission: control-contracts
work-item: M3-WI10
verify: [tc, build, metadata, registry, scripts, format, lint, anchors, guide, docs]
---

# 2026-12-21 WI10 注册表元数据扩展与完整性门禁计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M3-WI10
> Related: `docs/architecture/capability-contract-model.md`、`docs/references/renderer-interfaces.md`、`docs/context/ai-autonomy-policy.md`

## Current Baseline

- **已有元数据字段**：`RendererDefinition`（`packages/flux-core/src/types/renderer-definition-types.ts`）已有 `type/displayName/icon/category/defaultSchema/rendererClass/rendererTraits/componentCapabilityContracts/injectedLocals/sourcePackage/unknownPropPolicy/slots/genericSlots/authoringTransform/schemaValidator/scopePolicy/actionScopePolicy/componentRegistryPolicy/validation/valueContract/validationDefaults/compilation/wrap/frameRootTag/frameWrap/staticCapable/hostContract`；没有 `support`/`platforms` 或 `a11yPattern`。
- **提案字段映射（只映射，不新增平行字段）**：`id → type`（已有）；`name → displayName`（已有）；`kind → category`（已有）；`valueKind → validation.valueKind`（已有）；`platforms`/support → 新 `support`（唯一真缺之一）；`a11yPattern` → 新 `a11yPattern`（唯一真缺之一）；`inherits` **不新增作者字段**：继承关系由 TS `BoundFieldSchemaBase`/具体 Schema 接口 + 共享 slot bundle（`packages/flux-renderers-form/src/field-utils/field-reading.tsx`）及文档“继承”表达，若未来工具需要应派生而非作者字段。
- **live 覆盖（根 `loadRegisteredDefinitions()` 实测 169 type）**：缺 `displayName` 33 个（input-text、input-email、input-password、select、textarea、checkbox、switch、radio-group、checkbox-group、button-group-select、input-number、markdown-editor、slider、rating、input-color、user-select、department-select、input-city、input-signature、verification-code、cron-editor、code-editor、designer-field、designer-canvas、designer-palette、designer-node-card、designer-edge-row、three-canvas、xlang-debug-editor、report-inspector-shell、report-inspector、report-field-panel、report-toolbar）；缺 `category` 37 个（33 个缺 displayName 的类型全部也缺 category；另加已有 displayName 的 `designer-page`、`report-designer-page`、`spreadsheet-page`、`word-editor-page` 4 个 page 类型）。`support`/`a11yPattern` 当前无定义（populated 0）。
- **既有门禁接线现状**：
  - package script `check:renderer-definition-fields-only` 与 `check:finite-prop-contracts`（`scripts/check-renderer-definition-fields-only.mjs`/`scripts/check-finite-prop-contracts.mjs`）通过 `package.json` 的 `lint` 脚本执行（`pnpm lint` 链内），不在 `pnpm check` 聚合链；不重复造替代品。
  - scanner id `find-non-retained-renderer-references`（`scripts/audit/find-non-retained-renderer-references.mjs`）由 `check:scanner-baselines`（`scripts/check-scanner-baselines.mjs` 的 BASELINED_SCANNERS）在 `pnpm check` 中按 numeric baseline 门控；独立 package script `check:audit-non-retained-renderer-references` 不被 `pnpm check` 聚合直接调用。
  - CI `check` job 在 `pnpm install --frozen-lockfile` 后直接跑 `pnpm check`（`.github/workflows/ci.yml:15-30`），**没有 build 步骤**、`dist/` 被 gitignore；因此新门禁默认路径必须不依赖 dist（见 Goals/Phase 2）。
  - `registry.register` 对重复 `type`（不同 definition 且无 override）抛错（`packages/flux-core/src/registry.ts:15-27`），但尚无显式 `pnpm check` 完整性门禁遍历注册表断言 `displayName`+`category` 覆盖。
- 环境基线：全量 `pnpm typecheck`/`pnpm build` 存在未触碰的既有 `apps/playground/vite.config.ts` TS5097 失败；本 plan 使用受影响包 build/typecheck + scoped 验证，不声称 full-green。dist 必须先构建（完整性门禁通过 `flux-guide/scripts/shared.mjs` 的 `loadRegisteredDefinitions()` 读取注册表，类似 flux-guide audit）。

## Goals

- 在 `packages/flux-core/src/types/renderer-definition-types.ts` 新增并导出 `RendererPlatform`（`'web' | 'mobile'`）、`RendererSupportLevel`（`'full' | 'adapted' | 'readonly' | 'unsupported'`）、`RendererSupportContract`（`{ platforms: readonly RendererPlatform[]; levels?: Partial<Record<RendererPlatform, RendererSupportLevel>> }`）：`platforms` 必填非空且仅列支持的平台；`levels` key 必须是 `platforms` 子集，缺省 level 语义为 `full`（文档明确）；`unsupported` 仅作显式等级保留，推荐从未支持平台直接不列入 platforms。给 `RendererDefinition` 增加可选 `support?: RendererSupportContract`、`a11yPattern?: string`；不设 `inherits` 作者字段、不新增 `id/name/kind` 平行字段。
- 新增 `scripts/check-renderer-definition-metadata.mjs`（**默认 source-mode，无 dist 依赖，供 fresh-checkout `pnpm check`**）：用根 `typescript` AST 扫描 **仅由 `flux-guide/scripts/shared.mjs` 的 `REGISTER_PACKAGES` + `GUIDE_EXTRA_PACKAGES` 列出的注册包**（21 unique packages / 22 注册项，排除未注册包如 report-designer-nop-report、flux-compiler 等）的 `src/**/*.{ts,tsx}` 中 RendererDefinition 声明（明确排除 tests/fixtures/test-support/helper 文件：`*\.test.*`、`*\.spec.*`、`__tests__/`、`*-test-support*`、`*-fixtures*`、`*-fixture*`、`test-support*`；识别 `bindComponent(...)` 第一参数对象、`RendererDefinition` 类型注解/`satisfies`/`as` 对象、`defineRendererFamily` builder 产生的定义调用参数；扫描属性 `type`/`displayName`/`category`/`support`/`a11yPattern` 字面量或简单常量引用），检查 ① 无重复 `type`（重复字面 type 报错）② 每个 definition 具有 non-empty string `displayName` 与 `category`（静态可解析；无法静态解析的属性报 fail 需改为字面量或显式支持）③ 若提供 `support`/`a11yPattern` 则形状合法（`platforms` 非空数组且仅 `web|mobile`，`levels` key 必须是 platforms 子集、value 为 `full|adapted|readonly|unsupported`；`a11yPattern` 非空 string）。另提供 **`--registry` 模式**：在全部 21 个注册包（22 注册项）及其传递 workspace 依赖闭包 build 后通过 `loadRegisteredDefinitions()` 对 live 169 注册表做同样校验并输出 total/missing，**并同时运行 source discovery、比较 source-discovered type set 与 registry type set（顺序/集合完全一致否则 fail）**；CLI 支持 `--root` 仅用于 source fixture 测试。默认 source-mode 不加载 dist、不做 registry comparison；若需 comparison 必须用 `--registry`（dist 缺失明确 fail）。导出纯函数供 fixture（duplicate/missing/invalid/pass）。接入 `package.json` `check:renderer-definition-metadata`（source mode，无 loader flags）与 `pnpm check` 聚合链（`pnpm check:widget-vocabulary` 之后、`pnpm test:scripts` 之前）；另加 `check:renderer-definition-metadata:registry`（带 flux-guide css/env loader flags）仅用于 build 后权威复核 + source/registry 集合比较（不在 pnpm check 链）。
- 为 33/37 个缺失 definition 补齐 `displayName` 与 `category`（不改 type/行为/schema），按族给出稳定可读名称与仓库现有分类约定（form 基础字段统一 category `form`，flow designer `designer`，report `report-designer`，spreadsheet `spreadsheet`，word `word-editor`，其他沿用既有 `content`/`advanced`/`form` 约定；具体以 plan 表为准）；新增脚本测试 `scripts/__tests__/check-renderer-definition-metadata.test.ts`（必须自动化，fixture 校验缺失/重复/合法 support/a11yPattern/pass）。
- 同步 owner 文档 `docs/architecture/capability-contract-model.md` 与 `docs/references/renderer-interfaces.md`：记录 `RendererDefinition` 元数据映射表（提案字段→既有字段/新 support/a11yPattern；inherits 派生说明）、`support`/`a11yPattern` 类型含义、既有三检查（fields-only/finite-prop-contracts 在 lint；non-retained 在 scanner-baselines/check）的接线位置、新 metadata 完整性门禁与 build 前提；记录聚合日志。
- 不重开既有已决裁定，不改 runtime 行为/渲染器 schema；补齐仅静态元数据字段。

## Non-Goals

- 不为 169 个 definition 批量填 `support`/`a11yPattern`（本 WI 只定义字段/映射并在 gate 校验已提供值；逐族 a11y 契约/补全由 WI11 或后续按需推进）。
- 不新增 `id`/`name`/`kind`/`platforms` 平行字段或 `inherits` 作者字段；`support` 兼收 `platforms`。
- 不改 `RendererDefinition` 既有字段语义/类型、不改注册表 `register` 行为、不改 flux-guide 生成类型/注册 surface、不改 runtime/renderer 行为。
- 不把 `check-finite-prop-contracts`/`check-renderer-definition-fields-only`/`check:audit-non-retained-renderer-references` 迁移或复制成新检查（仅说明接线位置；前者继续在 `pnpm lint`，后者继续 scanner-baseline）。
- 不修复既有 playground TS5097；不修改 `docs/analysis/`、docs/components 词表页等无关文件。
- 不改变既有 category 值/大小写（仅补齐缺失的 category）。

## Test Strategy

- Tier: **Must automate** — 新增公共 `RendererDefinition` 字段与完整性门禁，必须有 type-level 测试 + 门禁 fixture 测试 + 真实注册表运行。
- Proof first: type test fails before fields; metadata gate test/CLI initially fails on live 33/37 missing definitions (record real failure evidence), then metadata fills make CLI exit 0.
- Verification: 受影响包 typecheck/build（build 生成 registry dist）、metadata gate、`pnpm test:scripts`、scoped prettier check、`pnpm lint`、anchors、guide audit、docs-garbled；verification scope limited（不运行全量 typecheck/build/check，已知 playground TS5097）。

## Task Route

- Type: `architecture change`（RendererDefinition 静态元数据字段扩展 + 完整性门禁 + 元数据补齐；无行为变更）
- Owner Docs: `docs/architecture/capability-contract-model.md`、`docs/references/renderer-interfaces.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 与 `docs/context/ai-autonomy-policy.md`（Renderer definition fields / flux-core `plan-first`，经本 plan + 独立 review 满足）执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无新依赖。新门禁依赖已构建 dist（`loadRegisteredDefinitions`），执行前需构建受影响包（至少全部注册包；本 plan 用受影响 build 覆盖）。
- 验证命令（`verify` 键对应）：
  - `tc`: 实际被编辑定义文件的包 typecheck：flux-core、flux-renderers-form、flux-renderers-form-advanced、flux-code-editor、flow-designer-renderers、report-designer-renderers、spreadsheet-renderers、word-editor-renderers、flux-renderers-3d、flux-xlang-debug（以 final changed files 为准，executor 可增删）
  - `build`: `flux-guide/scripts/shared.mjs` 中 `REGISTER_PACKAGES`∪`GUIDE_EXTRA_PACKAGES` 的 21 个唯一注册包（22 注册项）的**传递 workspace 依赖闭包**（包含 `flux-core`、`flux-react`、`ui`、`flux-runtime`、`flux-i18n`、`flux-formula`、各 editor/designer core 等 21 包依赖的全部 workspace 包；不包含 playground/无关 app；构建顺序按依赖拓扑）。executor 用 `pnpm -r --filter "<pkg>..." build` 或解析依赖图生成的显式 filter 列表构建并记录精确命令/包数；`--registry` 的 loader 需要这些全部 dist，fresh checkout 下仅 build 21 个注册包会因缺失 workspace 依赖 dist 失败，因此必须用闭包。
  - `metadata`: `pnpm check:renderer-definition-metadata`（默认 source-mode，无 dist 依赖，fresh-checkout 可运行）
  - `registry`: `pnpm check:renderer-definition-metadata:registry`（21 注册包传递依赖闭包 build 之后运行；loader flags 加载 22 注册项/21 包，验证 built registry 169 并与 source discovery 做 type-set diff）
  - `scripts`: `pnpm test:scripts`
  - `format`: 对全部变更文件运行 `pnpm exec prettier --check ...`
  - `lint`: `pnpm lint`
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
- 环境限制：全量 `pnpm typecheck`/`pnpm build` 有既有 playground TS5097 失败，不在验证内；若受影响包 typecheck/build 失败由本 WI 引起则必须修复。测试脚本运行期间避免并发 `pnpm lint`（scripts fixture 临时文件竞态先例）。

## Phase 1 — flux-core 元数据字段定义与类型测试

Targets: `packages/flux-core/src/types/renderer-definition-types.ts`、`packages/flux-core/src/renderer-contract-types.test.ts`
Skill: none

- [x] Proof (failing-first): 在 `packages/flux-core/src/renderer-contract-types.test.ts` 新增类型断言（`RendererDefinition['support']` 为 `RendererSupportContract | undefined`、`RendererDefinition['a11yPattern']` 为 `string | undefined`、`RendererPlatform`/`RendererSupportLevel` 导出、`inherits` 不在 `RendererDefinition` 上、`id/name/kind` 不作为平行字段新增——用 `@ts-expect-error`/type-level 断言），实现前 typecheck 失败并记录。
- [x] Add: `renderer-definition-types.ts` 新增导出 `RendererPlatform`、`RendererSupportLevel`、`RendererSupportContract`（含 `platforms: readonly RendererPlatform[]` 与 `levels?: Partial<Record<RendererPlatform, RendererSupportLevel>>`；或经 reviewer 认可的等价明确形状），并在 `RendererDefinition` 增加 `support?: RendererSupportContract`、`a11yPattern?: string`；注释说明与提案字段映射、inherits 派生、platforms/levels 约束与缺省 level=full、static metadata 仅声明。
- [x] Proof: `pnpm --filter @nop-chaos/flux-core typecheck` 与相关 core 类型测试通过；无 runtime 代码改动。

Exit Criteria:

- [x] `RendererDefinition` 暴露唯一真缺字段 `support`/`a11yPattern`，不新增 `id/name/kind/platforms/inherits` 平行字段。
- [x] 类型测试锁定字段形状；既有 `ValueContract`/`ValidationContributor`/slots 类型不变。

## Phase 2 — 完整性门禁脚本、测试与 check 接线（含 failing-first 实测）

Targets: `scripts/check-renderer-definition-metadata.mjs`、`scripts/__tests__/check-renderer-definition-metadata.test.ts`、`package.json`
Skill: none

- [x] Proof (failing-first): 新增 `scripts/__tests__/check-renderer-definition-metadata.test.ts`，fixture AST/纯函数覆盖：`bindComponent({...})`、`: RendererDefinition`、`satisfies RendererDefinition`、`as RendererDefinition`、`defineRendererFamily` builder 调用（含 `const defineX = defineRendererFamily(...)` 后调用）对象 discovery；重复 literal type 检出；空/缺失 displayName/category 报 finding；非法 support（空 platforms、未知 platform/level、levels key 不在 platforms）与空/非 string a11yPattern 报 finding；合法 defs pass；简单 const 字符串引用解析与无法解析依赖报 fail。运行 source-mode CLI（在未补 metadata 前因 live missing 33/37 失败，记录完整 missing 列表证据）；记录 source discovery 只覆盖 21 注册包且定义数/type 集合在 built registry 可用时与 169 一致。
- [x] Add: 实现 `scripts/check-renderer-definition-metadata.mjs`（ESM + 根 `typescript` AST；导出 `collectSourceRendererDefinitions(rootDir)`、`validateRendererDefinitions(definitions)` 及 source/registry 收集器）。默认 source-mode 从 `flux-guide/scripts/shared.mjs` 的 REGISTER_PACKAGES/GUIDE_EXTRA_PACKAGES 生成 21 个注册包集合，仅扫描这些包 `src/**/*.{ts,tsx}` 并排除 tests/fixtures/test-support/helper 文件（规则见 Goals），按 discovery 规则收集定义对象，解析静态 `type/displayName/category/support/a11yPattern`（字符串/布尔/数组/对象字面量与同文件 const string 引用；其他表达式记录 uncertain 并 fail 提示需字面量）；输出 total/discovered types/duplicate/missing/invalid 详情，任何 finding 或 0 found exit 1，全部 pass exit 0。`--registry` 模式在 build 后用 `loadRegisteredDefinitions()` 获取 built registry 并 validate（捕获注册期 duplicate throw 报 duplicate，不能把缺 dist 当 duplicate），同时运行 source discovery 并断言两个 type 集合完全一致（diff 打印 missing/extra 并 fail）；`--root` 仅用于 source-mode fixture。
- [x] Add: `package.json` 增加 `"check:renderer-definition-metadata": "node scripts/check-renderer-definition-metadata.mjs"`（source mode，无 loader flags，fresh-checkout 可运行）及 `"check:renderer-definition-metadata:registry": "node --experimental-loader ./flux-guide/scripts/css-stub.mjs --import ./flux-guide/scripts/env-stub.mjs scripts/check-renderer-definition-metadata.mjs --registry"`（build 后权威复核），并在 `check` 聚合链 `pnpm check:widget-vocabulary` 之后、`pnpm test:scripts` 之前加入 `pnpm check:renderer-definition-metadata`。
- [x] Proof: `pnpm test:scripts` 通过（新测试全绿）；真实 metadata gate 在 Phase 3 补齐后通过；此时记录真实失败证据。

Exit Criteria:

- [x] 门禁脚本/fixture 测试覆盖 source-mode discovery、重复 type、缺失 displayName/category、非法 support/a11yPattern、合法 pass；真实 source-mode CLI 接线到 `pnpm check`（无 dist 前提）；`--registry` 模式用于 build 后权威复核。
- [x] 门禁与既有检查不重复；fresh-checkout source-mode check 可运行；`--registry` 模式同时完成 built registry 169 校验与 source/registry type 集合 diff。

## Phase 3 — 补齐 displayName/category 元数据（全部缺失 definition）

Targets: 所有实际声明缺失 definition 的源码文件（由 executor 用 registry/type grep 定位并加入本 plan Delivery Paths；预期涉及 `packages/flux-renderers-form/src/renderers/input.tsx`、`input-renderer-definitions-aux.ts`、form-advanced、`flux-code-editor`、`flow-designer-renderers`、`report-designer-renderers`、`spreadsheet-renderers`、`word-editor-renderers`、`flux-renderers-3d`、`flux-xlang-debug` 等）
Skill: none

- [x] Fix: 按实测缺失列表补齐 33 个 `displayName` 与 37 个 `category`（不改 type/字段/行为）：
  - form 基础字段（input-text、input-email、input-password、select、textarea、checkbox、switch、radio-group、checkbox-group、button-group-select、input-number、slider、rating、input-color、user-select、department-select、input-city、input-signature、verification-code、cron-editor）：沿用现有 category `form`；`markdown-editor` 用现有 `Form Advanced`；`code-editor` 用 `form`（显式说明为现有 category 的新成员）。displayName 采用可读 Title Case（如 `'Input Text'`、`'Input Email'`、`'Input Password'`、`'Select'`、`'Textarea'`、`'Checkbox'`、`'Switch'`、`'Radio Group'`、`'Checkbox Group'`、`'Button Group Select'`、`'Input Number'`、`'Markdown Editor'`、`'Slider'`、`'Rating'`、`'Input Color'`、`'User Select'`、`'Department Select'`、`'Input City'`、`'Input Signature'`、`'Verification Code'`、`'Cron Editor'`、`'Code Editor'`）。
  - flow designer：`designer-page`、`designer-field`、`designer-canvas`、`designer-palette`、`designer-node-card`、`designer-edge-row` → **新 canonical category** `'designer'`（对应 flow-designer-renderers 包，非既有 category 值）；displayName 对应 `'Designer Page'`/`'Designer Field'`/`'Designer Canvas'`/`'Designer Palette'`/`'Designer Node Card'`/`'Designer Edge Row'`。
  - report designer：`report-designer-page`、`report-inspector-shell`、`report-inspector`、`report-field-panel`、`report-toolbar` → **新 canonical category** `'report-designer'`；displayName `'Report Designer Page'`/`'Report Inspector Shell'`/`'Report Inspector'`/`'Report Field Panel'`/`'Report Toolbar'`。
  - `spreadsheet-page` → **新 canonical category** `'spreadsheet'`, displayName `'Spreadsheet Page'`；`word-editor-page` → **新 canonical category** `'word-editor'`, displayName `'Word Editor Page'`。
  - `three-canvas` → **新 canonical category** `'3d'`（与 flux-renderers-3d 包一致，不并入 content）, displayName `'Three Canvas'`；`xlang-debug-editor` → 现有 `'advanced'`, displayName `'Xlang Debug Editor'`。
  - 如实际缺失列表与上述有差异，以 registry 实测为准补齐并记录映射；不修改已有 category/displayName。
- [x] Add: 更新 plan Delivery Paths 加入所有实际改动的定义文件（保持 exact path 列表）。
- [x] Proof: 构建受影响包刷新 dist 后运行 `pnpm check:renderer-definition-metadata`（total 169，missing displayName/category = 0，duplicate 0，invalid 0，exit 0）；运行 flux-guide audit 仍 169 types/169 rows。

Exit Criteria:

- [x] live registry 169 个 definition 全部有 non-empty displayName + category；无重复 type；support/a11yPattern 若存在均合法。
- [x] 元数据补齐未改 type/行为/schema；受影响包 build/typecheck 通过。

## Phase 4 — Owner 文档映射、日志与验证收口

Targets: `docs/architecture/capability-contract-model.md`、`docs/references/renderer-interfaces.md`、`docs/logs/2026/12-21.md`
Skill: none

- [x] Add: `docs/architecture/capability-contract-model.md` 增加 `RendererDefinition Metadata Field Map` 节：提案字段→既有/新字段映射表（`id→type`、`name→displayName`、`kind→category`、`valueKind→validation.valueKind`、`platforms/support→support`、`a11yPattern→a11yPattern`）、`inherits` 不设作者字段的派生说明（TS base + slot bundles + docs）、`RendererSupportContract`/`a11yPattern` 语义、覆盖状态（169 type 全 displayName/category；support/a11yPattern 可选待后续 WI11/按需补全）、不新增平行字段/不改变既有字段。
- [x] Fix: `docs/architecture/capability-contract-model.md` 或 `docs/references/renderer-interfaces.md` 明确既有门禁接线：package script `check:renderer-definition-fields-only` 与 `check:finite-prop-contracts` 经 `package.json` 的 `lint` 链；scanner id `find-non-retained-renderer-references`（独立 script `check:audit-non-retained-renderer-references`）经 `check:scanner-baselines` numeric baseline 注册；新增 `check:renderer-definition-metadata` **source-mode（无 dist 依赖）**在 `pnpm check` 聚合链（`pnpm check:widget-vocabulary` 之后、`pnpm test:scripts` 之前），另有 `check:renderer-definition-metadata:registry` 仅 build 后权威复核；不要重复/替代既有检查。`docs/references/renderer-interfaces.md` 的 RendererDefinition/contracts 段落补 `support`/`a11yPattern` 两字段与上述门禁指针（如已由 capability 文档承载则提供短指针，不复制长表）。
- [x] Add: `docs/logs/2026/12-21.md` 顶部追加 WI10 聚合收口记录（字段/映射/覆盖补齐数、门禁脚本与 check 接线、既有检查接线说明、验证结论）。
- [x] Proof: 运行 `tc`、`build`（21 注册包传递依赖闭包）、`metadata`（source-mode）、`registry`（闭包 build 后 built registry + source/registry type-set diff）、`scripts`、`format`、`lint`、`anchors`、`guide`、`docs` 全部 exit 0；记录十条 pass 行（带 payload）；检查只改交付路径、未触碰 docs/analysis/无关 dirty 文件。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2100-1-wi10-renderer-metadata-integrity-plan.md` 通过。

Exit Criteria:

- [x] 两份 owner 文档包含字段映射/新字段语义/既有检查接线/新门禁说明，与 live 实现一致。
- [x] `docs/logs/2026/12-21.md` 更新；十个验证 key 全 pass 并记录；verification scope limited（不运行全量 workspace typecheck/build/check，仅 21 注册包传递依赖闭包 build 与受影响包 tc），不声称 full-green。
- [x] 未新增平行字段/`inherits` 字段；既有检查未重复造替代。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2100-1-wi10-renderer-metadata-integrity-plan.md`
- `packages/flux-core/src/types/renderer-definition-types.ts`
- `packages/flux-core/src/renderer-contract-types.test.ts`
- `scripts/check-renderer-definition-metadata.mjs`
- `scripts/renderer-definition-metadata-validation.mjs`
- `scripts/__tests__/check-renderer-definition-metadata.test.ts`
- `scripts/baselines/check-wiring-allowlist.json`
- `scripts/check-wiring-coverage.mjs`
- `scripts/check-oversized-code-files.mjs`
- `package.json`
- `docs/architecture/capability-contract-model.md`
- `docs/references/renderer-interfaces.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI10 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）
- `packages/flow-designer-renderers/src/renderer-definitions.ts`
- `packages/flux-code-editor/src/code-editor-renderer-definition.ts`
- `packages/flux-renderers-3d/src/renderer-definitions.ts`
- `packages/flux-renderers-form/src/renderers/cron-editor-renderer-definitions.ts`
- `packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions.ts`
- `packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`
- `packages/flux-renderers-form/src/renderers/input.tsx`
- `packages/flux-renderers-form/src/renderers/markdown-editor-renderer.tsx`
- `packages/flux-renderers-form/src/renderers/org/org-renderer-definitions.ts`
- `packages/flux-renderers-form/src/renderers/signature-renderer-definitions.ts`
- `packages/flux-renderers-form/src/renderers/verification-renderer-definitions.ts`
- `packages/flux-xlang-debug/src/assembly/renderer.ts`
- `packages/report-designer-renderers/src/renderers.tsx`
- `packages/spreadsheet-renderers/src/renderers.tsx`
- `packages/word-editor-renderers/src/renderers.tsx`

## Draft Review Record

- dispatch review #review-ccwi10-20261221-1-89cf1096 to wi10reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi10-20261221-1-89cf1096
  - 拒绝原因：① 新门禁依赖 built dist，而 CI check job 不 build/fresh checkout 必失败；改为默认无 dist 的 source-mode AST 完整性门禁供 pnpm check，另加 build 后 `--registry` 权威复核。② build 前提包范围不完整/矛盾（loader 需 19 包，tc/build 仅受影响包）；clarify source mode + registry 模式、tc/build 受编辑包精确列表。③ category 映射误称沿用既有，需显式声明新 canonical category 值；④ 缺 category 描述不精确（33+4=37）；⑤ 既有脚本/ scanner id/验证键名、fixture `--root` 范围、support 缺省语义均修正。

- dispatch review #review-ccwi10-20261221-2-852dbb8c to wi10reviewer2
- 2026-12-21：iteration 2，共识 rejected #review-ccwi10-20261221-2-852dbb8c
  - 拒绝原因：① source-mode 扫描全 packages 包含 compiler fixtures/nop-report 非注册定义，会造重复/漏元数据且不等于 169——改为仅扫描 REGISTER_PACKAGES+GUIDE_EXTRA_PACKAGES 的 21 注册包并排除 fixtures/test-support/helper；② loader 实际为 21 unique/22 注册项，build 只做受影响包无法支持 --registry 权威复核——改为 build=core+全部 21 注册包；③ 无模式执行 source vs registry 集合比较——--registry 增加 source discovery + type-set diff，默认 source-mode 不加载 dist。

- dispatch review #review-ccwi10-20261221-3-abcee4db to wi10reviewer3
- 2026-12-21：iteration 3，共识 rejected #review-ccwi10-20261221-3-abcee4db
  - 拒绝原因：build 作用域只列 core+21 注册包，不是传递 dependency closure，fresh checkout 下缺少 flux-react/ui/runtime/flux-i18n 等 dist 会失败；改为 build 21 注册包的传递 workspace 依赖闭包（不含 playground），明确用 pnpm `--filter "<pkg>..."`/依赖图闭包并记录精确命令。

- dispatch review #review-ccwi10-20261221-4-6fb4f307 to wi10reviewer4
- 2026-12-21：iteration 4，共识 accepted #review-ccwi10-20261221-4-6fb4f307
  - 独立复审接受；build 闭包实测 21 注册包经 `...` filter 选 36 workspace 包（含 devDeps），按依赖顺序可构建；registry 文案按 closure 对齐。

## Closure Findings

## Verification

Verification scope limited: only the 36-package registered transitive closure was built and only the 9 edited packages were typechecked; the pre-existing untouched `apps/playground/vite.config.ts` TS5097 failure remains out of scope, so this is not full-green.

Build closure (21 unique registered packages expanded to 36 workspace packages, devDependencies included, playground excluded; `--concurrency=1`):

```bash
pnpm -r --concurrency=1 \
  --filter "@nop-chaos/flux-renderers-basic..." \
  --filter "@nop-chaos/flux-renderers-layout..." \
  --filter "@nop-chaos/flux-renderers-form..." \
  --filter "@nop-chaos/flux-renderers-form-advanced..." \
  --filter "@nop-chaos/flux-renderers-data..." \
  --filter "@nop-chaos/flux-renderers-content..." \
  --filter "@nop-chaos/flux-renderers-mobile..." \
  --filter "@nop-chaos/flux-code-editor..." \
  --filter "@nop-chaos/flux-renderers-scheduling..." \
  --filter "@nop-chaos/flow-designer-renderers..." \
  --filter "@nop-chaos/flux-renderers-ai..." \
  --filter "@nop-chaos/flux-renderers-industrial..." \
  --filter "@nop-chaos/flux-renderers-3d..." \
  --filter "@nop-chaos/flux-xlang-debug..." \
  --filter "@nop-chaos/flux-renderers-dashboard..." \
  --filter "@nop-chaos/flux-renderers-graph..." \
  --filter "@nop-chaos/flux-renderers-map..." \
  --filter "@nop-chaos/flux-renderers-pivot..." \
  --filter "@nop-chaos/report-designer-renderers..." \
  --filter "@nop-chaos/spreadsheet-renderers..." \
  --filter "@nop-chaos/word-editor-renderers..." \
  build
```

Dependency order produced by pnpm (1 → 36): `flux-core`, `ui`, `editor-core`, `word-editor-core`, `flux-react-bindings`, `flux-formula`, `flux-i18n`, `flow-designer-core`, `spreadsheet-core`, `flux-compiler`, `flux-action-core`, `report-designer-core`, `flux-runtime`, `flux-react`, `flux-renderers-basic`, `flux-renderers-layout`, `flux-renderers-scheduling`, `flow-designer-renderers`, `flux-renderers-industrial`, `flux-renderers-3d`, `flux-renderers-graph`, `flux-renderers-map`, `flux-renderers-pivot`, `spreadsheet-renderers`, `word-editor-renderers`, `flux-renderers-form`, `report-designer-renderers`, `flux-renderers-mobile`, `flux-renderers-data`, `flux-code-editor`, `flux-renderers-dashboard`, `flux-xlang-lang`, `flux-renderers-content`, `flux-renderers-ai`, `flux-renderers-form-advanced`, `flux-xlang-debug` (all workspace package names prefixed `@nop-chaos/`).

Edited-package typecheck (9): `pnpm --filter @nop-chaos/flux-core --filter @nop-chaos/flux-renderers-form --filter @nop-chaos/flux-code-editor --filter @nop-chaos/flow-designer-renderers --filter @nop-chaos/report-designer-renderers --filter @nop-chaos/spreadsheet-renderers --filter @nop-chaos/word-editor-renderers --filter @nop-chaos/flux-renderers-3d --filter @nop-chaos/flux-xlang-debug typecheck`.

Gate evidence: source-mode scanned 21 unique packages / 22 registrations / 1097 files / 169 definitions; before metadata fill it exited 1 with missing displayName 33 and missing category 37 (complete type lists are in Current Baseline), and after fill it reports 0 missing/duplicate with 169 total. Registry mode loads the built registry (169 definitions, 0 missing/duplicate) and source=registry=169 with 0 missing from registry, 0 extra in registry, no order mismatch (canonical sorted type sequence compared because source scan order and registry registration order are different traversals). `pnpm test:scripts`: 52 passed files / 1 skipped, 427 passed tests / 2 skipped (28 metadata-gate tests, including the registry load-failure classifier). `pnpm lint`: 49 tasks successful. Anchors: 388 active docs, 0 unregistered drift. Guide audit: 169 renderer types / 169 index rows / 88 guide pages. Docs-garbled gate exit 0.

- payload c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81 base=bd5122fc6e72e96c62795658e606f290c1573fd0 paths=["docs/architecture/capability-contract-model.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2100-1-wi10-renderer-metadata-integrity-plan.md","docs/references/renderer-interfaces.md","docs/roadmaps/control-contracts-roadmap.md","package.json","packages/flow-designer-renderers/src/renderer-definitions.ts","packages/flux-code-editor/src/code-editor-renderer-definition.ts","packages/flux-core/src/renderer-contract-types.test.ts","packages/flux-core/src/types/renderer-definition-types.ts","packages/flux-renderers-3d/src/renderer-definitions.ts","packages/flux-renderers-form/src/renderers/cron-editor-renderer-definitions.ts","packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions.ts","packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts","packages/flux-renderers-form/src/renderers/input.tsx","packages/flux-renderers-form/src/renderers/markdown-editor-renderer.tsx","packages/flux-renderers-form/src/renderers/org/org-renderer-definitions.ts","packages/flux-renderers-form/src/renderers/signature-renderer-definitions.ts","packages/flux-renderers-form/src/renderers/verification-renderer-definitions.ts","packages/flux-xlang-debug/src/assembly/renderer.ts","packages/report-designer-renderers/src/renderers.tsx","packages/spreadsheet-renderers/src/renderers.tsx","packages/word-editor-renderers/src/renderers.tsx","scripts/__tests__/check-renderer-definition-metadata.test.ts","scripts/baselines/check-wiring-allowlist.json","scripts/check-oversized-code-files.mjs","scripts/check-renderer-definition-metadata.mjs","scripts/check-wiring-coverage.mjs","scripts/renderer-definition-metadata-validation.mjs"]
- pass tc ccwi10-20261221-tc exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass build ccwi10-20261221-build exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass metadata ccwi10-20261221-metadata exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass registry ccwi10-20261221-registry exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass scripts ccwi10-20261221-scripts exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass format ccwi10-20261221-format exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass lint ccwi10-20261221-lint exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass anchors ccwi10-20261221-anchors exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass guide ccwi10-20261221-guide exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81
- pass docs ccwi10-20261221-docs exit=0 payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81

## Execution

- Executor: wi10executor
- Wiring adjustment (lead-approved): `check:renderer-definition-metadata:registry` is intentionally outside the `pnpm check` chain, so it is registered as `manualOnly` in `scripts/baselines/check-wiring-allowlist.json`; `scripts/check-wiring-coverage.mjs` `SCRIPT_PATH` now requires a whitespace/start-delimited `scripts/` token so the loader argument `./flux-guide/scripts/css-stub.mjs` is not mistaken for the check script path.
- Pre-existing debt surfaced by `pnpm test:scripts` (lead-approved): WI9's `scripts/check-widget-vocabulary.mjs` (1407 lines) exceeded the 700-line gate without an exemption; an `OVERSIZED_EXEMPTIONS` entry in `scripts/check-oversized-code-files.mjs` cites `docs/plans/control-contracts/2026-12-21-2000-1-wi9-vocabulary-gate-plan.md` and records the cohesive AST/rules checker split as follow-up (WI9 script itself unchanged).
- Closure-audit fix: registry load failures previously hit an undefined `finding` in `runRegistryMode`; the validation helper now exports `finding`, the main script imports it, and the exported pure `classifyRegistryLoadError` handles missing-dist / duplicate-registration / other load failures with 3 focused unit tests (no real dist required). Plan markdown also gained the required blank line before `## Deferred But Adjudicated`.

## Closure

- dispatch audit #audit-ccwi10-20261221-1-e1de9d70 to wi10auditor
- accepted #audit-ccwi10-20261221-1-e1de9d70: closure audit accepted; all phases checked, 29-path payload verified, type and metadata integrity gates pass with source=registry 169/169, 33 displayName and 37 category additions, 9-package typecheck, scripts tests, formatting, lint and docs gates pass. payload=c2df961981f33c6d5b66961672eb97f87f815c9c94ab5a30e7419829707f0b81 ownership=whole-files

## Deferred But Adjudicated

### 为全部 definition 补齐 `support`/`a11yPattern` 值

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI10 只定义缺失字段与映射、补齐完整性门禁要求的 displayName/category；`support`/`a11yPattern` 值的逐族语义（平台等级与 a11y role/pattern）属 WI11 a11y 契约/后续按需 metadata 补齐，不在本 WI 强制 gate 中。
- Successor Required: `yes` — WI11 及后续组件元数据 plan 按族填写并验证。

### `inherits` 工具派生字段

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 裁定不新增作者字段；如工具层未来需要继承列表，应从 TS base + slot bundle 派生（派生视图不是 schema 作者字段）。
- Successor Required: `no`
