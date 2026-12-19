# M1-WI14 复刻页试点迁移审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md`
> Owner docs：`docs/architecture/theme-compatibility.md` §Replica Pilot Page Scope Rules (M1-WI14)、`docs/architecture/styling-system.md` §Replica Pilot Page Skin Migration (M1-WI14)
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。
> 相对 WI13 交付：`4e11c843e`。Executor：`wi14-executor`；执行日期 2026-12-19。

## 1. 范围与结论

- **范围**：`apps/playground/src/{airtable,notion,sundial}-replica/*.css` 三个试点页 CSS + 试点 schema（仅 `className`/`classAliases`；**本次无需 schema 编辑**）+ 契约测试 + owner docs/审计/日志 + WI2 baseline。`complex-pages/shared/replication.css`、`styles-theme-utilities.css`、`apps/playground/src/styles.css` 未触碰（WI15/app 壳层）。
- **交付决策**：
  1. **duplicate-scope 合并**：`.at-root, .at-dialog`、`.nt-root, .nt-dialog`、`.sd-root, .sd-dialog` 三个 token 块收敛为单一页面 root scope（`.xx-dialog` 仍保留自身真实视觉声明；弹层经 WI6 portal host 继承）。删除 sundial 内一条逐字节重复的 collapse-icon 规则。
  2. **`!important` 清零（试点页）**：42 条 → 0。1 条随重复规则删除；airtable `.at-cell-wrap` 与 sundial 全部 40 条在 computed 证明「去掉 flag 后值不变」后转为普通声明（`convert-to-normal-with-winner-proof`）。全仓 `importantDeclarations` 93 → 51。
  3. **light-isolation 保留登记**：airtable/notion 各 16 个共享 base token 固定浅色（dark 探针证明它们与全局 dark 继承值不同），不删除。
  4. **brand anatomy 全保留**：`--at-*`/`--nt-*`/`--sd-*` 品牌 token 与全部品牌 skin 规则（chips/glyph/avatar/badge/nav/section/timeline/rail/…）不删除。
  5. **compensation patch 保留**：无一条能在探测状态中证明可删（歧义默认 keep）。
- **零视觉变化**：两个具名视觉 spec 在最终源码上 compare exit 0，未重基线、未改阈值、未改 PNG。

## 2. Inventory

| 文件                   | 行数 before → after | style rules before → after | custom property 声明 | `!important` before → after |
| ---------------------- | ------------------: | -------------------------: | -------------------: | --------------------------: |
| `airtable-replica.css` |           855 → 855 |                  119 → 119 |                   65 |                       1 → 0 |
| `notion-replica.css`   |           752 → 752 |                    98 → 98 |                   64 |                       0 → 0 |
| `sundial-replica.css`  |           847 → 843 |                  122 → 121 |                   37 |                      41 → 0 |
| 合计                   |       2,454 → 2,450 |                  339 → 338 |                  166 |                      42 → 0 |

- 166 个 custom property 声明中：品牌命名空间 134（`--at-*` 49、`--nt-*` 48、`--sd-*` 37）、共享 base token 32（16 × 2，全部 light-isolation）。
- 唯一条件 at-rule：`airtable @media (max-width: 899px)`（1 个，递归覆盖）。
- `@keyframes`/`@font-face`/`@property`：0。

## 3. Disposition 表（每项分类 + 处置 + 批准）

类别沿用计划决策模型：`duplicate-base/variant/size`、`brand-anatomy`、`light-isolation`、`duplicate-scope`、`compensation-patch`；`keep-registered` 为例外路径。批准来源：计划（2 轮草案评审后激活）对明确授权的类别；其余保持 pending → keep。

