import React from 'react';
import { t } from '@nop-chaos/flux-i18n';
import { XIcon } from 'lucide-react';
import type { PickerValue } from './picker-helpers.js';

interface PickerTagsProps {
  selectionLabels: Array<{
    value: PickerValue;
    label: string;
    html: string;
  }>;
  selectedValues: PickerValue[];
  maxTagCount?: number;
  itemClearable: boolean;
  interactionDisabled: boolean;
  onRemoveTag: (value: PickerValue) => void;
  onItemClick: () => void;
}

export function PickerTags(props: PickerTagsProps) {
  const {
    selectionLabels,
    maxTagCount,
    itemClearable,
    interactionDisabled,
    onRemoveTag,
    onItemClick,
  } = props;

  return (
    <div className="flex flex-wrap items-center gap-1" data-slot="picker-tags">
      {selectionLabels
        .slice(0, maxTagCount != null && maxTagCount >= 0 ? maxTagCount : undefined)
        .map(({ value, label }) => (
          <span
            key={String(value)}
            className="inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-xs"
            data-slot="picker-tag"
          >
            <button type="button" className="truncate" onClick={() => void onItemClick()}>
              {selectionLabels.find((s2) => String(s2.value) === String(value))?.html || label}
            </button>
            {itemClearable && !interactionDisabled && (
              <button
                type="button"
                aria-label={t('flux.picker.remove', { defaultValue: 'Remove' })}
                data-slot="picker-tag-remove"
                onClick={() => onRemoveTag(value)}
              >
                <XIcon className="size-3" />
              </button>
            )}
          </span>
        ))}
      {maxTagCount != null && maxTagCount >= 0 && selectionLabels.length > maxTagCount && (
        <span
          className="inline-flex items-center rounded bg-accent px-1.5 py-0.5 text-xs"
          data-slot="picker-tag-overflow"
        >
          +{selectionLabels.length - maxTagCount}
        </span>
      )}
    </div>
  );
}
