import React from 'react';
import type {
  ActionSchema,
  BaseSchema,
  RendererComponentProps,
  RendererDefinition,
  ScopeRef,
  Slot,
} from '@nop-chaos/flux-core';
import { actionAdapter, getIn, setIn } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import {
  FormContext,
  FormLayoutContext,
  ScopeContext,
  ValidationContext,
  resolveRendererSlotContent,
  useCurrentForm,
  useCurrentValidationScope,
  useCurrentFormState,
  useFormLayout,
  useRenderScope,
  useRendererEnv,
  useScopeSelector,
  bindComponent,
} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ObjectFieldSchema } from './composite-schemas.js';
import {
  formFieldSlots,
  formFieldGenericSlots,
  useFieldPresentation,
} from '@nop-chaos/flux-renderers-form';
import { cn } from '@nop-chaos/ui';
import { createProjectedFormStore, createProjectedFormRuntime } from '../detail-view/projected-form-runtime.js';
import { projectOwnerScope } from '../projected-scope.js';
import { createProjectedValidationRuntime } from '../detail-view/projected-validation-runtime.js';

type BaseNodeInstance = RendererComponentProps['node'];

const transformOutSequences = new WeakMap<object, number>();
const pendingTransformOutByOwner = new WeakMap<object, Promise<unknown> | null>();

function nextTransformOutSequence(owner: object): number {
  const next = (transformOutSequences.get(owner) ?? 0) + 1;
  transformOutSequences.set(owner, next);
  return next;
}

function invalidateTransformOutSequence(owner: object): void {
  transformOutSequences.set(owner, (transformOutSequences.get(owner) ?? 0) + 1);
}

function isTransformOutSequenceCurrent(owner: object, sequence: number): boolean {
  return transformOutSequences.get(owner) === sequence;
}

function getPendingTransformOut(owner: object): Promise<unknown> | null {
  return pendingTransformOutByOwner.get(owner) ?? null;
}

function setPendingTransformOut(owner: object, value: Promise<unknown> | null): void {
  pendingTransformOutByOwner.set(owner, value);
}

function isPromiseLike<T>(value: T | Promise<T>): value is Promise<T> {
  return typeof value === 'object' && value !== null && 'then' in value;
}

async function revalidateProjectedOwner(
  owner:
    | Pick<NonNullable<ReturnType<typeof useCurrentValidationScope>>, 'validateSubtree'>
    | undefined,
  path: string,
): Promise<void> {
  if (!owner || !path) {
    return;
  }

  await owner.validateSubtree(path, 'commit');
}

export async function applyNonFormObjectFieldCommit(input: {
  name: string;
  committedValue: unknown;
  parentScope: Pick<ScopeRef, 'update'>;
  parentValidationOwner?: Pick<
    NonNullable<ReturnType<typeof useCurrentValidationScope>>,
    'validateSubtree'
  >;
}): Promise<void> {
  input.parentScope.update(input.name, input.committedValue);
  await revalidateProjectedOwner(input.parentValidationOwner, input.name);
}

function createObjectFieldChildScope(
  parentScope: ScopeRef,
  name: string,
  readOnly: boolean,
  resolvedValue: unknown,
  writeValue: (path: string, value: unknown) => void,
): ScopeRef {
  return projectOwnerScope(parentScope, {
    id: `${parentScope.id}:obj:${name}`,
    path: `${parentScope.path}.${name}`,
    readOnly,
    getValue: () => resolvedValue,
    setValue: (value) => writeValue('', value),
    setNestedValue: writeValue,
    getAdditionalPath: (path) => getIn(resolvedValue, path),
    hasAdditionalPath: (path) => getIn(resolvedValue, path) !== undefined,
    setAdditionalPath: writeValue,
    merge(data) {
      if (data && typeof data === 'object' && 'value' in (data as Record<string, unknown>)) {
        writeValue('', (data as { value: unknown }).value);
        return;
      }

      writeValue('', {
        ...(resolvedValue && typeof resolvedValue === 'object'
          ? (resolvedValue as Record<string, unknown>)
          : {}),
        ...(data as Record<string, unknown>),
      });
    },
    replace(data) {
      if (data && typeof data === 'object' && 'value' in (data as Record<string, unknown>)) {
        writeValue('', (data as { value: unknown }).value);
        return;
      }

      writeValue('', data);
    },
  });
}