| 项（file:line / selector 组）                                                                                                                                                                                                     | 分类                                                        | 处置                                                                          | 批准                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| `airtable:35` `.at-root, .at-dialog` token 块                                                                                                                                                                                     | duplicate-scope（`.at-dialog` 16 共享 + 49 品牌重复）       | 合并为 `.at-root`；`.at-dialog` 视觉块（135-139 background/color/radius）保留 | approved（计划 Phase 2 明确授权合并） |
| `notion:35` `.nt-root, .nt-dialog` token 块                                                                                                                                                                                       | duplicate-scope（`.nt-dialog` 64 重复）                     | 合并为 `.nt-root`；`.nt-dialog` 视觉块（133-137 background/color/border）保留 | approved                              |
| `sundial:19` `.sd-root, .sd-dialog` token 块                                                                                                                                                                                      | duplicate-scope（`.sd-dialog` 37 重复）                     | 合并为 `.sd-root`；dark 块 `html[data-mode='dark'] .sd-dialog` 保留           | approved                              |
| `sundial:461` `[data-slot='collapse-item'][data-open] …icon`                                                                                                                                                                      | duplicate-base（与 421 行逐字节相同）                       | 删除第二条                                                                    | approved（计划 duplicate-scope 类别） |
| `airtable:54-69` 16 共享 token                                                                                                                                                                                                    | light-isolation                                             | keep-registered（owner airtable replica skin / count 16）                     | keep-registered                       |
| `notion:59-74` 16 共享 token                                                                                                                                                                                                      | light-isolation                                             | keep-registered（owner notion replica skin / count 16）                       | keep-registered                       |
| `airtable:38-51,71-123` 品牌 token + `notion:38-57,76-122` + `sundial:21-46`                                                                                                                                                      | brand-anatomy                                               | keep                                                                          | keep                                  |
| 品牌 skin 规则（`.at-*`/`.nt-*`/`.sd-*` 组件类，含 chips/glyph/avatar/badge/…）                                                                                                                                                   | brand-anatomy                                               | keep                                                                          | keep                                  |
| 公共控件重造 selector（`[data-slot=…]`，见契约 registry：at 10 / nt 12 / sd 76）                                                                                                                                                  | brand-anatomy（品牌解剖覆盖共享控件默认）                   | keep-registered（owner replica page skin）                                    | keep-registered                       |
| 页面补丁（`.at-summary` sticky、`.nt-table .nop-pagination`、`.nt-board` 隐藏默认 chrome、`.sd-section` collapse 重置、`.sd-dialog` header/body/footer padding 0、`.sd-root-scroll`、`.at-menu-form [data-slot='form-actions']`） | compensation-patch                                          | keep（未证明可删；每项在 before/after 中 computed 相等且仍为唯一提供者）      | keep                                  |
| 其余全部规则（“redundant-on-probed-subject”候选 38/40/9 条声明）                                                                                                                                                                  | duplicate-base/variant/size（仅单状态证据，无 winner 归属） | keep（歧义默认 keep；仅登记 counterfactual 结果，不删除）                     | pending → keep                        |

## 4. `!important` 逐条（before → after）

规则基线 `importantDeclarations`：pilot 42 → 0；全仓 93 → 51。

