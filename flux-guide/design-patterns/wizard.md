# Wizard 多步骤向导

> 多步提交流程：线性导航 + 每步提交生命周期（commit/validate/complete）。轻量进度展示（无提交生命周期）用 `steps`（见 `steps-timeline.md`）；Tab 面板切换用 `tabs`（见 `tabs.md`）。

> 源码：`packages/flux-renderers-layout/src/wizard-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/wizard-renderer-definition.ts`

## 最小示例

```json
{
  "type": "wizard",
  "steps": [
    {
      "key": "step1",
      "title": "基本信息",
      "body": [
        { "type": "input-text", "name": "name", "label": "姓名", "required": true },
        { "type": "input-email", "name": "email", "label": "邮箱", "required": true }
      ]
    },
    {
      "key": "step2",
      "title": "详细信息",
      "body": [
        { "type": "input-text", "name": "phone", "label": "电话" },
        { "type": "input-text", "name": "address", "label": "地址" }
      ]
    }
  ],
  "onComplete": { "action": "showToast", "args": { "level": "success", "message": "提交成功" } }
}
```

## Props

| 属性                                                        | 类型                         | 默认值         | 说明                                                                                                 |
| ----------------------------------------------------------- | ---------------------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| `steps`                                                     | `WizardStepSchema[]`         | —              | 必填。声明顺序 = 导航顺序                                                                            |
| `value` / `defaultValue`                                    | `string \| number`           | —              | 初始步骤 key 或索引（种子）。数字先按 key 匹配，无命中按 0-based 索引 clamp；运行时改 `value` 不响应 |
| `statusPath`                                                | string                       | —              | 发布只读状态摘要，见下节                                                                             |
| `mode`                                                      | `'vertical' \| 'horizontal'` | `'horizontal'` | 步骤指示器方向                                                                                       |
| `linear`                                                    | `boolean`                    | `true`         | 线性模式：未提交的步不可跳过（除非 `allowStepJump`）                                                 |
| `allowStepJump`                                             | `boolean`                    | `false`        | linear=true 时仍允许非线性跳转                                                                       |
| `mountOnEnter`                                              | `boolean`                    | `true`         | 首次进入时挂载步骤 body（之后保持挂载——上一步不丢值）                                                |
| `unmountOnExit`                                             | `boolean`                    | `false`        | 步骤离开时卸载 body                                                                                  |
| `actionFinishLabel` / `actionNextLabel` / `actionPrevLabel` | string                       | i18n           | 完成/下一步/上一步按钮文案                                                                           |

通用属性见 `../README.md#5-跨组件共性`。

## 步骤项字段（steps[]）

| 字段                          | 类型               | 说明                                                                                                                                     |
| ----------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                         | `string \| number` | 步骤 key，缺省回退索引                                                                                                                   |
| `title`                       | value-or-region    | 步骤标题（字符串形态优先，region 内容作回退；缺省回退 key——与 description 同一优先序）                                                   |
| `description`                 | value-or-region    | 导航项标题下方的描述文字；字符串直接渲染，region 形态编译为 `descriptionRegionKey` 并在导航项内真实渲染（2026-12-22 起），字符串形态优先 |
| `body`                        | region             | 步骤内容（仅激活步渲染，受 mountOnEnter/unmountOnExit 影响）                                                                             |
| `actions`                     | region             | 替换默认 [上一步][下一步] 页脚                                                                                                           |
| `visible`                     | boolean/表达式     | 隐藏步在导航中整步跳过（也不渲染为禁用项）                                                                                               |
| `disabled`                    | boolean/表达式     | 禁止进入                                                                                                                                 |
| `formId`                      | string             | 下一步前先 validate 该 form（解析组件句柄调用 `validate` 能力），失败阻断并落 `validationError`                                          |
| `beforeEnter` / `beforeLeave` | ActionSchema       | 进入/离开守卫；返回 `{ ok: false }` 或抛错 → 导航中止                                                                                    |