export function ObjectFieldRenderer(props: RendererComponentProps<ObjectFieldSchema>) {
  const parentScope = useRenderScope();
  const parentForm = useCurrentForm();
  const parentValidationOwner = useCurrentValidationScope();
  const env = useRendererEnv();
  const name = String(props.props.name ?? '');
  const readOnly = props.props.readOnly ?? false;
  const disabled = props.props.disabled ?? false;
  const schemaProps = props.props as ObjectFieldSchema;

  const formValue = useCurrentFormState(
    (state) => (name ? getIn(state.values, name) : state.values),
    Object.is,
    { enabled: Boolean(parentForm), path: name || undefined },
  );
  const scopeValue = useScopeSelector((data) => (name ? getIn(data, name) : data), Object.is, {
    enabled: !parentForm,
    paths: name ? [name] : undefined,
  });
  const rawValue = parentForm ? formValue : scopeValue;
  const usesWorkingValue = Boolean(schemaProps.transformInAction || schemaProps.transformOutAction);

  const runAdaptationAction = React.useCallback(
    (actionSchema: ActionSchema | ActionSchema[]) =>
      props.helpers.dispatch(actionSchema, {
        scope: parentScope,
        form: parentForm ?? undefined,
        page: undefined,
        nodeInstance: props.node as BaseNodeInstance,
      }),
    [parentForm, parentScope, props.helpers, props.node],
  );

  const valueAdapter = React.useMemo(
    () =>
      actionAdapter(
        schemaProps.transformInAction,
        schemaProps.transformOutAction,
        undefined,
        runAdaptationAction,
      ),
    [runAdaptationAction, schemaProps.transformInAction, schemaProps.transformOutAction],
  );

  const [resolvedValue, setResolvedValue] = React.useState(rawValue);
  const projectedValue = usesWorkingValue ? resolvedValue : rawValue;
  // P1-1: sequence/pending tracking must be keyed per component instance.
  // Keying the transformOut sequence by the shared owner (parentForm/parentScope)
  // makes one instance's unmount invalidate another instance's in-flight
  // writeback in the same form — silently dropping committed values.
  const transformOutOwner = React.useMemo(() => ({}), []);
  const pendingTransformOutOwner = transformOutOwner;

  React.useEffect(() => {
    return () => {
      invalidateTransformOutSequence(transformOutOwner);
      setPendingTransformOut(pendingTransformOutOwner, null);
    };
  }, [pendingTransformOutOwner, transformOutOwner]);

  React.useEffect(() => {
    if (!usesWorkingValue || !schemaProps.transformInAction) {
      setResolvedValue(rawValue);
      return;
    }

    const ac = new AbortController();
    const nextValue = valueAdapter.in(rawValue, {
      name,
      readOnly: readOnly || disabled,
      scope: parentScope,
      form: parentForm ?? null,
    });

    if (isPromiseLike(nextValue)) {
      void nextValue
        .then((resolvedNextValue: unknown) => {
          if (!ac.signal.aborted) {
            setResolvedValue(resolvedNextValue);
          }
        })
        .catch((error: unknown) => {
          if (!ac.signal.aborted) {
            setResolvedValue(rawValue);
            console.warn('[object-field] transformIn failed', error);
          }
        });
      return () => {
        ac.abort();
      };
    }

    setResolvedValue(nextValue);

    return () => {
      ac.abort();
    };
  }, [
    name,
    parentForm,
    parentScope,
    disabled,
    rawValue,
    readOnly,
    schemaProps.transformInAction,
    usesWorkingValue,
    valueAdapter,
  ]);

  const presentation = useFieldPresentation(name, parentValidationOwner, {
    disabled: props.props.disabled,
    readOnly,
  });

  const bodyContent = resolveRendererSlotContent(props, 'body');
  // P1-3/CX-8: propagate the composite-level readOnly/disabled into the body
  // fields through the form-layout mechanism (staticReadOnly), mirroring the
  // combo/input-table fix (C3.1 P1-2). Without this, body field presentations
  // only see their own schema props and stay editable while the composite
  // chrome is locked.
  const parentLayout = useFormLayout();
  const bodyLayout = React.useMemo(() => {
    if (readOnly || presentation.effectiveDisabled) {
      return parentLayout ? { ...parentLayout, staticReadOnly: true } : { staticReadOnly: true };
    }
    return parentLayout;
  }, [parentLayout, readOnly, presentation.effectiveDisabled]);
  const childValidationOwner = React.useMemo(() => {
    if (parentForm || !parentValidationOwner || !name) {
      return parentValidationOwner;
    }

    return createProjectedValidationRuntime(parentValidationOwner, {
      ownerRootPath: name,
      prefixPath(path) {
        if (!path) {
          return name;
        }

        return `${name}.${path}`;
      },
    });
  }, [name, parentForm, parentValidationOwner]);

  const writeProjectedValue = React.useCallback(
    (path: string, nextLeafValue: unknown) => {
      const nextWorkingValue = !path
        ? nextLeafValue
        : setIn(
            projectedValue && typeof projectedValue === 'object'
              ? (projectedValue as Record<string, unknown>)
              : {},
            path,
            nextLeafValue,
          );

      if (usesWorkingValue) {
        setResolvedValue(nextWorkingValue);
      }

      if (schemaProps.transformOutAction) {
        const committedValue = valueAdapter.out(nextWorkingValue, {
          name,
          readOnly: readOnly || disabled,
          originalValue: rawValue,
          scope: parentScope,
          form: parentForm ?? null,
        });

        if (isPromiseLike(committedValue)) {
          const sequence = nextTransformOutSequence(transformOutOwner);
          setPendingTransformOut(pendingTransformOutOwner, committedValue);
          void committedValue
            .then((resolvedCommittedValue: unknown) => {
              if (!isTransformOutSequenceCurrent(transformOutOwner, sequence)) {
                return;
              }

              if (parentForm && name) {
                parentForm.setValue(name, resolvedCommittedValue);
                return;
              }

              void applyNonFormObjectFieldCommit({
                name,
                committedValue: resolvedCommittedValue,
                parentScope,
                parentValidationOwner,
              }).catch((error: unknown) => {
                if (!isTransformOutSequenceCurrent(transformOutOwner, sequence)) {
                  return;
                }

                env.notify?.(
                  'warning',
                  error instanceof Error
                    ? t('flux.common.saveFailedDetail', { message: error.message })
                    : t('flux.common.saveFailed'),
                );
              });
            })
            .catch((error: unknown) => {
              if (!isTransformOutSequenceCurrent(transformOutOwner, sequence)) {
                return;
              }

              console.warn('[object-field] transformOut failed', error);
            })
            .finally(() => {
              if (getPendingTransformOut(pendingTransformOutOwner) === committedValue) {
                setPendingTransformOut(pendingTransformOutOwner, null);
              }
            });
          return;
        }

        invalidateTransformOutSequence(transformOutOwner);
        setPendingTransformOut(pendingTransformOutOwner, null);
        if (parentForm && name) {
          parentForm.setValue(name, committedValue);
          return;
        }

        void applyNonFormObjectFieldCommit({
          name,
          committedValue,
          parentScope,
          parentValidationOwner,
        }).catch((error: unknown) => {
          env.notify?.(
            'warning',
            error instanceof Error
              ? t('flux.common.saveFailedDetail', { message: error.message })
              : t('flux.common.saveFailed'),
          );
        });
        return;
      }

      if (!path) {
        if (parentForm && name) {
          parentForm.setValue(name, nextWorkingValue);
          return;
        }

        parentScope.update(name, nextWorkingValue);
        return;
      }

      if (parentForm && name) {
        parentForm.setValue(`${name}.${path}`, nextLeafValue);
        return;
      }

      parentScope.update(`${name}.${path}`, nextLeafValue);
    },
    [
      name,
      env,
      parentForm,
      parentScope,
      parentValidationOwner,
      pendingTransformOutOwner,
      projectedValue,
      disabled,
      rawValue,
      readOnly,
      schemaProps.transformOutAction,
      transformOutOwner,
      usesWorkingValue,
      valueAdapter,
    ],
  );

  const childScope = React.useMemo(
    () =>
      name
        ? createObjectFieldChildScope(
            parentScope,
            name,
            readOnly || presentation.effectiveDisabled,
            projectedValue,
            writeProjectedValue,
          )
        : parentScope,
    [
      name,
      parentScope,
      presentation.effectiveDisabled,
      projectedValue,
      readOnly,
      writeProjectedValue,
    ],
  );

  const childForm = React.useMemo(() => {
    if (!name || !parentForm) {
      return parentForm;
    }

    return createProjectedFormRuntime(parentForm, {
      ownerRootPath: name,
      store: createProjectedFormStore(parentForm.store, {
        ownerRootPath: name,
        projectValues() {
          return (projectedValue ?? {}) as Record<string, unknown>;
        },
      }),
      prefixPath(path) {
        if (!path || !name) {
          return path;
        }

        return `${name}.${path}`;
      },
      setValue(path, value) {
        writeProjectedValue(path, value);
      },
      setValues(values) {
        for (const [path, value] of Object.entries(values)) {
          writeProjectedValue(path, value);
        }
      },
    });
  }, [parentForm, name, projectedValue, writeProjectedValue]);

  React.useEffect(() => {
    if (!parentForm || !name || !schemaProps.transformOutAction) {
      return;
    }

    const childOwnerId = `${parentForm.id}:${name}:object-field`;
    parentForm.registerChildContract({
      childOwnerId,
      mode: 'recurse-submit',
      active: true,
      unregister() {
        parentForm.unregisterChildContract(childOwnerId);
      },
      getState() {
        return {
          ready: getPendingTransformOut(pendingTransformOutOwner) === null,
          validating: getPendingTransformOut(pendingTransformOutOwner) !== null,
          valid: true,
          hasErrors: false,
        };
      },
      async triggerValidation() {
        await getPendingTransformOut(pendingTransformOutOwner);
        return parentForm.validateField(name, 'commit');
      },
    });

    return () => {
      parentForm.unregisterChildContract(childOwnerId);
    };
  }, [name, parentForm, pendingTransformOutOwner, schemaProps.transformOutAction]);

  return (
    <div className={cn('nop-object-field', props.meta.className)}>
      <FormContext value={childForm ?? undefined}>
        <ScopeContext value={childScope}>
          <ValidationContext value={childValidationOwner}>
            <FormLayoutContext value={bodyLayout}>
              <div data-slot="object-field-body">{bodyContent}</div>
            </FormLayoutContext>
          </ValidationContext>
        </ScopeContext>
      </FormContext>
    </div>
  );
}

export const objectFieldRendererDefinition: RendererDefinition = {
  type: 'object-field',
  displayName: 'Object Field',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  wrap: true,
  slots: {
    ...formFieldSlots,
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
    transformInAction: {
      key: 'transformInAction',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    transformOutAction: {
      key: 'transformOutAction',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldGenericSlots,
  },
  validation: {
    kind: 'field',
    valueKind: 'object',
    getFieldPath(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
  },
};

export const objectFieldRendererBinding: RendererBinding = bindComponent(
  objectFieldRendererDefinition,
  ObjectFieldRenderer,
);
