/**
 * Shared CDP browser driver for the legacy-Playwright-spec承接 harnesses
 * (E4 plan Phase 1, docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md).
 *
 * Reuses @nop-chaos/flux-test-server's launcher/cdp-client directly inside
 * vitest (no full runner, no Playwright). Mirrors the error-monitor semantics
 * of the deleted tests/e2e/fixtures.ts: console.error + pageerror collection
 * with the same KNOWN_NOISE_PATTERNS filter and per-test allowance.
 */
import { createServer, type AddressInfo } from 'node:http';
import type { BrowserHandle, PageHandle } from '../../../packages/flux-test-server/src/launcher.js';

const KNOWN_NOISE_PATTERNS = [
  'favicon',
  'Download the React DevTools',
  'net::ERR_NAME_NOT_RESOLVED',
  'net::ERR_UNKNOWN_URL_SCHEME',
];

function filterKnownNoise(errors: string[]): string[] {
  return errors.filter((error) => !KNOWN_NOISE_PATTERNS.some((pattern) => error.includes(pattern)));
}

export function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll an in-page predicate until true or timeout; throws with context on timeout. */
export async function waitFor(
  page: PageHandle,
  predicateExpression: string,
  timeoutMs: number,
  label: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastValue: unknown = false;
  while (Date.now() < deadline) {
    lastValue = await page.evaluate(predicateExpression);
    if (lastValue) return;
    await sleep(200);
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms: ${label} (last=${JSON.stringify(lastValue)})`);
}

interface ElementBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class CdpPageDriver {
  readonly page: PageHandle;
  private readonly client: BrowserHandle['client'];
  private readonly sessionId: string;
  private consoleErrors: string[] = [];
  private pageErrors: string[] = [];
  private allowedConsoleErrors = 0;
  private allowedPageErrors = 0;
  private offFns: Array<() => void> = [];

  constructor(browser: BrowserHandle, page: PageHandle) {
    this.page = page;
    this.client = browser.client;
    this.sessionId = page.sessionId;
    void this.attachErrorMonitor();
  }

  private async attachErrorMonitor(): Promise<void> {
    await this.client.send('Runtime.enable', {}, this.sessionId);
    await this.client.send('Log.enable', {}, this.sessionId);
    this.offFns.push(
      this.client.on('Runtime.consoleAPICalled', (event) => {
        if (event.sessionId !== this.sessionId) return;
        if (event.params.type !== 'error') return;
        const text = (event.params.args ?? [])
          .map((arg) => String((arg as { value?: unknown; description?: string }).value ?? (arg as { description?: string }).description ?? ''))
          .join(' ');
        this.consoleErrors.push(`[console.error] ${text}`);
      }),
      this.client.on('Runtime.exceptionThrown', (event) => {
        if (event.sessionId !== this.sessionId) return;
        const details = event.params.exceptionDetails as { exception?: { description?: string; value?: string }; text?: string };
        const message = details.exception?.description ?? details.exception?.value ?? details.text ?? 'unknown exception';
        this.pageErrors.push(`[pageerror] ${message}`);
      }),
      this.client.on('Log.entryAdded', (event) => {
        if (event.sessionId !== this.sessionId) return;
        const entry = event.params.entry as { level?: string; text?: string; source?: string };
        if (entry.level === 'error' && entry.source === 'network') {
          this.consoleErrors.push(`[console.error] ${entry.text ?? ''}`);
        }
      }),
    );
  }

  allowConsoleErrors(count: number): void {
    this.allowedConsoleErrors = count;
  }

  allowPageErrors(count: number): void {
    this.allowedPageErrors = count;
  }

  /** fixtures.ts assertCountsWithinAllowance semantics (noise-filtered). */
  assertErrorsWithinAllowance(label: string): void {
    const consoleFiltered = filterKnownNoise(this.consoleErrors);
    const pageFiltered = filterKnownNoise(this.pageErrors);
    if (consoleFiltered.length > this.allowedConsoleErrors) {
      throw new Error(
        `Expected at most ${this.allowedConsoleErrors} console.error entries on ${label}\n${consoleFiltered.join('\n')}`,
      );
    }
    if (pageFiltered.length > this.allowedPageErrors) {
      throw new Error(
        `Expected at most ${this.allowedPageErrors} pageerror entries on ${label}\n${pageFiltered.join('\n')}`,
      );
    }
  }

  private lastUrl: string | null = null;

  /**
   * Page.navigate with Playwright-goto semantics: navigating to the current
   * URL (hash-only repeats, e.g. `/#/xlang-debug` twice) does not fire a load
   * event in CDP, so a same-URL goto falls back to Page.reload.
   */
  async goto(url: string): Promise<void> {
    if (this.lastUrl === url) {
      const loaded = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          off();
          reject(new Error(`reload timed out for ${url}`));
        }, 30_000);
        const off = this.client.on('Page.loadEventFired', (event) => {
          if (event.sessionId !== this.sessionId) return;
          clearTimeout(timer);
          off();
          resolve();
        });
      });
      await this.client.send('Page.enable', {}, this.sessionId);
      await this.client.send('Page.reload', {}, this.sessionId);
      await loaded;
      return;
    }
    await this.page.navigate(url);
    this.lastUrl = url;
  }

  async querySelectorVisible(selector: string): Promise<boolean> {
    return this.page.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    })()`);
  }

  async nthSelectorVisible(selector: string, index: number): Promise<boolean> {
    return this.page.evaluate(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    })()`);
  }

  async waitForVisible(selector: string, timeoutMs: number, label = selector): Promise<void> {
    await waitFor(this.page, `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    })()`, timeoutMs, `visible: ${label}`);
  }

  async waitForNthVisible(selector: string, index: number, timeoutMs: number, label = selector): Promise<void> {
    await waitFor(this.page, `(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    })()`, timeoutMs, `visible nth(${index}): ${label}`);
  }

  async countSelector(selector: string): Promise<number> {
    return this.page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  }

  async nthBox(selector: string, index: number): Promise<ElementBox | null> {
    return this.page.evaluate(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      if (!el) return null;
      // Real-user parity: a human scrolls the target into view before clicking.
      // The legacy default 800x600 window clips lower panel rows (e.g. the
      // xlang-debug eval row) — without this, the center point falls outside
      // the viewport and the CDP click/keys silently hit nothing.
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const rect = el.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    })()`);
  }

  /** Real OS-level click (CDP Input domain) at the center of the nth match. */
  async clickNthCenter(selector: string, index: number): Promise<void> {
    const box = await this.nthBox(selector, index);
    if (!box) throw new Error(`clickNthCenter: no element for ${selector}[${index}]`);
    await this.page.mouseClick(box.x + box.width / 2, box.y + box.height / 2);
  }

  /** Real click at a custom point inside the nth match's box. */
  async clickNthAt(selector: string, index: number, offsetX: number, offsetY: number): Promise<void> {
    const box = await this.nthBox(selector, index);
    if (!box) throw new Error(`clickNthAt: no element for ${selector}[${index}]`);
    await this.page.mouseClick(box.x + offsetX, box.y + offsetY);
  }

  async nthTextContains(selector: string, index: number, needle: string): Promise<boolean> {
    return this.page.evaluate(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      return el ? (el.textContent ?? '').includes(${JSON.stringify(needle)}) : false;
    })()`);
  }

  async nthText(selector: string, index: number): Promise<string | null> {
    return this.page.evaluate(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      return el ? (el.textContent ?? '') : null;
    })()`);
  }

  /** Focus an input via real click, then type through CDP key events (real insertion). */
  async fillInput(selector: string, text: string): Promise<void> {
    await this.waitForVisible(selector, 5_000, `fillInput target: ${selector}`);
    await this.clickNthCenter(selector, 0);
    // Both harness targets (token input, eval input) start empty; select-all +
    // replace keeps Playwright-fill semantics if a non-empty state ever leaks.
    const selectAllModifier = process.platform === 'darwin' ? 4 : 2; // Meta on mac, Ctrl elsewhere
    await this.page.keyPress('a', selectAllModifier);
    await this.page.keyPress('Backspace');
    for (const ch of text) {
      await this.page.keyPress(ch);
    }
  }

  async pressEnter(selector: string): Promise<void> {
    await this.clickNthCenter(selector, 0);
    await this.page.keyPress('Enter');
  }

  async evaluate<T>(expression: string): Promise<T> {
    return this.page.evaluate<T>(expression);
  }
}
