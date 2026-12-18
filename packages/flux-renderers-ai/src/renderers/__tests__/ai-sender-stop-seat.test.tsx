import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, fireEvent } from '@testing-library/react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { AiSenderView } from '../ai-sender.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

/**
 * M3-WI2 (DSH visual parity audit A-4/A-P3) — sender running-branch PRESENTATION
 * pins. Pure style branch: no event-flow / slot-name / abort-chain change.
 *
 * - A-4: the running send seat is a blue CIRCLE (`rounded-full`, primary bg —
 *   NOT the destructive red square).
 * - A-P3 steer: with a non-empty draft the seat's tooltip/label switches to
 *   the steer hint (`data-send-seat="steer"`); empty draft keeps the stop
 *   label (`data-send-seat="stop"`).
 * - A-P3 focus ring: while loading, the textarea className carries the ui
 *   textarea base-ring overrides (`focus-visible:ring-0`); idle keeps the
 *   base ring (no override class).
 */
describe('ai-sender — running send-seat presentation (M3-WI2 A-4/A-P3)', () => {
  it('running branch: blue circle seat, not destructive red square', () => {
    const onCancel = vi.fn();
    const { container } = render(<AiSenderView loading onCancel={onCancel} />);
    const stop = container.querySelector('[data-slot="ai-sender-cancel"]') as HTMLElement;
    expect(stop).toBeTruthy();
    const cls = stop.className;
    expect(cls).toContain('rounded-full');
    // M1-WI7: default variant markers replace utility strings; the default
    // variant's fill is the primary weight (pinned in the UI skin contract).
    expect(cls).toContain('nop-button-variant-default');
    expect(cls).not.toContain('nop-button-variant-destructive');
  });

  it('stop glyph keeps the abort chain: clicking the seat calls onCancel', () => {
    const onCancel = vi.fn();
    const { container } = render(<AiSenderView loading onCancel={onCancel} />);
    fireEvent.click(container.querySelector('[data-slot="ai-sender-cancel"]') as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('steer tooltip switch: empty draft → stop label; draft → steer hint + seat state', () => {
    const onCancel = vi.fn();
    const { container } = render(<AiSenderView loading onCancel={onCancel} />);
    const stop = container.querySelector('[data-slot="ai-sender-cancel"]') as HTMLElement;
    expect(stop.getAttribute('data-send-seat')).toBe('stop');
    expect(stop.getAttribute('title')).toBe('Stop');

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '插队指令' } });
    expect(stop.getAttribute('data-send-seat')).toBe('steer');
    expect(stop.getAttribute('title')).toBe('Reply in progress — you can keep typing');
  });

  it('running textarea carries the focus-ring override class; idle does not', () => {
    const { container: running } = render(<AiSenderView loading />);
    const runningTextarea = running.querySelector('textarea') as HTMLTextAreaElement;
    expect(runningTextarea.className).toContain('focus-visible:ring-0');

    const { container: idle } = render(<AiSenderView />);
    const idleTextarea = idle.querySelector('textarea') as HTMLTextAreaElement;
    expect(idleTextarea.className).not.toContain('focus-visible:ring-0');
  });
});
