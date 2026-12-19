# M1-WI16 全项目视觉验收与受控重基线审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi16-visual-acceptance-plan.md`
> Owner docs：`docs/references/e2e-test-diagnostic-guide.md`、`docs/testing/e2e-baseline-ledger.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。
> Executor：`wi16-executor`；执行日期 2026-12-19（Asia/Shanghai）。执行 HEAD：`d1e51fe7865d31aa968652ea725a88ed76837499`（M1-WI15 交付）。

## 1. 范围与结论

- **范围**：机械闭合矩阵 A∪B∪C∪D∪E（63 spec）在干净 sibling worktree + fresh dev server 上逐 spec 运行；像素 spec 逐 tag 对比；既有红登记；签收项 disposition；重基线治理；owner docs/审计/日志。**无源码改动**（无 `回退修复`）。
- **结论**：
  - 矩阵 63/63 全部运行；补集 195 机械生成并登记（Appendix A）。**无变化 47** / **已批准提升 0** / **回退修复 0** / **既有红 16**（全部第二次运行同签名）/ **并发外因 0**。
  - 36 个像素 tag 全部在阈值内（`maxDiffRatio 0.0001`；最大 `scheduling-gantt` 0.00009336）：无重基线、无 PNG/阈值改动。
  - 绑定 `baseline-compare` 连续两次 exit 0：`2026-12-19T10-56-32-362Z-airtable-replica-visual`、`2026-12-19T10-57-25-861Z-airtable-replica-visual`（各 2 passed / 0 failed）。
  - WI16 签收项 7 组全部有 disposition（§8）。
  - `--video` 未使用（§2.5）。
  - **不声称全 e2e full-green**：16 条既有红逐项登记归因，不掩盖。

## 2. 执行环境与可重放证据

### 2.1 干净 base worktree

| 项       | 值                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| 路径     | `/Volumes/data2/app/nop-chaos-flux-wt/wi16-base-wt`（sibling，不在主 checkout 内）                                        |
| 创建命令 | `git worktree add --detach ../wi16-base-wt HEAD`                                                                          |
| HEAD     | `d1e51fe7865d31aa968652ea725a88ed76837499`（`test(style): clean remaining replica pages and app shell styles (M1-WI15)`） |
| 树状态   | clean（`git status --porcelain` 空；安装前）                                                                              |
| 安装     | `pnpm install --offline --frozen-lockfile` → exit 0，9.1s（`Done in 9.1s`），无 lockfile 改动                             |
| 安装日志 | `_tmp/wi16-matrix/install.log`（gitignored）                                                                              |

### 2.2 Fresh dev server（freshness 证明）

| 项         | 值                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Base URL   | `http://127.0.0.1:4337`                                                                                                                     |
| 端口先验   | 启动前 `lsof -nP -iTCP:4337 -sTCP:LISTEN` 为空（端口未被占用；不信任其它 stale 端口，4175/4180/4195 等由其它会话占用未触碰）                |
| 启动命令   | 在 base worktree：`pnpm --filter @nop-chaos/flux-playground dev --host 127.0.0.1 --port 4337 --strictPort`                                  |
| 就绪证据   | Vite v8.3.0 `ready in 249 ms`；`curl http://127.0.0.1:4337/` → HTTP 200；日志 `_tmp/wi16-matrix/dev-server.log`                             |
| 内容新鲜度 | `curl /src/styles.css` 中 `.dark .json-viewer` 命中 **0**（该 6 条规则在 HEAD 已由 WI15 删除）→ 服务的是 HEAD 内容而非 stale transform 缓存 |
| 结束       | 验收结束后停止（§11）                                                                                                                       |

### 2.3 构建与 runner dist 身份

- 计划要求的精确构建命令先按序执行：`pnpm --filter @nop-chaos/ui build` 成功；`pnpm --filter @nop-chaos/flux-playground build` **失败**（`tsc` 找不到 workspace 依赖的类型：`Cannot find module '@nop-chaos/flux-renderers-form-advanced'` 等，因依赖包 dist 尚未构建）。**偏差处置**：改用计划允许的根 `pnpm build`（turbo `dependsOn: ["^build"]` 按依赖序构建全部 49 tasks）。
- `pnpm build`（根，base worktree）→ **exit 0**，`49 successful, 49 total`（47 cached / 2 executed，content-addressed cache），23.051s；日志 `_tmp/wi16-matrix/build-root.log`。
- **Runner dist 身份**：`packages/flux-test-server/dist/cli.ts` 对应 HEAD 源；构建产物：
  - `dist/cli.js` sha256 `b050735505305ea42cd5fe9d5c288eadaa696c97b8d517026aeaacb1c9af76f7`（31,258 bytes）；
  - `dist/` 全树 manifest sha256 `8f4af6afeaa5073b202f87fdbb0ceb7e507eebfc77e8de29bc05e26ecdc41f23`（232 files，按排序路径逐文件 sha256 再 hash）；
  - 源 sha = HEAD `d1e51fe7865d31aa968652ea725a88ed76837499`（worktree clean）；
  - 含 `collectSpecFiles({ spec: args.specs, ... })` 形式（`grep -c args.specs dist/cli.js` = 3），即 WI6 的外部前置 hotfix 已在 dist 内。

### 2.4 运行设置

