import type { DebuggerApiView, Locator, LocatorOptions } from './types.js';
import { getRealInput, type RealInputFn } from './real-input.js';
import {
  nativeClearTimeout,
  nativeMonotonicNow,
  nativeSetTimeout,
  nativeSleep,
  nextPollIntervalMs,
} from './native-clock.js';

type DocGetter = () => Document;

const LOCATOR_PROBE = Symbol.for('flux-test.locator.probeNow');

interface LocatorProbeApi {
  queryOne(): Element | null;
  count(): number;
  isVisible(): boolean;
  readText(): { found: boolean; value: string | null };
  readAttr(name: string): { found: boolean; value: string | null };
  readInputValue(): { found: boolean; value: string | null };
  readEnabled(): { found: boolean; value: boolean | null };
  readonly intervalMs?: number;
}

type ProbeCarrier = Locator & { [LOCATOR_PROBE]?: LocatorProbeApi };

export function getLocatorProbe(locator: Locator): LocatorProbeApi | undefined {
  return (locator as ProbeCarrier)[LOCATOR_PROBE];
}

function isElementVisible(element: Element): boolean {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
  return (element as HTMLElement).checkVisibility?.() !== false;
}

function readElementInputValue(element: Element): string {
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    return element.value;
  }
  return element.getAttribute('value') ?? '';
}

function isElementEnabled(element: Element): boolean {
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLButtonElement
  ) {
    return !element.disabled;
  }
  return true;
}

function realInput(): RealInputFn | undefined {
  return getRealInput();
}

/**
 * E2E23-F1B (2026-12-30): a just-opened floating layer (Base UI Select popup,
 * dialog exit remnants) is briefly pointer-transparent to the hit-test while
 * its open/close transition runs. A trusted click dispatched inside that
 * window falls through to whatever sits underneath (a toast, the page) — the
 * outside-press handler then closes the fresh popup and the click is lost.
 * Wait (bounded) for the target to become the hit-test winner before aiming;
 * fall back to the scroll-based correction when the cover persists.
 */
async function waitForTrustedClickTargetClear(element: Element, budgetMs = 720): Promise<void> {
  if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') {
    return;
  }
  const deadline = nativeMonotonicNow() + budgetMs;
  while (nativeMonotonicNow() < deadline) {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cover = document.elementFromPoint(
      Math.round(rect.x + rect.width / 2),
      Math.round(rect.y + rect.height / 2),
    );
    if (cover && (cover === element || element.contains(cover))) return;
    if (!cover) return;
    await nativeSleep(60);
  }
}

/**
 * Trusted coordinate clicks go through the compositor hit-test, which honors
 * ancestor clipping (scrollable dialog bodies, the phone-frame canvas) — an
 * element that is in the DOM but scrolled/clipped out of the visible band
 * would silently receive nothing. Old-runner (Playwright) semantics auto
 * scrolled the target into view; restore that before computing the point.
 */
function ensureTrustedClickTarget(element: Element): void {
  if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') {
    return;
  }
  const findScrollableAncestor = (): HTMLElement | null => {
    let node = element.parentElement;
    while (node && node !== document.body) {
      const style = getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  };
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cover = document.elementFromPoint(
      Math.round(rect.x + rect.width / 2),
      Math.round(rect.y + rect.height / 2),
    );
    if (cover && (cover === element || element.contains(cover))) return;
    // Covered by another element: if both share a scrollable ancestor, scroll
    // the target clear of the covering band (sticky footers overlay the lower
    // part of scrollable dialog bodies). Otherwise fall back to centering.
    const scrollable = findScrollableAncestor();
    if (cover && scrollable && scrollable.contains(cover)) {
      // Cover shares the scroll container (sticky footer overlaying the lower
      // band of a scrollable dialog body) — scroll the target clear of the
      // covering band.
      const coverRect = cover.getBoundingClientRect();
      const delta = Math.round(rect.bottom - coverRect.top + 8);
      if (Math.abs(delta) > 2) {
        scrollable.scrollBy(0, delta);
        continue;
      }
      return;
    }
    // E2E23-F1 (2026-12-30): the cover is OUTSIDE the scroll container — the
    // target is clipped out of its scroll ancestor's visible band (e.g. a
    // form control scrolled above the card top after a prior case scrolled
    // the card down). Its rect still lies inside the viewport, so nothing
    // else would correct it; scrollIntoView re-anchors the nearest scroll
    // ancestor and makes the point hit-testable again.
    if (element instanceof HTMLElement) {
      element.scrollIntoView({ block: 'center', inline: 'center' });
    } else {
      return;
    }
  }
}

