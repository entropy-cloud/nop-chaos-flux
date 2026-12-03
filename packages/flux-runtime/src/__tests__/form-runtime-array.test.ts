import { describe, expect, it, vi } from 'vitest';
import {
  remapValidationRunState,
  remapInitialFieldState,
  remapHiddenFields,
  remapArrayFieldState,
  replaceManagedArrayValue,
  executeArrayMutation,
} from '../form-runtime-array.js';
import { remapExternalErrors } from '../form-runtime-owner-external-errors.js';
import { createFormStore } from '../form-store.js';
import { createScopeRef } from '../scope.js';
import { createAsyncGovernanceStore } from '../async-data/async-governance.js';
import type { FieldState } from '@nop-chaos/flux-core';
import type {
  FormRuntimeValidationRunState,
  FormRuntimeInitialStateSlice,
  ManagedFormRuntimeSharedState,
  PendingValidationDebounce,
} from '../form-runtime-types.js';

describe('remapValidationRunState', () => {
  it('remaps validation run paths under array', () => {
    const validationRuns = new Map<string, number>([
      ['items.0.name', 1],
      ['items.1.name', 2],
      ['items.2.name', 3],
      ['unrelated', 4],
    ]);
    const pendingDebounces = new Map();
    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
      } as FormRuntimeValidationRunState,
      'items',
      (i) => i - 1,
      vi.fn(),
    );
    expect(validationRuns.get('items.0.name')).toBe(2);
    expect(validationRuns.get('items.1.name')).toBe(3);
    expect(validationRuns.has('items.2.name')).toBe(false);
    expect(validationRuns.get('unrelated')).toBe(4);
  });

  it('remaps pending validation debounces', () => {
    const validationRuns = new Map<string, number>();
    const pendingDebounces = new Map<string, PendingValidationDebounce>([
      ['items.1.field', { timer: 1, resolve: vi.fn(), reject: vi.fn() }],
      ['items.2.field', { timer: 2, resolve: vi.fn(), reject: vi.fn() }],
    ]);
    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
      } as FormRuntimeValidationRunState,
      'items',
      (i) => i - 1,
      vi.fn(),
    );
    expect(pendingDebounces.has('items.0.field')).toBe(true);
    expect(pendingDebounces.has('items.1.field')).toBe(true);
    expect(pendingDebounces.has('items.2.field')).toBe(false);
  });

  it('remaps validation abort controllers with shifted array paths', () => {
    const validationRuns = new Map<string, number>();
    const pendingDebounces = new Map<string, PendingValidationDebounce>();
    const validationAbortControllers = new Map<string, AbortController>([
      ['items.1.field', new AbortController()],
      ['items.2.field', new AbortController()],
    ]);

    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
        validationAbortControllers,
      } as FormRuntimeValidationRunState,
      'items',
      (i) => i - 1,
      vi.fn(),
    );

    expect(validationAbortControllers.has('items.0.field')).toBe(true);
    expect(validationAbortControllers.has('items.1.field')).toBe(true);
    expect(validationAbortControllers.has('items.2.field')).toBe(false);
  });

  it('aborts validation controllers when the remapped array path is removed', () => {
    const validationRuns = new Map<string, number>();
    const pendingDebounces = new Map<string, PendingValidationDebounce>();
    const removedController = new AbortController();
    const validationAbortControllers = new Map<string, AbortController>([
      ['items.2.field', removedController],
    ]);

    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
        validationAbortControllers,
      } as FormRuntimeValidationRunState,
      'items',
      () => undefined,
      vi.fn(),
    );

    expect(removedController.signal.aborted).toBe(true);
    expect(validationAbortControllers.size).toBe(0);
  });

  it('cancels debounces when transform returns undefined', () => {
    const validationRuns = new Map<string, number>();
    const cancelFn = vi.fn();
    const pendingDebounces = new Map<string, PendingValidationDebounce>([
      ['items.2.field', { timer: 1, resolve: vi.fn(), reject: vi.fn() }],
    ]);
    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
      } as FormRuntimeValidationRunState,
      'items',
      () => undefined,
      cancelFn,
    );
    expect(cancelFn).toHaveBeenCalledWith('items.2.field');
  });

  it('skips pending debounce when entry is missing', () => {
    const validationRuns = new Map<string, number>();
    const pendingDebounces = new Map<string, PendingValidationDebounce | undefined>([
      ['items.1.field', undefined],
    ]);
    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
      } as FormRuntimeValidationRunState,
      'items',
      (i) => i - 1,
      vi.fn(),
    );
    expect(pendingDebounces.has('items.0.field')).toBe(false);
  });

  it('leaves unchanged paths untouched', () => {
    const validationRuns = new Map<string, number>([['items.0.name', 5]]);
    const pendingDebounces = new Map();
    remapValidationRunState(
      {
        validationRuns,
        pendingValidationDebounces: pendingDebounces,
      } as FormRuntimeValidationRunState,
      'items',
      (i) => i,
      vi.fn(),
    );
    expect(validationRuns.get('items.0.name')).toBe(5);
  });
});

