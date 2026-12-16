import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Toaster } from '@nop-chaos/ui';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

afterEach(() => cleanup());

/**
 * DeepSeek Harness replica composer surface + HITL takeover (M1-WI3, plan
 * deepseek-harness-replica-m1-wi3-composer-hitl-plan).
 *
 * Page-level assumption (recorded in page-data-deepseek.ts): the page is NOT
 * inside an `ai-chat` subtree, so `ai-sender` submits via schema `onSubmit`
 * and stops via schema `onCancel`; all echo/turn state is page mock state.
 *
 * Action chains resolve asynchronously — every post-click assertion is
 * wrapped in waitFor.
 *
 * - Polymorphic primary button: idle=Send ↔ running=Stop via native
 *   `ai-sender` loading binding; running+draft=Send(steer) and
 *   recoverable=Continue are page-level sibling overlays.
 * - Echo path is data-driven: a `loop` bound to `dshEchoMessages`, appended
 *   via `setValue` + CONCAT.
 * - HITL: approval (ai-tool-call pending-approval footer + page-level
 *   Enter=Allow / Esc=Reject keymap + remember-choice Checkbox) and question
 *   (Card + RadioGroup) takeover replace the composer region; answered phase
 *   (aria-busy) auto-restores the composer via countdown onFinish;
 *   requestKey change resets card state.
 * - Toast error surface: showToast → @nop-chaos/ui Toaster.
 */
