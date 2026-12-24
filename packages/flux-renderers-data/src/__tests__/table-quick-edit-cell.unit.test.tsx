import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initFluxI18n, resetFluxI18n, t } from '@nop-chaos/flux-i18n';
import { RuntimeContext, ScopeContext } from '@nop-chaos/flux-react';
import { withProjectExtension } from './projected-scope-fixture.js';
import {
  resolveTableQuickEditConfig,
  TableQuickEditCell,
} from '../table-renderer/table-quick-edit-cell.js';

function createRowScope(record: Record<string, unknown>, index = 0) {
  const state: Record<string, unknown> = { ...record, $slot: { record: { ...record }, index } };
  function getSlotRecord() {
    const slot = state.$slot as { record: Record<string, unknown> } | undefined;
    return slot?.record ?? {};
  }
  return withProjectExtension({
    get(path: string) {
      if (path === '$slot.record') return getSlotRecord();
      if (path === '$slot') return state.$slot;
      return state[path];
    },
    has(path: string) {
      return path in state;
    },
    update(path: string, value: unknown) {
      if (path === '$slot.record' && value && typeof value === 'object') {
        const newRecord = value as Record<string, unknown>;
        state.$slot = { ...(state.$slot as object), record: newRecord } as any;
        return;
      }
      state[path] = value;
    },
    merge(data: Record<string, unknown>) {
      const { $slot, ...fields } = data;
      Object.assign(state, fields);
      if ($slot) {
        state.$slot = $slot;
      }
    },
    readVisible() {
      return { ...state };
    },
    readOwn() {
      return { ...state };
    },
    materializeVisible() {
      return { ...state };
    },
  } as unknown as Record<string, unknown>);
}

function createHelpers() {
  return {
    dispatch: vi.fn(async () => ({ ok: true })),
  } as any;
}

function wrapWithProviders(ui: React.ReactNode, rowScope: any) {
  return (
    <RuntimeContext.Provider value={{ env: { notify: vi.fn() } } as any}>
      <ScopeContext.Provider value={rowScope}>{ui}</ScopeContext.Provider>
    </RuntimeContext.Provider>
  );
}

function renderCell(overrides: Record<string, unknown> = {}) {
  const helpers = (overrides.helpers as any) ?? createHelpers();
  const regions = (overrides.regions as any) ?? helpers.regions ?? {};
  const rowScope = createRowScope({ name: 'Alice' });
  const props = {
    column: { name: 'name', label: 'Name', quickEdit: true },
    rowScope,
    record: { name: 'Alice' },
    helpers,
    regions,
    quickSaveAction: { action: 'save' },
    ...overrides,
  };

  return {
    helpers,
    rowScope,
    props,
    ...render(wrapWithProviders(React.createElement(TableQuickEditCell, props as never), rowScope as never)),
  };
}

describe('resolveTableQuickEditConfig', () => {
  it('returns expected inline/dialog configs and rejects nameless inline edits without body', () => {
    expect(resolveTableQuickEditConfig({ type: 'text', name: 'title', quickEdit: true })).toEqual({
      mode: 'inline',
      saveImmediately: false,
    });
    expect(resolveTableQuickEditConfig({ type: 'text', quickEdit: true })).toBeUndefined();
    expect(
      resolveTableQuickEditConfig({ type: 'text', quickEdit: { saveImmediately: true } }),
    ).toBeUndefined();
    expect(
      resolveTableQuickEditConfig({
        type: 'text',
        name: 'title',
        quickEdit: { mode: 'dialog', saveImmediately: true },
      }),
    ).toEqual({
      mode: 'dialog',
      saveImmediately: true,
      body: undefined,
    });
    expect(
      resolveTableQuickEditConfig({ type: 'text', quickEdit: { body: { type: 'input-text' } } }),
    ).toEqual({
      mode: 'inline',
      saveImmediately: false,
    });
    expect(resolveTableQuickEditConfig({ type: 'text', quickEdit: undefined })).toBeUndefined();
  });
});