async function waitAnimationFrames(count: number): Promise<void> {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    for (let i = 0; i < count; i++) {
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        const timer = nativeSetTimeout(done, 50);
        globalThis.requestAnimationFrame(() => {
          nativeClearTimeout(timer);
          done();
        });
      });
    }
    return;
  }
  await nativeSleep(16 * count);
}

async function centerOf(element: Element): Promise<{ x: number; y: number }> {
  // P2B phantom-click fix (2026-12-30, e2e63 executor-p2b): a detached or
  // zero-size element previously fell through to the ±1px viewport clamp and
  // dispatched a trusted click at (1, 1) — hitting whatever UI sits at the
  // top-left corner (nav sidebars, back buttons) and navigating/closing
  // surfaces mid-spec. Refuse instead: the caller re-resolves or fails loud.
  if (!element.isConnected) {
    throw new Error('locator click: element detached before click dispatch');
  }
  const initialRect = element.getBoundingClientRect();
  if (initialRect.width <= 0 || initialRect.height <= 0) {
    throw new Error('locator click: element has a zero-size rect before click dispatch (detached or display:none)');
  }
  const inViewport =
    initialRect.width > 0 &&
    initialRect.height > 0 &&
    initialRect.left >= 0 &&
    initialRect.top >= 0 &&
    initialRect.right <= window.innerWidth &&
    initialRect.bottom <= window.innerHeight;
  let rect = initialRect;
  if (!inViewport) {
    element.scrollIntoView({
      block: 'center',
      inline: 'center',
      behavior: 'instant' as ScrollBehavior,
    });
    await waitAnimationFrames(2);
    rect = element.getBoundingClientRect();
  }
  const x = Math.min(Math.max(rect.left + rect.width / 2, 1), window.innerWidth - 1);
  const y = Math.min(Math.max(rect.top + rect.height / 2, 1), window.innerHeight - 1);
  return { x, y };
}

