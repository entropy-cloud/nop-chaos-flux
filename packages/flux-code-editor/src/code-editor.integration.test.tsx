import React from 'react';
import { beforeAll, describe, expect, it, afterEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { t } from '@nop-chaos/flux-i18n';
import { createSchemaRenderer, createDefaultRegistry } from '@nop-chaos/flux-react';
import { resolveRendererEventContracts, resolveRendererPropContracts } from '@nop-chaos/flux-core';
import type { RendererEnv, SchemaInput } from '@nop-chaos/flux-core';
import { registerBasicRenderers } from '@nop-chaos/flux-renderers-basic';
import { registerFormRenderers } from '@nop-chaos/flux-renderers-form';
import { registerDataRenderers } from '@nop-chaos/flux-renderers-data';
import { codeEditorRendererBindings, codeEditorRendererDefinition } from './index.js';
import { installBindings } from '@nop-chaos/flux-react';
// The code-editor renderer implementation is a lazy chunk (renderer-lazy-loading
// convention): vite-node never settles a dynamic import that is first initiated
// during React render, so preload the chunk before any test mounts the editor.
beforeAll(async () => {
  await import('./code-editor-renderer.js');
});

const env: RendererEnv = {
  fetcher: async <T,>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const registry = createDefaultRegistry();
registerBasicRenderers(registry);
registerFormRenderers(registry);
registerDataRenderers(registry);
installBindings(registry, codeEditorRendererBindings);

const SchemaRenderer = createSchemaRenderer();

function renderCodeEditorSchema(schema: SchemaInput) {
  return render(
    <SchemaRenderer
      schemaUrl="test://flux-code-editor/integration"
      schema={schema}
      env={env}
      registry={registry}
      formulaCompiler={createFormulaCompiler()}
    />,
  );
}

describe('code-editor integration', () => {
  it('renders expression editor with expressionConfig without crashing', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'expression',
              label: 'Expression Editor',
              language: 'expression',
              mode: 'expression',
              autoHeight: true,
              expressionConfig: {
                variables: [
                  { label: 'Name', value: 'data.name', type: 'string' },
                  { label: 'Age', value: 'data.age', type: 'number' },
                  {
                    label: 'Order',
                    value: 'data.order',
                    type: 'object',
                    children: [
                      { label: 'Order ID', value: 'data.order.id', type: 'string' },
                      { label: 'Amount', value: 'data.order.amount', type: 'number' },
                    ],
                  },
                ],
                functions: [
                  {
                    groupName: 'Logic',
                    items: [
                      {
                        name: 'IF',
                        description: 'Conditional',
                        example: 'IF(cond, t, f)',
                        returnType: 'any',
                      },
                    ],
                  },
                ],
                lint: true,
                showFriendlyNames: true,
              },
            },
          ],
        },
      ],
    });

    expect(screen.getByText('Expression Editor')).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('renders SQL editor with sqlConfig without crashing', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'sql',
              label: 'SQL Editor',
              language: 'sql',
              height: 300,
              sqlConfig: {
                tables: [
                  {
                    name: 'users',
                    columns: [
                      { name: 'id', type: 'BIGINT' },
                      { name: 'username', type: 'VARCHAR(64)' },
                    ],
                  },
                ],
                dialect: 'mysql',
              },
            },
          ],
        },
      ],
    });

    expect(screen.getByText('SQL Editor')).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('renders multiple editor variants without crashing', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'jsonEditor',
              label: 'JSON Editor',
              language: 'json',
              height: 200,
            },
            {
              type: 'code-editor',
              name: 'jsEditor',
              label: 'JS Editor',
              language: 'javascript',
              height: 200,
            },
            {
              type: 'code-editor',
              name: 'cssEditor',
              label: 'CSS Editor',
              language: 'css',
              height: 150,
            },
            {
              type: 'code-editor',
              name: 'plainEditor',
              label: 'Plain Text',
              language: 'plaintext',
              height: 100,
            },
          ],
        },
      ],
    });

    expect(screen.getByText('JSON Editor')).toBeTruthy();
    expect(screen.getByText('JS Editor')).toBeTruthy();
    expect(screen.getByText('CSS Editor')).toBeTruthy();
    expect(screen.getByText('Plain Text')).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('renders template mode editor with placeholder containing curly braces', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'templateExpr',
              label: 'Template Mode',
              language: 'expression',
              mode: 'template',
              autoHeight: true,
              placeholder: '{{ user.name }}',
              folding: true,
              options: { tabSize: 2 },
              width: 480,
              expressionConfig: {
                variables: [{ label: 'Name', value: 'data.name', type: 'string' }],
              },
            },
          ],
        },
      ],
    });

    expect(screen.getByText('Template Mode')).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('renders read-only editor with initial value', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'readOnlyCode',
              label: 'Read-Only Viewer',
              language: 'javascript',
              readOnly: true,
              value: 'const greeting = "Hello";',
              lineNumbers: true,
              editorTheme: 'dark',
            },
          ],
        },
      ],
    });

    expect(screen.getByText('Read-Only Viewer')).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('binds validation state to the real CodeMirror content element', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'form',
      name: 'testForm',
      data: {},
      submitAction: {
        action: 'ajax',
        args: { url: '/api/test', method: 'post' },
      },
      body: [
        {
          type: 'code-editor',
          name: 'script',
          label: 'Script',
          language: 'javascript',
          required: true,
          height: 200,
        },
        {
          type: 'button',
          label: 'Submit',
          onClick: { action: 'submitForm' },
        },
      ],
    });

    fireEvent.click(screen.getByText('Submit'));

    const error = await screen.findByRole('alert');
    const content = document.querySelector('.cm-content');

    // Error id is instance-unique (cid-suffixed) — assert the association.
    expect(error.id).toContain('script-');
    expect(content?.getAttribute('aria-describedby')).toBe(error.id);
    expect(content?.getAttribute('aria-errormessage')).toBe(error.id);
    expect(content?.getAttribute('aria-invalid')).toBe('true');
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('renders fullscreen editor with header bar when allowFullscreen is set', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'jsonEditor',
              label: 'JSON Editor',
              language: 'json',
              height: 200,
              allowFullscreen: true,
            },
          ],
        },
      ],
    });

    expect(screen.getByText('JSON Editor')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('flux.codeEditor.enterFullscreen') }));
    expect(screen.getByRole('button', { name: t('flux.codeEditor.exitFullscreen') })).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('accepts anonymous SourceSchema for expression variables without crashing', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'expressionRemote',
              label: 'Expression Remote',
              language: 'expression',
              mode: 'expression',
              autoHeight: true,
              expressionConfig: {
                variables: {
                  type: 'source',
                  formula: [
                    { label: 'Current User', value: 'user.name', type: 'string' },
                    { label: 'Tenant', value: 'tenantId', type: 'string' },
                  ],
                },
              },
            },
          ],
        },
      ],
    });

    expect(document.querySelector('.cm-editor')).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('does not open the snippet trigger when the wrapped field shell is clicked', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'sqlEditor',
              label: 'SQL Editor',
              language: 'sql',
              height: 200,
              sqlConfig: {
                snippets: [
                  {
                    name: 'Current user',
                    template: 'select current_user();',
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const field = screen.getByText('SQL Editor').closest('.nop-field');
    expect(field).toBeTruthy();

    fireEvent.click(field!);

    expect(screen.queryByText('Current user')).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('keeps node-level test metadata on the wrapped field root only', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const view = renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'script',
              label: 'Script',
              language: 'javascript',
              testid: 'code-editor-field',
            },
          ],
        },
      ],
    });

    const fieldRoot = view.container.querySelector('.nop-field[data-testid="code-editor-field"]');
    const editorRoot = view.container.querySelector('.nop-code-editor');
    expect(fieldRoot).toBeTruthy();
    expect(fieldRoot?.getAttribute('data-cid')).toBeTruthy();
    expect(editorRoot).toBeTruthy();
    expect(editorRoot?.getAttribute('data-testid')).toBeNull();
    expect(editorRoot?.getAttribute('data-cid')).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('publishes code-editor prop and event contracts for authoring discovery', () => {
    expect(codeEditorRendererDefinition.sourcePackage).toBe('@nop-chaos/flux-code-editor');
    expect(resolveRendererPropContracts(codeEditorRendererDefinition).language?.required).toBe(true);
    expect(resolveRendererEventContracts(codeEditorRendererDefinition).onChange?.payload).toEqual({
      kind: 'string',
    });
  });

  it('localizes variable-panel action labels', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'testForm',
          body: [
            {
              type: 'code-editor',
              name: 'sqlEditor',
              label: 'SQL Editor',
              language: 'sql',
              sqlConfig: {
                variablePanel: {
                  enabled: true,
                  variables: [{ label: 'Tenant', value: 'tenantId' }],
                },
              },
            },
          ],
        },
      ],
    });

    expect(screen.getByLabelText(t('flux.codeEditor.copyToClipboard'))).toBeTruthy();
    expect(screen.getByLabelText(t('flux.codeEditor.insertAtCursor'))).toBeTruthy();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('syncs editorTheme with host document.documentElement[data-mode] when editorTheme prop is unset (P1-MA3.3-005)', async () => {
    const prevMode = document.documentElement.dataset.mode;
    try {
      document.documentElement.dataset.mode = 'dark';
      const view = renderCodeEditorSchema({
        type: 'page',
        body: [
          {
            type: 'form',
            name: 'themeForm',
            body: [
              {
                type: 'code-editor',
                name: 'autoThemed',
                label: 'Auto Themed',
                language: 'javascript',
              },
              {
                type: 'code-editor',
                name: 'forcedLight',
                label: 'Forced Light',
                language: 'javascript',
                editorTheme: 'light',
              },
              {
                type: 'code-editor',
                name: 'autoColorize',
                label: 'Auto Colorize',
                language: 'json',
                colorize: true,
                value: '{"ok": true}',
              },
            ],
          },
        ],
      });

      const editors = view.container.querySelectorAll('.nop-code-editor');
      expect(editors[0]?.getAttribute('data-theme')).toBe('dark');
      expect(editors[1]?.getAttribute('data-theme')).toBe('light');
      expect(editors[2]?.getAttribute('data-theme')).toBe('dark');

      act(() => {
        document.documentElement.dataset.mode = 'light';
      });
      await waitFor(() => {
        expect(editors[0]?.getAttribute('data-theme')).toBe('light');
        expect(editors[2]?.getAttribute('data-theme')).toBe('light');
      });
    } finally {
      if (prevMode === undefined) {
        delete document.documentElement.dataset.mode;
      } else {
        document.documentElement.dataset.mode = prevMode;
      }
    }
  });

  it('sets dialog semantics and content slot in fullscreen mode (P1-MA3.3-009)', () => {
    const view = renderCodeEditorSchema({
      type: 'page',
      body: [
        {
          type: 'form',
          name: 'fsForm',
          body: [
            {
              type: 'code-editor',
              name: 'jsonEditor',
              label: 'JSON Editor',
              language: 'json',
              height: 200,
              allowFullscreen: true,
            },
          ],
        },
      ],
    });

    const editorRoot = view.container.querySelector('.nop-code-editor');
    expect(editorRoot?.getAttribute('role')).toBeNull();
    expect(editorRoot?.querySelector('[data-slot="code-editor-content"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: t('flux.codeEditor.enterFullscreen') }));
    expect(editorRoot?.getAttribute('data-fullscreen')).toBe('true');
    expect(editorRoot?.getAttribute('role')).toBe('dialog');
    expect(editorRoot?.getAttribute('aria-modal')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(editorRoot?.getAttribute('data-fullscreen')).toBeNull();
    expect(editorRoot?.getAttribute('role')).toBeNull();
  });

});
