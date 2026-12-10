import { cleanup, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

/**
 * 控制列居中回归（SEL-C1 / SEQ-C1）：
 * - 选择列 header / body checkbox 必须水平居中（cell `text-center` + checkbox `mx-auto`）
 * - 序号列（type:'index'）表头默认居中，与 body 的 text-center 对齐
 * 注：jsdom 无布局引擎，此处锁定类契约；真实像素居中由真机 e2e 复核。
 */
describe('table control column centering', () => {
  it('centers the header and body selection checkbox', () => {
    cleanup();
    const SchemaRenderer = createDataSchemaRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/table-selection-centering"
        schema={{
          type: 'page',
          body: [
            {
              type: 'table',
              id: 'selection-table',
              rowSelection: { type: 'checkbox' },
              source: [{ name: 'Alice' }, { name: 'Bob' }],
              columns: [{ name: 'name', label: '姓名' }],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const headerCell = container.querySelector('[data-slot="table-select-column"]');
    expect(headerCell?.classList.contains('text-center')).toBe(true);
    // Vertical centering stays on the shared TableHead contract.
    expect(headerCell?.classList.contains('align-middle')).toBe(true);
    const headerCheckbox = headerCell?.querySelector('[role="checkbox"]');
    expect(headerCheckbox?.classList.contains('mx-auto')).toBe(true);

    const bodyCell = container.querySelector('[data-slot="table-select-cell"]');
    expect(bodyCell?.classList.contains('text-center')).toBe(true);
    const bodyCheckbox = bodyCell?.querySelector('[role="checkbox"]');
    expect(bodyCheckbox?.classList.contains('mx-auto')).toBe(true);
  });

  it('centers the index column header like its body cells', () => {
    cleanup();
    const SchemaRenderer = createDataSchemaRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/table-index-header-centering"
        schema={{
          type: 'page',
          body: [
            {
              type: 'table',
              id: 'index-table',
              source: [{ name: 'Alice' }],
              columns: [
                { type: 'index', name: 'index', label: '序号' },
                { name: 'name', label: '姓名' },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const headerCells = Array.from(container.querySelectorAll('thead th'));
    const indexHeader = headerCells.find((th) => th.textContent?.includes('序号'));
    expect(indexHeader).toBeTruthy();
    expect(indexHeader?.classList.contains('text-center')).toBe(true);

    const bodyIndexCell = container.querySelector('[data-slot="table-index-cell"]');
    expect(bodyIndexCell?.classList.contains('text-center')).toBe(true);
  });

  it('centers the select-all checkbox in the nested (grouped) header branch too', () => {
    cleanup();
    const SchemaRenderer = createDataSchemaRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/table-selection-centering-nested"
        schema={{
          type: 'page',
          body: [
            {
              type: 'table',
              id: 'nested-selection-table',
              rowSelection: { type: 'checkbox' },
              source: [{ a: 1, b: 2 }],
              columns: [
                {
                  label: '分组',
                  children: [
                    { name: 'a', label: 'A' },
                    { name: 'b', label: 'B' },
                  ],
                },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const headerCells = container.querySelectorAll('[data-slot="table-select-column"]');
    // Nested header renders the selection cell inside the grouped header row.
    expect(headerCells.length).toBeGreaterThan(0);
    const last = headerCells[headerCells.length - 1];
    expect(last.classList.contains('text-center')).toBe(true);
    expect(last.querySelector('[role="checkbox"]')?.classList.contains('mx-auto')).toBe(true);
  });

  it('keeps explicit headerAlign overrides authoritative over the index default', () => {
    cleanup();
    const SchemaRenderer = createDataSchemaRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/table-index-header-align-override"
        schema={{
          type: 'page',
          body: [
            {
              type: 'table',
              id: 'index-align-table',
              source: [{ name: 'Alice' }],
              columns: [
                { type: 'index', name: 'index', label: '序号', headerAlign: 'right' },
                { name: 'name', label: '姓名' },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const headerCells = Array.from(container.querySelectorAll('thead th'));
    const indexHeader = headerCells.find((th) => th.textContent?.includes('序号'));
    expect(indexHeader?.classList.contains('text-right')).toBe(true);
    expect(indexHeader?.classList.contains('text-center')).toBe(false);
  });

  it('honors an explicit headerAlign left override on the index column', () => {
    cleanup();
    const SchemaRenderer = createDataSchemaRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/table-index-header-align-left"
        schema={{
          type: 'page',
          body: [
            {
              type: 'table',
              id: 'index-align-left-table',
              source: [{ name: 'Alice' }],
              columns: [
                { type: 'index', name: 'index', label: '序号', headerAlign: 'left' },
                { name: 'name', label: '姓名' },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const headerCells = Array.from(container.querySelectorAll('thead th'));
    const indexHeader = headerCells.find((th) => th.textContent?.includes('序号'));
    expect(indexHeader?.classList.contains('text-left')).toBe(true);
    expect(indexHeader?.classList.contains('text-center')).toBe(false);
  });
});
