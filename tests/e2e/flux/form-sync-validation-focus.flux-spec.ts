import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 2026-09-28-4 U2 — synchronous validation failure must move focus to the
 * first invalid control. jsdom masks the rAF-vs-DOM-commit race, so this is
 * the binding browser-level proof (see plan Phase 1 / Phase 3).
 *
 * Migrated from tests/e2e/form-sync-validation-focus.spec.ts (E3 Wave 7,
 * engine swap).
 * - hasText filter became an innerText read of the located alert elements
 *   (TODO(migrate-debt): the driver has no text-filter locator primitive).
 * - page.evaluate focus read became ft.evaluate with the same probe.
 * Strength upgrade: kernel expectNoPageErrors at spec end; the error-alert
 * appearance is polled with an explicit inline loop carrying the last actual
 * state in the failure message.
 *
 * TODO(migrate-debt): driver gap — the old spec widened the rAF-vs-commit
 * race window with a CDP session Emulation.setCPUThrottlingRate(8); the
 * flux-test driver exposes no CDP session primitive, so the throttle
 * amplifier is dropped. Post-fix the bounded retry wins regardless of
 * throttling (the throttle only made the pre-fix early-return lose
 * deterministically), so the assertion remains valid but no longer
 * amplifies the race.
 */

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. arrival gates target the scenario-stage-* lab shell — registered kernel gap 3 (page-level wrapper DOM with no data-cid ancestor chain); focus state is an in-page probe. Phase 3 terminal adjudication.
 */

export default async function formSyncValidationFocus(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/lab/form');

  // The lab stacks every scenario on one page; scope to the first form.
  const stage = ft.getByTestId('scenario-stage-basic-form-with-select-field');
  const username = stage.locator('#username-control');
  await ft.expectWeb(username).toBeVisible({ timeoutMs: 15_000 });

  // Locator has no scoped getByRole — find the Submit button by text.
  const stageButtons = stage.locator('button');
  const buttonCount = await stageButtons.count();
  let submitIndex = -1;
  for (let i = 0; i < buttonCount; i++) {
    const text = (await stageButtons.nth(i).text()).trim();
    if (text === 'Submit') {
      submitIndex = i;
      break;
    }
  }
  if (submitIndex < 0) throw new Error('form-sync-validation-focus: Submit button not found in stage');
  await stageButtons.nth(submitIndex).click();

  // The failed submit must surface the username field error (role=alert).
  let lastAlert = 'none';
  let alertSeen = false;
  for (let i = 0; i < 25; i++) {
    lastAlert = String(
      await ft.evaluate(`(() => {
        const stage = document.querySelector('[data-testid="scenario-stage-basic-form-with-select-field"]');
        if (!stage) return 'no-stage';
        const alerts = Array.from(stage.querySelectorAll('[data-slot="field-error"][role="alert"]'));
        const usernameAlert = alerts.find((el) => /username/i.test(el.textContent || ''));
        if (!usernameAlert) return 'no-username-alert:' + alerts.length;
        const style = usernameAlert.ownerDocument.defaultView.getComputedStyle(usernameAlert);
        if (style.display === 'none' || style.visibility === 'hidden') return 'hidden';
        return 'visible:' + (usernameAlert.textContent || '').trim().slice(0, 80);
      })()`),
    );
    if (lastAlert.startsWith('visible:')) {
      alertSeen = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!alertSeen) {
    throw new Error(`form-sync-validation-focus: username error alert never became visible (last=${lastAlert})`);
  }

  // Focus must sit on the first invalid control (username-control).
  const focusRaw = String(
    await ft.evaluate(`(() => {
      const active = document.activeElement;
      const firstInvalid = document.querySelector('[aria-invalid="true"]');
      return JSON.stringify({
        activeId: active ? active.id : null,
        activeIsInvalidOrInside:
          (active && active.getAttribute('aria-invalid') === 'true') ||
          (active != null && firstInvalid != null && firstInvalid.contains(active)),
      });
    })()`),
  );
  const focus = JSON.parse(focusRaw) as { activeId: string | null; activeIsInvalidOrInside: boolean };
  if (focus.activeIsInvalidOrInside !== true) {
    throw new Error(`form-sync-validation-focus: focus is not on/inside the first invalid control (${focusRaw})`);
  }
  if (focus.activeId !== 'username-control') {
    throw new Error(`form-sync-validation-focus: activeElement.id=${focus.activeId}, expected "username-control"`);
  }

  await expectNoPageErrors(ft, 'form-sync-validation-focus');

  return { cases: 1 };
}