| 项                                                                                           | file:line       | 值                    | 被压对象（去掉 flag 后 winner）                                                    | 处置                        |
| -------------------------------------------------------------------------------------------- | --------------- | --------------------- | ---------------------------------------------------------------------------------- | --------------------------- |
| `.at-cell-wrap` `white-space`                                                                | airtable:285    | `normal`              | 无（普通声明仍赢；10/10 实例值不变）                                               | convert-to-normal（有证明） |
| `.sd-section [data-slot='collapse-item'][data-open] …icon` `transform`                       | sundial:461     | `none`                | 与 421 行同值重复                                                                  | delete（重复规则）          |
| `.sd-checkbox [data-slot='checkbox']` ×6（width/height/radius/background/border/box-shadow） | sundial:207-212 | `16px`/`9999px`/…     | 自身（去 flag 后仍赢）/无归属                                                      | convert-to-normal           |
| `.sd-checkbox [data-slot='checkbox']:hover` `border-color`                                   | sundial:219     | `var(--sd-text-high)` | 无归属（值不变）                                                                   | convert-to-normal           |
| `.sd-checkbox [data-slot='checkbox'][data-checked]` ×2                                       | sundial:223-224 | brand fill            | 无归属                                                                             | convert-to-normal           |
| `.sd-input input` ×4                                                                         | sundial:246-249 | input face            | 仅合成 fixture 命中（真实 input 从未匹配，见 sundial-replica.css:690-691）；值不变 | convert-to-normal           |
| `.sd-input input:focus` ×2                                                                   | sundial:254-255 | brand border          | 同上                                                                               | convert-to-normal           |
| `.sd-input-bare input` ×6                                                                    | sundial:259-264 | bare input            | 同上                                                                               | convert-to-normal           |
| `.sd-section [data-slot='collapse-trigger']` ×9                                              | sundial:332-341 | flat header           | carrier(base)（`@layer base` 默认）                                                | convert-to-normal           |
| `.sd-section [data-slot='collapse-trigger']:hover` `background`                              | sundial:345     | `transparent`         | 无归属                                                                             | convert-to-normal           |
| `.sd-section [data-slot='collapse-trigger-icon']` ×3                                         | sundial:416-418 | `14px`/muted          | 自身/无归属                                                                        | convert-to-normal           |
| `[data-slot='collapse-item'][data-open] …icon` `transform`                                   | sundial:422     | `none`                | 自身                                                                               | convert-to-normal           |
| `[data-slot='collapse-content'] > div` `padding`                                             | sundial:446     | `0`                   | carrier(base)                                                                      | convert-to-normal           |
| `[data-slot='collapse-item']:not([data-open]) …icon` `transform`                             | sundial:458     | `rotate(-90deg)`      | 自身                                                                               | convert-to-normal           |
| `.sd-dialog input…` ×3                                                                       | sundial:698-700 | input face            | 无归属（值不变）                                                                   | convert-to-normal           |

> 证据来源：important 专项探针覆盖 40 个转换声明中的 27 个；其余 13 个（含上表“值不变”行）由主 computed 探针（before/after 0 差异）证明。此前把 `.sd-input input` 等称为“死选择器”不准确：覆盖率数据显示各有 2 次命中（before/after 相同）。

证据：`_tmp/wi14/important-results.json`（4 条 sundial route × 打开弹层，216 次探测 / 27 个唯一 selector+property，全部 `changed=false`）；airtable 为 10/10 `.at-cell-wrap` 实例对比。所有处置均未增 `!important`。

## 5. Light-isolation token（before → after computed）

| token                | airtable light/dark       | notion light/dark         | 全局继承 dark（sundial 无隔离的实测） | 处置 |
| -------------------- | ------------------------- | ------------------------- | ------------------------------------- | ---- |
| `--background`       | `0 0% 100%` / `0 0% 100%` | `0 0% 100%` / `0 0% 100%` | `222 84% 5%`                          | keep |
| `--foreground`       | `0 0% 20%` / `0 0% 20%`   | `45 8% 20%` / `45 8% 20%` | `210 40% 98%`                         | keep |
| `--card`             | `0 0% 100%` / `0 0% 100%` | `0 0% 100%` / `0 0% 100%` | `222 47% 11%`                         | keep |
| `--table-header-bg`  | `#f7f7f8` / `#f7f7f8`     | `#ffffff` / `#ffffff`     | `hsl(222 84% 5%)`                     | keep |
| `--table-striped-bg` | `#fafafa` / `#fafafa`     | `#fbfbfa` / `#fbfbfa`     | `hsl(217 33% 18%)`                    | keep |

其余 11 个 token 同型（`--card-foreground/--popover/--popover-foreground/--muted/--muted-foreground/--accent/--accent-foreground/--secondary/--secondary-foreground/--border/--input`）。dark 下值不变 = 隔离意图生效；不满足「每个状态/模式 computed 相等」，故不删除。`color-scheme: light` 同为隔离声明、随块保留。

## 6. Computed probe（before 先于迁移，after 为最终源码）