| 项                       | 值                                                                                                                                                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runner 入口              | `node packages/flux-test-server/dist/cli.js`（base worktree，repo root）                                                                                                                                                                                   |
| 每 spec 命令             | `node packages/flux-test-server/dist/cli.js run --base-url http://127.0.0.1:4337 --spec tests/e2e/flux/<spec>.flux-spec.ts --timeout 180000`；调用 `expectVisualSnapshot` 的 spec 追加 `--visual compare`                                                  |
| 像素判定                 | 按 spec 自身行为（是否调用 `expectVisualSnapshot`），不按 Tier 标签：矩阵内仅 `style-system-baseline`、`airtable-replica-visual` 两个（均在 Tier A）                                                                                                       |
| Viewport / clock / theme | 由各 spec 自定；两个像素 spec 固定：1440×900、`ft.clock.setFixedTime(2026-06-30T00:00:00Z)`、playground 默认 classic/light                                                                                                                                 |
| 浏览器                   | flux-test-server `launchBrowser` 启动的系统 Google Chrome（CDP 真实合成像素）                                                                                                                                                                              |
| Timeout                  | 显式 `--timeout 180000`；runner 对少数 spec 有 `specTimeouts` 注册（`specTimeouts[name] ?? timeoutMs`），注册值可高于或低于 180000（如 `style-system-baseline` 无注册→180000；`antdpro-replica-interactions` 注册 300000；`stripe-replica-visual` 120000） |
| 重试                     | 默认 retries=0（单 spec 模式）；每 red 另行独立重跑一次作 HEAD control                                                                                                                                                                                     |
| 证据落盘                 | 每次 run 的 `results.json` 复制到 `_tmp/wi16-matrix/runs/<runId>/results.json`；失败截图复制到 `_tmp/wi16-matrix/failures/<runId>/`（均 gitignored）                                                                                                       |

### 2.5 `--video` 决策

**不使用 `--video`。** 理由：本 WI 的验收证据是文本签名 + 像素 diffRatio + `results.json`，`--video` 只产生大体量二进制录屏，既不参与 pass/fail，也不可提交（artifact 边界）；失败诊断已由 results.json 堆栈 + `*.failed.png` 覆盖，无需运动画面证据。后续如需交互时序证据，由 successor 按需开启并落 `_tmp/`。

## 3. 矩阵定义（机械闭合）

宇宙 = `tests/e2e/flux/*.flux-spec.ts` 实测 **258**。Tier 规则（词边界正则作用于去扩展名的文件名）：

- **A（像素）**：`style-system-baseline`、`airtable-replica-visual` → 2。
- **B（程序化视觉）**：文件名含 `visual` → 24（与 A 交集仅 `airtable-replica-visual`）。
- **C（交互）**：文件名含 `interaction` → 22。
- **D（浮层/暗色相邻）**：`(^|[-_])(overlay|dark|popover|toast|dialog|drawer|sheet)([-_.]|$)` → 5（`designer-toast-hygiene`、`flow-designer-dark`、`map-dark-redraw`、`sundial-overlay-dark`、`table-popover`；词边界避免 `spreadsheet` 误配）。
- **E（样式相邻关键字）**：`(^|[-_])(baseline|tokens|shape|centering|density|responsive|diag|theme|tailwind|gap|tint|grid|css)([-_.]|$)` → 14。
- **并集**：A2+B24+C22+D5+E14 去重 = **63**；**补集 195**。

生成命令（repo root；输出 `_tmp/wi16-matrix/matrix.txt` 与 `matrix-sets.json`）：

```bash
node -e "const fs=require('fs');const all=fs.readdirSync('tests/e2e/flux').filter(f=>f.endsWith('.flux-spec.ts')).map(f=>f.replace(/\.flux-spec\.ts$/,'')).sort();const B=all.filter(f=>f.includes('visual')),C=all.filter(f=>f.includes('interaction')),D=all.filter(f=>/(^|[-_])(overlay|dark|popover|toast|dialog|drawer|sheet)([-_.]|$)/.test(f)),E=all.filter(f=>/(^|[-_])(baseline|tokens|shape|centering|density|responsive|diag|theme|tailwind|gap|tint|grid|css)([-_.]|$)/.test(f));const A=['style-system-baseline','airtable-replica-visual'];const u=[...new Set([...A,...B,...C,...D,...E])].sort();console.log({universe:all.length,A:A.length,B:B.length,C:C.length,D:D.length,E:E.length,union:u.length,complement:all.length-u.length});fs.writeFileSync('_tmp/wi16-matrix/matrix.txt',u.join('\n')+'\n')"
```

实测输出：`{universe:258,A:2,B:24,C:22,D:5,E:14,union:63,complement:195}`。补集分组与完整清单见 Appendix A。

## 4. 全矩阵运行表（63 spec）

- 每条 `runId` 是该 spec 单独 run 的 run 级 id（格式 `<timestamp>-<spec>`）；与 spec 列合起来即 `<runId>/<spec>` 证据键。
- 表中命令把 fresh base URL 写作 `<fresh-url>`（实跑值 `http://127.0.0.1:4337`，§2.2）；其余逐字为实跑命令。
- `class` 列：`无变化` = 该 spec 自身断言全绿且无像素基线差异；`既有红` = 失败，登记 §6，**不计入无变化**。

