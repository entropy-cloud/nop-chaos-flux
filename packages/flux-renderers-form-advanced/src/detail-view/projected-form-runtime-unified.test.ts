import { describe, expect, it, vi } from 'vitest';
import { createProjectedFormRuntime } from './projected-form-runtime.js';

function createParentHarness() {
  const parentState = {
    values: {
      profile: { name: 'Alice' },
      other: 'value',
    },
    fieldStates: {
      'profile.name': { touched: true },
    },
  } as any;
  const parentStore = {
    getState: vi.fn(() => parentState),
    getFieldState: vi.fn(),
    setFieldState: vi.fn(),
    subscribe: vi.fn(() => () => undefined),
    subscribeToPath: vi.fn(() => () => undefined),
    subscribeToSubmitting: vi.fn(() => () => undefined),
    getPathState: vi.fn(),
  } as any;
  const parentForm = {
    store: parentStore,
    validation: { id: 'validation' },
    lifecycleState: 'ready',
    modelGeneration: 0,
    scopeId: 'scope-id',
    rootPath: 'root',
    canSubmit: true,
    allTouched: false,
    isPathOwned: vi.fn(),
    getFieldState: vi.fn(),
    validateAt: vi.fn(),
    validateField: vi.fn(),
    getField: vi.fn(),
    getDependents: vi.fn(),
    findByPrefix: vi.fn(),
    getChildren: vi.fn(),
    getError: vi.fn(),
    isValidating: vi.fn(),
    isTouched: vi.fn(),
    isDirty: vi.fn(),
    isVisited: vi.fn(),
    touchField: vi.fn(),
    visitField: vi.fn(),
    clearErrors: vi.fn(),
    setValue: vi.fn(),
    setValues: vi.fn(),
    registerField: vi.fn(() => ({ unregister: vi.fn() })),
    notifyFieldHidden: vi.fn(),
    validateSubtree: vi.fn(),
    validateAll: vi.fn(),
  } as any;

  return { parentForm, parentStore, parentState };
}

describe('createProjectedFormRuntime single-projection construction', () => {
  it('constructs an internal projected store from storeProjection when store is omitted', () => {
    const { parentForm, parentStore } = createParentHarness();

    const projected = createProjectedFormRuntime(parentForm, {
      ownerRootPath: 'profile',
      prefixPath: (path) => (path ? `profile.${path}` : 'profile'),
      storeProjection: {
        ownerRootPath: 'profile',
        projectValues() {
          return { alias: 'projected' } as Record<string, unknown>;
        },
      },
    });

    expect(projected.store).toBeDefined();
    expect(projected.store).not.toBe(parentStore);
    expect(projected.store.getState().values).toEqual({ alias: 'projected' });

    projected.store.getFieldState('name');
    expect(parentStore.getFieldState).toHaveBeenCalledWith('profile.name');

    projected.store.setFieldState('name', { touched: true } as any);
    expect(parentStore.setFieldState).toHaveBeenCalledWith('profile.name', { touched: true });

    projected.store.subscribeToPath('name', vi.fn());
    expect(parentStore.subscribeToPath).toHaveBeenCalledWith('profile.name', expect.any(Function));

    projected.store.getPathState('name');
    expect(parentStore.getPathState).toHaveBeenCalledWith('profile.name');
  });

  it('shares one binding across the runtime half and the internally constructed store half', () => {
    const { parentForm, parentStore } = createParentHarness();

    const projected = createProjectedFormRuntime(parentForm, {
      ownerRootPath: 'profile',
      prefixPath: (path) => (path ? `profile.${path}` : 'profile'),
      storeProjection: {
        ownerRootPath: 'profile',
      },
    });

    projected.setValue('name', 'Bob');
    expect(parentForm.setValue).toHaveBeenCalledWith('profile.name', 'Bob');

    projected.setValues({ name: 'Bob', age: 3 });
    expect(parentForm.setValues).toHaveBeenCalledWith({
      'profile.name': 'Bob',
      'profile.age': 3,
    });

    projected.store.setFieldState('name', { touched: true } as any);
    expect(parentStore.setFieldState).toHaveBeenCalledWith('profile.name', { touched: true });

    projected.getFieldState('name');
    expect(parentForm.getFieldState).toHaveBeenCalledWith('profile.name');

    expect(projected.store.getState().values).toEqual({ name: 'Alice' });
    expect(projected.store.getState().fieldStates).toEqual({ name: { touched: true } });
  });

  it('keeps explicit-store behavior identical to the pre-unification contract', () => {
    const { parentForm } = createParentHarness();
    const explicitStore = { id: 'projected-store' } as any;
    const setValue = vi.fn();
    const setValues = vi.fn();

    const projected = createProjectedFormRuntime(parentForm, {
      prefixPath: (path) => (path ? `profile.${path}` : 'profile'),
      store: explicitStore,
      setValue,
      setValues,
    });

    expect(projected.store).toBe(explicitStore);

    projected.setValue('name', 'Bob');
    expect(setValue).toHaveBeenCalledWith('name', 'Bob');
    expect(parentForm.setValue).not.toHaveBeenCalled();

    projected.setValues({ name: 'Bob' });
    expect(setValues).toHaveBeenCalledWith({ name: 'Bob' });

    projected.clearErrors();
    expect(parentForm.clearErrors).not.toHaveBeenCalled();
  });

  it('throws when neither store nor storeProjection is provided', () => {
    const { parentForm } = createParentHarness();

    expect(() =>
      createProjectedFormRuntime(parentForm, {
        prefixPath: (path) => (path ? `profile.${path}` : 'profile'),
      }),
    ).toThrow(/storeProjection/);
  });
});
