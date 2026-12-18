# M1-WI7 控件默认皮肤迁移审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi7-control-skin-migration-plan.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载。
> 相对 WI6 后基线：`fd9427890`（WI7 计划落库），父链含并发 `5985a6b13`/`f7f85869e`/`e4b9172a5`。

## 1. 交付决策

- 9 个共享输入/动作控件（button/button-group/input/textarea/input-group/select/native-select/toggle/toggle-group）的默认视觉 skin 从 TSX `cva()`/Tailwind class table 迁入 `packages/ui/src/styles/components.css` 单个 `@layer components` 块；TSX 仅保留行为/状态逻辑、稳定 `nop-*` marker、语义 data 属性与消费者 className。
- 选择器以 marker 为主（`data-slot` 在 100+ Button 调用点被调用方覆盖，不能作为唯一 hook）；Input/Textarea 的 InputGroup override 强制 `.nop-input/.nop-textarea + [data-slot='input-group-control']`，隔离 raw `CommandInput`（无 marker，不受 input skin 影响）。
- 动画（SelectContent open/closed/side motion）以显式 `@keyframes enter/exit` + CSS 变量写入同一 layer，替代不可靠的 `@plugin "tailwindcss-animate"`（该包未在 UI/root 直接依赖）。dark 变体用 `@custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *))` 编译为 `[data-mode=dark]` 选择器（非 media query），与全局主题契约一致。
- 层序：`packages/ui/src/styles/index.css` 顶部引入 `@nop-chaos/theme-tokens/layers.css`，使独立 `ui-*.css` chunk 也以 canonical 序（properties<theme<base<components<skin<utilities）注册层；index chunk 顺序不变。
- ButtonGroup 旧 `rounded-r-lg!`/`rounded-b-lg!`（important modifier）以非 important 选择器/顺序重写；carrier 编译产物无 `!important`。
- 状态优先级：toolbar `icon-toggle-controls` active 类显式化为 `aria-pressed:bg-muted aria-pressed:text-foreground`，保留历史 computed 外观（迁移前 ghost 变体的 utilities 层压制使 accent 类实际不可见——computed probe 证实）。

## 2. 文件清单（75-path payload）

- 迁移 CSS：`packages/ui/src/styles/components.css`（465 行，单 `@layer components`）、`packages/ui/src/styles/index.css`（layers import）、`packages/flux-renderers-basic/src/button.tsx`（anchor 分支 data attrs/markers）。
- TSX：上述 9 控件文件 + `packages/ui/src/components/toolbar/icon-toggle-controls.tsx`（状态显式化）；`calendar.tsx` 无需改动，直接消费兼容 `buttonVariants` marker 输出。
- 测试：新增 `packages/ui/src/__tests__/control-default-skin-contract.test.ts`（carrier/TSX/markers/tokens/负例/owner-doc sync，10 tests）；更新 UI 7 个测试文件（pressed-variants 重写为 CSS 规则契约、cascade-layer carrier 非空契约、v12c/v12f/toolbar/status class→marker/CSS 等义）、theme-tokens `control-size-contract.test.ts`（已迁控件改读 carrier CSS tokens + TSX attrs，private literal 移 CSS、py-0.5/py-0 断言改规则形态）、flux-renderers-basic 4 个按钮/toggle 测试、form `input-touch-adaptation`（mobile text-base 改 CSS 契约）、form-advanced `v12c-p1-row-action-button-baseline`（marker 形态）。
- 文档：`docs/architecture/styling-system.md`（新节 + 迁移状态更新）、`theme-compatibility.md`（UI styles 需 Tailwind v4 编译的宿主要求）、`renderer-markers-and-selectors.md`（markers/data attrs 优先级）、本审计、`docs/logs/2026/12-18.md`。
- 基线 PNG：32 张经 coordinator 批准的受控重基线（29 style + 3 airtable，均分类“已批准提升”，逐 tag 旧/新 sha 见 §6）；阈值未改。

## 3. 关键等价性证据

