# WT11 报告取证深度 · 迭代台账（2026-11-30）

任务：WT11 报告取证深度（roadmap 五面）。执行会话：fresh，分支 master。范围红线：只动 `packages/flux-test-server/` + `packages/flux-test-driver/src/kernel.ts`（任务范围②明示 driver 侧采集；仅 additive 字段 passthrough，byte-compatible）+ roadmap WT11 翻面 + 本台账；mmr 在途脏文件零接触（`git status` 大量 M 文件未 add）。

## 五面交付

| #   | 面              | 交付                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ①   | 网络工件补全    | `artifacts.ts`：`Network.requestWillBeSent`（postData + headers）+ `requestWillBeSentExtraInformation` / `responseReceivedExtraInformation` 合流（requestId ledger，cap 500）；body 8KB 截断（`NETWORK_BODY_CAP` + `bodyTruncated`）；敏感头 `maskSensitiveHeaders`（Authorization/Cookie/Proxy-Authorization/Set-Cookie → `<masked:len>`，名称保留 + `maskedHeaders` 证据）。viewer `network-panel.tsx`（独立模块）：展开行呈现 Post Body + Request/Response Headers 分组，脱敏行带「已脱敏」badge；TR2 薄条目如实「无 body/headers 取证」空态 |
| ②   | action 两端取证 | driver `KernelEventView` additive passthrough（`detail` ≤2KB、`result` = in-page 已脱敏 exportedData ≤4KB + `resultTruncated`）；runner `log.emit` entries 解析扩展 → command tree → viewer 命令树「取证」展开（入参 payload / 执行结果·抛错对象两组 pre）。kernelEventId 联动：命令 seq 与 kernel 事件 id 同空间，命中 anchor 集合的节点渲染「trace ↗」，点击切 trace tab 并定位高亮锚（锚反查不中如实维持现状；trace→命令反向为可选项，未做，如实不虚报）                                                                                     |
| ③   | probe 复用      | `probe.ts` `captureProbeSnapshot`：失败/超时 spec 收尾窗口（page alive）采集 reactions 恒采 + 失败断言 `semantic.cid`/`scopePath` 种子的 why/dependencyImpact（各 ≤3），per-entry error 如实记录；全 error/无结构应答（内核未附着）不落工件 = 诚实缺席。落盘 `<base>.probe.json` → html reporter 内联（cap 50）→ 报告新 probe tab 只读呈现（reactions 表 / why·dependencyImpact JSON 卡 / error 卡）                                                                                                                                            |
| ④   | scope diff      | 基面已存在（trace panel 相邻 checkpoint pathHash diff）；WT11 升级 revisions 数值读数：`ViewerTraceCheckpoint.revisions` 透传 + `revisionChanges()` 前后对照（`page.order 3→4`），revisions 缺席如实空                                                                                                                                                                                                                                                                                                                                          |
| ⑤   | 演示报告        | `demo-report.mjs` 全覆盖：POST body/headers（Authorization/Set-Cookie 掩码样例）、login POST Cookie 掩码样例、命令树 detail/result（4KB 截断标记样例）、probe 快照三卡、checkpoint revisions、anchor kernelEventId 对齐命令 seq 使跳转可演示                                                                                                                                                                                                                                                                                                    |

## 过程要点

- **发现并修复一个真实 viewer bug**：单条目 lane 展开键（`laneKey = <lane>-0`）与共享详情键（`rowKey = <lane>-<全局条目 index>`）不一致——TR2 时代 lane 内条目即首条故未暴露；WT11 让详情面出现在任意 lane 后错位显形。修复：单条目 lane 详情按 laneKey 判定。回归覆盖：wt11-forensics.test.tsx（jsdom DOM 读数）。
- **spec-panels.tsx 触发 700 行硬门**（652 → 719）：按门纪律拆出 `network-panel.tsx`（180 行），spec-panels 回位 551；`netStatusTier` 仍由 spec-panels 单克隆持有。oversized gate exit 0，无新登记。
- **probe 工件诚实性**：mock CDP 对内核缺席页返回合成值，曾污染 TR2「截图 off = 零工件」判别；收紧为「envelope 内层 result 必须为结构化对象」才算有效快照，mock 垃圾值如实排除。
- **react-hooks 纪律**：kernelEventId 联动的 cursor 跟随走 render-phase props→state 派生（不走 effect setState 级联）；scrollIntoView 属外部系统同步，留 effect。`anchors` 经 useMemo 稳定依赖（lint 强制）。

## 验证（程序化）

- `pnpm --filter @nop-chaos/flux-test-server test`：**288/288**（275 基线 + 13 新：artifacts 2 + probe 3 + wt11-forensics 8）；`pnpm --filter @nop-chaos/flux-test-driver test`：124/124；两包 typecheck/lint exit 0。
- CDP launcher 真机（`dist/launcher.js`，headless Chromium，file:// 演示报告）：`_tmp/wt11-forensics-inspect.mjs` DOM 读数全命中——post body 原文、2 条 masked 行 + 已脱敏 badge、命令取证 detail/result 原文、trace ↗ 换 tab + 锚 #1 高亮（trace-detail 含 `#1` 与 `click 提交订单`）、probe 3 卡 + reactions 行读数、scope diff revisions `page.order 3→4 · page.result 0→1`。
- 截图仅佐证：`_tmp/wt11-shots/`（network-forensics / command-forensics / trace-jump / probe-snapshot），留作三方对照材料；美学终判不自评，归 WT8 人工合闸。
- `check-oversized-code-files` exit 0（spec-panels 拆分后无新红）。

## 遗留 / 边界

- trace → 命令树反向跳转未做（任务标注可选），如实未虚报。
- `Network.requestWillBeSent` 的 pending ledger 在窗口边沿迟到响应时回退 response 自带 request headers（TR2 四字段兼容形态，详情面板如实「无 body/headers 取证」空态）。
- 275/275 基线口径已按新增面自然增长为 288/288（原 275 项无一改弱；TR2 「screenshot off = 零工件」等既有判别保留并通过）。
