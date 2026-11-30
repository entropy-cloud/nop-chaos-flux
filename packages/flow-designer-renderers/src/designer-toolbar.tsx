'use no memo';
import React, { useCallback } from 'react';
import { t } from '@nop-chaos/flux-i18n';
import { shallowEqual } from '@nop-chaos/flux-core';
import type { DesignerSnapshot } from '@nop-chaos/flow-designer-core';
import { useDesignerContext, useDesignerSnapshotSelector } from './designer-context.js';
import { DesignerIcon } from './designer-icon.js';
import { useCurrentActionScope, useRendererRuntime, useRenderScope } from '@nop-chaos/flux-react';
import { Badge, Button, Label, Switch, cn } from '@nop-chaos/ui';

type ToolbarSnapshot = Pick<
  DesignerSnapshot,
  | 'canUndo'
  | 'canRedo'
  | 'isDirty'
  | 'gridEnabled'
  | 'paletteCollapsed'
  | 'inspectorCollapsed'
  | 'doc'
>;

function normalizeTemplateSource(template: string | undefined) {
  if (!template) {
    return '';
  }
  return template.replace(/\{\{([^}]+)\}\}/g, '${$1}');
}

const MUTATION_ACTIONS = new Set([
  'undo', 'redo', 'save', 'designer:undo', 'designer:redo', 'designer:save',
  'deleteSelection', 'copySelection', 'pasteClipboard',
]);

const VIEW_SAFE_ACTIONS = new Set([
  'fitView', 'export', 'toggleGrid', 'toggleMinimap',
  'designer:fitView', 'designer:export', 'designer:toggleGrid', 'designer:toggleMinimap',
  'designer:autoLayout', 'autoLayout', 'designer:navigate-back',
]);

function isUndoAction(action: string | undefined): boolean {
  return action === 'undo' || action === 'designer:undo';
}

function isRedoAction(action: string | undefined): boolean {
  return action === 'redo' || action === 'designer:redo';
}

// Default toolbar items carry icon only — the localized accessible name comes
// from the action identity at render time, keeping core config i18n-free.
const DESIGNER_ACTION_I18N_KEYS: Record<string, string> = {
  undo: 'flux.flowDesigner.undo',
  'designer:undo': 'flux.flowDesigner.undo',
  redo: 'flux.flowDesigner.redo',
  'designer:redo': 'flux.flowDesigner.redo',
  save: 'flux.flowDesigner.save',
  'designer:save': 'flux.flowDesigner.save',
};

function designerActionAriaLabel(action: string | undefined): string | undefined {
  if (!action) {
    return undefined;
  }
  const key = DESIGNER_ACTION_I18N_KEYS[action];
  return key ? t(key) : undefined;
}

function isMutationAction(action: string | undefined): boolean {
  if (!action) return false;
  if (VIEW_SAFE_ACTIONS.has(action)) return false;
  return MUTATION_ACTIONS.has(action) || action.startsWith('designer:');
}

