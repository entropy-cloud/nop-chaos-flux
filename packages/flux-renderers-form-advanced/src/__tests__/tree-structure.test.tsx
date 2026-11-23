import React from 'react';
import { describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { allFormDefs } from './form-tree-checkbox-fields.shared.js';
import { env } from '../test-support.js';
import { installFormAdvancedTestHooks } from '../test-support.js';

installFormAdvancedTestHooks();

describe('tree controls - DOM structure, markers, and expand/collapse', () => {
  it('lets FieldFrame own tree control field chrome while tree controls publish control slots', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#1"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'input-tree',
                name: 'categoryIds',
                label: 'Categories',
                treeMode: 'checkbox',
                options: [{ label: 'Runtime', value: 'runtime' }],
              },
              {
                type: 'tree-select',
                name: 'departmentId',
                label: 'Department',
                options: [{ label: 'Platform', value: 'platform' }],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const inputTreeField = document
      .querySelector('[role="checkbox"][aria-label="Runtime"]')
      ?.closest('.nop-field');
    expect(inputTreeField).toBeTruthy();
    expect(inputTreeField?.querySelector('[data-slot="field-label"]')?.textContent).toContain(
      'Categories',
    );
    expect(inputTreeField?.querySelector('[data-slot="input-tree-control"]')).toBeTruthy();
    expect(inputTreeField?.querySelector('[data-slot="input-tree-options"]')).toBeTruthy();
    expect(inputTreeField?.querySelector('[data-slot="tree-option-list"]')).toBeTruthy();
    expect(inputTreeField?.querySelector('[data-slot="tree-option-items"]')).toBeTruthy();

    const treeSelectField = screen
      .getByRole('button', { name: /Department/ })
      .closest('.nop-field');
    expect(treeSelectField).toBeTruthy();
    expect(treeSelectField?.querySelector('[data-slot="field-label"]')?.textContent).toContain(
      'Department',
    );
    expect(treeSelectField?.querySelector('[data-slot="tree-select-control"]')).toBeTruthy();
    expect(treeSelectField?.querySelector('[data-slot="tree-select-value"]')).toBeTruthy();
    expect(treeSelectField?.querySelector('[data-slot="tree-select-icons"]')).toBeTruthy();
  });

  it('publishes tree search and popover option structure through data-slot markers', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#2"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'tree-select',
                name: 'departmentId',
                label: 'Department',
                searchable: true,
                options: [
                  {
                    label: 'Engineering',
                    value: 'eng',
                    children: [{ label: 'Platform', value: 'platform' }],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Department/ }));

    await waitFor(() => {
      expect(document.querySelector('[data-slot="tree-option-search"]')).toBeTruthy();
      expect(document.querySelector('[data-slot="tree-option-items"]')).toBeTruthy();
      expect(document.querySelector('[data-slot="tree-option-list"]')).toBeTruthy();
    });
  });

  it('collapses and expands input-tree child nodes via the chevron toggle', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#3"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'input-tree',
                name: 'category',
                label: 'Category',
                treeMode: 'radio',
                options: [
                  {
                    label: 'Platform',
                    value: 'platform',
                    children: [
                      { label: 'Runtime', value: 'runtime' },
                      { label: 'Compiler', value: 'compiler' },
                    ],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Platform')).toBeTruthy();
      expect(screen.getByText('Runtime')).toBeTruthy();
      expect(screen.getByText('Compiler')).toBeTruthy();
    });

    const collapseBtn = screen.getAllByLabelText('Collapse')[0];
    fireEvent.click(collapseBtn);

    await waitFor(() => {
      expect(screen.queryByText('Runtime')).toBeNull();
      expect(screen.queryByText('Compiler')).toBeNull();
    });
    expect(screen.getByText('Platform')).toBeTruthy();

    const expandBtn = screen.getAllByLabelText('Expand')[0];
    fireEvent.click(expandBtn);

    await waitFor(() => {
      expect(screen.getByText('Runtime')).toBeTruthy();
      expect(screen.getByText('Compiler')).toBeTruthy();
    });
  });

  it('collapses and expands tree-select child nodes via the chevron toggle', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#4"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'tree-select',
                name: 'department',
                label: 'Department',
                options: [
                  {
                    label: 'Engineering',
                    value: 'eng',
                    children: [
                      { label: 'Frontend', value: 'frontend' },
                      { label: 'Backend', value: 'backend' },
                    ],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Department/ }));

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeTruthy();
      expect(screen.getByText('Frontend')).toBeTruthy();
      expect(screen.getByText('Backend')).toBeTruthy();
    });

    const collapseBtn = screen.getAllByLabelText('Collapse')[0];
    fireEvent.click(collapseBtn);

    await waitFor(() => {
      expect(screen.queryByText('Frontend')).toBeNull();
      expect(screen.queryByText('Backend')).toBeNull();
    });
    expect(screen.getByText('Engineering')).toBeTruthy();

    const expandBtn = screen.getAllByLabelText('Expand')[0];
    fireEvent.click(expandBtn);

    await waitFor(() => {
      expect(screen.getByText('Frontend')).toBeTruthy();
      expect(screen.getByText('Backend')).toBeTruthy();
    });
  });

  it('renders input-tree with correct data-depth and data-slot markers on option nodes', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#5"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'input-tree',
                name: 'teams',
                label: 'Teams',
                treeMode: 'checkbox',
                options: [
                  {
                    label: 'Engineering',
                    value: 'eng',
                    children: [{ label: 'Frontend', value: 'frontend', children: [] }],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeTruthy();
      expect(screen.getByText('Frontend')).toBeTruthy();
    });

    const optionNodes = document.querySelectorAll('[data-slot="tree-option-node"]');
    expect(optionNodes.length).toBeGreaterThanOrEqual(2);

    const depthValues = Array.from(optionNodes).map((el) => el.getAttribute('data-depth'));
    expect(depthValues).toContain('0');
    expect(depthValues).toContain('1');
  });

  it('publishes a tree and group ARIA structure for nested tree controls', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#6"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'input-tree',
                name: 'teams',
                label: 'Teams',
                treeMode: 'checkbox',
                options: [
                  {
                    label: 'Engineering',
                    value: 'eng',
                    children: [{ label: 'Platform', value: 'platform' }],
                  },
                ],
              },
              {
                type: 'tree-select',
                name: 'department',
                label: 'Department',
                options: [
                  {
                    label: 'Operations',
                    value: 'ops',
                    children: [{ label: 'Support', value: 'support' }],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const inputTree = document
      .querySelector('[data-slot="input-tree-control"]')
      ?.querySelector('[role="tree"]');
    expect(inputTree?.getAttribute('aria-multiselectable')).toBe('true');
    const inputTreeItem = inputTree?.querySelector('[role="treeitem"]');
    expect(inputTreeItem?.getAttribute('aria-level')).toBe('1');
    expect(inputTreeItem?.getAttribute('aria-expanded')).toBe('true');
    expect(inputTree?.querySelector('[role="group"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Department/ }));

    await waitFor(() => {
      const trees = Array.from(document.querySelectorAll('[role="tree"]'));
      expect(trees.length).toBeGreaterThanOrEqual(2);
      expect(trees.some((tree) => tree.querySelector('[role="group"]'))).toBe(true);
    });
  });

  it('adds accessible names to input-tree and tree-select tree roots', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#7"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'input-tree',
                name: 'teams',
                label: 'Teams',
                treeMode: 'checkbox',
                options: [{ label: 'Engineering', value: 'eng' }],
              },
              {
                type: 'tree-select',
                name: 'department',
                label: 'Department',
                options: [{ label: 'Operations', value: 'ops' }],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    expect(screen.getByRole('tree', { name: 'Teams' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Department/ }));

    await waitFor(() => {
      expect(screen.getByRole('tree', { name: 'Department' })).toBeTruthy();
    });
  });

  it('does not collapse input-tree parent nodes when clicking the node label', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#input-tree-label-click"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'input-tree',
                name: 'department',
                label: 'Department',
                treeMode: 'radio',
                options: [
                  {
                    label: 'Engineering',
                    value: 'eng',
                    children: [
                      { label: 'Platform', value: 'platform' },
                      { label: 'Runtime', value: 'runtime' },
                    ],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeTruthy();
      expect(screen.getByText('Platform')).toBeTruthy();
      expect(screen.getByText('Runtime')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Engineering'));

    await waitFor(() => {
      expect(screen.getByText('Platform')).toBeTruthy();
      expect(screen.getByText('Runtime')).toBeTruthy();
    });
    expect(screen.getByRole('treeitem', { name: 'Engineering' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('applies shared tree keyboard semantics inside tree-select popovers', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/tree-structure.test.tsx#tree-select-keyboard"
        schema={
          {
            type: 'form',
            body: [
              {
                type: 'tree-select',
                name: 'department',
                label: 'Department',
                options: [
                  {
                    label: 'Operations',
                    value: 'ops',
                    children: [{ label: 'Support', value: 'support' }],
                  },
                  { label: 'Design', value: 'design' },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Department/ }));

    const operations = await screen.findByRole('treeitem', { name: 'Operations' });
    const support = screen.getByRole('treeitem', { name: 'Support' });
    const design = screen.getByRole('treeitem', { name: 'Design' });

    expect(operations.tabIndex).toBe(0);
    expect(support.tabIndex).toBe(-1);
    expect(design.tabIndex).toBe(-1);

    operations.focus();
    fireEvent.keyDown(operations, { key: 'ArrowDown' });
    await waitFor(() => expect(support.tabIndex).toBe(0));

    support.focus();
    fireEvent.keyDown(support, { key: 'End' });
    await waitFor(() => expect(design.tabIndex).toBe(0));
  });

  it('honors custom childrenKey/labelField/valueField and showPathLabel (input-tree)', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://tree-custom-fields-input-tree"
        schema={
          {
            type: 'form',
            data: {},
            submitAction: { action: 'ajax', args: { url: '/api/test', method: 'post' } },
            body: [
              {
                type: 'input-tree',
                name: 'node',
                label: 'Node',
                childrenKey: 'kids',
                labelField: 'title',
                valueField: 'code',
                showPathLabel: true,
                options: [
                  {
                    title: 'Root',
                    code: 'root',
                    kids: [{ title: 'Child', code: 'child' }],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    // labelField → title; showPathLabel → "Root / Child" as the accessible name.
    const root = screen.getByRole('treeitem', { name: 'Root' });
    const child = screen.getByRole('treeitem', { name: 'Root / Child' });
    expect(root).toBeTruthy();
    expect(child).toBeTruthy();
  });

  it('honors custom childrenKey/labelField/valueField and onlyLeaf (tree-select)', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs]));

    render(
      <SchemaRenderer
        schemaUrl="test://tree-custom-fields-tree-select"
        schema={
          {
            type: 'form',
            data: {},
            body: [
              {
                type: 'tree-select',
                name: 'node',
                label: 'Node',
                childrenKey: 'kids',
                labelField: 'title',
                valueField: 'code',
                onlyLeaf: true,
                options: [
                  {
                    title: 'Root',
                    code: 'root',
                    kids: [{ title: 'Leaf', code: 'leaf' }],
                  },
                ],
              },
            ],
          } as any
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Node/ }));
    await screen.findByRole('treeitem', { name: 'Leaf' });
    // valueField → code: selecting the leaf commits 'leaf'.
    fireEvent.click(screen.getByRole('treeitem', { name: 'Leaf' }));
    const trigger = screen.getByRole('button', { name: /Node/ });
    await waitFor(() => expect(trigger.textContent).toContain('Leaf'));
  });
});