`key` / `description` / `visible` / `formId` 等纯数据字段是 `WizardStepSchema` 的 TS 字段（`packages/flux-renderers-layout/src/schemas.ts`）；注册表只为 region/event 字段声明 fieldRules，这些数据字段随 item 原样传入渲染器。

title/body/actions region 的作用域参数：`$slot.step` / `$slot.index` / `$slot.key`。

## 事件

| 事件           | payload                                                | 说明                                                                                     |
| -------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `onChange`     | `{ currentStepKey, currentStepIndex }`                 | 导航时派发（Next/Prev/步骤点击，交互层）                                                 |
| `onStepCommit` | `{ currentStepKey, currentStepIndex }`                 | 点击「下一步」时、前进**前**派发（生命周期层）；返回 `{ ok: false }` 阻断前进            |
| `onComplete`   | `{ currentStepKey, currentStepIndex }`                 | 最后一步提交成功                                                                         |
| `onStepError`  | `{ currentStepKey, currentStepIndex, reason, error? }` | 步骤提交失败或抛错；`reason`：`'validation-failed' \| 'commit-failed' \| 'commit-threw'` |

## statusPath 状态摘要

`statusPath` 发布只读对象（交互状态与生命周期状态分层）：

| 字段                                                | 说明                                                                                                                             |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `kind`                                              | `'wizard'`                                                                                                                       |
| `currentStepKey` / `currentStepIndex` / `stepCount` | 当前步与总数                                                                                                                     |
| `canGoNext` / `canGoPrev`                           | 能否前进/后退                                                                                                                    |
| `committing` / `validating`                         | 提交中 / 校验中                                                                                                                  |
| `lastCommitStatus`                                  | `'idle' \| 'success' \| 'error' \| 'cancelled' \| 'timedOut' \| 'validationError'`（渲染器当前只产生前三种与 `validationError`） |
| `stepError`                                         | 最近一次错误信息（可选）                                                                                                         |

## 线性导航 + 每步校验

```json
{
  "type": "wizard",
  "steps": [
    {
      "key": "basic",
      "title": "基本信息",
      "formId": "basicForm",
      "body": [
        {
          "type": "form",
          "id": "basicForm",
          "body": [{ "type": "input-text", "name": "name", "label": "姓名", "required": true }]
        }
      ]
    },
    {
      "key": "verify",
      "title": "验证",
      "body": [{ "type": "input-text", "name": "code", "label": "验证码", "required": true }]
    }
  ],
  "onStepCommit": { "action": "ajax", "args": { "url": "/api/validate-step" } },
  "onComplete": { "action": "ajax", "args": { "url": "/api/submit" } }
}
```

## 进阶

- **提交期间导航锁定**：committing 状态下 Next/Prev/跳转全部失效（按钮禁用 + handler 双保险）。
- **条件步骤**：step 声明 `visible: "${type === '企业'}"` 隐藏整步；「最后一步」= 最后一个**可见**步，隐藏尾步不会让向导无法完成。
- **非线性跳转**：linear=true（默认）时，已到达的最远步之内可直接点击跳转；最远步的下一步只能经「下一步」提交进入（导航项不可点，防止绕过 formId/onStepCommit 闸门），`allowStepJump: true` 解锁任意跳转。
- **守卫的注入变量**：`beforeLeave` 可读 `${currentStepKey}` / `${currentStepIndex}` / `${targetStepKey}` / `${targetStepIndex}`；`beforeEnter` 可读 `${targetStepKey}` / `${targetStepIndex}` / `${fromStepKey}` / `${fromStepIndex}`。守卫返回 `{ ok: false }` 或抛错 → 导航中止。
- 提交失败时错误信息渲染在 `wizard-step-error` 区域（role=alert），`lastCommitStatus` 同步更新。
- 每步表单值分区/跨步读取见 `../examples/wizard-values-path.md`。
