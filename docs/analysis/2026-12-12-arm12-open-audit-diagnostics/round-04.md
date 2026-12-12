# arm12 MA2.2 开放式对抗审计 — Round 4：收敛轮（worker-plan 并发模型 + nop-debugger capture/panel 面 + F1 下游消费线）

- 日期：2026-12-12
- 对象域（本轮新覆盖）：`packages/flux-test-server/src/worker-plan.ts` + `runner.ts` 并发执行环（dispatch/retry/failFast/shard/historical-duration 全读）、`.github/workflows/ci.yml` e2e job、junit 下游消费面全仓 grep、`packages/nop-debugger/src/capture/*`（screenshot/video/visual-diff/cdp-channel）、`capture-uploader.ts`、`assertion-bridge.ts` 截图链路、`automation.ts` screenshot API 面。
- 方法：逐行读源 + 全仓 grep 消费点计数 + CI workflow 实读。去重：round-01 D1–D11、round-02 E1–E5、round-03 F1–F2 均已核对，本轮只报 NEW。

---

## G1 — `createIncrementalCapturer` 的 DOM 签名忽略文本内容/scale/format/refs：`reused` 陈旧截图被静默喂进基线比对与视频帧，「诊断证据自证其误」家族在 capture 核心的新实例

- **在哪里**：`packages/nop-debugger/src/capture/screenshot.ts:55-69`（`computeDomSignature` = tag + cid + class + **纯 text 长度**）+ `:215-230`（`createIncrementalCapturer.capture` 签名相等即整包复用 `lastResult`，含旧 bytes/width/height/refs）+ 消费端 `assertion-bridge.ts:87-115`（`captureScreenshot` 把 reused 结果原样写入 `lastCaptureResult`）→ `:75-83`（`compareBaseline`）/ `:168-175`（`putBaseline`）与 `deps.onFrame`（视频帧）。
- **是什么**：四条陈旧路径，全部逐行核实：
  1. **文本内容不进签名**：两个不同文本只要长度相同（如 "ok"→"no"、错误信息改一个词），签名恒等 → DOM 实际已变却返回上次截图，`reused:true` 是唯一提示，而下游 `compareBaseline`/`putBaseline`/`onFrame` 均不感知 `reused`。
  2. **scale/format 不进签名**：同 DOM 先 scale=1 再 scale=2 请求 → 返回 scale=1 的旧 bytes 与旧 width/height，调用方拿到的尺寸与请求不符。
  3. **refs 不进签名**：`refs.tag` 进入 `putBaseline` 的 key（`assertion-bridge.ts:172`）——tag=A 截过一次后，同 DOM 的 tag=B 截图返回 tag=A 的旧结果，baseline 被写到错误的 key 下；视频录制时 `onFrame` 重复喂旧帧。
  4. 图片/canvas/输入框值（`value` 属性）同样不在签名内。
- **为什么值得关心**：视觉对比（`compareScreenshot`/`waitForVisual`）是这个 capture 面存在的核心理由——「DOM 没变所以像素没变」的优化假设被签名粒度 silently 打破，失败模式是**假通过**（对比的是旧图），不是假失败。这与 D6/E2「诊断工具产出误导性证据」同族，但发生在证据生产的最底层，且被三个下游（baseline、视觉断言、视频）静默放大。修复方向：签名并入 text content hash + capture 参数（scale/format/refs），或在复用时校验参数一致。
- **信心**：确定（签名构成、复用分支、下游不知情均为代码事实；未做运行时复现，但签名碰撞条件「等长文本」极易构造）。

## G2（次要）— `maskSensitive` 是死旋钮 + `captureScreenshotFromClone` 的脱敏门把内建敏感面掩码错绑在自定义规则存在性上

- **在哪里**：`packages/nop-debugger/src/types.ts:358`（`ScreenshotAutomationOptions.maskSensitive?: boolean` 公开声明）vs `assertion-bridge.ts:87-104`（`captureScreenshot` 的 `CaptureRunOptions` 根本没有 maskSensitive 字段，硬编码 `maskRules`）；`capture/screenshot.ts:169` —— `if (input.maskSensitive !== false && input.redactionRules?.length)`。
- **是什么**：两层合成一个问题：(a) 自动化 API 面公开的 `maskSensitive` 选项全仓无任何消费点（grep 仅 types.ts 声明处）——传 `maskSensitive:false` 关不掉 bridge 硬编码的 password 掩码，传 `true` 也不产生任何额外行为；(b) screenshot.ts 内建的 `[type="password"], [data-nop-sensitive]` 选择器掩码（applyRedactionMask 第一步、本应无条件执行的安全底线）被门在 `redactionRules?.length` 上——任何未来调用方传 `maskSensitive:true` + 空 rules 时，语义上「要求脱敏」却得到零掩码。现状恰好安全是因为 bridge 恰好总传非空 rules——安全属性靠巧合而非契约维持。
- **为什么值得关心**：低-中。脱敏是安全面选项；「关不掉的真掩码 + 打不开的死选项」并存说明该旋钮从未被端到端验证过，属 D4/E1「声明被误当机器强制」家族在安全选项上的变体。修复一行：门改为 `input.maskSensitive !== false`（内建选择器掩码独立于 rules），并决定 maskSensitive 旋钮接线或删除。
- **信心**：确定（两层均为逐行事实）。