describe('TableQuickEditCell', () => {
  beforeEach(() => {
    cleanup();
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  });

  it('renders inline input, saves changed values, and skips save when not dirty or action missing', async () => {
    const { helpers, rowScope, rerender } = renderCell();
    const input = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: t('flux.common.save') });

    expect(input.value).toBe('Alice');
    expect(saveButton.hasAttribute('disabled')).toBe(true);
    expect(rowScope.get('name')).toBe('Alice');

    fireEvent.change(input, { target: { value: 'Alicia' } });
    expect(saveButton.hasAttribute('disabled')).toBe(false);
    expect(rowScope.get('name')).toBe('Alice');

    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(helpers.dispatch).toHaveBeenCalledTimes(1);
    });
    expect(rowScope.get('name')).toBe('Alicia');

    rerender(
      wrapWithProviders(
        <TableQuickEditCell
          column={{ type: 'text', name: 'name', label: 'Name', quickEdit: true }}
          rowScope={rowScope}
          record={{ name: 'Bob' }}
          helpers={helpers}
          regions={{}}
          quickSaveAction={undefined}
        />,
        rowScope,
      ),
    );
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Bob');
  });

  it('auto-saves on blur, but ignores focus transitions inside the editor container', async () => {
    const { helpers } = renderCell({
      column: { name: 'name', label: 'Name', quickEdit: { saveImmediately: true } },
    });
    const input = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    const wrapper = document.querySelector('[data-slot="table-quick-edit"]') as HTMLElement;
    const insideButton = document.createElement('button');
    wrapper.appendChild(insideButton);

    fireEvent.change(input, { target: { value: 'Alicia' } });
    fireEvent.blur(input, { relatedTarget: insideButton });
    expect(helpers.dispatch).toHaveBeenCalledTimes(0);

    fireEvent.blur(input);
    await waitFor(() => {
      expect(helpers.dispatch).toHaveBeenCalledTimes(1);
    });
  });

  it('shows visible saving feedback for inline quick-edit while save is in flight', async () => {
    let resolveSave: (() => void) | undefined;
    const helpers = createHelpers();
    helpers.dispatch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = () => resolve({ ok: true });
        }),
    );
    renderCell({ helpers });

    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Alicia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getAllByText('Saving...').length).toBeGreaterThan(0);
      expect(document.querySelector('[data-slot="table-quick-edit-saving"]')).toBeTruthy();
    });

    resolveSave?.();
    await waitFor(() => expect(screen.queryByText('Saving...')).toBeNull());
  });

  it('renders custom inline body and tracks dirty state through change capture', async () => {
    const { rowScope } = renderCell({
      column: {
        name: 'name',
        label: 'Name',
        quickEdit: {},
        quickEditBodyRegionKey: 'quickBody',
      },
      regions: {
        quickBody: {
          render: (options: any) => (
            <input
              aria-label="Custom body"
              defaultValue={String(options?.scope.get('name') ?? '')}
              onChange={(event) => options?.scope.update('name', event.target.value)}
            />
          ),
        },
      },
    });

    const customInput = screen.getByRole('textbox', { name: 'Custom body' }) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: t('flux.common.save') });
    expect(saveButton.hasAttribute('disabled')).toBe(true);
    expect(rowScope.get('name')).toBe('Alice');

    fireEvent.change(customInput, { target: { value: 'changed' } });
    expect(saveButton.hasAttribute('disabled')).toBe(false);
    expect(rowScope.get('name')).toBe('Alice');

    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: t('flux.common.save') })).toBeTruthy();
    });
    expect(rowScope.get('name')).toBe('changed');
  });

  it('renders compiled quickEdit body regions when quickEditBodyRegionKey is provided', async () => {
    const regionRender = vi.fn(() => <input aria-label="Region body" defaultValue="Alice" />);
    const helpers = {
      ...createHelpers(),
      regions: {
        quickBody: { render: regionRender },
      },
    } as any;

    renderCell({
      column: {
        label: 'Name',
        quickEdit: { saveImmediately: false },
        quickEditBodyRegionKey: 'quickBody',
      },
      helpers,
    });

    expect(screen.getByRole('textbox', { name: 'Region body' })).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Region body' }), {
      target: { value: 'Changed' },
    });

    await waitFor(() => {
      expect(regionRender).toHaveBeenCalledWith(
        expect.objectContaining({
          scope: expect.anything(),
          pathSuffix: 'quickEdit.custom',
        }),
      );
    });
  });

  it('handles dialog open, close, cancel restore, and save branches', async () => {
    const { helpers, rowScope } = renderCell({
      column: {
        name: 'name',
        label: 'Edit Name',
        quickEdit: { mode: 'dialog' },
        quickEditBodyRegionKey: 'dialogBody',
      },
      regions: {
        dialogBody: {
          render: (options: any) => (
            <input
              aria-label="Dialog body"
              defaultValue={String(options?.scope.get('name') ?? '')}
              onChange={(event) => options?.scope.update('name', event.target.value)}
            />
          ),
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
    expect(screen.getAllByText('Edit Name').length).toBeGreaterThan(0);
    expect(rowScope.get('name')).toBe('Alice');

    const body = screen.getByLabelText('Dialog body');
    fireEvent.change(body, { target: { value: 'changed' } });
    const dialog = screen.getByRole('dialog');
    const closeButton = dialog.querySelector('[data-slot="dialog-footer"] [data-slot="button"]');
    expect(closeButton).toBeTruthy();
    fireEvent.click(closeButton as HTMLButtonElement);
    expect(rowScope.get('name')).toBe('Alice');

    fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
    fireEvent.change(screen.getByLabelText('Dialog body'), { target: { value: 'changed-again' } });
    const saveButton = screen.getByRole('button', { name: t('flux.common.save') });
    expect(saveButton.hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: t('flux.common.save') }));
    await waitFor(() => {
      expect(helpers.dispatch).toHaveBeenCalledTimes(1);
    });
  });

  it('shows visible saving feedback for dialog quick-edit while save is in flight', async () => {
    let resolveSave: (() => void) | undefined;
    const helpers = createHelpers();
    helpers.dispatch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = () => resolve({ ok: true });
        }),
    );

    renderCell({
      helpers,
      column: {
        name: 'name',
        label: 'Edit Name',
        quickEdit: { mode: 'dialog' },
        quickEditBodyRegionKey: 'dialogBody',
      },
      regions: {
        dialogBody: {
          render: (options: any) => (
            <input
              aria-label="Dialog body"
              defaultValue={String(options?.scope.get('name') ?? '')}
              onChange={(event) => options?.scope.update('name', event.target.value)}
            />
          ),
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Name' }));
    fireEvent.change(screen.getByLabelText('Dialog body'), { target: { value: 'changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getAllByText('Saving...').length).toBeGreaterThan(0);
      expect(document.querySelector('[data-slot="table-quick-edit-saving"]')).toBeTruthy();
    });

    resolveSave?.();
    await waitFor(() => expect(screen.queryByText('Saving...')).toBeNull());
  });
});
