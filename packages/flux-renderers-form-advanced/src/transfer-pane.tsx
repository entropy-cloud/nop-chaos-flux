import React from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { NormalizedOption } from './option-normalize.js';
import { t } from '@nop-chaos/flux-i18n';
import { Button, Checkbox, Label, cn, Input, Empty } from '@nop-chaos/ui';
import { SearchIcon } from 'lucide-react';
import { TRANSFER_PANE_VIRTUAL_THRESHOLD } from './transfer-utils.js';

interface TransferPaneProps {
  kind: 'candidate' | 'selected';
  multiple: boolean;
  title: string;
  totalCount: number;
  options: NormalizedOption[];
  checked: Set<string | number | boolean>;
  onToggle: (value: string | number | boolean) => void;
  checkAllEnabled?: boolean;
  allChecked?: boolean;
  someChecked?: boolean;
  onToggleAll?: () => void;
  checkAllLabel?: string;
  clearable?: boolean;
  onClearAll?: () => void;
  searchable: boolean;
  query: string;
  onQueryChange: (next: string) => void;
  searchPlaceholder: string;
  interactionDisabled: boolean;
  emptyText: string;
}

export function TransferPane(props: TransferPaneProps) {
  // plan 2026-09-28-5 Phase 3: roving-tabindex listbox keyboard navigation —
  // ArrowUp/ArrowDown move the active item (clamped at the edges), Home/End
  // jump to the first/last option, Space toggles the active option's checkbox.
  const [activeKey, setActiveKey] = React.useState<string | null>(null);
  const optionKeys = props.options.map((option) => String(option.value));
  const activeIndex = activeKey != null ? optionKeys.indexOf(activeKey) : -1;
  const activeVisible = activeIndex >= 0;
  const listRef = React.useRef<HTMLUListElement | null>(null);

  // Pane windowing (plan 2026-09-29-6 R2-P12; audit r2 follow-through): above
  // the threshold only the visible slice mounts. The pane's overflow container
  // (max-h-64, :503) is the scroll element — the roving tabindex stays on the
  // UL container, so keyboard semantics are untouched; the active row follows
  // the window via virtualizer.scrollToIndex (unmounted rows are unreachable
  // by scrollIntoView — kanban/calendar virtualizer precedent).
  const paneScrollRef = React.useRef<HTMLDivElement | null>(null);
  const paneWindowing = props.options.length > TRANSFER_PANE_VIRTUAL_THRESHOLD;
  const paneVirtualizer = useVirtualizer({
    count: paneWindowing ? props.options.length : 0,
    getScrollElement: () => paneScrollRef.current,
    estimateSize: () => 32,
    overscan: 8,
  });
  const paneVirtualRows = paneWindowing ? paneVirtualizer.getVirtualItems() : null;
  React.useEffect(() => {
    if (paneWindowing && activeVisible) {
      paneVirtualizer.scrollToIndex(activeIndex);
    }
  }, [paneWindowing, activeVisible, activeIndex, paneVirtualizer]);

  React.useEffect(() => {
    if (activeKey != null && !activeVisible) {
      setActiveKey(null);
    }
  }, [activeKey, activeVisible]);

  const moveActive = (nextIndex: number) => {
    if (props.options.length === 0) {
      return;
    }
    const clamped = Math.max(0, Math.min(props.options.length - 1, nextIndex));
    setActiveKey(optionKeys[clamped]);
  };

  const handleListKeyDown = (event: React.KeyboardEvent) => {
    if (props.interactionDisabled || props.options.length === 0) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveActive(activeVisible ? activeIndex + 1 : 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveActive(activeVisible ? activeIndex - 1 : props.options.length - 1);
        break;
      case 'Home':
        event.preventDefault();
        moveActive(0);
        break;
      case 'End':
        event.preventDefault();
        moveActive(props.options.length - 1);
        break;
      case ' ': {
        event.preventDefault();
        const target = activeVisible ? props.options[activeIndex] : undefined;
        if (target && !target.disabled) {
          props.onToggle(target.value);
        }
        break;
      }
      default:
        break;
    }
  };

  return (
    <div
      className={cn('flex flex-col rounded-lg border border-border bg-card')}
      data-slot={`transfer-pane-${props.kind}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          {props.checkAllEnabled && props.onToggleAll && (
            <Checkbox
              checked={props.allChecked}
              // [G2-视角3-01] presence-selector contract: data-indeterminate must
              // be the string 'true' or absent — a bare boolean renders 'false'
              // as a present attribute and `[data-indeterminate]` matches always.
              data-indeterminate={props.someChecked && !props.allChecked ? 'true' : undefined}
              disabled={props.interactionDisabled || props.options.length === 0}
              onCheckedChange={() => props.onToggleAll?.()}
              data-slot="transfer-toggle-all"
              aria-label={
                props.checkAllLabel || t('flux.transfer.selectAll', { defaultValue: 'Select all' })
              }
            />
          )}
          <span className="text-sm font-medium">{props.title}</span>
          <span className="text-xs text-muted-foreground">
            （{props.options.length}/{props.totalCount}）
          </span>
        </div>
        {props.clearable && props.onClearAll && (
          <Button
            variant="ghost"
            className={cn(
              'text-xs text-muted-foreground hover:text-foreground transition-colors',
              props.interactionDisabled && 'pointer-events-none opacity-50',
            )}
            disabled={props.interactionDisabled}
            onClick={() => props.onClearAll?.()}
            data-slot="transfer-clear-all"
          >
            {t('flux.transfer.clear', { defaultValue: 'Clear' })}
          </Button>
        )}
      </div>
      {props.searchable && (
        <div className="border-b border-border px-2 py-2">
          <div className="relative flex items-center">
            <SearchIcon className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={props.query}
              placeholder={props.searchPlaceholder}
              className="flex-1"
              style={{ paddingLeft: '2rem' }}
              onChange={(event) => props.onQueryChange(event.target.value)}
            />
          </div>
        </div>
      )}
      <div ref={paneScrollRef} className="max-h-64 min-h-24 overflow-y-auto p-1">
        {props.options.length === 0 ? (
          <Empty className="p-4 text-sm text-muted-foreground">{props.emptyText}</Empty>
        ) : (
          <ul
            ref={listRef}
            className={cn('flex flex-col', paneVirtualRows && 'relative h-full')}
            style={paneVirtualRows ? { height: paneVirtualizer.getTotalSize() } : undefined}
            // plan 2026-09-28-5 Phase 3: keyboard navigation WITHOUT the
            // composite listbox role — adjudicated 20-05 (WCAG 4.1.2/1.3.1)
            // keeps selection semantics in the per-row checkboxes; a composite
            // listbox wrapping checkboxes is invalid ARIA. The pane keeps a
            // roving-tabindex key handler and a visual active marker only.
            aria-label={props.title}
            tabIndex={0}
            onKeyDown={handleListKeyDown}
          >
            {paneVirtualRows
              ? (paneVirtualRows as Array<{ index: number; start: number }>).map((entry) => {
                  const index = entry.index;
                  const option = props.options[index]!;
                  const isChecked = props.checked.has(option.value);
                  const isActive = activeVisible && index === activeIndex;
                  return (
                    <li
                      key={String(option.value)}
                      ref={paneVirtualizer.measureElement}
                      data-index={index}
                      aria-disabled={option.disabled || undefined}
                      data-active={isActive ? 'true' : undefined}
                      className={cn('absolute inset-x-1', isActive && 'rounded bg-accent')}
                      style={{ transform: `translateY(${entry.start}px)` }}
                    >
                      <Label
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm font-normal hover:bg-accent',
                          props.interactionDisabled && 'cursor-not-allowed opacity-60',
                        )}
                      >
                        <Checkbox
                          checked={isChecked}
                          disabled={props.interactionDisabled || option.disabled}
                          onCheckedChange={() => props.onToggle(option.value)}
                          data-slot={`transfer-option-${props.kind}`}
                          aria-label={option.label}
                        />
                        <span className="truncate">{option.label}</span>
                      </Label>
                    </li>
                  );
                })
              : props.options.map((option, index) => {
                  const isChecked = props.checked.has(option.value);
                  const isActive = activeVisible && index === activeIndex;
                  return (
                    <li
                      key={String(option.value)}
                      aria-disabled={option.disabled || undefined}
                      data-active={isActive ? 'true' : undefined}
                      className={cn(isActive && 'rounded bg-accent')}
                    >
                      <Label
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm font-normal hover:bg-accent',
                          props.interactionDisabled && 'cursor-not-allowed opacity-60',
                        )}
                      >
                        <Checkbox
                          checked={isChecked}
                          disabled={props.interactionDisabled || option.disabled}
                          onCheckedChange={() => props.onToggle(option.value)}
                          data-slot={`transfer-option-${props.kind}`}
                          aria-label={option.label}
                        />
                        <span className="truncate">{option.label}</span>
                      </Label>
                    </li>
                  );
                })}
          </ul>
        )}
      </div>
    </div>
  );
}
