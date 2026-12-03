import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { resetFluxI18n, initFluxI18n } from '@nop-chaos/flux-i18n';
import { AiConversationsRenderer } from '../ai-conversations.js';
import { createMockRendererProps } from '../../test-support.js';
import type { AiConversationsSchema } from '../../schemas.js';
import type { AiConversationInfo } from '../../engine/types.js';

resetFluxI18n();
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

const Conversations = AiConversationsRenderer as unknown as ComponentType<Record<string, unknown>>;

// ============================================================================
// multi-audit P2-17 (plan 2026-08-10-1606-2): the current conversation item
// conveyed state only via `data-active` + border/background color. Screen
// readers need an explicit `aria-current` (WCAG 1.3.1 / 4.1.2).
// ============================================================================

describe('ai-conversations — current-item aria-current (multi-audit P2-17)', () => {
  function makeProps(conversations: AiConversationInfo[], activeId: string | null) {
    return createMockRendererProps<AiConversationsSchema>({
      schema: { type: 'ai-conversations' },
      props: {
        type: 'ai-conversations',
        conversations: conversations as never,
        activeId,
        showRenameControls: false,
      } as never,
    });
  }

  function renderWith(conversations: AiConversationInfo[], activeId: string | null) {
    return render(<Conversations {...(makeProps(conversations, activeId) as unknown as Record<string, unknown>)} />);
  }

  it('the active conversation item exposes aria-current="true"; inactive items omit it', () => {
    const convs: AiConversationInfo[] = [
      { id: 'c1', title: 'First', createdAt: 0, updatedAt: 0 },
      { id: 'c2', title: 'Second', createdAt: 0, updatedAt: 0 },
    ];
    const { container } = renderWith(convs, 'c2');

    const items = container.querySelectorAll('[data-slot="ai-conversations-item"]');
    expect(items.length).toBe(2);

    const active = Array.from(items).find((li) => li.getAttribute('data-id') === 'c2');
    const inactive = Array.from(items).find((li) => li.getAttribute('data-id') === 'c1');
    expect(active?.getAttribute('aria-current')).toBe('true');
    expect(inactive?.getAttribute('aria-current')).toBeNull();
  });

  it('aria-current tracks activeId changes across re-renders', () => {
    const convs: AiConversationInfo[] = [
      { id: 'c1', title: 'First', createdAt: 0, updatedAt: 0 },
      { id: 'c2', title: 'Second', createdAt: 0, updatedAt: 0 },
    ];
    const { container, rerender } = renderWith(convs, 'c1');
    const itemOf = (id: string) =>
      Array.from(container.querySelectorAll('[data-slot="ai-conversations-item"]')).find(
        (li) => li.getAttribute('data-id') === id,
      );
    expect(itemOf('c1')?.getAttribute('aria-current')).toBe('true');
    expect(itemOf('c2')?.getAttribute('aria-current')).toBeNull();

    rerender(<Conversations {...(makeProps(convs, 'c2') as unknown as Record<string, unknown>)} />);
    expect(itemOf('c1')?.getAttribute('aria-current')).toBeNull();
    expect(itemOf('c2')?.getAttribute('aria-current')).toBe('true');
  });

  it('truncates long conversation titles inside the sidebar without pushing action buttons out (P1-MA3.2-001)', () => {
    const longTitle = 'A very long conversation title that would otherwise overflow the 256px sidebar container';
    const props = createMockRendererProps<AiConversationsSchema>({
      schema: { type: 'ai-conversations' },
      props: {
        type: 'ai-conversations',
        conversations: [{ id: 'c-long', title: longTitle, createdAt: 0, updatedAt: 0 }] as never,
        activeId: 'c-long',
        showRenameControls: true,
      } as never,
    });
    const { container } = render(<Conversations {...(props as unknown as Record<string, unknown>)} />);

    const aside = container.querySelector('[data-slot="ai-conversations"]') as HTMLElement;
    const item = container.querySelector('[data-slot="ai-conversations-item"]') as HTMLElement;
    const titleBtn = container.querySelector('[data-slot="ai-conversations-item-button"]') as HTMLElement;
    const titleSpan = titleBtn.querySelector('span');
    const renameBtn = container.querySelector('[data-slot="ai-conversations-rename"]') as HTMLElement;
    const deleteBtn = container.querySelector('[data-slot="ai-conversations-delete"]') as HTMLElement;

    expect(aside.className).toContain('overflow-x-hidden');
    expect(item.className).toContain('min-w-0');
    expect(item.className).toContain('overflow-hidden');
    expect(titleBtn.className).toContain('min-w-0');
    expect(titleBtn.className).toContain('overflow-hidden');
    expect(titleBtn.getAttribute('title')).toBe(longTitle);
    expect(titleSpan?.className).toContain('truncate');
    expect(titleSpan?.textContent).toBe(longTitle);
    expect(renameBtn.className).toContain('shrink-0');
    expect(deleteBtn.className).toContain('shrink-0');
  });
});