export function createLocator(
  getDoc: DocGetter,
  selector: string,
  options: LocatorOptions = {},
  getApi: () => DebuggerApiView | undefined = () => undefined,
): Locator {
  const defaultTimeoutMs = () => options.timeoutMs ?? 5_000;
  const predicate = options.predicate;
  const matches = (element: Element): boolean => (predicate ? predicate(element) : true);
  const queryAll = (): Element[] => Array.from(getDoc().querySelectorAll(selector)).filter(matches);
  const queryOne = (): Element | null =>
    Array.from(getDoc().querySelectorAll(selector)).find(matches) ?? null;

  const retry = async <T>(probe: () => T | null, timeoutMs: number): Promise<T> => {
    const deadline = nativeMonotonicNow() + timeoutMs;
    const explicitIntervalMs = options.intervalMs;
    let attempt = 0;
    let result = probe();
    while (result === null || result === false) {
      const remaining = deadline - nativeMonotonicNow();
      if (remaining <= 0) break;
      await nativeSleep(Math.min(nextPollIntervalMs(attempt++, explicitIntervalMs), remaining));
      result = probe();
    }
    if (result === null || result === false) {
      throw new Error(
        `locator timeout: ${selector} did not satisfy condition within ${timeoutMs}ms`,
      );
    }
    return result as T;
  };

  const stabilityGate = async (): Promise<void> => {
    const tracker = getApi()?.getStability;
    if (!tracker || tracker().stable) return;
    const deadline = nativeMonotonicNow() + 2_000;
    while (!tracker().stable && nativeMonotonicNow() < deadline) {
      await nativeSleep(10);
    }
  };

  const actionability = async (timeoutMs: number): Promise<Element> => {
    return retry(() => {
      const element = queryOne();
      return element && isElementVisible(element) ? element : null;
    }, timeoutMs);
  };

  const fire = (
    element: Element,
    type: string,
    init: EventInit = { bubbles: true, cancelable: true },
  ): boolean => {
    return element.dispatchEvent(new MouseEvent(type, init));
  };

  const act = async (
    timeoutMs: number,
    perform: (element: Element) => void | Promise<void>,
  ): Promise<void> => {
    const element = await actionability(timeoutMs);
    await perform(element);
    await stabilityGate();
  };

  const locatorObj: Locator = {
    async click(opts) {
      // E2E23-F1 (2026-12-30): popups that re-render between resolution and
      // dispatch (Base UI close/reopen on selection, keepMounted view branches)
      // leave the resolved element detached/zero-size at dispatch time. Re-run
      // the actionability+dispatch cycle once on a freshly resolved element;
      // a second failure is a real defect and fails loud as before.
      const dispatch = () =>
        act(opts?.timeoutMs ?? defaultTimeoutMs(), async (element) => {
        const real = realInput();
        if (real) {
          // Trusted clicks are hit-tested by the browser at dispatch time; if
          // layout shifted since the point was computed (late settle inside a
          // freshly opened surface, in-dialog scrolling) the click silently
          // lands on whatever is painted at that point instead. Verify the
          // click actually reached the element and re-aim when it drifted.
          for (let attempt = 0; attempt < 3; attempt += 1) {
            await waitForTrustedClickTargetClear(element);
            ensureTrustedClickTarget(element);
            // Value-convergence settle gate (e2e23-p5): pages with continuous
            // layout churn (leafer card grid auto-fit reflow, dashboard canvas
            // resize) shift the target between point computation and dispatch;
            // wait for the rect to read identical twice before aiming — a
            // gated convergence wait, never a blind sleep.
            let stableRect = '';
            for (let settle = 0; settle < 30; settle += 1) {
              const nextRect = JSON.stringify(element.getBoundingClientRect());
              if (nextRect === stableRect) break;
              stableRect = nextRect;
              await waitAnimationFrames(2);
            }
            const { x, y } = await centerOf(element);
            let sawClick = false;
            let landed = false;
            // The click event's target is the common ancestor of the press and
            // release targets. A discrete-event re-render between press and
            // release (selection state swapping the panel subtree, e.g.
            // dashboard editor) replaces the press target's node, so the click
            // retargets to the nearest common ancestor while the interaction
            // itself DID hit the element (its handler ran). Verify on both the
            // pointerdown and the click: if either landed inside the element,
            // the user-level press hit the right thing (e2e23-p5).
            let pressLanded = false;
            const pressVerify = (event: Event): void => {
              const target = event.target;
              if (target === element || (target instanceof Node && element.contains(target))) {
                pressLanded = true;
              }
            };
            document.addEventListener('pointerdown', pressVerify, { capture: true, once: true });
            const verify = (event: Event): void => {
              sawClick = true;
              const target = event.target;
              if (target === element || (target instanceof Node && element.contains(target))) {
                landed = true;
              } else {
                (window as unknown as { __P5_LAST_MISS__?: string }).__P5_LAST_MISS__ =
                  'tgt=' + (target instanceof Element ? target.tagName + ':' + (target.textContent || '').slice(0, 40) : String(target)) + ' xy=' + x + ',' + y + ' elemRect=' + JSON.stringify(element.getBoundingClientRect());
              }
            };
            document.addEventListener('click', verify, { capture: true, once: true });
            try {
              await real('input.click', { x, y });
            } finally {
              document.removeEventListener('click', verify, true);
              document.removeEventListener('pointerdown', pressVerify, true);
            }
            if (landed || pressLanded) return;
            // The dispatch channel produced no click event at all (mocked
            // input in unit tests, or a non-bubbling target) — retrying on an
            // unverifiable channel would multiply clicks; keep the single
            // dispatch contract.
            if (!sawClick) return;
          }
          // E2E23-F1B (2026-12-30): every verified dispatch landed on another
          // element (a closed-but-still-mounted surface remnant, a late
          // layout shift). The old tail re-dispatched blindly and returned
          // success, so the intended element never received the click and the
          // failure surfaced as an unrelated downstream timeout. Fail loud
          // with the covering element instead.
          const rect = element.getBoundingClientRect();
          const cover = typeof document.elementFromPoint === 'function'
            ? document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
            : null;
          const describeEl = (el: Element | null): string =>
            el
              ? `${el.tagName.toLowerCase()}${el.getAttribute('data-slot') ? `[data-slot=${el.getAttribute('data-slot')}]` : ''}${el.getAttribute('data-testid') ? `[data-testid=${el.getAttribute('data-testid')}]` : ''}`
              : 'none';
          console.warn(`[P5DRIFT] target=${describeEl(element)} cover=${describeEl(cover)} miss=${(window as unknown as { __P5_LAST_MISS__?: string }).__P5_LAST_MISS__}`);
          throw new Error(
            `locator click: 3 trusted dispatches at the element's own center all landed elsewhere (cover: ${cover ? `${cover.tagName.toLowerCase()}${cover.getAttribute('data-slot') ? `[data-slot=${cover.getAttribute('data-slot')}]` : ''}` : 'none'})`,
          );
        }
        fire(element, 'pointerover');
        fire(element, 'mouseover');
        fire(element, 'pointerdown');
        fire(element, 'mousedown');
        fire(element, 'pointerup');
        fire(element, 'mouseup');
        if (element instanceof HTMLElement) element.click();
        else element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      });
      try {
        await dispatch();
      } catch (first) {
        const message = String(first);
        if (
          !message.includes('detached before click dispatch') &&
          !message.includes('zero-size rect before click dispatch')
        ) {
          throw first;
        }
        try {
          await dispatch();
        } catch (second) {
          throw new Error(`${String(second)} (re-resolved dispatch also failed; first: ${message})`);
        }
      }
    },
    async dblclick(opts) {
      await act(opts?.timeoutMs ?? defaultTimeoutMs(), (element) => {
        fire(element, 'dblclick');
      });
    },
    async fill(text, opts) {
      const timeoutMs = opts?.timeoutMs ?? defaultTimeoutMs();
      const element = await actionability(timeoutMs);
      if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) {
        throw new Error(`locator fill: element is not fillable: ${selector}`);
      }
      element.focus();
      const setter = Object.getOwnPropertyDescriptor(
        element instanceof HTMLInputElement
          ? HTMLInputElement.prototype
          : HTMLTextAreaElement.prototype,
        'value',
      )?.set;
      setter?.call(element, text);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      await stabilityGate();
    },
    async type(text, opts) {
      const timeoutMs = opts?.timeoutMs ?? defaultTimeoutMs();
      const element = await actionability(timeoutMs);
      if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) {
        throw new Error(`locator type: element is not typable: ${selector}`);
      }
      element.focus();
      for (const char of text) {
        element.value += char;
        element.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true }));
      }
      await stabilityGate();
    },
    async press(key, opts) {
      await act(opts?.timeoutMs ?? defaultTimeoutMs(), (element) => {
        element.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
        element.dispatchEvent(new KeyboardEvent('keypress', { key, bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
      });
    },
    async hover(opts) {
      await act(opts?.timeoutMs ?? defaultTimeoutMs(), async (element) => {
        const real = realInput();
        if (real) {
          const { x, y } = await centerOf(element);
          await real('input.hover', { x, y });
          return;
        }
        fire(element, 'pointerover');
        fire(element, 'mouseover');
        fire(element, 'pointerenter', { bubbles: false });
        fire(element, 'mouseenter', { bubbles: false });
      });
    },
    async text(opts) {
      await retry(() => queryOne(), opts?.timeoutMs ?? defaultTimeoutMs());
      const element = queryOne() as HTMLElement;
      return element.innerText ?? element.textContent ?? '';
    },
    async innerHTML(opts) {
      await retry(() => (queryOne() ? queryOne() : null), opts?.timeoutMs ?? defaultTimeoutMs());
      return (queryOne() as Element).innerHTML;
    },
    async inputValue(opts) {
      await retry(() => (queryOne() ? queryOne() : null), opts?.timeoutMs ?? defaultTimeoutMs());
      const element = queryOne();
      return element ? readElementInputValue(element) : '';
    },
    async attr(name, opts) {
      await retry(() => queryOne(), opts?.timeoutMs ?? defaultTimeoutMs());
      return queryOne()?.getAttribute(name) ?? null;
    },
    async isVisible(opts) {
      try {
        await retry(
          () => {
            const element = queryOne();
            return element && isElementVisible(element) ? element : null;
          },
          opts?.timeoutMs ?? Math.min(defaultTimeoutMs(), 1_000),
        );
        return true;
      } catch {
        return false;
      }
    },
    async isEnabled(opts) {
      try {
        await retry(() => queryOne(), opts?.timeoutMs ?? Math.min(defaultTimeoutMs(), 1_000));
        const element = queryOne();
        return element ? isElementEnabled(element) : false;
      } catch {
        return false;
      }
    },
    async count() {
      return queryAll().length;
    },
    nth(index: number) {
      return createIndexedLocator(getDoc, selector, index, options, getApi);
    },
    first() {
      return this.nth(0);
    },
    last() {
      return createIndexedLocator(getDoc, selector, -1, options, getApi);
    },
    locator(sub: string) {
      // descendant composition starts a fresh element set: the parent's
      // index/name predicate must NOT flow into the child (a nth()'d parent's
      // predicate tests elements against the parent's own match list).
      return createLocator(
        getDoc,
        `${selector} ${sub}`,
        { ...options, predicate: undefined },
        getApi,
      );
    },
    async boundingBox(opts) {
      await retry(() => (queryOne() ? queryOne() : null), opts?.timeoutMs ?? defaultTimeoutMs());
      const rect = (queryOne() as Element).getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    },
    async selectOption(values, opts) {
      const timeoutMs = opts?.timeoutMs ?? defaultTimeoutMs();
      const element = await actionability(timeoutMs);
      if (!(element instanceof HTMLSelectElement)) {
        throw new Error(`locator selectOption: element is not a select: ${selector}`);
      }
      const wanted = Array.isArray(values) ? values : [values];
      for (const option of Array.from(element.options)) {
        option.selected = wanted.includes(option.value) || wanted.includes(option.label);
      }
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      await stabilityGate();
    },
    async check(opts) {
      await setChecked(
        selector,
        opts?.timeoutMs ?? defaultTimeoutMs(),
        actionability,
        stabilityGate,
        true,
      );
    },
    async uncheck(opts) {
      await setChecked(
        selector,
        opts?.timeoutMs ?? defaultTimeoutMs(),
        actionability,
        stabilityGate,
        false,
      );
    },
    async waitFor(state, opts) {
      const timeoutMs = opts?.timeoutMs ?? defaultTimeoutMs();
      await retry(() => {
        const elements = queryAll();
        if (state === 'attached') {
          return elements.length > 0 ? elements[0]! : null;
        }
        if (state === 'visible') {
          const element = elements[0];
          return element && isElementVisible(element) ? element : null;
        }
        const element = elements[0];
        if (!element) return document.body;
        return !isElementVisible(element) ? document.body : null;
      }, timeoutMs);
    },
  };

  const probeApi: LocatorProbeApi = {
    queryOne,
    count: () => queryAll().length,
    isVisible: () => {
      const element = queryOne();
      return Boolean(element && isElementVisible(element));
    },
    readText: () => {
      const element = queryOne();
      if (!element) return { found: false, value: null };
      return {
        found: true,
        value: (element as HTMLElement).innerText ?? element.textContent ?? '',
      };
    },
    readAttr: (name: string) => {
      const element = queryOne();
      if (!element) return { found: false, value: null };
      return { found: true, value: element.getAttribute(name) };
    },
    readInputValue: () => {
      const element = queryOne();
      if (!element) return { found: false, value: null };
      return { found: true, value: readElementInputValue(element) };
    },
    readEnabled: () => {
      const element = queryOne();
      if (!element) return { found: false, value: null };
      return { found: true, value: isElementEnabled(element) };
    },
    intervalMs: options.intervalMs,
  };
  (locatorObj as ProbeCarrier)[LOCATOR_PROBE] = probeApi;
  return locatorObj;
}

function createIndexedLocator(
  getDoc: DocGetter,
  selector: string,
  index: number,
  options: LocatorOptions,
  getApi: () => DebuggerApiView | undefined,
): Locator {
  const basePredicate = options.predicate;
  const baseMatches = (element: Element): boolean =>
    basePredicate ? basePredicate(element) : true;
  const indexedPredicate = (element: Element): boolean => {
    const filtered = Array.from(getDoc().querySelectorAll(selector)).filter(baseMatches);
    if (filtered.length === 0) return false;
    const resolved = index < 0 ? filtered.length + index : index;
    return filtered[resolved] === element;
  };
  return createLocator(getDoc, selector, { ...options, predicate: indexedPredicate }, getApi);
}

async function setChecked(
  selector: string,
  timeoutMs: number,
  actionability: (timeoutMs: number) => Promise<Element>,
  stabilityGate: () => Promise<void>,
  checked: boolean,
): Promise<void> {
  const element = await actionability(timeoutMs);
  if (!(element instanceof HTMLInputElement)) {
    throw new Error(`locator check: element is not checkable: ${selector}`);
  }
  element.checked = checked;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  await stabilityGate();
}