describe('remapInitialFieldState', () => {
  it('remaps initial values and dirty state', () => {
    const sharedState = {
      initialFieldState: {
        initialValues: {
          'items.0.name': 'A',
          'items.1.name': 'B',
          'items.2.name': 'C',
          standalone: 42,
        },
        dirty: {
          'items.0.name': false,
          'items.1.name': true,
          'items.2.name': true,
        },
      },
    };
    remapInitialFieldState(sharedState as FormRuntimeInitialStateSlice, 'items', (i) => i - 1);
    expect(sharedState.initialFieldState.initialValues['items.0.name']).toBe('B');
    expect(sharedState.initialFieldState.initialValues['items.1.name']).toBe('C');
    expect(sharedState.initialFieldState.initialValues['standalone']).toBe(42);
    expect(sharedState.initialFieldState.dirty['items.0.name']).toBe(true);
    expect(sharedState.initialFieldState.dirty['items.1.name']).toBe(true);
  });

  it('removes entries when transform returns undefined', () => {
    const sharedState = {
      initialFieldState: {
        initialValues: { 'items.0.x': 1, 'items.1.x': 2 },
        dirty: { 'items.0.x': true, 'items.1.x': false },
      },
    };
    remapInitialFieldState(sharedState as FormRuntimeInitialStateSlice, 'items', () => undefined);
    expect(Object.keys(sharedState.initialFieldState.initialValues)).toHaveLength(0);
    expect(Object.keys(sharedState.initialFieldState.dirty)).toHaveLength(0);
  });

  it('skips falsy dirty values', () => {
    const sharedState = {
      initialFieldState: {
        initialValues: { 'items.0.x': 1 },
        dirty: { 'items.0.x': false },
      },
    };
    remapInitialFieldState(sharedState as FormRuntimeInitialStateSlice, 'items', (i) => i);
    expect(sharedState.initialFieldState.dirty['items.0.x']).toBeUndefined();
  });
});

describe('remapHiddenFields', () => {
  it('remaps hidden fields under the mutated array path', () => {
    const hiddenFields = new Set(['items.0.name', 'items.2.name', 'other']);

    remapHiddenFields(hiddenFields, 'items', (index) => (index < 1 ? index : index > 1 ? index - 1 : undefined));

    expect(Array.from(hiddenFields).sort()).toEqual(['items.0.name', 'items.1.name', 'other']);
  });
});

describe('remapExternalErrors', () => {
  it('remaps external errors under the mutated array path', () => {
    const externalErrors = new Map([
      [
        'server',
        {
          sourceId: 'server',
          errors: [
            { path: 'items.1.name', message: 'taken', rule: 'required' },
            { path: 'other', message: 'keep', rule: 'required' },
          ],
        },
      ],
    ]);

    remapExternalErrors(externalErrors as any, 'items', (index) => (index < 1 ? index : index > 1 ? index - 1 : undefined));

    expect(externalErrors.get('server')?.errors).toEqual([
      { path: 'other', message: 'keep', rule: 'required' },
    ]);
  });
});

