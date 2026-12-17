# arm12 MV — 全量验证（2026-12-12）

## 全量命令（真实退出码，`_tmp/arm12-mv-*.log`）

| 命令             | 退出码 | 备注                                                                  |
| ---------------- | ------ | --------------------------------------------------------------------- |
| `pnpm typecheck` | 0      |                                                                       |
| `pnpm lint`      | 0      |                                                                       |
| `pnpm build`     | 0      |                                                                       |
| `pnpm test`      | 0      | ~20,515 passed / 0 failed（含 R1–R4 新钉 4 条）                       |
| `pnpm check`     | 0      | 56 key + test:scripts 全链（MR0.1 实测口径）；对照 MR0.1 基线净增量 0 |

## 修复面复测

| R                | 面证据                                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1               | flux-print-renderers 87/87（诊断面板真组件渲染断言翻译文本 `缺少必填字段：fit` + 回退路径）+ flux-print-core 90/90（PRINT_VALIDATION_BLOCKED 逐字节钉不动） |
| R2               | flux-renderers-form-advanced 全量绿（4 插值调用点）                                                                                                         |
| R3               | flux-runtime 26/26（toast fallback = `t('flux.action.completed')` 语言自适应断言）+ report-designer-renderers 224/224（schema 接线钉）                      |
| R4               | nop-debugger 404/404（等长异文本/改 scale 不复用钉 + waitFor warning ≤4 采样钉）                                                                            |
| R7 E 轨（MA3.3） | calendar-demo flux spec PASSED（1200ms，干净 runner 启动口径）——arm11 留轨关闭                                                                              |

真机浏览器复测说明：修复面组件级真渲染钉为权威程序化验证；playground host 页（report-designer host）未挂载 toolbar-defaults 的 designer shell、demo 打印模板不缺 fit 字段，浏览器侧无法直接驱动该两面——按 P-1 以组件级断言为验证依据，如实记录（不虚报真机 PASS）。

## 与基线对照

- MR0.1 基线（56/56 + test:scripts 全 0）：本轮 check 链维持全 0，净增量 0。
- M0 基线 typecheck/lint/build/check/test 五命令与 MV 终态一致全绿。
- 在飞 dialog-edit-locality WIP 全程未触碰（git status 与 M0 快照同集合）。

## 结论

MV 通过：全量五命令 exit 0、R1–R4 修复证据齐、无基线回归。进入 MG（closure audit + 沉淀 + 提交）。