### 6.1 方法

- Node driver `_tmp/wi14/probe-driver.mjs`（WI13 先例：`@nop-chaos/flux-test-server` 的 `launchBrowser` 真实 Chrome + CDP）。
- **递归闭合规则→subject 矩阵**：逐文件递归 at-rule；每个 selector alternative 去状态伪类后真实查询，100% 覆盖断言（每 alternative 至少 1 个 subject）。状态从 selector 推导：`:hover/:focus/:focus-visible/:focus-within/:active/:disabled/:checked` 经 CDP `CSS.forcePseudoState` 强制，`[data-*]`/`:not()`/`:has()`/`:nth-*`/`::before`/`::after` 按真实 DOM。
- **7 条试点 route × {light, dark}**：airtable、notion、sundial ×5。dark 由全局 `html[data-mode='dark']` 强制（不依赖页面 selector）；airtable/notion 的隔离 token 在 dark 下仍为浅色（§5）。
- **显式 custom-property 清单**：页面声明的全部 `--at-*`/`--nt-*`/`--sd-*` ∪ 被 `var()` 消费的共享名 = **138** 个，逐 subject 查询；另采集所有被声明的普通属性。
- **实际 surface**：68 次弹层打开（airtable 7 类、notion 5 视图 + 7 类弹层、sundial 详情/日期/重复/列表/新建待办等），每次打开态采集 `.xx-dialog` 子树（含全部后代 custom property）；90 个 synthetic selector-subject fixture 覆盖无 live subject 的规则（如未使用的品牌修饰类、`html[data-mode='dark']` 专属规则），fingerprint 前缀/来源标记为 synthetic。
- **稳定排序**：capture key = `route|mode|surface|gid|elementIndex|states|pseudo`，输出前排序；value set 以属性名排序后哈希。
- **sourceHash recipe**：排序 repo-relative 路径（3 CSS + 7 schema），逐文件 `path + "\0" + content`，`"\n"` 连接，UTF-8 sha256。
- 固定时钟 `2026-06-30T00:00:00Z`（clock shim）、视口 1440×900、每 route 等待 DOM 元素数连续 4 次稳定。

### 6.2 结果

| 项         | before                                                             | after                                                                       |
| ---------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| runId      | `wi14-probe-before-2026-12-19T03-55-41-306Z`                       | `wi14-probe-after-2026-12-19T04-50-39-417Z`                                 |
| sourceHash | `85150cbb4c825a7c7e4e65e56e3d3f04bd6ce048c7dc08b37b351948e322906a` | `3089dd2918e109f33bb1d02a03e49842aaca2130dee161b74c4b0f5376fd59a9`          |
| dataHash   | `434b46ac8d72b48a894fad7be3e55f4cbcedabc4a4788e1986c48f67b6940244` | `5c3bde27256056c1a30fe890d9cff2f45c126af695aa9e261dbd1d9de9c5eeb3`          |
| matrix     | 347 alternatives / 338 groups / 1 @media / 138 custom props        | 343 alternatives / 337 groups（同一矩阵，selector 合并后少 4 alternatives） |
| captures   | 13,584（964 value sets）                                           | 13,544（964 value sets）                                                    |
| coverage   | 338/338 groups                                                     | 337/337 groups                                                              |

- **对比**（按出现序索引，避免同一 surface 多次打开的 key 折叠）：13,584 个 capture 对比，**0 个值差异 / 0 个属性差异 / 0 个 formatting-equivalent**。
- **40 个 missing occurrence** 全部来自 `.sd-dialog` 单一 selector 组：合并后不再有以 `.sd-dialog` 为唯一 selector 的规则，故该 subject key 消失。逐个 occurrence 用同一 surface 的 `subtree|0`（弹层根）custom property capture 证明 before = after（40/40 相等）；after 的 dataHash 与迁移前一次 after 运行完全相同，进一步证明 40 个 `!important` 转换零 computed 影响。
- 结论：**零未批准差异**。