- **探针时效披露**：`_tmp/wi7-computed-after.json` 捕获于最终 CSS 微调之前（此后 CSS/TSX 还有 components.css 的 base/sm `line-height`、scroll-icon 选择器调整，以及 select.tsx 的 `isolate` 恢复）。最终状态由重跑后的视觉基线（完全基于最终源码捕获）、契约测试与全量 `pnpm test`/`pnpm check` 佐证；探针 mount 文件已删除，无法重跑，故不声称探针覆盖最终字节。
- **真实浏览器 computed-style probe**（临时 `_tmp/wi7-computed-probe.flux-spec.ts`，fresh managed dev server 4199，未进 DOM gate/交付路径）：迁移前 `_tmp/wi7-computed-before.json` vs 迁移后 `_tmp/wi7-computed-after.json`，覆盖 Button 13 variants×sizes×pressed/active/expanded/disabled/invalid、Toggle/ToggleGroup 全档+spacing/orientation/first-last、Input/Textarea/InputGroup/Select/NativeSelect 全 size/state/dark——**131,665 个属性 0 差异**（迭代过程曾出现 290 差异：compact line-height 继承、rounded-md/12px 例外、group first/last 圆角 token、shadow-md token、`--tw-enter-scale` 字形；逐项修复后归零；`--tw-enter-scale: .95` 按原字面保留）。
- **视觉基线**：受控重基线（14:37）后，最终源码（含 15:14 的 `select.tsx` isolate 恢复）再次 compare 仍 exit 0：`style-system-baseline` run `2026-12-18T08-10-54-978Z-style-system-baseline`、`airtable-replica-visual` run `2026-12-18T08-11-55-834Z-airtable-replica-visual`（阈值未改）。即 isolate 恢复对像素零影响，基线对最终源码有效。
- **层序**：UI chunk 与 index chunk 合并后 first-occurrence 仍 canonical（cascade-layer 契约测试 + live layer ownership exact 10 blocks 全绿）。
- **WI5 exceptions**：Button xs `--control-radius-compact`、Button/Toggle sm `min(var(--radius-md),12px)` literal、NativeSelect xs `rounded-[calc(var(--radius)-2px)]`+`text-xs`、Select xs `text-sm`、Input sm `text-sm`+compact padding、Input/Textarea mobile `text-base`→`md:text-sm`、compact 无 line-height（继承）、全部 vertical/end/icon-inline/min-width/icon-only/`file:h-6` 组件私有 literal——契约测试逐项锁定。

## 4. 测试与验证

- `pnpm --filter @nop-chaos/ui test`：82 files / 458 tests（含新契约 10 tests）；其中 `sonner.test.tsx` 为既有 data-mode 时序 flake，单独复跑 9/9 绿（与 WI4/WI6 记录同型，未改该测试）。
- `pnpm --filter @nop-chaos/theme-tokens test`：4 files / 43 tests 全绿（compat helper 迁移形态）。
- flux-renderers-basic / form / form-advanced 定向失败文件全绿。
- 全仓验证：`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check` exit 0（记录见计划 Verification）。
- `node scripts/check-style-system-ratchet.mjs`：指标下降（arbitraryUtilityTokens 因 TSX class table 迁出而减少），按规程 `--update-baselines --note "WI7 ..."` 收紧；其余指标不变、无增长。
- DOM gate：baseline 未增，exit 0。

## 5. 残余与交接

- **WI8**：Checkbox/RadioGroup/Switch/Tabs/Badge/Card/Label/Field 排版与 Menu/Command chrome（Badge 几何与 UI Label/Field 排版为 WI5 登记的后继）。
- **WI9**：Dialog/Sheet/Drawer/AlertDialog/浮层家族收敛 + Sonner Toaster container 能力（WI6/WI7 交接）。
- **WI10**：`default-spacing.css` 字段排版 token 消费（`--field-label-*`/`--fieldset-legend-*` 已由 WI5 定义、WI7 未触碰）。
- **WI17**：ratchet/词汇收口。
- **残余风险**：宿主必须把 `@nop-chaos/ui/styles.css` 纳入 Tailwind v4 编译（theme-compatibility 已注明；非 Tailwind host 用预编译产物/flux facade bundle）；probe mount 文件 `apps/playground/src/wi7-probe-mount.tsx` 与 `_tmp/wi7-computed-*.json` 为临时证据，不进交付路径。

## 7. record-note 评估

- 无新增 `docs/bugs/`（迁移为等价承载，computed 0 差异）。
- `docs/lessons/` 候选：tailwind-merge 对 `text-sm`+`text-[0.8rem]` 的 dedup 使 compact 档 line-height 依赖继承——已写入 carrier 注释与 owner doc，不构成跨会话规则，暂不单独立 lesson。

## 6. 视觉基线裁决与受控重基线（2026-12-18 续跑）

迁移后对 33 个 style tag 与 3 个 airtable tag 做 pre/post 像素对比（pre 为 stash 后 fresh server 捕获，post 为 WI7 fresh 4189 捕获；两次 after 捕获逐字节一致，排除 flake）。29 style + 3 airtable tag 变化，全部归类为 **已批准提升**（WI1 三分类之“已批准提升”，approval source: roadmap M1-WI7 deliverable + WI3 层所有权契约），无“回退”类。

根因证据（统一为“调用方声明的 utility 现在按层契约生效，不再被组件默认 utility 压制”）：

- component-lab 过滤输入框：调用方 `h-7 pl-7 text-xs` 迁移前被 `data-[size=default]:h-8`、`md:text-sm`、`data-[size=default]:px-3` 压制（computed 32px/14px/left 12px）；迁移后 28px/12px/left 28px，与源码声明一致。
- 导航组头：`text-[var(--nop-accent-muted)]` 此前被更高优先级规则覆盖（computed 深色 `rgb(2,8,23)`）；迁移后为声明的橙色。
- word-editor：工具栏第二行整体 4px 变矮（compact `h-7` 生效；底边 y 134→130），右栏内容变短导致滚动条消失（内容左界 1123→1109）。
- 其余 tag 为同一组件的同类差异（组头颜色/过滤框尺寸/紧凑高度）。
- **scada-demo 例外（非 WI7 样式变化）**：迁移前基线在画布区域几乎是单一底色（#0e1729，4 色），迁移后为完整 SCADA 场景（1588 色）。像素搜索无法用平移/缩放解释该差异（0%），而 word-editor 的 -4px 位移可解释 47.5%（与 compact 高度一致）。因此 scada-demo 归类为 **canvas 异步渲染的采集状态差异（基线伪影修正）**，不是“调用方 utility 生效”；刷新后的基线首次捕获完整场景，无回退证据。

