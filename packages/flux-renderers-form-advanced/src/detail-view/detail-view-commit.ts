import { getIn, setIn } from '@nop-chaos/flux-core';
import { useCurrentForm, useRenderScope } from '@nop-chaos/flux-react';

interface CommitScopeDeps {
  parentForm: ReturnType<typeof useCurrentForm>;
  scopePath: string | undefined;
  parentScope: ReturnType<typeof useRenderScope>;
}

export function buildDraftValuesFromCommitResult(
    draftValues: Record<string, unknown>,
    currentDraftValues: Record<string, unknown>,
  ): Record<string, unknown> {
    if ('patch' in draftValues && Array.isArray(draftValues.patch)) {
      return (draftValues.patch as Array<{ path: string; value: unknown }>).reduce<
        Record<string, unknown>
      >((acc, patch) => setIn(acc, patch.path, patch.value) as Record<string, unknown>, {
        ...currentDraftValues,
      });
    }

    if (
      'updates' in draftValues &&
      typeof draftValues.updates === 'object' &&
      draftValues.updates !== null
    ) {
      return {
        ...currentDraftValues,
        ...(draftValues.updates as Record<string, unknown>),
      };
    }

    const commitValue = Object.prototype.hasOwnProperty.call(draftValues, '__value')
      ? draftValues.__value
      : draftValues;

    if (Object.prototype.hasOwnProperty.call(currentDraftValues, '__value')) {
      return { __value: commitValue };
    }

    return typeof commitValue === 'object' && commitValue !== null
      ? { ...(commitValue as Record<string, unknown>) }
      : { __value: commitValue };
  }

export function buildCommittedWrites(
  draftValues: Record<string, unknown>,
  scopePath: string | undefined,
): Record<string, unknown> {
    const commitValue = Object.prototype.hasOwnProperty.call(draftValues, '__value')
      ? draftValues.__value
      : draftValues;

    if (scopePath) {
      if ('patch' in draftValues && Array.isArray(draftValues.patch)) {
        return Object.fromEntries(
          (draftValues.patch as Array<{ path: string; value: unknown }>).map((patch) => [
            `${scopePath}.${patch.path}`,
            patch.value,
          ]),
        );
      }

      if (
        'updates' in draftValues &&
        typeof draftValues.updates === 'object' &&
        draftValues.updates !== null
      ) {
        return Object.fromEntries(
          Object.entries(draftValues.updates as Record<string, unknown>).map(([key, value]) => [
            `${scopePath}.${key}`,
            value,
          ]),
        );
      }

      return { [scopePath]: commitValue };
    }

    const updates =
      draftValues.updates !== undefined
        ? (draftValues.updates as Record<string, unknown>)
        : commitValue;

    return updates as Record<string, unknown>;
  }

export function readCurrentValueAtPath(
  path: string,
  { parentForm, scopePath, formProjectedValue, currentValue, parentScope }: {
    parentForm: ReturnType<typeof useCurrentForm>;
    scopePath: string | undefined;
    formProjectedValue: unknown;
    currentValue: unknown;
    parentScope: ReturnType<typeof useRenderScope>;
  },
): unknown {
    if (parentForm) {
      if (!scopePath) {
        return path
          ? getIn(formProjectedValue as Record<string, unknown>, path)
          : formProjectedValue;
      }

      if (path === scopePath) {
        return formProjectedValue;
      }

      if (path.startsWith(`${scopePath}.`)) {
        return getIn(
          formProjectedValue as Record<string, unknown>,
          path.slice(scopePath.length + 1),
        );
      }

      return getIn(parentScope.get(''), path);
    }

    if (scopePath) {
      if (path === scopePath) {
        return currentValue;
      }

      if (path.startsWith(`${scopePath}.`) && currentValue && typeof currentValue === 'object') {
        return getIn(currentValue as Record<string, unknown>, path.slice(scopePath.length + 1));
      }
    }

    return parentScope.get(path);
  }

export function applyCommittedWrites(
  writes: Record<string, unknown>,
  { parentForm, scopePath, parentScope }: CommitScopeDeps,
) {
    if (parentForm) {
      const entries = Object.entries(writes);
      if (entries.length === 1) {
        const [path, value] = entries[0]!;
        parentForm.setValue(path, value);
      } else if (entries.length > 1) {
        parentForm.setValues(writes);
      }
      return;
    }

    const entries = Object.entries(writes);
    if (!scopePath && entries.length > 1) {
      parentScope.merge(writes);
      return;
    }

    for (const [path, value] of entries) {
      parentScope.update(path, value);
    }
  }
