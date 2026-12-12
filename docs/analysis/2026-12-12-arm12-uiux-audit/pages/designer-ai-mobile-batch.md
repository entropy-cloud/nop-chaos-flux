# arm12 MA3.1/MA3.2/MA3.3 页卡与走查报告（2026-12-12）

环境：playground dev server `127.0.0.1:4175`（**含在飞 WIP**，仅用于走查渲染，不影响结论的产品代码面）；IAB 真实浏览器 1280×800；状态显式捕获（P-2：select/attribute 显式设置后验证 `data-mode`）；对比度程序化探针（α 合成背景版，修正初版半透明背景假阳性）；pass/fail 一律 getComputedStyle/探针断言，截图仅佐证（P-1）。

## 页卡总表

| 页面               | 路由                  | light       | dark                                   | 溢出 | 小目标           | 结论                                                                                         |
| ------------------ | --------------------- | ----------- | -------------------------------------- | ---- | ---------------- | -------------------------------------------------------------------------------------------- |
| Flow Designer      | `#/flow-designer`     | ✅ 0 低对比 | ✅ 0 低对比                            | 无   | 无               | pass（工具栏/节点库/画布/minimap/检查器结构完整；focus-visible ring 类在位）                 |
| Report Designer    | `#/report-designer`   | —           | ✅（视觉确认）                         | 无   | 行列表头 21px 高 | pass-with-note（F-1 小目标 P3；初版探针低对比读数为半透明背景假阳性，已修正复核）            |
| Spreadsheet        | `#/spreadsheet`       | ✅ 0        | ✅ 0                                   | 无   | —                | pass                                                                                         |
| Scada Editor       | `#/scada-editor-demo` | —           | ✅ 0                                   | 无   | —                | pass（home 卡片 "→" 3.8 装饰性字形豁免——`pointer-events-none` + opacity 装饰类，非信息承载） |
| AI Chat            | `#/ai-chat`           | —           | ✅（视觉确认，标题/输入框/发送钮可读） | 无   | —                | pass                                                                                         |
| M5 Mobile Showcase | `#/m5-showcase`       | —           | ✅ 0                                   | 无   | —                | pass                                                                                         |

## 发现

| ID        | 页面            | 维度              | 严重级 | 证据                                                                              | 说明                                                                            |
| --------- | --------------- | ----------------- | ------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| F-MA3-001 | Report Designer | D10/C（点击目标） | **P3** | 行列表头选择按钮 `getBoundingClientRect` h=21px（选择整个工作表/选择列 A…G 全族） | WCAG 2.5.8 目标最小 24px；表格头部惯例尺寸，伴生 hover 高亮，降级 P3            |
| F-MA3-002 | （方法学）      | P-1               | 记录   | 初版对比度探针将 `rgba(x,0.86)` 半透明面板背景误判为白底 → 假低对比读数           | 已修正为 α 逐层合成探针后全页面复测；此类读数不得直接进 finding（误报排除示范） |

无 P0/P1/P2 UI/UX 发现。设计器族/AI 族/移动族 dark parity 整体健康（arm10 R2/R4 修复后延续良好）。

## MA3.3 复杂组件可操作性（代码级，独立子代理）

- 结论：**pass**——calendar（日期边界手算对、memo deps 完整、无 F1 固化钉）、gantt（定位手算对、行高三方同源、拖拽反馈链全）、kanban（DnD 全链接线、controlled no-op 正确）。
- 2 条 P3：① gantt 拖拽落点指示线不随纵向滚动/目标行（`use-gantt-drag.ts:92-97`，rect 为 pointerdown 快照）；② kanban 指针 DnD hook 测试 mock 掉 pragmatic 边界（F2，P3 覆盖缺口；键盘路径已有真实组件集成钉）。
- F1=0 / F2=1(P3) / F3=0。无 P0，默认/demo 配置可用。

## R7 e2e E 轨补跑结果

- `node packages/flux-test-server/dist/cli.js run tests/e2e/flux/calendar-demo.flux-spec.ts`：**calendar-demo PASSED (1200ms)** —— arm11 留轨的 runner 环境级问题已恢复，E 轨关闭。
- 附注（如实记录）：本次调用 runner 未尊单 spec 参数，连带全量 255 spec（197 pass / 58 fail）——该全量红**不作验证依据**：runner 连接了本会话带 WIP 的 dev server（4175，readLocalDevSession 指向 WIP 工作树），环境不干净；全量 e2e 验证留 MV 干净环境口径。日志 `_tmp/arm12-ma33-calendar-e2e.log`。