### 6.3 覆盖限制（如实记录）

- synthetic fixture 只证明规则在页面 scope 下的 computed 结果，不等同于真实组件实例（真实实例由 §6.2 的 live surface 覆盖）。
- 探针不覆盖所有 DOM 元素，只覆盖每条规则匹配到的 subject（每 group 最多 6 个）与已打开弹层子树。
- 状态强制依赖 CDP，`::before/::after` 的 UA 内部样式可能返回空值；before/after 同法采集。

## 7. 视觉分类与重基线

fresh managed dev server `http://127.0.0.1:4327`（本 worktree 新起，非共享 stale 端口）。最终源码 compare：

| suite                     | runId                                                                      | exit | 结果                      |
| ------------------------- | -------------------------------------------------------------------------- | ---- | ------------------------- |
| `style-system-baseline`   | `2026-12-19T05-44-39-606Z-airtable-replica-visual`（同 run 内 style spec） | 0    | 1 passed（33 tag 全未变） |
| `airtable-replica-visual` | `2026-12-19T05-44-39-606Z-airtable-replica-visual`                         | 0    | 1 passed（3 tag 全未变）  |

- **分类**：无变化（36 个 tag（style 33 + airtable 3） 逐字节/阈值内未变）→ 无需批准、无需重基线。旧/新 sha 不存在（无 PNG 改动）；`docs/testing/e2e-baseline-ledger.md` 未改。
- 阈值未改（visual threshold 0.1 / maxDiffRatio 0.0001）；WI16 仍做最终全项目重基线。
- 5 个无 pixel tag 的试点 route（sundial analytics/detail/settings/todo-dialog 等）为 **computed-only + WI16 handoff**（DOM gate 禁止新增 visual site）。
- 过程中一次冷启动 run 在 `scada-demo` 失败（diffRatio 0.253309，非试点 tag）：warm server 复跑 exit 0；在 HEAD CSS 上 full spec 同样 exit 0，未归因于本 WI，也未重基线。

## 8. 契约与测试

- 新增固定路径契约 `apps/playground/src/complex-pages/__tests__/replica-pilot-contract.test.ts`（21 tests）+ helper/registry 两个支持文件（均 <500 行）：
  - 无重复 `.xx-dialog` token 块（真实视觉声明允许；sundial dark 块因值不同不误报）；
  - 共享 base token 只能是登记的 light-isolation 集合（airtable/notion 各 16，selector `.at-root`/`.nt-root`，owner/reason/count）；
  - `!important` 只减：live 多重集 == registry（现为空），总数 ≤ frozen total；
  - 公共控件重造 selector 全部登记（at 10 / nt 12 / sd 76 条，owner/reason）；
  - 无 global `:root` 品牌 token；
  - 每个 detector 都有真实负例 fixture 证明其会报错。
- 既有测试等义更新：**无需**。full class-string 搜索未发现断言本次改动的 selector/声明；`arm7-r3-saas-replica-p1-fixes.test.tsx`、`arm8-r3-uiux-p1-fixes.test.tsx` 等 CSS 读取测试原样通过。
- 定向：`pnpm --filter @nop-chaos/flux-playground exec vitest run src/complex-pages` → 31 files / **545 tests passed**（含新契约 21）。
- 具名 e2e：`airtable-replica-interactions`、`notion-replica-visual`、`sundial-overlay-dark` exit 0；`notion-replica-interactions`（case-crumb `[data-testid="notion-record-input-title"] input` 5s 超时）与 `sundial-replica-visual`（case 08 `sundial-connection-info` visible 5s 超时）在 HEAD CSS 上以相同签名失败 → **pre-existing，非本 WI**（未改测试/未重基线，见 §11）。

## 9. 验证

