# 组合范例（examples/）

> `design-patterns/` 讲**单个组件**怎么配；本目录是**端到端页面范例**——把多个组件与机制串成真实业务页面，只在「衔接处」说明为什么这样接，不重复组件字段。

| 范例                                                                       | 串起的技术                                                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [master-detail.md](master-detail.md)                                       | 主从联动：`valuesPath` 把当前选中发布成过滤条件，多个 `data-source` 用 `dependsOn` / `sendOn` 级联重取，`$slot.record` 行按钮，只读 `table` |
| [crud-with-dialog-and-search-form.md](crud-with-dialog-and-search-form.md) | CRUD 列表页：查询表单 + 弹窗编辑表单共存，`submitScope: 'surface'` 只让主表单触发弹窗提交回调                                               |
| [inline-quick-edit.md](inline-quick-edit.md)                               | 行内编辑：`quickEdit.body` 声明每列编辑控件，`quickSaveItemAction` 逐行保存                                                                 |
| [business-document-formula.md](business-document-formula.md)               | 业务单据：`input-table` 逐行公式，`$Math` 算折扣税额，宿主注册的 `$Arr` 做跨行聚合                                                          |
| [wizard-values-path.md](wizard-values-path.md)                             | 分步向导：每步表单用 `valuesPath` 分区发布，确认步跨步读取，`onComplete` 汇总提交                                                           |

带样式与 mock 后端的完整版本见 `apps/playground/src/complex-pages/page-schemas/`。