export function DesignerToolbarContent(props: {
  onExportToggle?: () => void;
  exportActive?: boolean;
  onAutoLayout?: () => void;
  autoLayoutBusy?: boolean;
  readOnly?: boolean;
  /** P1-MA5.1-001: host-provided overrides for canUndo/canRedo when the host's snapshot subscription diverges from the toolbar's selector subscription. */
  canUndoOverride?: boolean;
  canRedoOverride?: boolean;
}) {
  // Toolbar items come from the NORMALIZED config on the core: the context
  // config is the raw host input, whose absent toolbar must resolve to the
  // default undo/redo/save items.
  const { core, designerScope } = useDesignerContext();
  const toolbarSnapshot = useDesignerSnapshotSelector<ToolbarSnapshot>((state) => ({
    canUndo: state.canUndo,
    canRedo: state.canRedo,
    isDirty: state.isDirty,
    gridEnabled: state.gridEnabled,
    paletteCollapsed: state.paletteCollapsed,
    inspectorCollapsed: state.inspectorCollapsed,
    doc: state.doc,
  }), shallowEqual);
  const actionScope = useCurrentActionScope();
  const runtime = useRendererRuntime();
  const renderScope = useRenderScope();
  const scope = designerScope ?? renderScope;
  // P0-MA3.1-001: template values (`${!canUndo}` etc.) are evaluated against the
  // host projection scope, but `useHostScope` replaces that projection in a
  // layout effect AFTER the toolbar's own snapshot-driven render — the toolbar
  // would keep evaluating the stale projection forever. Subscribe to the scope
  // store so a replace notifies and the templates re-resolve.
  const hostScopeStore = designerScope?.store as
    | { subscribe: (listener: () => void) => () => void; getSnapshot: () => unknown }
    | undefined;
  const [subscribeHostScope, getHostScopeSnapshot] = React.useMemo(() => {
    // The composite scope store's getSnapshot() is readVisible() — a fresh
    // object per call — so it cannot feed useSyncExternalStore directly.
    // Track a monotonic version instead: any store notification bumps it and
    // re-renders the toolbar so templates re-resolve against fresh scope data.
    let version = 0;
    if (!hostScopeStore) {
      return [() => () => undefined, () => version];
    }
    return [
      (listener: () => void) => hostScopeStore.subscribe(() => {
        version += 1;
        listener();
      }),
      () => version,
    ];
  }, [hostScopeStore]);
  React.useSyncExternalStore(subscribeHostScope, getHostScopeSnapshot, getHostScopeSnapshot);

  const resolveToolbarValue = useCallback(
    <T,>(value: T): T => {
      if (typeof value === 'string') {
        return runtime.evaluate(normalizeTemplateSource(value), scope) as T;
      }
      return value;
    },
    [runtime, scope],
  );

  // plan 633 (UR-5): toolbar actions route through the shared ActionDispatcher
  // pipeline instead of a direct provider.invoke — schema args are evaluated
  // and passed, and `then` chains (e.g. taskflow:save → showToast 已保存) run
  // with built-in showToast support. Failure surfacing is owned by the
  // dispatcher (reportUnhandledFailureClass); the toolbar adds no second toast.
  const runToolbarAction = React.useCallback(
    (item: { action?: string; args?: unknown; then?: unknown }, fallbackAction?: string) => {
      const action = item.action ?? fallbackAction;
      if (!action) return;
      const schema: { action: string; args?: unknown; then?: unknown } = { action };
      if (item.args != null) schema.args = item.args;
      if (Array.isArray(item.then)) schema.then = item.then;
      void runtime
        .dispatch(schema as Parameters<typeof runtime.dispatch>[0], {
          runtime,
          scope,
          actionScope,
        })
        .catch(() => {});
    },
    [runtime, scope, actionScope],
  );

  const items = (() => {
    const allItems = core.getConfig().toolbar?.items ?? [];
    const filteredItems = props.readOnly
      ? allItems.filter((item) => {
          if (item.type !== 'button' && item.type !== 'switch') return true;
          return !isMutationAction(item.action);
        })
      : allItems;
    return filteredItems.map((item, index) => {
      const key = `${item.type}:${index}`;
      if (item.type === 'title') {
        return { key, item: { ...item, body: String(resolveToolbarValue(item.body) ?? '') } };
      }
      if (item.type === 'text') {
        return { key, item: { ...item, text: String(resolveToolbarValue(item.text) ?? '') } };
      }
      if (item.type === 'badge') {
        return {
          key,
          item: {
            ...item,
            text: String(resolveToolbarValue(item.text) ?? ''),
            level: String(resolveToolbarValue(item.level) ?? ''),
          },
        };
      }
      if (item.type === 'button') {
        return {
          key,
          item: {
            ...item,
            disabled: resolveToolbarValue(item.disabled) === true,
            active: resolveToolbarValue(item.active) === true,
          },
        };
      }
      if (item.type === 'switch') {
        return {
          key,
          item: {
            ...item,
            disabled: resolveToolbarValue(item.disabled) === true,
            active: resolveToolbarValue(item.active) === true,
          },
        };
      }
      return { key, item };
    });
  })();

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        'nop-designer-toolbar min-h-[52px] px-3 py-2 flex flex-wrap items-center gap-2 border border-border rounded-xl shadow-sm',
      )}
      data-testid="designer-toolbar"
    >
      {items.map(({ key, item }) => {
        if (item.type === 'divider') {
          return <span key={key} className="w-px h-[18px] bg-border" aria-hidden="true" />;
        }

        if (item.type === 'spacer') {
          return <span key={key} className="flex-1 max-[980px]:hidden" aria-hidden="true" />;
        }

        if (item.type === 'title') {
          return (
            <div key={key} className="mr-auto flex items-center gap-2 min-w-0">
              <div>
                <div className="text-sm font-semibold text-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                  {item.body}
                </div>
              </div>
            </div>
          );
        }

        if (item.type === 'badge') {
          const level = item.level;
          return (
            <Badge
              key={key}
              variant={
                level === 'success' ? 'success' : level === 'warning' ? 'warning' : 'secondary'
              }
            >
              {item.text}
            </Badge>
          );
        }

        if (item.type === 'text') {
          return (
            <span key={key} className="text-sm text-muted-foreground whitespace-nowrap">
              {item.text}
            </span>
          );
        }

        if (item.type === 'back') {
          return (
            <Button
              key={key}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={item.label ?? 'Back'}
              className="shrink-0"
              onClick={() => {
                runToolbarAction(item, 'designer:navigate-back');
              }}
            >
              <DesignerIcon icon="arrow-left" />
            </Button>
          );
        }

        if (item.type === 'button') {
          const disabled =
            item.disabled === true ||
            (item.action === 'designer:autoLayout' && props.autoLayoutBusy === true) ||
            (isUndoAction(item.action) && !(props.canUndoOverride ?? toolbarSnapshot.canUndo)) ||
            (isRedoAction(item.action) && !(props.canRedoOverride ?? toolbarSnapshot.canRedo));
          const active =
            item.active === true ||
            (item.action === 'designer:export' && props.exportActive === true);
          const variant =
            item.intent === 'danger'
              ? 'destructive'
              : active || item.intent === 'primary'
                ? 'default'
                : 'outline';
          const ariaLabel = item.label ?? designerActionAriaLabel(item.action);
          return (
            <Button
              key={key}
              type="button"
              variant={variant}
              size="sm"
              disabled={disabled}
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() => {
                if (item.action === 'designer:autoLayout') {
                  props.onAutoLayout?.();
                  return;
                }
                if (item.action === 'designer:export' && props.onExportToggle) {
                  props.onExportToggle();
                  return;
                }
                const action = item.action;
                if (!action) {
                  return;
                }
                runToolbarAction(item);
              }}
            >
              {item.icon ? <DesignerIcon icon={item.icon} /> : null}
              {item.label ? <span>{item.label}</span> : null}
            </Button>
          );
        }

        if (item.type === 'switch') {
          const disabled = item.disabled === true;
          const checked = item.active === true;
          return (
            <Label
              key={key}
              className="inline-flex items-center gap-1.5 cursor-pointer select-none"
            >
              {item.label ? (
                <span className="text-sm text-muted-foreground whitespace-nowrap">
                  {item.label}
                </span>
              ) : null}
              <Switch
                data-size="sm"
                checked={checked}
                disabled={disabled}
                onCheckedChange={() => {
                  const action = item.action;
                  if (!action) {
                    return;
                  }
                  runToolbarAction(item);
                }}
              />
            </Label>
          );
        }

        return null;
      })}
    </div>
  );
}
