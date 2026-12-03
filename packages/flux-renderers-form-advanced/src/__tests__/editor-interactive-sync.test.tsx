import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resetFluxI18n, initFluxI18n } from '@nop-chaos/flux-i18n';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { buttonRenderer, formulaCompiler, makeCapturingFetcher } from '../test-support.js';
import { formAdvancedRendererBindings } from '../index.js';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { installFormAdvancedTestHooks } from '../test-support.js';

installFormAdvancedTestHooks();

beforeEach(() => {
  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
});

afterEach(() => {
  cleanup();
  resetFluxI18n();
});

const noopEnv: RendererEnv = {
  fetcher: async function <T>() {
    return { status: 0, data: null as T };
  },
  notify: () => undefined,
};

/**
 * G2-R3-视角3-02 (V12e plan 487 Phase 1, proof-first): the editor readOnly
 * sync effect compared/deps-ed on the SCHEMA readOnly flag only. When the
 * merged readOnly flips via the interactive channel (schema `disabled`
 * resolving true at runtime — presentation.interactive → false), the effect
 * never re-ran and the TipTap editor stayed editable even though the field
 * was disabled (handlers.onChange no-ops; typed content silently dropped).
 */
describe('editor — interactive flip syncs editable state (G2-R3-视角3-02)', () => {
  it('a runtime disabled flip makes the editor content non-editable', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([
      ...formRendererBindings,
      ...formAdvancedRendererBindings,
      buttonRenderer,
    ]));
    render(
      <SchemaRenderer
        schemaUrl="test://editor-interactive-sync"
        schema={
          {
            type: 'form',
            id: 'editor-lock-form',
            data: { locked: false, doc: '<p>editable text</p>' },
            body: [
              { type: 'editor', name: 'doc', label: 'doc', disabled: '${locked}' },
              {
                type: 'button',
                label: 'Lock',
                onClick: {
                  action: 'setValue',
                  args: { path: 'locked', value: true },
                },
              },
            ],
          } as never
        }
        env={noopEnv}
        formulaCompiler={formulaCompiler}
      />,
    );

    const content = document.querySelector('[data-testid="editor-content"]') as HTMLElement;
    expect(content).toBeTruthy();
    await waitFor(() => expect(content.textContent).toContain('editable text'));

    // Baseline: editable while unlocked.
    expect(content.getAttribute('contenteditable')).toBe('true');

    // Flip ONLY the disabled channel (schema readOnly stays false).
    fireEvent.click(screen.getByText('Lock'));

    // The frame's merged readOnly marker flips…
    const frame = document.querySelector('[data-slot="editor"]') as HTMLElement;
    await waitFor(() => expect(frame.getAttribute('data-readonly')).toBe(''));
    // …and the TipTap instance itself must follow (previously stuck editable).
    await waitFor(() => expect(content.getAttribute('contenteditable')).toBe('false'));
  });
});

describe('editor — debounce flush on blur and clearValue without <p></p> resurrection (P1-MA1.4-005)', () => {
  it('flushes pending 300ms HTML commit synchronously on blur without double-committing', async () => {
    vi.useFakeTimers();
    try {
      const submitValues: Record<string, unknown>[] = [];
      const submitEnv: RendererEnv = {
        ...noopEnv,
        fetcher: makeCapturingFetcher(submitValues) as never,
      };
      const SchemaRenderer = createSchemaRenderer(
        toRendererBindings([
          ...formRendererBindings,
          ...formAdvancedRendererBindings,
          buttonRenderer,
        ]),
      );

      render(
        <SchemaRenderer
          schemaUrl="test://editor-blur-flush"
          schema={
            {
              type: 'form',
              id: 'editor-blur-form',
              data: { doc: '<p>initial</p>', changeCount: 0 },
              submitAction: { action: 'ajax', args: { url: '/api/save', method: 'post' } },
              body: [
                {
                  type: 'editor',
                  id: 'rich-ed',
                  name: 'doc',
                  label: 'Doc',
                  onChange: {
                    action: 'setValue',
                    args: { path: 'changeCount', value: '${changeCount + 1}' },
                  },
                },
                {
                  type: 'button',
                  label: 'SaveDoc',
                  onClick: { action: 'submitForm' },
                },
              ],
            } as never
          }
          env={submitEnv}
          formulaCompiler={formulaCompiler}
        />,
      );

      const content = document.querySelector('[data-testid="editor-content"]') as HTMLElement;
      expect(content).toBeTruthy();

      const quoteBtn = document.querySelector(
        'button[data-testid="editor-toolbar-blockquote"]',
      ) as HTMLButtonElement;
      expect(quoteBtn).toBeTruthy();

      act(() => {
        fireEvent.focus(content);
        fireEvent.click(quoteBtn);
      });
      const htmlBeforeBlur = content.innerHTML;

      // Before 300ms elapses, blur immediately — must flush synchronously!
      act(() => {
        fireEvent.blur(content);
        fireEvent.click(screen.getByText('SaveDoc'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(submitValues.length).toBe(1);
      expect(htmlBeforeBlur).toContain('initial');
      expect(submitValues[0]?.doc).not.toBe('<p>initial</p>');
      expect(submitValues[0]?.doc).toContain('initial');
      expect(submitValues[0]?.changeCount).toBe(1);

      // Advance past 300ms debounce window — timer was cancelled, so must NOT double-commit!
      act(() => {
        vi.advanceTimersByTime(500);
        fireEvent.click(screen.getByText('SaveDoc'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(submitValues.length).toBe(2);
      expect(submitValues[1]?.changeCount).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clear capability cancels pending debounce and does not write back <p></p> after 300ms', async () => {
    vi.useFakeTimers();
    try {
      const submitValues: Record<string, unknown>[] = [];
      const submitEnv: RendererEnv = {
        ...noopEnv,
        fetcher: makeCapturingFetcher(submitValues) as never,
      };
      const SchemaRenderer = createSchemaRenderer(
        toRendererBindings([
          ...formRendererBindings,
          ...formAdvancedRendererBindings,
          buttonRenderer,
        ]),
      );

      render(
        <SchemaRenderer
          schemaUrl="test://editor-clear-no-resurrect"
          schema={
            {
              type: 'form',
              id: 'editor-clear-form',
              data: { doc: '<p>some text</p>' },
              submitAction: { action: 'ajax', args: { url: '/api/save', method: 'post' } },
              body: [
                { type: 'editor', id: 'rich-clear-ed', name: 'doc', label: 'Doc' },
                {
                  type: 'button',
                  label: 'Clear Editor',
                  onClick: { action: 'component:clear', componentId: 'rich-clear-ed' },
                },
                {
                  type: 'button',
                  label: 'Submit',
                  onClick: { action: 'submitForm' },
                },
              ],
            } as never
          }
          env={submitEnv}
          formulaCompiler={formulaCompiler}
        />,
      );

      const h1Btn = document.querySelector(
        'button[data-testid="editor-toolbar-h1"]',
      ) as HTMLButtonElement;
      expect(h1Btn).toBeTruthy();

      // Schedule a pending 300ms commit, then immediately clear before it fires.
      act(() => {
        fireEvent.click(h1Btn);
        fireEvent.click(screen.getByText('Clear Editor'));
      });

      // Wait well past 300ms — must remain '' (NOT '<p></p>').
      act(() => {
        vi.advanceTimersByTime(600);
      });

      act(() => {
        fireEvent.click(screen.getByText('Submit'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });

      expect(submitValues.length).toBe(1);
      expect(submitValues[0]?.doc).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});
