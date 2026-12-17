# 180 e2e kernel CDP 坐标点击在 dialog 内元素上落空:布局坐标与绘制位置水平偏移 ~98px

## 1. Problem

本机(Chrome 159 + flux-test daemon)环境下,CDP 真实坐标点击(kernel `input.click` → `ctx.page.mouseClick`)对**弹层内元素**不生效:elementFromPoint 在页面内自洽命中目标,但点击后无任何效果。已复现于:

- `replication-mes-andon-material.flux-spec.ts` 交互⑨(表单提交钮,隔离 spec 同样复现);
- `complex-pages-interaction-state.flux-spec.ts`(confirmBridge alertdialog 流,toBeHidden 超时)。

诊断读数(注入探针):submit 按钮 `getBoundingClientRect` = x:937-1015,而失败截图(failed.png)中可见绘制位置 ≈839-917——**布局坐标与绘制位置水平偏移 ~98px**,页面自身 `elementFromPoint` 自洽(点击中心命中按钮),但 CDP 投递的坐标未命中实际绘制元素。

## 2. Root Cause(候选链路,未定案)

弹层使用 `position:fixed` + `-translate-x-1/2` 定位;布局视口与绘制视口出现 ~98px 水平错位(候选:emulated viewport 与真实窗口宽度差 / dpr 合成 / dev-server 页面 zoom)。坐标点击类断言受影响;`ft.evaluate` 内 JS `.click()` 路径完全正常(隔离 spec 用 JS click 全链通过:提交→toast→回执单号)。

## 3. Impact

- andon e2e(交互⑨)与 interaction-state 部分用例本机红;JS click 替代路径可作功能性取证(spec 契约仍保留 CDP 点击,不弱化)。
- 非 e2e 产品行为无影响(真实浏览器/实页手工验证全部正常)。

## 4. Resolution Path

- 复开条件:在健康环境(或修复 daemon/viewport 仿真偏移后)重跑 `replication-mes-andon-material`、`complex-pages-interaction-state`;
- 修复方向候选:daemon 启动 Chrome 时的 window/emulation 宽度对齐(`--window-size` 与 `Emulation.setDeviceMetricsOverride` 一致化);
- 短期豁免口径:台账登记 watch-only,功能性取证以 JS click 探针替代(2026-12-16 andon-uiux 会话)。

## 5. Evidence

- `_tmp/flux-runs/2026-12-16T01-02-03-108Z-*`、`01-06-10-*`、`01-13-01-*`(failed.png + network:andonCreate 0 次);
- `_tmp/visual-inspection-2026-12-16/e2e-fail-submit{,2}.png`;
- 对照实验:sticky 修复 revert 前后失败签名一致(x=937 不变)→ 排除本批 diff;JS click 全链通过 → 排除 schema/action 链问题。
