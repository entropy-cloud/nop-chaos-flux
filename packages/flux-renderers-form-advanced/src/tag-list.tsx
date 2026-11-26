import React from 'react';
import type { RendererComponentProps, RendererDefinition } from '@nop-chaos/flux-core';
import {
  useCurrentFormFieldState,
  useCurrentValidationScope,
  useRendererRuntime,
  bindComponent,
} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import { cn } from '@nop-chaos/ui';
import {
  formFieldSlots,
  formFieldGenericSlots,
  resolveFieldLabelText,
  shouldValidateOnOwner,
  useFormFieldFromProps,
} from '@nop-chaos/flux-renderers-form';
import type { TagListSchema } from '@nop-chaos/flux-renderers-form';
import { writeFieldValue } from './write-field-value.js';
import {
  attachValidationRejectionHandler,
  reportValidationFailure,
} from './validation-rejection.js';
import { WrappedFieldAction } from './wrapped-field-action.js';

export function TagListRenderer(props: RendererComponentProps<TagListSchema>) {
  const name = String(props.props.name ?? '');
  const required = props.props.required ?? false;
  const { currentForm, scope, value: boundValue, presentation } = useFormFieldFromProps(props);
  const value = Array.isArray(boundValue) ? boundValue.map((item) => String(item)) : [];
  const labelText = resolveFieldLabelText(props, name);
  const tags = Array.isArray(props.props.tags) ? (props.props.tags as string[]) : [];
  const currentValidationScope = useCurrentValidationScope();
  const runtime = useRendererRuntime();
  const _fieldState = useCurrentFormFieldState(name, { path: name, ownerPath: name });

  const syncErrorVisibility = React.useCallback(() => {
    if (!name) {
      return;
    }

    if (currentForm && writeFieldValue(currentForm, name, name, 'change')) {
      return;
    }

    if (
      currentValidationScope?.touchField &&
      shouldValidateOnOwner(name, currentValidationScope, 'change')
    ) {
      attachValidationRejectionHandler(currentValidationScope.validateAt(name, 'change'), (error) =>
        reportValidationFailure(runtime?.env, name, error),
      );
    }
  }, [currentForm, currentValidationScope, name, runtime]);

  React.useEffect(() => {
    const owner = currentForm ?? currentValidationScope;

    if (!owner || !name) {
      return;
    }

    return owner.registerField({
      path: name,
      getValue() {
        return (owner.scope ?? scope).get(name);
      },
      validate() {
        const currentValue = (owner.scope ?? scope).get(name);
        const currentTags = Array.isArray(currentValue)
          ? currentValue.map((item) => String(item))
          : [];

        if (required && currentTags.length === 0) {
          return [
            {
              path: name,
              rule: 'required',
              message: t('validation.required', { label: labelText }),
            },
          ];
        }

        return [];
      },
    }).unregister;
  }, [currentForm, currentValidationScope, labelText, name, required, scope]);

  return (
    <div
      className={cn('nop-tag-list', 'flex flex-wrap gap-2.5', props.meta.className)}
      data-slot="tag-list-control"
    >
      {tags.map((tag) => {
        const active = value.includes(tag);

        return (
          <WrappedFieldAction
            key={tag}
            variant="outline"
            size="sm"
            disabled={presentation.effectiveDisabled || presentation.readOnly}
            className={cn(
              active && 'bg-primary/10 text-primary border-primary/30 hover:bg-primary/15',
            )}
            onFocus={() => {
              if (currentForm && name) {
                currentForm.visitField(name);
              } else if (currentValidationScope && name) {
                currentValidationScope.visitField?.(name);
              }
            }}
            aria-pressed={active}
            onClick={() => {
              if (presentation.readOnly) {
                return;
              }

              const nextValue = active ? value.filter((item) => item !== tag) : [...value, tag];

              if (currentForm) {
                if (!currentForm.isTouched(name)) {
                  currentForm.touchField(name);
                }
                currentForm.setValue(name, nextValue);
                syncErrorVisibility();
              } else {
                currentValidationScope?.touchField?.(name);
                scope.update(name, nextValue);
                if (
                  currentValidationScope &&
                  shouldValidateOnOwner(name, currentValidationScope, 'change')
                ) {
                  attachValidationRejectionHandler(
                    currentValidationScope.validateAt(name, 'change'),
                    (error) => reportValidationFailure(runtime?.env, name, error),
                  );
                }
              }
            }}
          >
            {tag}
          </WrappedFieldAction>
        );
      })}
    </div>
  );
}

export const tagListRendererDefinition: RendererDefinition = {
  type: 'tag-list',
  displayName: 'Tag List',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  wrap: true,
  frameRootTag: 'div',
  slots: {
    ...formFieldSlots,
    tags: {
      key: 'tags',
      kind: 'prop',
      shape: { kind: 'array', item: { kind: 'unknown' } },
    },
  },
  genericSlots: {
    ...formFieldGenericSlots,
  },
};

export const tagListRendererBinding: RendererBinding = bindComponent(
  tagListRendererDefinition,
  TagListRenderer,
);