重基线后 `--visual compare` 两 spec 均 exit 0（style `2026-12-18T06-37-32-386Z-style-system-baseline`；airtable `2026-12-18T06-38-15-043Z-airtable-replica-visual`），阈值未改。逐 tag 旧/新 sha256（前 16 位）：

| suite                   | tag                            | before           | after            |
| ----------------------- | ------------------------------ | ---------------- | ---------------- |
| style-system-baseline   | ai-bubble.png                  | c21b98824020a4da | 20c74d44689577fe |
| style-system-baseline   | complex-standard-crud.png      | 7365f2c43c3ebf9c | 06f7f4af5b8d27e8 |
| style-system-baseline   | content-card.png               | b7216040c1dce2c9 | e82ede57016daa69 |
| style-system-baseline   | data-table.png                 | a6eaf887a9d507cd | 8ad876784124b6a8 |
| style-system-baseline   | designer-page.png              | aae75e94fa76c506 | d1e23979a3662c6e |
| style-system-baseline   | form-advanced-array-editor.png | 46995542ed227d4a | d5be2a0a29f5033c |
| style-system-baseline   | form-advanced-tag-list.png     | 370dd3c9dc1db594 | fe59c838cee0cb45 |
| style-system-baseline   | form-default.png               | 4b3b8ee408d2920e | 9fd8827885347aa6 |
| style-system-baseline   | graph-demo.png                 | 55609cd6a50cda05 | b6fb18fd5426de4a |
| style-system-baseline   | map-demo.png                   | ca8fca3838ccb503 | d5d54ce4a3d7dc93 |
| style-system-baseline   | mobile-pda.png                 | 0e8afb9f7b1f748f | 3873b268a61a4ac3 |
| style-system-baseline   | pivot-table-demo.png           | 791cc8c2f31e2607 | ae5a07720352a320 |
| style-system-baseline   | replica-antdpro.png            | 5daa120524ce81fd | 5b92069ae7fc2ea5 |
| style-system-baseline   | replica-cal.png                | 5b2aa041b04ce0fb | bd43ea6f13d9ceab |
| style-system-baseline   | replica-deepseek.png           | d9416c974558d5a1 | 0cc2fce102607203 |
| style-system-baseline   | replica-linear.png             | 48b7ccf55ce84c5e | 599cb7ee7c9c1b28 |
| style-system-baseline   | replica-notion.png             | fc7d726ac734ebd0 | d20e03d5ae322000 |
| style-system-baseline   | replica-sundial.png            | 4a8948b18a7ddcb7 | f0795434206c8a29 |
| style-system-baseline   | scada-demo.png                 | 6bc0b0d1f1486915 | 5b91a1c50859af8a |
| style-system-baseline   | scheduling-calendar.png        | 4206b6c37fd9ee08 | 41b572ac50b2f3e7 |
| style-system-baseline   | scheduling-gantt.png           | 1c1cb105d638a418 | 3b6a39c6b3743e47 |
| style-system-baseline   | scheduling-kanban.png          | 4beee6114c69080e | 0f37d1140705c867 |
| style-system-baseline   | ui-badge.png                   | 92d61d7c26ebcbec | 5eeb585208fdc119 |
| style-system-baseline   | ui-button.png                  | c1143cc69a34c421 | 22c6c1a6e1c97f1a |
| style-system-baseline   | ui-checkbox.png                | 15ae9c4a63fc5b52 | 2d3d1163a6d649cb |
| style-system-baseline   | ui-input-text.png              | ed90998fa8df105a | ff7e19a38d2fc8a0 |
| style-system-baseline   | ui-select.png                  | 21908c39a14d53c6 | 624fe8a4c59922d5 |
| style-system-baseline   | ui-tabs.png                    | dbd8f980ef35d1b9 | 7047e7ce9c085895 |
| style-system-baseline   | word-editor.png                | 5e63401d8a96d4b5 | cb2a06f68fe4854e |
| airtable-replica-visual | case01-grid-initial.png        | 9c894a436cbf30aa | a2c6bbfd57e9713a |
| airtable-replica-visual | case02-group-density.png       | 37d7e8e3a998968a | e206d4ebde3d47fd |
| airtable-replica-visual | case05-record-modal.png        | 96893c179f0ccbbd | 7c66e8591b6251c9 |

其余 4 个 style tag（dashboard-demo、designer-flow、designer-report、spreadsheet）逐字节未变。WI16 仍负责全项目最终重基线。
