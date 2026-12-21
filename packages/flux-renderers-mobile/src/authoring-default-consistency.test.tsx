import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { mobileRendererBindings } from './mobile-renderer-definitions.js';
import { SwipeCellRenderer } from './swipe-cell.js';
import { createMockRendererProps } from './test-support.js';
import type { SwipeCellSchema } from './schemas.js';

afterEach(() => {
  cleanup();
});

// Phase 1 of flux-contract-alignment: authoring.defaultValue must equal the
// renderer's actual runtime fallback. swipe-cell `direction` runtime default
// is 'both' (resolveSwipeDirection), so the authoring default must be 'both'
// and a direction-less render must open in both swipe directions.

function authoringDefault(rendererType: string, slotKey: string): unknown {
  const entry = mobileRendererBindings.find((b) => b.definition?.type === rendererType);
  expect(entry, `binding for ${rendererType} must exist`).toBeTruthy();
  const slot = entry!.definition!.slots?.[slotKey] as { authoring?: { defaultValue?: unknown } } | undefined;
  expect(slot, `slot ${rendererType}.${slotKey} must exist`).toBeTruthy();
  return slot!.authoring?.defaultValue;
}

function renderSwipeCell() {
  const props = createMockRendererProps<SwipeCellSchema>({
    schema: { type: 'swipe-cell' },
    props: {},
    regions: {
      body: <div data-testid="body-content">Body</div>,
      left: (
        <button type="button" data-testid="left-action">
          Archive
        </button>
      ),
      right: (
        <button type="button" data-testid="right-action">
          Delete
        </button>
      ),
    },
    events: {},
  });
  return render(<SwipeCellRenderer {...props} />);
}

function swipe(view: ReturnType<typeof render>, fromX: number, toX: number) {
  const root = view.container.querySelector('[data-slot="swipe-cell"]') as HTMLElement;
  fireEvent.touchStart(root, { touches: [{ clientX: fromX, clientY: 50 }] } as unknown as React.TouchEvent);
  fireEvent.touchMove(root, { touches: [{ clientX: toX, clientY: 50 }] } as unknown as React.TouchEvent);
  fireEvent.touchEnd(root, { touches: [] } as unknown as React.TouchEvent);
}

function state(view: ReturnType<typeof render>): string | null {
  return view.container.querySelector('[data-slot="swipe-cell"]')?.getAttribute('data-state') ?? null;
}

describe('authoring.defaultValue aligns with runtime defaults (flux-contract-alignment Phase 1)', () => {
  it('swipe-cell direction: authoring default equals runtime fallback (both)', () => {
    expect(authoringDefault('swipe-cell', 'direction')).toBe('both');
  });

  it('direction-less swipe-cell opens both ways at runtime (leftward and rightward swipe)', async () => {
    const rightward = renderSwipeCell();
    swipe(rightward, 50, 120);
    await waitFor(() => expect(state(rightward)).toBe('open-left'));

    const leftward = renderSwipeCell();
    swipe(leftward, 120, 40);
    await waitFor(() => expect(state(leftward)).toBe('open-right'));
  });
});
