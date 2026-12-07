# arm9 MA2.2 开放式对抗审查 — Summary（无障碍用户 + 未来破坏者）

> 执行：2026-12-07 · 3 轮收敛（round-03 零新高价值发现）· 未修改任何代码。
> 汇总报告：`docs/audits/2026-12-07-arm9-MA2.2-a11y-extensibility-adversarial.md`
> 去重基线：arm5 MA3.4 mobile-gesture-uiux（P1-MA3.4-002/004 已裁决，本报告只报同族 residual）、arm8 两个 open-audit 目录（lifecycle F-01~F-12、pipeline AR8-01~10）、arm8-index Deferred 区 P2×26/P3×56、arm9-index 预登记（P1-MA9.2-001、BUG-167）。

## 发现计数

| 级别 | 数量 | Finding ID                         |
| ---- | ---- | ---------------------------------- |
| P0   | 0    | —                                  |
| P1   | 1    | P1-MA2.2-001（R1-1，即时通道候选） |
| P2   | 4    | P2-MA2.2-002/003/004/005           |
| P3   | 3    | P3-MA2.2-006/007/008               |

## 一览

| ID           | 轮  | 视角              | 一句话                                                                                                                                                              | 位置锚点                                                                              |
| ------------ | --- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------- |
| P1-MA2.2-001 | 01  | 无障碍            | mobile 弹层遮罩 `tabIndex={-1}+onKeyDown(Esc)` 死键盘惯用法 ×3（number-keyboard/wheel-picker-popup/action-sheet），无 dialog 语义/焦点陷阱；P1-MA3.4-002 同族未扫净 | `flux-renderers-mobile/src/number-keyboard.tsx:120-130` 等                            |
| P2-MA2.2-002 | 01  | 无障碍+未来破坏者 | accessible name 契约缺失，约 307 处 aria-label 手写 `label ?? name                                                                                                  |                                                                                       | 回退`，回退语义三种并存漂移 | flux-core authoring contract 层缺失；全 renderer 面 |
| P2-MA2.2-003 | 01  | 无障碍            | floating-bubble click 派发仅 touch 链，鼠标/键盘主操作不可达（floating-panel 修复族新实例、新根因）                                                                 | `flux-renderers-mobile/src/floating-bubble.tsx:144-159`                               |
| P2-MA2.2-004 | 02  | 未来破坏者        | `showMask` 全链路接通后被渲染层静默丢弃——死旋钮，contract-honesty 缺口                                                                                              | `flux-renderers-form-advanced/src/picker-dropdown.tsx:20` ↔ `picker-renderer.tsx:673` |
| P2-MA2.2-005 | 02  | 未来破坏者        | ComponentHandle `methods:[...]` 硬编码 5+ 处，arm9 预登记 P1-MA9.2-001 同族待爆面（drift-gate 未覆盖 renderer 面）                                                  | use-surface-renderer/picker/cron/barcode 等                                           |
| P3-MA2.2-006 | 01  | 无障碍            | index-bar 纯 pointer 命中，键盘加速通道缺失                                                                                                                         | `flux-renderers-mobile/src/index-bar.tsx`                                             |
| P3-MA2.2-007 | 02  | 未来破坏者        | PickerDropdown 6×3 surface 矩阵静默降级区 + `full` 100vw 内联 hack                                                                                                  | `picker-dropdown.tsx:32-39,105-122`                                                   |
| P3-MA2.2-008 | 02  | 未来破坏者        | swipe-cell 交互元素白名单选择器同文件双份，扩展双点同步                                                                                                             | `swipe-cell.tsx:21,288`                                                               |

## 总评

渲染器 UI 面的 a11y 成熟度远高于一般重写项目（roving tabindex、sr-only 数据等价、双态编辑机、aria-live 播报均有且带裁决注释），残余集中在两个结构性位置：(1) mobile 包 overlay/pointer 族的历史裁决单点修复未做同族清扫；(2) 声明↔消费面漂移缺机制门禁（prop 死旋钮、handle 能力数组）。最值得投入的是把 arm8 R1 的 drift-gate 思路从协议面平移到 renderer prop/handle 面，一次机制投入收两个家族。

## 盲区自评

- 未做任何浏览器实测（MA3 逐页走查范围），R1-1 的键盘不可达为 DOM 规范推演；
- ai 包（ai-conversations 的 eslint-disable no-autofocus、ai-tool-call 焦点陷阱细节）只做了浅扫；
- 未覆盖 designer 簇（flow/report/spreadsheet canvas 的键盘操作面属另一 MA 范围）；
- i18n defaultValue 内联双语的漂移面未深挖（疑似已有 arm-MA7 系覆盖）。