<!-- prettier-ignore -->
| spec | Tier | runId | command | exit | result | failure signature | class |
| --- | --- | --- | --- | ---: | --- | --- | --- |
| `a11y-axe-baseline` | E | `2026-12-19T10-38-50-837Z-a11y-axe-baseline` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/a11y-axe-baseline.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: new axe violations on #/complex-pages/standard-crud: | 既有红（见 §6） |
| `ai-bubble-visual` | B | `2026-12-19T10-39-11-935Z-ai-bubble-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/ai-bubble-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `ai-chat-ux-visual` | B | `2026-12-19T10-39-38-954Z-ai-chat-ux-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/ai-chat-ux-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `airtable-replica-interactions` | C | `2026-12-19T10-39-44-505Z-airtable-replica-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/airtable-replica-interactions.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `airtable-replica-visual` | A, B | `2026-12-19T10-39-53-354Z-airtable-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` | 0 | passed | — | 无变化 |
| `antdpro-replica-interactions` | C | `2026-12-19T10-40-03-184Z-antdpro-replica-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/antdpro-replica-interactions.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: retry timeout (body text contains 任务已提交，即将跳转): last false | 既有红（见 §6） |
| `antdpro-replica-visual` | B | `2026-12-19T10-40-35-314Z-antdpro-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/antdpro-replica-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `cal-replica-interactions` | C | `2026-12-19T10-40-46-579Z-cal-replica-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/cal-replica-interactions.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: body text "预约提交成功" not visible within 10000ms | 既有红（见 §6） |
| `cal-replica-visual` | B | `2026-12-19T10-41-13-530Z-cal-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/cal-replica-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `calendar-grid-shape` | E | `2026-12-19T10-41-18-366Z-calendar-grid-shape` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/calendar-grid-shape.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `calendar-interaction-state` | C | `2026-12-19T10-41-20-685Z-calendar-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/calendar-interaction-state.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: web assertion failed (toBeVisible) within 5000ms: expected "visible", last actual false | 既有红（见 §6） |
| `complex-pages-interaction-state` | C | `2026-12-19T10-41-52-747Z-complex-pages-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/complex-pages-interaction-state.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: web assertion failed (toBeHidden) within 5000ms: expected "hidden", last actual true | 既有红（见 §6） |
| `complex-pages-replica-interaction-state` | C | `2026-12-19T10-42-30-311Z-complex-pages-replica-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/complex-pages-replica-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `component-lab-crud-interactions` | C | `2026-12-19T10-42-50-402Z-component-lab-crud-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/component-lab-crud-interactions.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `control-adjacency-baseline` | E | `2026-12-19T10-43-05-816Z-control-adjacency-baseline` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/control-adjacency-baseline.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: new control-adjacency issues on #/component-handles: | 既有红（见 §6） |
| `control-column-centering` | E | `2026-12-19T10-43-25-618Z-control-column-centering` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/control-column-centering.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `cron-editor-visual` | B | `2026-12-19T10-43-27-717Z-cron-editor-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/cron-editor-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `data-viz-interaction-state` | C | `2026-12-19T10-43-30-197Z-data-viz-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/data-viz-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `deepseek-harness-visual` | B | `2026-12-19T10-43-39-275Z-deepseek-harness-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/deepseek-harness-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `designer-family-visual-fixes` | B | `2026-12-19T10-44-00-428Z-designer-family-visual-fixes` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/designer-family-visual-fixes.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `designer-interaction-state` | C | `2026-12-19T10-44-09-024Z-designer-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/designer-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `designer-toast-hygiene` | D | `2026-12-19T10-44-39-255Z-designer-toast-hygiene` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/designer-toast-hygiene.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `flow-designer-css-diag` | E | `2026-12-19T10-45-09-362Z-flow-designer-css-diag` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/flow-designer-css-diag.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `flow-designer-dark` | D | `2026-12-19T10-45-12-783Z-flow-designer-dark` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/flow-designer-dark.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `flow-designer-dingtalk-visual` | B | `2026-12-19T10-45-15-964Z-flow-designer-dingtalk-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/flow-designer-dingtalk-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `flow-designer-ux-visual` | B | `2026-12-19T10-45-20-960Z-flow-designer-ux-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/flow-designer-ux-visual.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: unexpected browser errors (2): | 既有红（见 §6） |
| `form-ai-mobile-interaction-state` | C | `2026-12-19T10-45-30-187Z-form-ai-mobile-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/form-ai-mobile-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `graph-level-tint` | E | `2026-12-19T10-45-34-186Z-graph-level-tint` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/graph-level-tint.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `interaction-state-flow-designer` | C | `2026-12-19T10-45-36-558Z-interaction-state-flow-designer` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/interaction-state-flow-designer.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `interaction-state-flow-designer-v5` | C | `2026-12-19T10-45-41-493Z-interaction-state-flow-designer-v5` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/interaction-state-flow-designer-v5.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `interaction-state-probe-template` | C | `2026-12-19T10-45-44-112Z-interaction-state-probe-template` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/interaction-state-probe-template.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `linear-replica-interactions` | C | `2026-12-19T10-45-47-850Z-linear-replica-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/linear-replica-interactions.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: web assertion failed (toBeHidden) within 5000ms: expected "hidden", last actual true | 既有红（见 §6） |
| `linear-replica-visual` | B | `2026-12-19T10-45-55-899Z-linear-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/linear-replica-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `m1-responsive` | E | `2026-12-19T10-46-04-020Z-m1-responsive` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/m1-responsive.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `map-dark-redraw` | D | `2026-12-19T10-46-06-440Z-map-dark-redraw` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/map-dark-redraw.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `node-title-subtitle-gap` | E | `2026-12-19T10-46-08-840Z-node-title-subtitle-gap` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/node-title-subtitle-gap.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `notion-replica-interactions` | C | `2026-12-19T10-46-11-622Z-notion-replica-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/notion-replica-interactions.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: [case-crumb: 3] Error: locator timeout: [data-testid="notion-record-input-title"] input did not satisf | 既有红（见 §6） |
| `notion-replica-visual` | B | `2026-12-19T10-46-31-481Z-notion-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/notion-replica-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `page-designer-ux-visual` | B | `2026-12-19T10-46-41-557Z-page-designer-ux-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/page-designer-ux-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `renderer-lab-b-interaction-state` | C | `2026-12-19T10-46-45-773Z-renderer-lab-b-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/renderer-lab-b-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `renderer-lab-c-interaction-state` | C | `2026-12-19T10-46-55-327Z-renderer-lab-c-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/renderer-lab-c-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `renderer-lab-interaction-state` | C | `2026-12-19T10-46-57-851Z-renderer-lab-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/renderer-lab-interaction-state.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: unexpected browser errors (38): | 既有红（见 §6） |
| `report-designer-ux-visual` | B | `2026-12-19T10-47-54-186Z-report-designer-ux-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/report-designer-ux-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `scada-editor-interaction-correctness` | C | `2026-12-19T10-47-59-736Z-scada-editor-interaction-correctness` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/scada-editor-interaction-correctness.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `scada-ux-visual` | B | `2026-12-19T10-48-06-122Z-scada-ux-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/scada-ux-visual.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: palette transition props missing background-color: opacity | 既有红（见 §6） |
| `scheduling-visual-tokens` | B, E | `2026-12-19T10-48-09-821Z-scheduling-visual-tokens` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/scheduling-visual-tokens.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `spreadsheet-visual-tokens` | B, E | `2026-12-19T10-48-14-692Z-spreadsheet-visual-tokens` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/spreadsheet-visual-tokens.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `stripe-replica-interactions` | C | `2026-12-19T10-48-20-047Z-stripe-replica-interactions` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/stripe-replica-interactions.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: retry timeout (aria-sort=ascending on stripe-sort-amount): last "none" | 既有红（见 §6） |
| `stripe-replica-visual` | B | `2026-12-19T10-48-29-982Z-stripe-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/stripe-replica-visual.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: unexpected browser errors (1): | 既有红（见 §6） |
| `style-system-baseline` | A, E | `2026-12-19T10-48-37-177Z-style-system-baseline` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare` | 0 | passed | — | 无变化 |
| `sundial-overlay-dark` | D | `2026-12-19T10-49-20-153Z-sundial-overlay-dark` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/sundial-overlay-dark.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `sundial-replica-visual` | B | `2026-12-19T10-49-23-032Z-sundial-replica-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/sundial-replica-visual.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: web assertion failed (toBeVisible) within 5000ms: expected "visible", last actual false | 既有红（见 §6） |
| `table-density` | E | `2026-12-19T10-49-39-449Z-table-density` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/table-density.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: unexpected browser errors (2): | 既有红（见 §6） |
| `table-interaction-maturity` | C | `2026-12-19T10-49-42-110Z-table-interaction-maturity` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/table-interaction-maturity.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `table-popover` | D | `2026-12-19T10-49-46-147Z-table-popover` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/table-popover.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `tailwind-css-scan` | E | `2026-12-19T10-49-49-007Z-tailwind-css-scan` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/tailwind-css-scan.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `taskflow-io-interaction-state` | C | `2026-12-19T10-49-53-013Z-taskflow-io-interaction-state` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/taskflow-io-interaction-state.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `text-icon-visual-fields` | B | `2026-12-19T10-49-56-324Z-text-icon-visual-fields` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/text-icon-visual-fields.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `theme-switcher` | E | `2026-12-19T10-38-36-834Z-theme-switcher` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/theme-switcher.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `three-canvas-visual` | B | `2026-12-19T10-49-58-536Z-three-canvas-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/three-canvas-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `visual-assert-helpers` | B | `2026-12-19T10-50-04-496Z-visual-assert-helpers` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/visual-assert-helpers.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |
| `visual-helpers-smoke` | B | `2026-12-19T10-50-06-851Z-visual-helpers-smoke` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/visual-helpers-smoke.flux-spec.ts --timeout 180000` | 1 | failed | cdp-request-failed: page evaluate threw: Error: unexpected browser errors (2): | 既有红（见 §6） |
| `word-editor-visual` | B | `2026-12-19T10-50-10-617Z-word-editor-visual` | `node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/word-editor-visual.flux-spec.ts --timeout 180000` | 0 | passed | — | 无变化 |

## 5. 像素逐 tag 表（36 tag）

两个像素 spec 各自单独 run（`style-system-baseline` runId `2026-12-19T10-48-37-177Z-style-system-baseline`；`airtable-replica-visual` runId `2026-12-19T10-39-53-354Z-airtable-replica-visual`），均 exit 0 / passed。逐 tag diffRatio 从 `results.json` 的 `expectVisualSnapshot` assertion `actual` 提取：

<!-- prettier-ignore -->
| suite | tag | passed | diffRatio | maxDiffRatio |
| --- | --- | --- | ---: | ---: |
| style-system-baseline | ui-button | true | 0 | 0.0001 |
| style-system-baseline | ui-input-text | true | 0 | 0.0001 |
| style-system-baseline | ui-select | true | 0 | 0.0001 |
| style-system-baseline | ui-checkbox | true | 0 | 0.0001 |
| style-system-baseline | ui-tabs | true | 0 | 0.0001 |
| style-system-baseline | content-card | true | 0 | 0.0001 |
| style-system-baseline | ui-badge | true | 0 | 0.0001 |
| style-system-baseline | data-table | true | 0 | 0.0001 |
| style-system-baseline | form-default | true | 0 | 0.0001 |
| style-system-baseline | ai-bubble | true | 0 | 0.0001 |
| style-system-baseline | complex-standard-crud | true | 0 | 0.0001 |
| style-system-baseline | mobile-pda | true | 0 | 0.0001 |
| style-system-baseline | scheduling-gantt | true | 0.00009336419753086419 | 0.0001 |
| style-system-baseline | designer-flow | true | 0 | 0.0001 |
| style-system-baseline | form-advanced-array-editor | true | 0 | 0.0001 |
| style-system-baseline | form-advanced-tag-list | true | 0 | 0.0001 |
| style-system-baseline | scheduling-kanban | true | 0 | 0.0001 |
| style-system-baseline | scheduling-calendar | true | 0 | 0.0001 |
| style-system-baseline | dashboard-demo | true | 0 | 0.0001 |
| style-system-baseline | map-demo | true | 0 | 0.0001 |
| style-system-baseline | graph-demo | true | 0 | 0.0001 |
| style-system-baseline | pivot-table-demo | true | 0 | 0.0001 |
| style-system-baseline | scada-demo | true | 0 | 0.0001 |
| style-system-baseline | designer-page | true | 0 | 0.0001 |
| style-system-baseline | designer-report | true | 0 | 0.0001 |
| style-system-baseline | spreadsheet | true | 0 | 0.0001 |
| style-system-baseline | word-editor | true | 0 | 0.0001 |
| style-system-baseline | replica-notion | true | 0 | 0.0001 |
| style-system-baseline | replica-sundial | true | 0 | 0.0001 |
| style-system-baseline | replica-linear | true | 0 | 0.0001 |
| style-system-baseline | replica-antdpro | true | 0 | 0.0001 |
| style-system-baseline | replica-cal | true | 0 | 0.0001 |
| style-system-baseline | replica-deepseek | true | 0 | 0.0001 |
| airtable-replica-visual | case01-grid-initial | true | 0 | 0.0001 |
| airtable-replica-visual | case02-group-density | true | 0.0000023148148148148148 | 0.0001 |
| airtable-replica-visual | case05-record-modal | true | 0 | 0.0001 |

- 全部 36 tag `passed=true`；最大 diffRatio = 0.00009336（`scheduling-gantt`，阈值 0.0001）；`case02-group-density` = 0.00000231；其余为 0。
- `case05-record-modal` diffRatio = **0**：WI11 登记的 AA 等价刷新在当前基线上已精确匹配（§8）。
- 无 `.actual.png`/`.diff.png` 产生；`tests/e2e/__snapshots__/visual/**` 无改动。

## 6. 分类与既有红登记簿

### 6.1 分类计数（63 项）

| 分类             | 计数 | 说明                                        |
| ---------------- | ---: | ------------------------------------------- |
| 无变化           |   47 | 含两个像素 spec 的 36 tag 全部阈值内        |
| 已批准提升       |    0 | —                                           |
| 回退修复         |    0 | 无需源码修复                                |
| 既有红（登记簿） |   16 | 全部 HEAD 确定性红，见 §6.2                 |
| 并发外因         |    0 | base worktree 为 clean HEAD，无并发源码参与 |

### 6.2 既有红登记簿

口径：在**干净 HEAD worktree** 上运行（HEAD control 即该树本身），每条 red 以同命令第二次独立 run 复核；`same signature` = 两次错误消息首行/断言相同。`failed.png` sha256 前 16 位：相同 = byte-identical 帧，不同 = 动态内容（时间/悬停/光标）但签名相同。

<!-- prettier-ignore -->
| # | spec | register | registry anchor | rerun runId | rerun exit | same signature | failed.png sha256 run1 / run2 | owner | successor |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- |
| 1 | `a11y-axe-baseline` | 既有红（在册） | axe baseline drift family（e2e-baseline-ledger §2026-11-24 axe drift; standard-crud rule is a **new** drift → registered here） | `2026-12-19T10-50-33-521Z-a11y-axe-baseline` | 1 | yes | `a1eeb69a6c067dd0` / `a1eeb69a6c067dd0`（byte-identical） | axe/a11y baseline owner (component-lab shell) | WI17 / component owner |
| 2 | `antdpro-replica-interactions` | 既有红（在册） | m1-wi16 plan Current Baseline known red; WI15 audit §11b control `2026-12-19T09-21-20-858Z-antdpro-replica-interactions` | `2026-12-19T10-50-56-395Z-antdpro-replica-interactions` | 1 | yes | `e2199176fbc66323` / `e2199176fbc66323`（byte-identical） | antdpro replica page owner | WI17 / owning replica page |
| 3 | `cal-replica-interactions` | 既有红（在册） | m1-wi16 plan Current Baseline known red; WI15 audit §11b | `2026-12-19T10-51-29-629Z-cal-replica-interactions` | 1 | yes | `977733a17087cbb1` / `977733a17087cbb1`（byte-identical） | cal replica page owner | WI17 / owning replica page |
| 4 | `calendar-interaction-state` | 既有红（在册） | e2e-baseline-ledger 2026-11-28 在册瞬态族（solo 绿历史；本机两次稳定红） | `2026-12-19T10-51-56-212Z-calendar-interaction-state` | 1 | yes | `49b0e239a11cca37` / `f8166bd7a5e662fc`（differs; dynamic frame） | scheduling calendar owner | WI17 |
| 5 | `complex-pages-interaction-state` | 既有红（在册） | e2e-flake-ledger `standard-crud: add-dialog picker` timing-defect entry; different assertion here → registered | `2026-12-19T10-52-28-193Z-complex-pages-interaction-state` | 1 | yes | `c3ada372fa87e207` / `c3ada372fa87e207`（byte-identical） | complex-pages CRUD owner | WI17 |
| 6 | `control-adjacency-baseline` | 既有红（在册） | e2e-baseline-ledger 2026-11-28 Wave 13 transient（solo green then） | `2026-12-19T10-53-05-781Z-control-adjacency-baseline` | 1 | yes | `340a3c9e1e7ca295` / `340a3c9e1e7ca295`（byte-identical） | UI control adjacency owner (stepper) | WI17 |
| 7 | `flow-designer-ux-visual` | 既有红（在册） | e2e-flake-ledger `selected node gets a 2px ring box-shadow` ATTRIBUTED(timing-defect 4/10) | `2026-12-19T10-53-25-452Z-flow-designer-ux-visual` | 1 | yes | `5381707c35c5f994` / `c42bcb2ea515a17a`（differs; dynamic frame） | flow-designer owner | WI17 |
| 8 | `linear-replica-interactions` | 既有红（在册） | m1-wi16 plan Current Baseline known red; WI15 audit §11b | `2026-12-19T10-53-34-639Z-linear-replica-interactions` | 1 | yes | `ffdce29320c0ee2f` / `ffdce29320c0ee2f`（byte-identical） | linear replica page owner | WI17 / owning replica page |
| 9 | `notion-replica-interactions` | 既有红（在册） | WI16 新登记（case-crumb:3 locator timeout；not the closed case07） | `2026-12-19T10-53-42-679Z-notion-replica-interactions` | 1 | yes | `53e4e18e098cabd9` / `2e4daa760ba810f5`（differs; dynamic frame） | notion replica page owner | WI17 |
| 10 | `renderer-lab-interaction-state` | 既有红（在册） | e2e-baseline-ledger F1/F2 schema-corpus family | `2026-12-19T10-54-02-131Z-renderer-lab-interaction-state` | 1 | yes | `167a0483bfc9c2b3` / `167a0483bfc9c2b3`（byte-identical） | component-lab schema corpus owner (plan 734 Deferred ①) | WI17 |
| 11 | `scada-ux-visual` | 既有红（在册） | WI16 新登记（WI11-era ledger listed it as recovered green; now red again） | `2026-12-19T10-54-58-478Z-scada-ux-visual` | 1 | yes | `6d697cf029ce9abf` / `6d697cf029ce9abf`（byte-identical） | SCADA editor owner | WI17 |
| 12 | `stripe-replica-interactions` | 既有红（在册） | m1-wi16 plan Current Baseline known red; WI15 audit §11b | `2026-12-19T10-55-02-282Z-stripe-replica-interactions` | 1 | yes | `59b8222abbaf7ec4` / `59b8222abbaf7ec4`（byte-identical） | stripe replica page owner | WI17 / owning replica page |
| 13 | `stripe-replica-visual` | 既有红（在册） | e2e-baseline-ledger F1 family (`unvalidated-component-target`) | `2026-12-19T10-55-11-674Z-stripe-replica-visual` | 1 | yes | `e0c1b2e87d0ef80a` / `e0c1b2e87d0ef80a`（byte-identical） | stripe replica page schema owner | WI17 |
| 14 | `sundial-replica-visual` | 既有红（在册） | WI16 新登记（no prior ledger entry found） | `2026-12-19T10-55-18-742Z-sundial-replica-visual` | 1 | yes | `9a9fe76005193db2` / `9a9fe76005193db2`（byte-identical） | sundial replica page owner | WI17 |
| 15 | `table-density` | 既有红（在册） | e2e-baseline-ledger F2 family (`unknown-property` table body) | `2026-12-19T10-55-35-007Z-table-density` | 1 | yes | `1a6d06ca8c45b249` / `85813408631b5016`（differs; dynamic frame） | table renderer / component-lab schema owner | WI17 |
| 16 | `visual-helpers-smoke` | 既有红（在册） | e2e-baseline-ledger F2 family (`unknown-property` button level) | `2026-12-19T10-55-37-206Z-visual-helpers-smoke` | 1 | yes | `0e5a576f37f6fb22` / `0e5a576f37f6fb22`（byte-identical） | component-lab schema corpus owner | WI17 |

- **并发外因 = 0**：无 red 归因于并发源码（clean worktree）或外部负载（两次同签名）。
- 计划 Current Baseline 列出的 4 条已知既有红（`antdpro/cal/linear/stripe-replica-interactions`）全部复现；`antdpro` 与 WI15 control run `2026-12-19T09-21-20-858Z-antdpro-replica-interactions` 同签名。
- 其余 12 条在原登记簿无精确条目者在本审计**新登记**（`registry anchor` 列标注）；不得把它们当作绿或“无变化”。
- F1/F2 schema 语料族（`renderer-lab-interaction-state`、`table-density`、`visual-helpers-smoke`、`stripe-replica-visual`）的失败签名是 `[flux] schema error ...` console 门，与 `docs/testing/e2e-baseline-ledger.md` 的 F1/F2 族同源；根因 owner 为该语料清洗（plan 734 Deferred ①），不在 WI16 范围。
- `a11y-axe-baseline`（standard-crud `aria-required-attr: 7 (baseline 6)`）与 `control-adjacency-baseline`（component-handles stepper overlap/touch）是**基线段增长**类红，需各自 owner 决定修页面还是重测基线；WI16 只登记，不改 axe/adjacency 基线（非视觉 PNG 基线，且属产品缺陷判定）。

## 7. 重基线治理

- **重基线 0 项**：36 tag 全部在阈值内，未触发治理条件；**未写任何 PNG**（`--visual write` 未执行），未改 `maxDiffRatio`/`--visual-threshold`。
- `git status --short tests/e2e/__snapshots__/visual` 在主树与 base worktree 均为空。
- 无候选 tag：无 AA 判定、无 approver/date/source、无 sha256 revert。
- **两次连续 compare exit 0**（绑定命令，§10）：`2026-12-19T10-56-32-362Z-airtable-replica-visual`、`2026-12-19T10-57-25-861Z-airtable-replica-visual`，各 `2 passed, 0 failed`。

## 8. WI16 签收项 disposition

|   # | 签收项                                                                                                                                                                                      | 来源                                 | WI16 证据                                                                                                                                                                                                                  | disposition                     | successor / 备注                                                 |
| --: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------- |
|   1 | `mobile-pda` stale baseline correction                                                                                                                                                      | WI6 → WI16（ledger 2026-12-18 增补） | 矩阵像素 run：`mobile-pda` diffRatio=**0**（passed）                                                                                                                                                                       | **re-verify → sign off**        | 无；WI6 已刷新，WI16 复核精确匹配                                |
|   2 | WI13 3 个 tag（`designer-flow`/`designer-report`/`spreadsheet`）                                                                                                                            | WI13 audit §4「WI16 复核签核」       | 同上像素 run：3 tag diffRatio 均 = **0**                                                                                                                                                                                   | **re-verify → sign off**        | 无；WI13 重基线经最终验收确认                                    |
|   3 | WI11 `case05-record-modal` AA 等价                                                                                                                                                          | WI11 audit §4/§8                     | 同上像素 run：case05 diffRatio=**0**                                                                                                                                                                                       | **re-verify → sign off**        | 无；AA 等价刷新在当前基线上精确复现，无需再判 AA                 |
|   4 | WI15 overlay 覆盖 owner（`[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']`）                                                                                                    | WI15 audit §10                       | 两规则的真实 consumer 存在（`packages/ui/src/components/ui/dialog.tsx:108`、`drawer.tsx:115`）；矩阵内 overlay 相关 spec `table-popover` exit 0；WI15 computed 覆盖结论未变                                                | **sign off（keep-registered）** | 删除/改值会改 computed，非 WI16 范围；WI17 词汇收口可再评估      |
|   5 | WI15 7 条零 subject 壳层规则（`.field-source`、`.field-group`、`.inspector-field`、`.inspector-field label`、`.inspector-field input`、`.inspector-field input:focus`、`.inspector-empty`） | WI15 audit §4.3/§10                  | 精确 token 扫描（apps/packages 非测试源码）：这些**类名**无生产者；`field-group` 仅 `data-slot`、`inspector-empty` 仅 data-testid（不同 token 面）；规则只存在于 `apps/playground/src/styles.css` 自身                     | **re-verify → defer**           | **WI17** 决定删除或保留为壳层词汇                                |
|   6 | `prefers-color-scheme` 登记（`apps/playground/src/complex-pages/deepseek-replica.css:1189`）                                                                                                | WI15 audit §6.4                      | 规则确为 ungated `@media (prefers-color-scheme: dark)`；Dark Mode Contract 明确 `data-mode` 是唯一触发且「Do not add ... ungated prefers-color-scheme blocks」（`docs/architecture/theme-compatibility.md` §Dark Trigger） | **re-verify → defer**           | **WI17**；删除会改 OS-dark 用户的 computed，需独立受控改动与基线 |
|   7 | WI1 matrix gaps：dark mode、overlay family、mobile、test-server viewer/console                                                                                                              | WI1 matrix §4                        | §9 no-snapshot faces 表                                                                                                                                                                                                    | **defer**                       | **WI17** baseline program（DOM gate 禁止 WI16 新增 visual site） |

## 9. No-snapshot faces（WI1 matrix gaps）

| 面                                         | 现有覆盖                                                                                                                                            | 像素基线                            | 处置                                                                                |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| dark mode                                  | 程序化 spec：`flow-designer-dark`、`map-dark-redraw`、`sundial-overlay-dark`（矩阵内，均 exit 0）；各 WI computed probe                             | **无**（33 tag 均为 classic/light） | defer → WI17 基线计划                                                               |
| overlay family                             | `airtable-replica-visual` case05（唯一像素 overlay tag）；`table-popover`、`sundial-overlay-dark` 等程序化；WI15 51 次真实 overlay computed capture | 仅 case05                           | defer → WI17（Sheet/Drawer/AlertDialog/Popover/Tooltip/Toast 无像素）               |
| mobile                                     | `mobile-pda` tag（WMS 页面）；`mobile-components` 等程序化 spec（补集）                                                                             | 仅 `mobile-pda` 一 tag              | defer → WI17（pull-refresh/infinite-scroll/swipe-cell/countdown/notice-bar 无像素） |
| flux-test-server viewer / console          | 非产品路由；`packages/flux-test-server/src/theme/tokens.css` 由 WT7/WT10 token/computed 验证                                                        | 无（非产品面）                      | no action；不属视觉矩阵                                                             |
| business-replication / designer 其余 route | WI15 §7 computed probe 全量；矩阵内 designer visual spec 程序化                                                                                     | 仅部分 tag                          | defer → WI17；见 WI15 §10                                                           |

## 10. 验证（8 verify keys）

| key              | 命令                                                                                                                                                                                                                                    | exit | 证据                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---: | --------------------------------------------------------------------------------------------------------------------------------------- |
| plan-status      | `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi16-visual-acceptance-plan.md`                                                                                                                                 |    0 | receipt integrity PASS；执行期仅余预期 pending 项，交付后仅余独立 closure acceptance（`## Closure` 按交付规则留空）                     |
| typecheck        | `pnpm typecheck`                                                                                                                                                                                                                        |    0 | turbo 49/49 tasks                                                                                                                       |
| build            | `pnpm build`                                                                                                                                                                                                                            |    0 | turbo 49/49 tasks                                                                                                                       |
| lint             | `pnpm lint`                                                                                                                                                                                                                             |    0 | turbo 49/49 tasks                                                                                                                       |
| test             | `pnpm test`                                                                                                                                                                                                                             |    0 | turbo 93/93 tasks；10m46.793s；无 failed                                                                                                |
| check            | `pnpm check`                                                                                                                                                                                                                            |    0 | 88/88 check scripts pass（含 DOM gate、style ratchet、test:scripts 375 passed / 2 skipped）                                             |
| style-ratchet    | `node scripts/check-style-system-ratchet.mjs`（+`--json`）                                                                                                                                                                              |    0 | `1562/23/34/1862/2565/0/0`，不高于基线 `1562/23/34/1862/2565/0/0`（未增长，无需收紧）                                                   |
| baseline-compare | `node packages/flux-test-server/dist/cli.js run --base-url http://127.0.0.1:4337 --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` |    0 | run `2026-12-19T10-56-32-362Z-airtable-replica-visual`；复跑 `2026-12-19T10-57-25-861Z-airtable-replica-visual`；各 2 passed / 0 failed |

## 11. 偏差、残余风险与未触碰

- **偏差**：精确的 `pnpm --filter @nop-chaos/flux-playground build` 在只构建 ui 后失败（依赖 dist 类型缺失），改按计划允许的根 `pnpm build`（§2.3）；16 条 red 中 4 条 `failed.png` 两次不同（动态帧）但签名相同，其余 12 条 byte-identical（§6.2）；`--video` 未使用（§2.5）。
- **残余风险**：16 条既有红均非 WI16 引入，其中 12 条本次新登记、无既有 owner 工单，WI17 需承接；axe/adjacency 基线增长需 owner 判定；补集 195 spec 未被覆盖，不能据此推断健康度。
- **未触碰**：`flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它会话源文件（含主树并发修改的 `packages/flux-renderers-basic/src/definitions/logic.ts`）；`_tmp/` 与 `tests/e2e/artifacts/` 不进入交付；未 stage/commit；未 tick roadmap；未改 Draft Review Record/Closure。
- **清理**：dev server 停止；`git worktree remove --force ../wi16-base-wt` 后 `git worktree list` 不再含该路径。

## Appendix A. 补集（195 spec，按理由分组）

- `diagnostic-screenshot-only` (2)：`readme-flux-basic-screenshot`、`ai-capability-m2` — 诊断/截图辅助 spec，非 supported proof；不主张像素或行为门。
- `style-adjacent-not-keyword-selected` (9)：`layout-family-enhancements`、`table-column-width-layout`、`mobile-components`、`form-atoms-slider`、`scada-size-consistency`、`graph-demo`、`kanban-demo`、`gantt-bars-and-links`、`report-designer-demo` — 样式相邻但文件名未命中 Tier D/E 词边界关键字，不在机械矩阵内。
- `functional/behavior` (184)：`ai-attachments`、`ai-branches-linkage`、`ai-bubble-content`、`ai-chat-states`、`ai-chat`、`ai-citations`、`ai-component-handle`、`ai-conversations`、`ai-coverage-widgets`、`ai-hitl`、`ai-p4-widgets`、`ai-persistence`、`ai-rich-text-sender`、`ai-tools`、`ai-virtual-scroll`、`ai-widgets-button-actions`、`ai-widgets-demo`、`ai-widgets-fixture`、`ai-widgets-showcase`、`boolean-control-value-contract`、`calendar-demo`、`calendar-perf`、`code-editor`、`complex-pages-ux-r12`、`component-handles`、`composite-editor-handles`、`condition-builder-formula`、`convergence-n1-n2`、`cron-editor`、`crud-demo`、`crud-views-export-tab-visibility`、`dashboard-demo`、`debugger-ai`、`debugger-m1-stability-snapshots`、`debugger-m4-why`、`debugger-m5-record-replay`、`debugger-meta-diagnostic`、`debugger`、`demo-capabilities`、`demo-must-fail`、`demo-smoke`、`designer-summary-renderers`、`diff-demo`、`diff-perf`、`download-action`、`driver-capabilities-smoke`、`editor-demos-ux-r10`、`event-prevention`、`fixtures-hard-gate`、`flow-designer-alignment`、`flow-designer-collapsible`、`flow-designer-edge-creation`、`flow-designer-label-text`、`flow-designer-minimap-pan`、`flow-designer-resizable`、`flow-designer-selection`、`flow-designer-slot-drag`、`flow-designer-tree-mode`、`flow-designer-ui`、`flow-designer-undo-clipboard`、`flow-designer-ux-r7`、`flux-basic-row-inspect`、`fm3-contract-probes`、`form-atoms-input-color`、`form-atoms-rating`、`form-enter-ime-keyboard`、`form-input-enhancements`、`form-sync-validation-focus`、`gantt-coverage-gaps`、`gantt-demo`、`gantt-drag-links-advanced`、`gantt-editor-and-keyboard`、`gantt-editor-fields`、`gantt-gt3-scroll`、`gantt-keyboard-advanced`、`gantt-perf`、`gantt-scale-today`、`gantt-scroll-preservation`、`gantt-splitter-scroll`、`gantt-states`、`home-entry-navigation`、`input-city`、`input-password-strength`、`input-signature`、`input-suggest`、`kanban-card-template`、`kanban-keyboard-reorder`、`kanban-perf`、`landing-bisheng-replica`、`large-dataset-windowing`、`leafer-examples`、`linear-issues-fetch-failure`、`linear-replica-keyboard`、`m2-touch`、`m3-layout`、`m4-data`、`m5-mobile-showcase`、`map-demo`、`master-detail-add-row-real-save`、`mes-delivery-hardening`、`mobile-bottom-panels`、`mobile-gesture-lab`、`mobile-image-signature`、`mobile-list-navigation`、`mobile-number-keyboard`、`mobile-wheel-pickers`、`nop-report-profile`、`org-select-department`、`org-select-user`、`page-designer-mvp`、`page-designer-s3-s4`、`performance-table-locality`、`performance-table`、`pivot-table-demo`、`playground-entry-pages`、`print-designer`、`replication-ai-approval-trail`、`replication-ai-knowledge-chat`、`replication-ai-ticket-console`、`replication-crm-customer-360`、`replication-crm-opportunity-kanban`、`replication-crm-sales-dashboard`、`replication-doc-hitl-inbox`、`replication-doc-ocr-workbench`、`replication-iot-geofence-videowall`、`replication-iot-ota-rollout`、`replication-iot-telemetry-device`、`replication-itam-asset-inventory`、`replication-itam-depreciation-dashboard`、`replication-mall-distribution`、`replication-mall-sku-picker`、`replication-mes-andon-material`、`replication-mes-shopfloor-board`、`replication-mes-work-reporting`、`replication-wms-pda-receiving`、`replication-wms-stock-ledger`、`replication-wms-wave-picking`、`report-designer-host`、`report-designer-ux-r9`、`resizable-layout`、`scada-demo`、`scada-edge-cases`、`scada-editor-context-menu`、`scada-editor-drag-ux`、`scada-editor-panel-collapse`、`scada-editor-perf`、`scada-editor-plan522`、`scada-gallery`、`scada-perf`、`scada-pointer-events-regression`、`scada-pressure-demo`、`scheduling-ux-r8`、`spreadsheet-demo`、`table-column-drag`、`table-virtual-body`、`taskflow-designer-ui`、`taskflow-tree-ux-r12`、`three-canvas-perf`、`three-canvas-ux`、`three-gallery`、`three-industrial-demo`、`tree-display-ux`、`url-filter-sync`、`verification-code`、`w1a-content-family`、`w1b-feedback-family`、`w1c-list-pagination`、`w1c-list`、`w2a-data-composition`、`w2b-date-family`、`w3a-w3b-layout-action-family`、`w3c-value-mapping`、`w3d-editor`、`w3d-markdown-editor`、`w3d-period-family`、`w3d-upload-family`、`w4a-multimedia-family`、`w4b-process-display-family`、`w4c-composite-form-family`、`word-editor-dataset`、`word-editor-persistence`、`word-editor-recovery`、`word-editor-template-expr`、`word-editor` — 未被 Tier A–E 规则选中的功能/行为 spec；由各自套件负责。