## G3（次要）— capture-uploader `restore()` 的 `getRecord` 无容错：一条损坏持久化记录中止全部恢复；重试退避是单 timer 串行队首阻塞

- **在哪里**：`packages/nop-debugger/src/capture-uploader.ts:149-151`（`restore()` 只包了 `recordKeys` 的 try/catch，循环内 `store.getRecord(key)` 裸 await，任一 reject 直接抛出，后续 keys 不再恢复）+ `:125-131`（唯一 `retryTimer`：队首失败进退避时整个 pump return，后续队列项全部被一个毒丸项的 backoff 链阻塞，最长 0.5+1+2+4+8=15.5s）。
- **是什么/影响**：`gateway-controller.ts:144` 对 restore 有 rejection 兜底（无 unhandled rejection），但语义是「恢复全部-or-全失」：mirror 存储里一条损坏记录让其余完好的待传截图全部滞留。队首阻塞则让与故障项无关的上传承受无关延迟。均为设计粒度问题而非丢数据（记录仍在 store，下次 restore 可再试）。
- **信心**：确定；价值低，记录备查。

## G4（次要）— failFast 短路后未派发的 spec 在 summary/junit 中无任何「skipped」痕迹：`total` 缩水不可与「全量通过」区分

- **在哪里**：`runner.ts:369`（`stopDispatching` 只停止取下一个）+ `:425-432`（`results` 直接 filter undefined，`{results, failed, total}` 无 skipped 字段）。
- **是什么**：failFast 触发时，已并发在飞的 spec 继续跑完并计入（合理），但未派发的 spec 从 summary/junit 中静默消失——`total` 变小、junit `tests=`（= spec 数，F1 已述）随之缩水，外部消费方无法区分「failFast 提前终止」与「本来就只有这些 spec」。与 F1 叠加后，junit 顶层计数在三种语义（全量/失败短路/分片）间不可判别。修复方向：summary 增加 `skipped: string[]` 或给 undispatched slot 填 `skipped` 状态。
- **信心**：确定；单跑 failFast 场景影响限于报告语义。

---

## 本轮核实为非问题的项（自我否定记录）

- **F1 下游线（junit 消费方）**：`.github/workflows/ci.yml` e2e job 只跑 `pnpm test:flux -- --dir tests/e2e/flux`——**无 `--reporter junit`、无 reportPath、无 artifact 上传**；全仓 junit 消费点仅 `scripts/wt8-rerun-protocol/`（自包含 benchmark harness，读自己产生的 junit）。结论：F1 所述「外部消费方（CI 报表）」目前是**假想消费方**，junit per-case 粒度缺失暂无现实受害者——F1 的危害定级据此不再上调，但「未来接线即踩坑」的结论不变。
- **worker-plan 并发模型**：`resolveWorkerPlan` 优先级链（serial > no-multi-instance > workers）、workers=min(requested, specCount)、LPT 降序 + originalIndex 平局、shard 取模选择、`loadHistoricalSpecDurations` 中位数窗口与全容错——逐行核验无逻辑缺口；dispatch cursor 是 JS 单线程安全的；retry 语义（failed/timeout 可重试、expected-failure 不重试）正确。历史时长按 basename 键控与 runner 结果 basename 键控自洽；同 basename 跨目录污染并入 round-01 D10 basename 家族，不单独立项。
- **capture/screenshot 其余面**：跨域 img 预检+placeholder 降级（防 canvas taint）正确；`capture-zero-size` 前置校验在；`digestHash` 有 crypto.subtle 回退；video.ts MediaRecorder 不支持时 keyframes 回退闭合。
- **capture-uploader 主循环**：dispose 后回调竞态守卫（arm5 MR0.1）在；maxAttempts 丢弃路径有 onDropped + store 清理；restore 的 key 过滤与已入队去重正确（除 G3 两点）。
- **panel/ 目录**（network-tab、gateway-intercept、timeline-tab 等）抽查未见新缺口；round-02 E4 已覆盖 gateway token 面，不重复。

## 总评

**新发现 4 项（1 中高价值 G1 + 3 次要 G2–G4）。** 核心产出是 G1：视觉断言的增量截图优化以「等长文本即同图」为假设，假通过会沿 baseline/视觉断言/视频三条下游静默放大——这是四轮审计中第一个位于「证据生产最底层」的误导性证据实例，与 D6/E2/F2 构成完整家族谱系。G2 确认脱敏旋钮是声明性死选项。F1 的 CI 消费线收敛为「暂无现实受害者」；worker-plan 并发模型清白。四轮合计：D1–D11 + E1–E5 + F1–F2 + G1–G4 = 22 项（高价值主线：E1、F1、G1 及各轮高价值项）。

## 盲区自评（收敛声明）

- 本轮覆盖了 round-3 声明的两大盲区（worker-plan、nop-debugger capture 面）及 F1 下游线；panel/ 仅抽查未全读（19 个文件），isolated-replay/replayer 未逐行。
- G1 未做运行时复现（构造等长文本截图对比）；置信建立在签名构成与复用分支的代码事实上。
- 其余 30+ 个与诊断/e2e 无关的 check:\* 门禁仍未逐一实跑（round-3 已核实 9 个活性样本均为活面，外推风险递减）。
- **收敛判断：三份盲区中两份已清、第三份（panel 全读）预期产出为低价值细节；建议终止本审计线。**
