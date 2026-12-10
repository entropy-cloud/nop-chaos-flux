import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { REPORT_FIELD_DRAG_MIME, ReportFieldPanel } from './report-field-panel.js';

const fieldSources = [
  {
    id: 'orders',
    label: 'Orders',
    groups: [
      {
        id: 'basic',
        label: 'Basic',
        expanded: true,
        fields: [{ id: 'orderId', label: 'Order ID', path: 'orders.orderId', fieldType: 'number' }],
      },
    ],
  },
] as any;

describe('ReportFieldPanel public component', () => {
  it('exposes a keyboard-accessible insert path without assigning button semantics to drag items', () => {
    cleanup();
    resetFluxI18n();
    initFluxI18n();

    const onFieldInsert = vi.fn();

    render(
      <ReportFieldPanel
        fieldSources={fieldSources}
        onFieldDragStart={vi.fn()}
        onFieldInsert={onFieldInsert}
        canInsertField={() => true}
      />,
    );

    const item = document.querySelector('[data-slot="report-field-panel-item"]');
    expect(item?.getAttribute('role')).toBeNull();

    const insertButton = screen.getByRole('button', {
      name: '将字段 Order ID 插入到当前选择',
    });
    fireEvent.click(insertButton);

    expect(onFieldInsert).toHaveBeenCalledWith('orders', 'orderId', 'Order ID');
  });

  it('disables insert when no supported insert target exists', () => {
    cleanup();
    resetFluxI18n();
    initFluxI18n();

    render(
      <ReportFieldPanel
        fieldSources={fieldSources}
        onFieldDragStart={vi.fn()}
        onFieldInsert={vi.fn()}
        canInsertField={() => false}
      />,
    );

    const insertButton = screen.getByRole('button', { name: '将字段 Order ID 插入到当前选择' });
    expect(insertButton.hasAttribute('disabled')).toBe(true);
    expect(insertButton.getAttribute('title')).toBe('请先在表格中选中单元格');
    expect(insertButton.getAttribute('aria-describedby')).toBe(
      'report-field-insert-disabled-reason',
    );
    expect(document.getElementById('report-field-insert-disabled-reason')?.textContent).toBe(
      '请先在表格中选中单元格',
    );
  });

  it('writes the canonical field drag payload without exposing button semantics', () => {
    cleanup();
    resetFluxI18n();
    initFluxI18n();

    const onFieldDragStart = vi.fn();
    const setData = vi.fn();
    const dataTransfer = {
      effectAllowed: 'all',
      setData,
    } as unknown as DataTransfer;

    render(
      <ReportFieldPanel
        fieldSources={fieldSources}
        onFieldDragStart={onFieldDragStart}
        onFieldInsert={vi.fn()}
        canInsertField={() => true}
      />,
    );

    const dragHandle = document.querySelector('[data-slot="report-field-panel-drag-handle"]');
    expect(dragHandle?.getAttribute('role')).toBeNull();

    fireEvent.dragStart(dragHandle as Element, { dataTransfer });

    expect(onFieldDragStart).toHaveBeenCalledWith('orders', 'orderId', 'Order ID');
    expect(setData).toHaveBeenCalledWith(
      REPORT_FIELD_DRAG_MIME,
      JSON.stringify({
        type: 'number',
        sourceId: 'orders',
        fieldId: 'orderId',
        label: 'Order ID',
        data: {
          id: 'orderId',
          label: 'Order ID',
          path: 'orders.orderId',
          fieldType: 'number',
        },
      }),
    );
  });

  it('keeps matched search results visible and omits unmatched sources when filtering (arm5 P1-MA1.5-013)', () => {
    cleanup();
    resetFluxI18n();
    initFluxI18n();

    const multiSources = [
      ...fieldSources,
      {
        id: 'customers',
        label: 'Customers',
        groups: [
          {
            id: 'profile',
            label: 'Profile',
            expanded: true,
            fields: [
              { id: 'customerName', label: 'Customer Name', path: 'customers.name', fieldType: 'string' },
            ],
          },
        ],
      },
    ] as any;

    render(
      <ReportFieldPanel
        fieldSources={multiSources}
        onFieldDragStart={vi.fn()}
        onFieldInsert={vi.fn()}
        canInsertField={() => true}
      />,
    );

    const searchInput = screen.getByTestId('report-field-search');
    fireEvent.change(searchInput, { target: { value: 'Order' } });

    const renderedSources = Array.from(
      document.querySelectorAll('[data-slot="report-field-panel-source"]'),
    );
    expect(renderedSources).toHaveLength(1);
    expect(renderedSources[0].className).not.toContain('hidden');
    expect(screen.getByText('Order ID')).toBeTruthy();
    expect(screen.queryByText('Customer Name')).toBeNull();
    expect(screen.queryByTestId('report-field-empty')).toBeNull();

    // Non-matching query displays empty state and renders zero source containers
    fireEvent.change(searchInput, { target: { value: 'does-not-exist' } });
    expect(screen.getByTestId('report-field-empty')).toBeTruthy();
    expect(document.querySelectorAll('[data-slot="report-field-panel-source"]')).toHaveLength(0);
  });
});