describe('remapArrayFieldState', () => {
  it('remaps field states using transform', () => {
    const fieldStates: Record<string, FieldState> = {
      'items.1': { touched: true },
      'items.2': { dirty: true },
      other: { visited: true },
    };
    const result = remapArrayFieldState('items', (i) => i - 1, { fieldStates });
    expect(result.fieldStates['items.0']).toEqual({ touched: true });
    expect(result.fieldStates['items.1']).toEqual({ dirty: true });
    expect(result.fieldStates['other']).toEqual({ visited: true });
  });
});

describe('replaceManagedArrayValue', () => {
  it('marks dirty when value differs from initial', () => {
    const result = replaceManagedArrayValue({
      arrayPath: 'items',
      nextValue: ['a', 'b'],
      state: { values: {}, fieldStates: {} },
      initialFieldState: { initialValues: { items: ['a'] }, dirty: {} },
      remappedState: { fieldStates: {} },
    });
    expect(result.values.items).toEqual(['a', 'b']);
    expect(result.fieldStates['items']?.dirty).toBe(true);
  });

  it('removes dirty when value matches initial', () => {
    const initial = ['a', 'b'];
    const result = replaceManagedArrayValue({
      arrayPath: 'items',
      nextValue: initial,
      state: { values: {}, fieldStates: {} },
      initialFieldState: { initialValues: { items: initial }, dirty: {} },
      remappedState: { fieldStates: { items: { dirty: true, touched: true } } },
    });
    expect(result.fieldStates['items']).toEqual({ touched: true });
  });

  it('clears validating and errors from existing field state', () => {
    const result = replaceManagedArrayValue({
      arrayPath: 'items',
      nextValue: ['x'],
      state: { values: {}, fieldStates: {} },
      initialFieldState: { initialValues: { items: [] }, dirty: {} },
      remappedState: {
        fieldStates: {
          items: {
            validating: true,
            errors: [{ path: 'items', message: 'err', rule: 'required' }],
          },
        },
      },
    });
    expect(result.fieldStates['items']?.validating).toBeUndefined();
    expect(result.fieldStates['items']?.errors).toBeUndefined();
    expect(result.fieldStates['items']?.dirty).toBe(true);
  });

  it('removes field state when empty after cleanup', () => {
    const arr = ['x'];
    const result = replaceManagedArrayValue({
      arrayPath: 'items',
      nextValue: arr,
      state: { values: {}, fieldStates: {} },
      initialFieldState: { initialValues: { items: arr }, dirty: {} },
      remappedState: { fieldStates: { items: { validating: true } } },
    });
    expect(result.fieldStates['items']).toBeUndefined();
  });

  it('creates dirty field state when no prior state and value differs', () => {
    const result = replaceManagedArrayValue({
      arrayPath: 'items',
      nextValue: ['new'],
      state: { values: {}, fieldStates: {} },
      initialFieldState: { initialValues: { items: [] }, dirty: {} },
      remappedState: { fieldStates: {} },
    });
    expect(result.fieldStates['items']).toEqual({ dirty: true });
  });

  it('does not create field state when value matches initial and no prior state', () => {
    const arr = ['a'];
    const result = replaceManagedArrayValue({
      arrayPath: 'items',
      nextValue: arr,
      state: { values: {}, fieldStates: {} },
      initialFieldState: { initialValues: { items: arr }, dirty: {} },
      remappedState: { fieldStates: {} },
    });
    expect(result.fieldStates['items']).toBeUndefined();
  });
});