describe('deepseek-harness composer surface + HITL takeover (M1-WI3)', () => {
  const { env } = createShowcaseEnv();

  function renderPage() {
    return render(
      <>
        <SchemaPage pageId="deepseek-harness-console" env={env} />
        <div data-testid="dsh-toast-container">
          <Toaster />
        </div>
      </>,
    );
  }

  function composerTextarea(): HTMLTextAreaElement {
    const composer = screen.getByTestId('dsh-composer');
    const textarea = composer.querySelector('textarea');
    expect(textarea, 'ai-sender textarea should exist').toBeTruthy();
    return textarea as HTMLTextAreaElement;
  }

  function primaryButton(): HTMLElement {
    const composer = screen.getByTestId('dsh-composer');
    const submit = composer.querySelector('[data-slot="ai-sender-submit"]');
    if (submit) return submit as HTMLElement;
    return composer.querySelector('[data-slot="ai-sender-cancel"]') as HTMLElement;
  }

  function typeDraft(text: string) {
    fireEvent.change(composerTextarea(), { target: { value: text } });
  }

  // ── Phase 1: composer control surface ──

  it('renders the composer root with sibling controls and idle Send button', () => {
    renderPage();

    expect(screen.getByTestId('dsh-composer-root')).toBeTruthy();
    expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
    expect(screen.getAllByTestId('dsh-model-select')[0].textContent).toMatch(/deepseek-v4-pro/);
    expect(screen.getByTestId('dsh-plan-toggle')).toBeTruthy();
    expect(screen.getByTestId('dsh-plan-toggle-tip')).toBeTruthy();
    // A-3: context meter is ring + percent trigger (no wide progress bar)
    expect(screen.getByTestId('dsh-context-meter')).toBeTruthy();
    expect(screen.getByTestId('dsh-context-ring')).toBeTruthy();
    expect(screen.getByTestId('dsh-context-meter-trigger').textContent).toMatch(/62%/);
    expect(
      screen.getByTestId('dsh-attachments').querySelector('[data-slot="ai-attachments-pick"]'),
    ).toBeTruthy();

    // idle branch: native Send button, overlays hidden
    expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-submit');
    expect(screen.queryByTestId('dsh-btn-steer')).toBeFalsy();
    expect(screen.queryByTestId('dsh-btn-continue')).toBeFalsy();
  });

  // M3-WI2 (A-2): slash-command chips are NON-resident — the menu renders
  // only after the "+" trigger or a "/" in the draft.
  it('keeps the command menu non-resident and opens it via the "+" trigger', () => {
    renderPage();

    expect(screen.queryByTestId('dsh-command-menu')).toBeNull();
    fireEvent.click(screen.getByTestId('dsh-btn-plus'));
    expect(screen.getByTestId('dsh-command-menu').textContent).toMatch(/\/compact 压缩上下文/);
    // second click closes it again
    fireEvent.click(screen.getByTestId('dsh-btn-plus'));
    expect(screen.queryByTestId('dsh-command-menu')).toBeNull();
  });

  it('opens the command menu from a "/" in the draft and toggles plan mode through the switch', () => {
    renderPage();

    typeDraft('/');
    expect(screen.getByTestId('dsh-command-menu').textContent).toMatch(/\/fork 创建子会话/);

    const toggle = screen.getByTestId('dsh-plan-toggle');
    const sw = toggle.querySelector('[role="switch"]') as HTMLElement;
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
  });

  // M3-WI2 (A-3): the context ring percent toggles the breakdown panel below
  // the capsule card.
  it('opens the context breakdown panel from the ring trigger', () => {
    renderPage();

    expect(screen.queryByTestId('dsh-context-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('dsh-context-meter-trigger'));
    expect(screen.getByTestId('dsh-context-panel').textContent).toMatch(/62%/);
    fireEvent.click(screen.getByTestId('dsh-context-meter-trigger'));
    expect(screen.queryByTestId('dsh-context-panel')).toBeNull();
  });

  // ── Phase 1: three-branch submit ──

  it('sends an idle draft: user echo bubble appends via the loop and the turn goes running (Stop)', async () => {
    renderPage();

    typeDraft('帮我把回显改成数据驱动');
    fireEvent.click(primaryButton());

    // echo path is loop-driven: data-driven user bubble appended
    await waitFor(() => {
      expect(screen.getAllByTestId('dsh-echo-user').length).toBe(1);
    });
    expect(screen.getAllByTestId('dsh-echo-user')[0].textContent).toMatch(/帮我把回显改成数据驱动/);
    // draft cleared, mock turn running: native loading branch renders Stop
    await waitFor(() => {
      expect(composerTextarea().value).toBe('');
      expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-cancel');
    });
    expect(screen.getByTestId('dsh-btn-steer')).toBeTruthy();
    expect(screen.queryByTestId('dsh-btn-continue')).toBeFalsy();
  });

  it('steers while running: page-level overlay appends a steering pending bubble', async () => {
    renderPage();

    typeDraft('先跑起来');
    fireEvent.click(primaryButton());
    await waitFor(() => {
      expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-cancel');
    });

    // steer overlay is draft-gated: disabled while the draft is empty
    expect((screen.getByTestId('dsh-btn-steer') as HTMLButtonElement).disabled).toBe(true);
    typeDraft('顺手把停止分支也补上');
    expect((screen.getByTestId('dsh-btn-steer') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('dsh-btn-steer'));

    await waitFor(() => {
      expect(screen.getAllByTestId('dsh-echo-steering').length).toBe(1);
    });
    const steering = screen.getAllByTestId('dsh-echo-steering');
    expect(steering[0].textContent).toMatch(/顺手把停止分支也补上/);
    expect(steering[0].className).toContain('dsh-bubble-steering');
    // page draft mirror cleared (steer overlay re-gates on it; the ai-sender
    // keeps its own local draft — clearing it is the native submit path only)
    await waitFor(() => {
      expect((screen.getByTestId('dsh-btn-steer') as HTMLButtonElement).disabled).toBe(true);
    });
    expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-cancel');
  });

  it('stops the running turn: stopped marker + INTERRUPTED row + recoverable Continue', async () => {
    renderPage();

    typeDraft('构建一下');
    fireEvent.click(primaryButton());
    await waitFor(() => {
      expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-cancel');
    });
    fireEvent.click(primaryButton()); // now the Stop button

    await waitFor(() => {
      expect(screen.getAllByTestId('dsh-echo-stopped').length).toBe(1);
    });
    expect(screen.getAllByTestId('dsh-echo-stopped')[0].textContent).toMatch(/已停止生成/);
    const interrupted = screen.getAllByTestId('dsh-echo-interrupted');
    expect(interrupted.length).toBe(1);
    expect(interrupted[0].textContent).toMatch(/INTERRUPTED/);
    // recoverable: native Send back, page-level Continue overlay visible
    expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-submit');
    expect(screen.getByTestId('dsh-btn-continue')).toBeTruthy();
    expect(screen.queryByTestId('dsh-btn-steer')).toBeFalsy();
  });

  it('continues from the recoverable state back to idle', async () => {
    renderPage();

    typeDraft('构建一下');
    fireEvent.click(primaryButton());
    await waitFor(() => {
      expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-cancel');
    });
    fireEvent.click(primaryButton());
    await waitFor(() => {
      expect(screen.getByTestId('dsh-btn-continue')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('dsh-btn-continue'));

    await waitFor(() => {
      expect(screen.queryByTestId('dsh-btn-continue')).toBeFalsy();
    });
    expect(screen.queryByTestId('dsh-btn-steer')).toBeFalsy();
    expect(primaryButton().getAttribute('data-slot')).toBe('ai-sender-submit');
  });

  // ── Phase 2: approval takeover ──

  it('replaces the composer with the approval card, Allow restores via answered aria-busy', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-approval'));
    // takeover replaces the composer region
    await waitFor(() => {
      expect(screen.queryByTestId('dsh-composer-area')).toBeFalsy();
    });
    expect(screen.getByTestId('dsh-takeover-approval')).toBeTruthy();
    expect(screen.getByTestId('dsh-takeover-approval-hint').textContent).toMatch(/请求 #1/);
    // M3-WI2 (A-5): warning strip with StateDot + 等待审批 header
    const strip = screen.getByTestId('dsh-approval-strip');
    expect(strip.textContent).toMatch(/等待审批/);
    expect(strip.querySelector('.dsh-approval-dot')).toBeTruthy();
    const card = screen.getByTestId('dsh-hitl-approval-card');
    expect(card.querySelector('[data-slot="ai-tool-call-approve"]')).toBeTruthy();
    expect(card.querySelector('[data-slot="ai-tool-call-reject"]')).toBeTruthy();

    fireEvent.click(card.querySelector('[data-slot="ai-tool-call-approve"]') as HTMLElement);

    // answered phase: composer still hidden, aria-busy strip, auto-restore
    await waitFor(() => {
      expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/approve/);
    });
    expect(screen.queryByTestId('dsh-composer-area')).toBeFalsy();
    // aria-busy busy strip (loading button)
    expect(
      screen
        .getByTestId('dsh-answered-busy')
        .querySelector('[aria-busy="true"]'),
    ).toBeTruthy();

    await waitFor(
      () => {
        expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
      },
      { timeout: 5000 },
    );
    expect(screen.queryByTestId('dsh-takeover-approval')).toBeFalsy();
  });

  it('rejects via the page-level Esc keymap', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-approval'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-takeover-approval')).toBeTruthy();
    });

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/reject/);
    });
    expect(screen.queryByTestId('dsh-composer-area')).toBeFalsy();
  });

  it('allows via the page-level Enter keymap', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-approval'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-takeover-approval')).toBeTruthy();
    });
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/approve/);
    });
  });

  it('remembers the choice: the next approval request auto-decides and bumps requestKey', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-approval'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-takeover-approval')).toBeTruthy();
    });
    // remember = approve — click through the checkbox wrapper (label forwards
    // the click to the base-ui checkbox control)
    const checkbox = screen
      .getByTestId('dsh-remember-choice')
      .querySelector('[data-slot="checkbox-wrapper"]');
    expect(checkbox).toBeTruthy();
    fireEvent.click(checkbox as HTMLElement);
    fireEvent.click(
      screen
        .getByTestId('dsh-hitl-approval-card')
        .querySelector('[data-slot="ai-tool-call-approve"]') as HTMLElement,
    );
    await waitFor(
      () => {
        expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
      },
      { timeout: 5000 },
    );

    // second request: auto-decided, takeover never engages the card
    fireEvent.click(screen.getByTestId('dsh-trigger-approval'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/approve/);
    });
    expect(screen.queryByTestId('dsh-takeover-approval')).toBeFalsy();
    await waitFor(
      () => {
        expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
      },
      { timeout: 5000 },
    );
    // requestKey accumulated: trigger #1 + trigger #2 — the third request is
    // also auto-decided (remembered choice persists) and shows request #3
    fireEvent.click(screen.getByTestId('dsh-trigger-approval'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/请求 #3/);
    });
    expect(screen.queryByTestId('dsh-takeover-approval')).toBeFalsy();
    await waitFor(
      () => {
        expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
      },
      { timeout: 5000 },
    );
  });

  // ── Phase 2: question takeover + requestKey reset ──

  it('replaces the composer with the question card, option reply appends an echo and restores', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-question'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-question-card')).toBeTruthy();
    });
    expect(screen.queryByTestId('dsh-composer-area')).toBeFalsy();
    expect(screen.getByTestId('dsh-question-card').textContent).toMatch(/请求 #1/);

    const reply = screen.getByTestId('dsh-btn-question-reply') as HTMLButtonElement;
    expect(reply.disabled).toBe(true);
    const option = screen
      .getByTestId('dsh-question-options')
      .querySelector('[data-slot="radio-group-item"]');
    expect(option).toBeTruthy();
    fireEvent.click(option as HTMLElement);
    expect((screen.getByTestId('dsh-btn-question-reply') as HTMLButtonElement).disabled).toBe(
      false,
    );
    fireEvent.click(screen.getByTestId('dsh-btn-question-reply'));

    // reply echoed as a user bubble; answered phase engages
    await waitFor(() => {
      expect(screen.getAllByTestId('dsh-echo-user').length).toBe(1);
    });
    expect(screen.getAllByTestId('dsh-echo-user')[0].textContent).toMatch(/选项回复：night/);
    expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/night/);
    await waitFor(
      () => {
        expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
      },
      { timeout: 5000 },
    );
  });

  // M3-WI2 (A-6): pager / Skip / minimize / close presentational surface.
  it('question card ships pager + Skip, and minimize collapses the body / close dismisses', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-question'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-question-card')).toBeTruthy();
    });
    expect(screen.getByTestId('dsh-question-pager').textContent).toMatch(/1 \/ 1/);
    expect((screen.getByTestId('dsh-btn-question-prev') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('dsh-btn-question-next') as HTMLButtonElement).disabled).toBe(true);

    // minimize collapses the option body (header row stays)
    fireEvent.click(screen.getByTestId('dsh-btn-question-minimize'));
    expect(screen.queryByTestId('dsh-question-options')).toBeNull();
    expect(screen.getByTestId('dsh-question-text')).toBeTruthy();
    fireEvent.click(screen.getByTestId('dsh-btn-question-minimize'));
    expect(screen.getByTestId('dsh-question-options')).toBeTruthy();

    // Skip answers the takeover without an option selection
    fireEvent.click(screen.getByTestId('dsh-btn-question-skip'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-answered-decision').textContent).toMatch(/skipped/);
    });

    // re-open: close (✕) dismisses straight back to the composer
    fireEvent.click(screen.getByTestId('dsh-trigger-question'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-question-card')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('dsh-btn-question-close'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
    });
    expect(screen.queryByTestId('dsh-question-card')).toBeNull();
  });

  it('resets the question card state on a requestKey change', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('dsh-trigger-question'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-question-card')).toBeTruthy();
    });
    fireEvent.click(
      screen
        .getByTestId('dsh-question-options')
        .querySelector('[data-slot="radio-group-item"]') as HTMLElement,
    );
    fireEvent.click(screen.getByTestId('dsh-btn-question-reply'));
    await waitFor(
      () => {
        expect(screen.getByTestId('dsh-composer-area')).toBeTruthy();
      },
      { timeout: 5000 },
    );

    // re-trigger: requestKey bumps, card state resets (no selection)
    fireEvent.click(screen.getByTestId('dsh-trigger-question'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-question-card').textContent).toMatch(/请求 #2/);
    });
    expect((screen.getByTestId('dsh-btn-question-reply') as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(
      screen
        .getByTestId('dsh-question-options')
        .querySelector('[data-slot="radio-group-item"]') as HTMLElement,
    );
    expect((screen.getByTestId('dsh-btn-question-reply') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  // ── Phase 2: toast error surface ──

  it('surfaces the mock promptError as a toast inside the toast container', async () => {
    renderPage();

    expect(screen.getByTestId('dsh-toast-container')).toBeTruthy();
    fireEvent.click(screen.getByTestId('dsh-trigger-toast'));
    await waitFor(() => {
      expect(screen.getByTestId('dsh-toast-container').textContent).toMatch(
        /promptError：上游模型连接中断/,
      );
    });
  });
});
