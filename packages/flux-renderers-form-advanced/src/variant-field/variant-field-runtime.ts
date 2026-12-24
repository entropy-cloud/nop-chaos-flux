import type { FormRuntime, FormStoreApi, ScopeRef } from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';
import { createProjectedFormStore, createProjectedFormRuntime } from '../detail-view/projected-form-runtime.js';
import { projectOwnerScope } from '../projected-scope.js';

export function createVariantFormProxy(parentForm: FormRuntime, prefix: string): FormRuntime {
  function prefixPath(path: string) {
    if (!prefix) {
      return path;
    }

    if (path === 'value') {
      return prefix;
    }

    return path ? `${prefix}.${path}` : prefix;
  }

  return createProjectedFormRuntime(parentForm, {
    ownerRootPath: prefix,
    prefixPath,
    scalarValueAlias: 'value',
    supportsArrayMutations: true,
    store: createProjectedFormStore(parentForm.store, {
      ownerRootPath: prefix,
      scalarValueAlias: 'value',
      projectValues(state) {
      const subValue = prefix ? getIn(state.values, prefix) : state.values;
      return (
        subValue !== undefined && subValue !== null ? subValue : { value: null }
      ) as FormStoreApi['getState'] extends () => infer T
        ? T extends { values: infer V }
          ? V
          : never
        : never;
      },
    }),
  });
}

export function createVariantScope(
  parentScope: ScopeRef,
  name: string,
  activeVariant: string | undefined,
  readOnly: boolean,
): ScopeRef {
  return projectOwnerScope(parentScope, {
    id: `${parentScope.id}:variant:${name || 'root'}`,
    path: `${parentScope.path}.${name || '$value'}`,
    readOnly,
    getValue: () => parentScope.get(name),
    setValue: (value) => parentScope.update(name, value),
    getExtraPayload: () => ({ variant: activeVariant }),
    getNestedValue: (path) => {
      if (path === 'value') {
        return parentScope.get(name);
      }
      return parentScope.get(name ? `${name}.${path}` : path);
    },
    hasNestedValue: (path) => {
      if (path === 'value') {
        return parentScope.has(name);
      }
      return parentScope.has(name ? `${name}.${path}` : path);
    },
    setNestedValue: (path, value) => {
      if (path === 'value') {
        parentScope.update(name, value);
        return;
      }
      parentScope.update(name ? `${name}.${path}` : path, value);
    },
    setAdditionalPath: (path, value) => parentScope.update(path, value),
    merge(data) {
      if (data && typeof data === 'object' && 'value' in (data as Record<string, unknown>)) {
        parentScope.update(name, (data as { value: unknown }).value);
        return;
      }

      if (name) {
        parentScope.update(name, data);
        return;
      }

      if (data && typeof data === 'object') {
        parentScope.merge(data as Record<string, unknown>);
      }
    },
    replace(data) {
      if (data && typeof data === 'object' && 'value' in (data as Record<string, unknown>)) {
        parentScope.update(name, (data as { value: unknown }).value);
        return;
      }

      parentScope.update(name, data);
    },
  });
}
