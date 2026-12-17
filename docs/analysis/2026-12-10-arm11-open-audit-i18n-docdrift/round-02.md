# arm11 MA2.2 开放式对抗审计 · Round 02（复核与收口）

> 本轮目标：复核 Round 01 存疑项、补探剩余面，确认是否还有新高价值发现。

## 复核结论

### [R2-1] D4 修正：barcode-scanner-overlay **不是** AR10-03 同族实例（裁决-in-code 证据）

`packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx:17-25`：文案经 `statusMessages()` 函数封装，注释明写「R3-U3: resolved inside the component — module-scope t() freezes the locale at module-init time and survives runtime language switches」——该团队已裁决过本模式并在代码内留档。D4 清单中此项移除；同时它给 D4 族判定标准提供了正例：**同族判定看"t 求值时组件是否可能因 locale 变更重渲染"，不看是否 portal**。wheel-picker-popup / action-sheet / command-palette 维持在清单内（内部 state 驱动重渲染，locale 变更不触发）。

### [R2-2] flux-i18n 惰性初始化 × 宿主 init 时序：已有护栏，不立案（对照 calibration）

`packages/flux-i18n/src/i18n.ts:104-114,129-132`：`t()` 会惰性 `initFluxI18n()`（默认 zh-CN）；宿主后到且带 options 的 `initFluxI18n({lng:'en-US',...})` 会丢弃 options（`[WA-i18n-001]` console.warn + 注释已留档）。潜在"任何模块级 t() 提前触发惰性 init 会静默吞掉宿主语言配置"的时序残差存在，但护栏与留档已就位，当前无 live 调用点在模块求值期调 `t()`（本轮 grep 未命中）。按 calibration pattern（已裁决 + 无 live 调用点）不立案；仅登记：若未来出现第一个模块级 `t()` 求值点，该护栏只 warn 不 fail，值得届时升门禁。

### [R2-3] 门禁盲区确证：`check:i18n-keys` 结构性看不见 D3 类绕过与模板 key

`scripts/check-i18n-keys.mjs` 只扫字面量 `t('flux.*')` 使用态（动态 key 靠手工 `DYNAMIC_KEY_MAPS` 白名单，现仅 2 个文件注册）。两条盲区：

1. **未走 t 的用户可见文案**（D3 三处 `${label} is required`）——门禁无此维度，D3 因此能存活到今天；
2. **模板 key**（cron `flux.cron.dow${...}`、`flux.cron.seg${...}`，`cron-editor-wizard.tsx:101`、`cron-editor-renderer.tsx:260`）未注册进 `DYNAMIC_KEY_MAPS`，当前因 key 恰好存在而无症状，但 locale 改名/重构时门禁不设防。
   建议方向（不执行）：给 i18n 门禁补"用户可见文案绕过 t"的启发式扫描，或把 cron 动态 key 注册进白名单。P3。

## 补探面（零新增）

- styling-system "layout marker-only" 契约：`flux-renderers-layout` 抽查命中均为 widget 型控件（dropdown-button/icon 区）自身视觉类，属 calibration pattern 8 豁免形态，无硬连线布局类违例。
- JSX 中文硬编码全 renderer 面复扫（剔除注释/测试）：零命中。
- en-US/zh-CN key 双向 diff：零差集（round 01 已测，1471=1471）。
- quick-reference 剩余 section（ScopeRef 方法、Action Types、Data Source Schemas、Compilation Types、Scheduling/Form Package 注册表抽查）：与 live 一致。

## 收口判定

Round 02 零新高价值发现（R2-1 为对 D4 的修正、R2-2/R2-3 为低severity登记项）。审计在 2 轮收敛。