| 命令                                                                                                          | exit | 证据/计数                                                                          |
| ------------------------------------------------------------------------------------------------------------- | ---: | ---------------------------------------------------------------------------------- |
| `pnpm typecheck`                                                                                              |    0 | turbo 49/49 tasks                                                                  |
| `pnpm build`                                                                                                  |    0 | turbo 49/49 tasks                                                                  |
| `pnpm lint`                                                                                                   |    0 | turbo 49/49 tasks                                                                  |
| `pnpm test`                                                                                                   |    0 | turbo 93/93 tasks（前两次失败均为 flake，见下）                                    |
| `pnpm check`                                                                                                  |    0 | 全 gate 绿（含 `check:style-system-ratchet`）                                      |
| `node scripts/check-style-system-ratchet.mjs`（+`--json`）                                                    |    0 | `1597/23/51/1862/2602/0/0`                                                         |
| `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md` |    0 | receipt integrity PASS；仅剩独立 closure acceptance                                |
| visual compare（`style-system-baseline` + `airtable-replica-visual`）                                         |    0 | run `2026-12-19T05-44-39-606Z-airtable-replica-visual`，2 passed / 0 failed，见 §7 |
| 具名 e2e：airtable interactions / notion visual / sundial-overlay-dark                                        |    0 | 3 passed                                                                           |
| 具名 e2e：notion interactions / sundial visual（HEAD CSS 同签名失败）                                         |    1 | pre-existing，非本 WI（见 §11）                                                    |

- `pnpm test` 前两次 full run 分别红在 `@nop-chaos/ui` sonner（单飞复跑 9/9 绿）与 `@nop-chaos/flux-test-server` 两个 timing 测试（未改动包）；第三次 full run 93/93 tasks 全绿，记为 flake。
- `pnpm check` 首轮红在 ratchet（工作树曾被一次 HEAD A/B 的旧 CSS 备份还原，重新剥离 40 个 important 后 sourceHash 与 after 探针 `3089dd29…` 完全一致）；重跑 exit 0。

## 10. WI15 handoff

- **非试点复刻页 scope 覆盖**：bisheng/cal/pih/stripe/linear/deepseek/antdpro 等的 `.xx-root/.xx-dialog` 重复 token 块与共享 token 覆盖仍待清理（WI4 曾把页面覆盖整体记给 WI15；本次把 3 个试点页纳入 WI14，其余仍归 WI15）。
- **`replication.css` global `:root --repl-*`**（WI4 登记债务）与 `styles-theme-utilities.css`、`apps/playground/src/styles.css` 的 `[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` + `--dialog-overlay-bg`（WI9 handoff）。
- **`flow-designer-nodes.css`**（WI13 handoff）。
- **试点页 keep-registered 例外**：airtable/notion 的 32 个 light-isolation token、公共控件重造 selector 76+22 条（契约 registry 为唯一清单）。
- WI16：最终全项目视觉重基线；WI17：词汇收口与 ratchet 硬门禁。

## 11. 偏差、残余风险与未触碰

- **偏差**：
  - counterfactual 只在 light 模式对 3 个代表 route 运行（airtable/notion/sundial-workbench）；结论仅用于 disposition 的 “redundant-on-subject” 记录，未据此删除任何声明。
  - `!important` 转换的 winner 归属中，部分条目为「自身去 flag 后仍赢 / 无归属」而非具名竞争者；这本身即证明 flag 不必要。
  - 探针的 `.sd-dialog` selector 组在迁移后消失（已合并），以子树根 custom property 对比替代。
- **残余风险**：computed 证明基于当前 7 条 route 的 DOM/状态；未来新增使用同一 `sd-*`/`at-*` 类的页面可能引入新的级联竞争（契约测试只锁定 selector/token/important 集合，不锁定运行时）。light-isolation 是 light-only 复刻的显式选择，dark 下不随主题翻转。
- **未触碰**：`flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它会话源文件、`_tmp/`、`tests/e2e/artifacts/`、roadmap、Draft Review Record/Closure。未 stage/commit。
- **record-note**：无新增 `docs/bugs/`（无产品缺陷）；无需 `docs/lessons/`（light-only 隔离与 portal 继承已在 WI4/WI6 owner doc 覆盖）。
