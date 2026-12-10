# Lesson 30: 共享取证环境下 P1 级 UI/UX 发现必须独占环境复现 ≥2 次才可立案

- 日期：2026-12-09（arm10 MA3→MR1.0→MV）
- 场景：playground dev server 与真实 Chrome 被多会话/多代理共享时，三类环境噪声会伪造"页面级崩坏"读数：①HMR 全量重载（`window.__errs` 变 undefined、main innerHTML 归零）；②`transition-colors` 主题切换滞留帧（切换后 1.5–2.5s 内读到 light 字色贴 dark 底，对比度读出 cr 1.4x）；③并行会话 gateway WebSocket 远程驱动/hash 改写（页面被他人导航、状态跳变）。
- 事故：arm10 MA3 六批初审产出的 5 条 P1 中有 3 条（dashboard 滚动崩空、antdpro-detail-advanced dark tabs cr 1.46、content-landing 8s 崩空）在独立 fresh 复核代理的隔离取证中全部无法复现（真实读数 cr 7.55–13.78 / rootLen 全程恒定），均倒在上述噪声上；初审报告甚至自己登记过同型噪声（MA3.1 W2、MA3.6 env-note 2）却未对自身 P1 适用同一排除口径——双重标准。MV 阶段同型噪声再次伪造 `pnpm test` / `test:scripts` 的"伪红"（并发资源竞争；隔离重跑全绿）。
- 规则（自 arm10 MR1.0 起生效）：
  1. **P1 级页面发现必须独占环境（或至少排除三噪声后）复现 ≥2 次才可立案**；无法排除噪声时降 watch-only 并附复现配方。
  2. 对比度/颜色类结论必须"静置 ≥3s + `dataset.mode` 回读 + 渲染像素与 computed 双源一致"三条件齐备；双源冲突以渲染像素为准。
  3. 全量验证命令的失败先做并发伪红归因（隔离重跑/干净重跑），`echo $?` 落盘的真实退出码才是终值；伪红与真红在报告里分开记账。
  4. 初审报告登记过的环境噪声类目，必须同等适用于自己的高级别发现——不允许"别人的崩坏是噪声、我的崩空是缺陷"。
- 关联：arm10 closure audit Minor-4（provenance）；`docs/audits/2026-12-08-arm10-MR1.0-adjudication.md` §二；MA3 统一复核报告 §五。
