/**
 * M3-WI3 (DSH parity B-2/3/4) dual-path pins for the additive
 * AiConversationInfo fields `status` / `group` / `updatedLabel`:
 * - plain data (no optional fields) renders the pre-WI3 flat list — no group
 *   headers, no status dots, no relative-time labels (zero-change path);
 * - enriched data renders group headers, leading status dots and the 10px
 *   relative-time label (DSH path).
 */

import { afterEach, describe, it, expect, vi } from 'vitest';
import type { ComponentType } from 'react';
import { cleanup, render } from '@testing-library/react';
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

function renderWith(conversations: AiConversationInfo[], activeId: string | null) {
  const props = createMockRendererProps<AiConversationsSchema>({
    schema: { type: 'ai-conversations' },
    props: {
      type: 'ai-conversations',
      conversations: conversations as never,
      activeId,
      showRenameControls: false,
    } as never,
  });
  return render(<Conversations {...(props as unknown as Record<string, unknown>)} />);
}

const plainConvs: AiConversationInfo[] = [
  { id: 'c-1', title: 'Refactor plan', createdAt: 0, updatedAt: 0 },
  { id: 'c-2', title: 'Bug hunt', createdAt: 0, updatedAt: 0 },
];

describe('ai-conversations — no-optional-field path (zero-change pin)', () => {
  it('renders no group headers when no conversation carries a group', () => {
    const { container } = renderWith(plainConvs, 'c-1');
    expect(container.querySelectorAll('[data-slot="ai-conversations-group-header"]').length).toBe(0);
    expect(container.querySelectorAll('[data-slot="ai-conversations-item"]').length).toBe(2);
  });

  it('renders no status dots and no relative-time labels on plain rows', () => {
    const { container } = renderWith(plainConvs, 'c-1');
    expect(container.querySelector('[data-slot="ai-conversations-status-dot"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-conversations-updated"]')).toBeNull();
  });
});

describe('ai-conversations — grouped/status/updatedLabel path (M3-WI3)', () => {
  const groupedConvs: AiConversationInfo[] = [
    {
      id: 'c-1',
      title: 'Refactor plan',
      createdAt: 0,
      updatedAt: 0,
      group: 'nop-chaos-flux-master',
      status: 'unread',
      updatedLabel: '刚刚',
    },
    {
      id: 'c-2',
      title: 'Follow-up',
      createdAt: 0,
      updatedAt: 0,
      group: 'nop-chaos-flux-master',
    },
    {
      id: 'c-3',
      title: 'Other workspace',
      createdAt: 0,
      updatedAt: 0,
      group: 'coblab',
    },
    { id: 'c-4', title: 'Ungrouped', createdAt: 0, updatedAt: 0 },
  ];

  it('renders one header per group transition, order-preserving', () => {
    const { container } = renderWith(groupedConvs, 'c-1');
    const headers = [
      ...container.querySelectorAll('[data-slot="ai-conversations-group-header"]'),
    ];
    expect(headers.map((h) => h.textContent)).toEqual([
      'nop-chaos-flux-master',
      'coblab',
    ]);
  });

  it('renders the leading status dot with its status value', () => {
    const { container } = renderWith(groupedConvs, 'c-1');
    const dot = container.querySelector(
      '[data-slot="ai-conversations-item"][data-id="c-1"] [data-slot="ai-conversations-status-dot"]',
    );
    expect(dot).not.toBeNull();
    expect(dot!.getAttribute('data-status')).toBe('unread');
    expect(container.querySelector('[data-slot="ai-conversations-item"][data-id="c-2"] [data-slot="ai-conversations-status-dot"]')).toBeNull();
  });

  it('renders the 10px relative-time label only when updatedLabel is present', () => {
    const { container } = renderWith(groupedConvs, 'c-1');
    const label = container.querySelector(
      '[data-slot="ai-conversations-item"][data-id="c-1"] [data-slot="ai-conversations-updated"]',
    );
    expect(label?.textContent).toBe('刚刚');
    expect(container.querySelector('[data-slot="ai-conversations-item"][data-id="c-2"] [data-slot="ai-conversations-updated"]')).toBeNull();
  });

  it('grouped rows keep click dispatch (event payload unchanged)', () => {
    const onItemClick = vi.fn();
    const props = createMockRendererProps<AiConversationsSchema>({
      schema: { type: 'ai-conversations' },
      props: {
        type: 'ai-conversations',
        conversations: groupedConvs as never,
        activeId: 'c-1',
        showRenameControls: false,
      } as never,
      events: { onItemClick } as never,
    });
    const { container } = render(
      <Conversations {...(props as unknown as Record<string, unknown>)} />,
    );
    const button = container.querySelector(
      '[data-slot="ai-conversations-item"][data-id="c-3"] [data-slot="ai-conversations-item-button"]',
    ) as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    button!.click();
    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(onItemClick.mock.calls[0][0]).toMatchObject({ type: 'ai:conversation-click', id: 'c-3' });
  });
});