describe('executeArrayMutation', () => {
  function createMutationState(initialValues: Record<string, any> = {}) {
    const store = createFormStore(initialValues);
    const scope = createScopeRef({ id: 'test', path: '$test', initialData: {} });
    return {
      store,
      scope,
      initialFieldState: { initialValues: { ...initialValues }, dirty: {} },
      validationRuns: new Map<string, number>(),
      pendingValidationDebounces: new Map(),
      validationAbortControllers: new Map(),
      validationAsyncGovernance: createAsyncGovernanceStore(),
      inputValue: {} as ManagedFormRuntimeSharedState['inputValue'],
      runtimeFieldRegistrations: new Map(),
      pathToRegistrationId: new Map(),
      childPathToRegistrationId: new Map(),
      hiddenFields: new Set(),
      lifecycleState: 'active' as const,
      modelGeneration: 1,
      modelGenerationListeners: new Set(),
      lifecycleWaiters: new Set(),
      externalErrors: new Map(),
      childContracts: new Map(),
    } as ManagedFormRuntimeSharedState;
  }

  it('removes an element and remaps state', () => {
    const shared = createMutationState({ items: ['a', 'b', 'c'] });
    shared.store.setFieldState('items.1', { touched: true });

    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr.slice(0, 1), ...arr.slice(2)],
      indexTransform: (i) => (i < 1 ? i : i > 1 ? i - 1 : undefined),
      cancelValidationDebounce: vi.fn(),
      revalidateDependents: vi.fn(),
    });

    expect(shared.store.getState().values.items).toEqual(['a', 'c']);
  });

  it('handles non-array current value as empty array', () => {
    const shared = createMutationState({ items: 'not-array' });
    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr, 'new'],
      indexTransform: () => 0,
      cancelValidationDebounce: vi.fn(),
      revalidateDependents: vi.fn(),
    });
    expect(shared.store.getState().values.items).toEqual(['new']);
  });

  it('cancels validation debounce for array path', () => {
    const shared = createMutationState({ items: ['a'] });
    const cancel = vi.fn();
    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr, 'b'],
      indexTransform: (i) => i,
      cancelValidationDebounce: cancel,
      revalidateDependents: vi.fn(),
    });
    expect(cancel).toHaveBeenCalledWith('items');
  });

  it('calls revalidateDependents', () => {
    const shared = createMutationState({ items: ['a'] });
    const revalidate = vi.fn();
    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr, 'b'],
      indexTransform: (i) => i,
      cancelValidationDebounce: vi.fn(),
      revalidateDependents: revalidate,
    });
    expect(revalidate).toHaveBeenCalledWith('items', 'change');
  });

  it('remaps hidden fields when array indices shift', () => {
    const shared = createMutationState({ items: ['a', 'b', 'c'] });
    shared.hiddenFields.add('items.1.name');
    shared.hiddenFields.add('items.2.name');

    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr.slice(0, 1), ...arr.slice(2)],
      indexTransform: (i) => (i < 1 ? i : i > 1 ? i - 1 : undefined),
      cancelValidationDebounce: vi.fn(),
      revalidateDependents: vi.fn(),
    });

    expect(Array.from(shared.hiddenFields)).toEqual(['items.1.name']);
  });

  it('remaps validation controllers when array indices shift', () => {
    const shared = createMutationState({ items: ['a', 'b', 'c'] });
    const shiftedController = new AbortController();
    const removedController = new AbortController();
    shared.validationAbortControllers.set('items.1.name', shiftedController);
    shared.validationAbortControllers.set('items.2.name', removedController);

    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr.slice(0, 1), ...arr.slice(2)],
      indexTransform: (i) => (i < 1 ? i : i > 1 ? i - 1 : undefined),
      cancelValidationDebounce: vi.fn(),
      revalidateDependents: vi.fn(),
    });

    expect(shiftedController.signal.aborted).toBe(true);
    expect(removedController.signal.aborted).toBe(false);
    expect(shared.validationAbortControllers.has('items.1.name')).toBe(true);
    expect(shared.validationAbortControllers.has('items.2.name')).toBe(false);
  });

  it('remaps external errors when array indices shift', () => {
    const shared = createMutationState({ items: ['a', 'b', 'c'] });
    shared.externalErrors.set('server', {
      sourceId: 'server',
      errors: [
        { path: 'items.1.name', message: 'bad', rule: 'required' },
        { path: 'items.2.name', message: 'bad2', rule: 'required' },
      ],
    });

    executeArrayMutation({
      sharedState: shared,
      scope: shared.scope,
      formId: 'test-form',
      setLastChange: vi.fn(),
      getArrayValue: (path) => shared.store.getState().values[path],
      arrayPath: 'items',
      arrayOperation: (arr) => [...arr.slice(0, 1), ...arr.slice(2)],
      indexTransform: (i) => (i < 1 ? i : i > 1 ? i - 1 : undefined),
      cancelValidationDebounce: vi.fn(),
      revalidateDependents: vi.fn(),
    });

    expect(shared.externalErrors.get('server')?.errors).toEqual([
      { path: 'items.1.name', message: 'bad2', rule: 'required' },
    ]);
  });
});

