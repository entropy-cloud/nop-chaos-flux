# Toast 轻提示

> FBK-02 · 反馈 · 平台 W/M · kind service · valueKind array · a11y `status` / `alert`
> 继承：BaseProps

## 用途

短暂、非阻塞的全局反馈：保存成功、请求失败、后台任务完成、复制成功。它是服务 + 声明式队列，不是页面里的一个盒子。

## 值模型

`ToastMessage[]` 队列。`toast()` 是入队门面；`ToastHost` 渲染队列并回调 `onDismiss(id, reason)`。

```ts
interface ToastMessage {
  id: string;
  variant?: 'toast' | 'notification';
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  description?: string;
  duration?: number; // 0 = 不自动关闭
  placement?: 'top' | 'bottom' | 'topStart' | 'topEnd';
  actions?: { label: string; action: string }[];
  closable?: boolean;
  icon?: ReactNode;
}
```

## 属性

| 属性           | 类型                                          | 默认    | 说明                                                     |
| -------------- | --------------------------------------------- | ------- | -------------------------------------------------------- |
| `messages`     | `ToastMessage[]`                              | `*`     | 唯一事实源。                                             |
| `onDismiss`    | `(id, reason) => void`                        | `*`     | 关闭回调；reason：`timeout`/`action`/`close`/`program`。 |
| `max`          | `number`                                      | `3`     | 同屏上限；超出排队。                                     |
| `placement`    | `'top' \| 'bottom' \| 'topStart' \| 'topEnd'` | `'top'` | 位置。                                                   |
| `gap`          | `number`                                      | `8`     | 间距。                                                   |
| `pauseOnHover` | `boolean`                                     | `true`  | 悬停暂停计时。                                           |
| `pauseOnFocus` | `boolean`                                     | `true`  | 聚焦暂停计时。                                           |

命令式门面：`toast.success(message, options)`、`toast.error(...)`、`toast.info(...)`、`toast.warning(...)`、`toast.loading(...)`、`toast.promise(promise, messages)`、`toast.update(id, options)`、`toast.dismiss(id?)`。

## 事件

`onDismiss`、`onAction(id, action)`、`onOpen(id)`。

## 插槽

`icon`、`title`、`description`、`actions`、`close`。

## 状态与变体

`toast`、`notification`（`duration = 0` + actions）、`loading`（不自动关闭）、`updating`。

## 键盘与可访问性

- 容器 `aria-live`：错误 `assertive`，其余 `polite`；`role="status"`/`alert`。
- 不抢焦点；操作按钮可 Tab 到达。
- 悬停/聚焦暂停计时；关闭按钮有可访问名。
- 同一消息重复时合并计数，不堆叠。

## 平台适配

- 移动端顶部或底部（避开 `TabBar` 与安全区）；堆叠最多 3 条。
- 长按可展开全文；操作按钮 ≥ 44×44。

## 组合与相关控件

- 持久提示 → `Alert`。
- 需要确认 → `Popconfirm` / `Overlay`。
- 通知中心 → `NotificationCenter` 模式。

## 反例与边界

- 不用 toast 显示必须阅读的错误详情；用 `Alert` 或错误页。
- 不让 toast 承载表单。
- 不无限堆叠。
