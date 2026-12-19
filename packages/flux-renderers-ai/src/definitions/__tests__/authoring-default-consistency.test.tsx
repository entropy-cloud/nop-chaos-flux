import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { p0RendererBindings } from '../p0-renderer-bindings.js';
import { p1RendererBindings } from '../p1-renderer-bindings.js';
import { aiAuxRendererBindings } from '../../ai-renderer-definitions-aux.js';
import { AiBubbleView } from '../../renderers/ai-bubble/index.js';
import { AiFeedbackRenderer } from '../../renderers/ai-feedback.js';
import { AiSuggestionsView } from '../../renderers/ai-suggestions.js';
import type { AiFeedbackSchema } from '../../schemas.js';
import { createMockRendererProps } from '../../test-support.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

// Phase 1 of flux-contract-alignment: authoring.defaultValue must equal the
// renderer's actual runtime fallback. Each case pins BOTH sides — the slot
// authoring value and the observable runtime default — so a future change to
// either side alone turns this suite red.

function authoringDefault(bindingList: readonly { definition?: { type?: string; slots?: Record<string, { authoring?: { defaultValue?: unknown } }> } }[], rendererType: string, slotKey: string): unknown {
  const entry = bindingList.find((b) => b.definition?.type === rendererType);
  expect(entry, `binding for ${rendererType} must exist`).toBeTruthy();
  const slot = entry!.definition!.slots?.[slotKey];
  expect(slot, `slot ${rendererType}.${slotKey} must exist`).toBeTruthy();
  return slot!.authoring?.defaultValue;
}

describe('authoring.defaultValue aligns with runtime defaults (flux-contract-alignment Phase 1)', () => {
  it('ai-bubble shape: authoring default equals runtime fallback (rounded)', () => {
    expect(authoringDefault(p0RendererBindings as never, 'ai-bubble', 'shape')).toBe('rounded');
    const { container } = render(
      <AiBubbleView message={{ id: 'm1', role: 'assistant', content: 'hi' } as never} />,
    );
    const bubble = container.querySelector('[data-slot="ai-bubble"]');
    expect(bubble).toBeTruthy();
    expect(bubble!.getAttribute('data-shape')).toBe('rounded');
  });

  it('ai-feedback actions: authoring default equals runtime fallback ([copy, refresh])', () => {
    expect(authoringDefault(p1RendererBindings as never, 'ai-feedback', 'actions')).toEqual([
      'copy',
      'refresh',
    ]);
    const props = createMockRendererProps<AiFeedbackSchema>({
      schema: { type: 'ai-feedback' },
      props: { type: 'ai-feedback', message: { id: 'm1', role: 'assistant', content: 'hello' } as never },
      events: {},
    });
    const Feedback = AiFeedbackRenderer as unknown as ComponentType<Record<string, unknown>>;
    const { container } = render(<Feedback {...props} />);
    expect(container.querySelector('[data-slot="ai-feedback-copy"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="ai-feedback-refresh"]')).toBeTruthy();
    // The remaining selectable literals are options, not defaults.
    expect(container.querySelector('[data-slot="ai-feedback-like"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-feedback-dislike"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-feedback-sources"]')).toBeNull();
  });

  it('ai-suggestions overflowMode: authoring default equals runtime fallback (scroll)', () => {
    expect(authoringDefault(aiAuxRendererBindings as never, 'ai-suggestions', 'overflowMode')).toBe('scroll');
    const { container } = render(
      <AiSuggestionsView items={[{ text: 'A' }, { text: 'B' }, { text: 'C' }, { text: 'D' }]} />,
    );
    const root = container.querySelector('[data-slot="ai-suggestions"]');
    expect(root).toBeTruthy();
    expect(root!.getAttribute('data-overflow')).toBe('scroll');
  });
});