describe('remapValidationRunState two-phase rebuild (P1-MA2.1-022)', () => {
  function makeRunState(overrides: Partial<FormRuntimeValidationRunState> = {}) {
    return {
      validationRuns: new Map<string, number>(),
      pendingValidationDebounces: new Map<string, PendingValidationDebounce>(),
      ...overrides,
    } as FormRuntimeValidationRunState;
  }

  it('preserves every entry through a chained prepend transform (i => i + 1)', () => {
    const state = makeRunState({
      validationRuns: new Map<string, number>([
        ['items.0.name', 10],
        ['items.1.name', 20],
        ['items.2.name', 30],
      ]),
    });

    remapValidationRunState(state, 'items', (i) => i + 1, vi.fn());

    expect(Array.from(state.validationRuns.entries())).toEqual([
      ['items.1.name', 10],
      ['items.2.name', 20],
      ['items.3.name', 30],
    ]);
  });

  it('preserves both entries through a swap transform (0 <-> 1)', () => {
    const state = makeRunState({
      validationRuns: new Map<string, number>([
        ['items.0.name', 10],
        ['items.1.name', 20],
      ]),
    });

    const swapped = (i: number) => (i === 0 ? 1 : i === 1 ? 0 : undefined);
    remapValidationRunState(state, 'items', swapped, vi.fn());

    expect(state.validationRuns.get('items.0.name')).toBe(20);
    expect(state.validationRuns.get('items.1.name')).toBe(10);
  });

  it('preserves pending debounces and abort controllers through prepend, aborting dropped entries', () => {
    const timer0 = { timer: 1, resolve: vi.fn(), reject: vi.fn() } as unknown as PendingValidationDebounce;
    const timer1 = { timer: 2, resolve: vi.fn(), reject: vi.fn() } as unknown as PendingValidationDebounce;
    const controller0 = new AbortController();
    const controller1 = new AbortController();
    const cancelValidationDebounce = vi.fn();

    const state = makeRunState({
      validationRuns: new Map<string, number>(),
      pendingValidationDebounces: new Map<string, PendingValidationDebounce>([
        ['items.0.name', timer0],
        ['items.1.name', timer1],
      ]),
      validationAbortControllers: new Map<string, AbortController>([
        ['items.0.name', controller0],
        ['items.1.name', controller1],
      ]),
    });

    remapValidationRunState(state, 'items', (i) => i + 1, cancelValidationDebounce);

    expect(state.pendingValidationDebounces.get('items.1.name')).toBe(timer0);
    expect(state.pendingValidationDebounces.get('items.2.name')).toBe(timer1);
    expect(state.pendingValidationDebounces.has('items.0.name')).toBe(false);

    expect(state.validationAbortControllers?.get('items.1.name')).toBe(controller0);
    expect(state.validationAbortControllers?.get('items.2.name')).toBe(controller1);
    expect(controller0.signal.aborted).toBe(false);
    expect(controller1.signal.aborted).toBe(false);

    // Dropping entry 0 aborts its controller and cancels its debounce.
    remapValidationRunState(state, 'items', () => undefined, cancelValidationDebounce);
    expect(controller0.signal.aborted).toBe(true);
    expect(controller1.signal.aborted).toBe(true);
    expect(cancelValidationDebounce).toHaveBeenCalledWith('items.1.name');
    expect(cancelValidationDebounce).toHaveBeenCalledWith('items.2.name');
    expect(state.validationRuns.size).toBe(0);
    expect(state.pendingValidationDebounces.size).toBe(0);
  });
});
