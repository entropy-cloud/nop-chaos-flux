# 组件参考与配方（design-patterns/）

> 每个文件是一个组件或组件族的参考页，统一按 **最小示例 → Props → 事件 → 插槽 → 组件方法 → 进阶** 组织。已知 `type` 要找文档，用顶层 [组件索引](../README.md#4-组件索引)；本页按文件浏览。

## 页面与布局

| 文件                                           | 覆盖                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| [layout.md](layout.md)                         | 布局选型决策树；`page` `container` `flex` `grid` `responsive` `fragment` 的 Props 速查 |
| [page-dialog-drawer.md](page-dialog-drawer.md) | `page` 骨架与插槽、`dialog`、`drawer`、`command-palette`                               |
| [page-templates.md](page-templates.md)         | 页面模板件：页头与面包屑、`query-filter` 查询区、`result` 结果页                       |
| [tabs.md](tabs.md)                             | `tabs`（状态归属见 [08-tabs-state.md](../08-tabs-state.md)）                           |
| [wizard.md](wizard.md)                         | `wizard` 分步向导                                                                      |
| [steps-timeline.md](steps-timeline.md)         | `steps`、`timeline`                                                                    |
| [collapse.md](collapse.md)                     | `collapse` 折叠面板                                                                    |
| [button-group.md](button-group.md)             | `button`、`button-group`、`dropdown-button`                                            |
| [dynamic-renderer.md](dynamic-renderer.md)     | `dynamic-renderer` 动态加载 schema                                                     |
| [conditional.md](conditional.md)               | 条件显隐、条件必填、`loop` 集合展开的配方                                              |
| [custom.md](custom.md)                         | 自定义渲染器 / 表单项 / 动作                                                           |

## 表单

| 文件                                               | 覆盖                                                                                                                                                              |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [form.md](form.md)                                 | `form` 容器（提交、初始化、布局、状态发布）、`fieldset`                                                                                                           |
| [form-basic-fields.md](form-basic-fields.md)       | `input-text` `input-email` `input-password` `textarea` `input-number` `select` `checkbox` `switch` `radio-group` `checkbox-group`                                 |
| [date-fields.md](date-fields.md)                   | `input-date` `input-datetime` `input-time` `date-range` `input-month` `input-quarter` `input-year`                                                                |
| [form-extra-fields.md](form-extra-fields.md)       | `hidden` `button-group-select` `slider` `rating` `input-color` `user-select` `department-select` `input-city` `input-signature` `verification-code` `cron-editor` |
| [form-advanced-fields.md](form-advanced-fields.md) | `input-tree` `tree-select` `tag-list` `key-value` `array-editor` `condition-builder` `icon-picker`                                                                |
| [composite-fields.md](composite-fields.md)         | `object-field` `array-field` `variant-field` `detail-field` `detail-view`                                                                                         |
| [combo-input-table.md](combo-input-table.md)       | `combo`、`input-table` 可编辑集合                                                                                                                                 |
| [picker-transfer.md](picker-transfer.md)           | `picker`、`transfer` 选择类控件                                                                                                                                   |
| [editors.md](editors.md)                           | `editor` 富文本、`markdown-editor`、`code-editor`                                                                                                                 |
| [file-upload.md](file-upload.md)                   | `input-file`、`input-image`                                                                                                                                       |
| [cascading-select.md](cascading-select.md)         | 远程选项、级联联动、远程搜索的配方                                                                                                                                |

## 数据

| 文件                                               | 覆盖                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------ |
| [data-source.md](data-source.md)                   | `data-source` 用法与配方（契约见 [05-data-flow.md](../05-data-flow.md)） |
| [crud.md](crud.md)                                 | `crud` 列表页、`batch-bar` 批量操作条                                    |
| [table.md](table.md)                               | `table` 数据表格                                                         |
| [list.md](list.md)                                 | `list` 列表                                                              |
| [cards.md](cards.md)                               | `cards` 卡片列表                                                         |
| [tree.md](tree.md)                                 | `tree`，以及 `tree-select` / `input-tree` 的共享语义                     |
| [pagination-separator.md](pagination-separator.md) | `pagination`、`separator`                                                |
| [chart.md](chart.md)                               | `chart` 声明式图表                                                       |
| [echarts.md](echarts.md)                           | `echarts` option 透传                                                    |
| [statistics.md](statistics.md)                     | `statistics`、`stat-tile`、`sparkline`                                   |
| [dashboard.md](dashboard.md)                       | `dashboard`、`dashboard-editor`                                          |
| [graph.md](graph.md)                               | `graph` 关系图                                                           |
| [map.md](map.md)                                   | `map` 地图                                                               |
| [pivot-table.md](pivot-table.md)                   | `pivot-table` 透视表                                                     |

## 内容展示

| 文件                                                           | 覆盖                                                                                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| [content-display.md](content-display.md)                       | `card`、`alert`、`status`、`mapping`                                                                                              |
| [content-display-components.md](content-display-components.md) | `text` `icon` `badge` `link` `image` `image-compare` `html` `json-view` `markdown` `amount-in-words` `progress` `spinner` `empty` |
| [media.md](media.md)                                           | `audio`、`video`、`carousel`                                                                                                      |
| [qrcode.md](qrcode.md)                                         | `qrcode`                                                                                                                          |
| [diff-view.md](diff-view.md)                                   | `diff-view`                                                                                                                       |

## 专业领域

| 文件                                                                                                              | 覆盖                                                                                              |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [ai.md](ai.md)                                                                                                    | 14 个 `ai-*` 对话组件与宿主接线                                                                   |
| [gantt.md](gantt.md) · [kanban.md](kanban.md) · [calendar.md](calendar.md) · [barcode-input.md](barcode-input.md) | 排程类组件                                                                                        |
| [scada.md](scada.md) · [scada-editor.md](scada-editor.md)                                                         | `scada-canvas` 与组态编辑器（概念见 [19-scada.md](../19-scada.md)）                               |
| [designer-pages.md](designer-pages.md)                                                                            | 宿主内嵌的设计器 / 编辑器页面（`designer-*`、`report-*`、`spreadsheet-page`、`word-editor-page`） |

移动端组件见 [mobile/](../mobile/README.md)，3D 见 [20-three-canvas.md](../20-three-canvas.md)。
