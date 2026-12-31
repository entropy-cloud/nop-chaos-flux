import type {
  ActionSchema,
  BaseSchema,
  OwnershipMode,
  SchemaInput,
  SchemaObject,
} from '@nop-chaos/flux-core';
import type { KanbanColumnAggregateConfig } from './kanban-aggregate.js';

export interface BoardItem extends SchemaObject {
  id: string;
  type: 'root' | 'column' | 'card' | 'divider';
  parentId?: string;
  children: string[];
  data: Record<string, any>;
  meta: Record<string, any>;
  title?: string;
  content?: string;
}

export interface BoardData {
  [id: string]: BoardItem;
}

export interface KanbanColumnConfig {
  id: string;
  title?: string;
  cardLimit?: number;
  wipStrict?: boolean;
  collapsed?: boolean;
  width?: number | string;
}

export interface KanbanCardConfig {
  render: SchemaInput;
  isDraggable?: boolean;
  className?: string;
}

export interface KanbanEvents {
  onCardMove?: ActionSchema | ActionSchema[];
  onCardClick?: ActionSchema | ActionSchema[];
  onColumnReorder?: ActionSchema | ActionSchema[];
  onColumnClick?: ActionSchema | ActionSchema[];
  onCardAdd?: ActionSchema | ActionSchema[];
  onCardRemove?: ActionSchema | ActionSchema[];
  onColumnAdd?: ActionSchema | ActionSchema[];
}

export interface KanbanSchema extends BaseSchema {
  type: 'kanban';
  data?: any;
  configMap?: Record<string, any>;
  columnsConfig?: Record<string, any>;
  columnHeader?: SchemaInput;
  columnHeaderToolbar?: SchemaInput;
  cardTemplate?: SchemaInput;
  columnFooter?: SchemaInput;
  empty?: SchemaInput;
  loading?: SchemaInput;
  /**
   * Board-level per-column header aggregate (G-C): one declaration, each
   * column aggregates its own filtered card set into the default header
   * (`data-slot="kanban-column-aggregate"`). A `columnHeader` region override
   * takes the whole header and suppresses the aggregate.
   */
  columnAggregate?: KanbanColumnAggregateConfig;
  filterText?: string;
  filterCard?: string;
  filterTags?: string[];
  wipStrict?: boolean;
  columnWidth?: number | 'auto' | 'equal';
  columnDraggable?: boolean;
  draggable?: boolean;
  /**
   * Keyboard card-reorder configuration (L4.5). Default (field absent) keeps
   * the shipped behavior: reorder keys active iff `draggable`, fixed
   * Space-pick + Arrow move + Escape-cancel. `true` / `{ enabled: true }`
   * decouples the keys from `draggable` (keyboard-only reorder);
   * `false` / `{ enabled: false }` disables them even on a draggable board.
   * `keys.prev`/`keys.next` override the move keys with `parseKeyCombo`
   * combos (e.g. `'['` / `']'`).
   */
  keyboardReorder?: boolean | { enabled?: boolean; keys?: { prev?: string; next?: string } };
  collapsedStatePath?: string;
  collapsedOwnership?: OwnershipMode;
  /**
   * Board-level column header class, aligned with `calendar.headerClassName`.
   * Applied to every default column header alongside
   * `columnHeaderClassName`.
   */
  headerClassName?: string;
  columnHeaderClassName?: string;
  cardClassName?: string;
  columnFooterClassName?: string;
  boardOwnership?: OwnershipMode;
  boardStatePath?: string;
  onMount?: ActionSchema | ActionSchema[];
  onUnmount?: ActionSchema | ActionSchema[];
  onCardMove?: ActionSchema | ActionSchema[];
  onCardClick?: ActionSchema | ActionSchema[];
  onColumnReorder?: ActionSchema | ActionSchema[];
  onColumnClick?: ActionSchema | ActionSchema[];
  onCardAdd?: ActionSchema | ActionSchema[];
  onCardRemove?: ActionSchema | ActionSchema[];
  onColumnAdd?: ActionSchema | ActionSchema[];
}
