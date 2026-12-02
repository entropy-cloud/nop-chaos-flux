// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebExpect } from './expect-web.js';
import { createLocator } from './locator.js';
import type { DebuggerApiView } from './types.js';

let doc: Document;

function makeApi(): DebuggerApiView {
  return { controllerId: 'c-1', sessionId: 's-1', getSnapshot: () => ({}) } as DebuggerApiView;
}

const locator = (selector: string) =>
  createLocator(
    () => doc,
    selector,
    { timeoutMs: 300, intervalMs: 20 },
    () => makeApi(),
  );
const expectWeb = createWebExpect(vi.fn());

beforeEach(() => {
  doc = document;
  doc.body.innerHTML = '';
});

describe('expectWeb (Playwright-style web assertions)', () => {
  it('toBeVisible passes immediately for visible elements', async () => {
    doc.body.innerHTML = '<div id="a">hello</div>';
    await expectWeb(locator('#a')).toBeVisible({ timeoutMs: 200 });
  });

  it('retries until a delayed element mounts, then passes', async () => {
    setTimeout(() => {
      doc.body.innerHTML = '<div id="late">late</div>';
    }, 100);
    await expectWeb(locator('#late')).toBeVisible({ timeoutMs: 1_000 });
  });

  it('throws with selector-kind-actual message on timeout', async () => {
    doc.body.innerHTML = '<div id="b">wrong text</div>';
    await expect(
      expectWeb(locator('#b')).toContainText('expected text', { timeoutMs: 200 }),
    ).rejects.toThrow(/toContainText[\s\S]*expected "expected text"[\s\S]*last actual/);
  });

  it('not.toBeVisible passes for absent elements', async () => {
    await expectWeb(locator('#missing')).not.toBeVisible({ timeoutMs: 200 });
  });

  it('not.toHaveCount inverts a passing assertion into failure', async () => {
    doc.body.innerHTML = '<span></span><span></span>';
    await expectWeb(locator('span')).toHaveCount(2, { timeoutMs: 200 });
    await expect(expectWeb(locator('span')).not.toHaveCount(2, { timeoutMs: 200 })).rejects.toThrow(
      /not toHaveCount/,
    );
  });

  it('toHaveAttribute supports presence-only and exact-value forms', async () => {
    doc.body.innerHTML = '<input id="c" data-density="compact">';
    await expectWeb(locator('#c')).toHaveAttribute('data-density', 'compact', { timeoutMs: 200 });
    await expectWeb(locator('#c')).toHaveAttribute('data-density', undefined, { timeoutMs: 200 });
    doc.body.innerHTML = '<input id="d">';
    await expectWeb(locator('#d')).not.toHaveAttribute('data-density', undefined, {
      timeoutMs: 200,
    });
  });

  it('toHaveValue retries on input value', async () => {
    doc.body.innerHTML = '<input id="e" value="v0">';
    setTimeout(() => {
      (doc.querySelector('#e') as HTMLInputElement).value = 'final';
    }, 60);
    await expectWeb(locator('#e')).toHaveValue('final', { timeoutMs: 1_000 });
  });

  it('toBeDisabled / toBeEnabled respect disabled state', async () => {
    doc.body.innerHTML = '<button id="f" disabled>x</button><button id="g">y</button>';
    await expectWeb(locator('#f')).toBeDisabled({ timeoutMs: 200 });
    await expectWeb(locator('#g')).toBeEnabled({ timeoutMs: 200 });
  });

  it('toHaveText trims before comparing', async () => {
    doc.body.innerHTML = '<p id="h">  padded  </p>';
    await expectWeb(locator('#h')).toHaveText('padded', { timeoutMs: 200 });
  });
});

describe('expectWeb §6.1 fast-path, truth matrix, timeoutMs:0 & native clock', () => {
  it('toBeHidden and not.toBeVisible return in < 50ms for absent and hidden elements even with timeoutMs: 5000', async () => {
    doc.body.innerHTML = '<div id="hidden-el" style="display:none">secret</div>';

    const t0 = performance.now();
    await expectWeb(locator('#absent-el')).toBeHidden({ timeoutMs: 5_000 });
    const absentHiddenMs = performance.now() - t0;
    expect(absentHiddenMs).toBeLessThan(50);

    const t1 = performance.now();
    await expectWeb(locator('#hidden-el')).toBeHidden({ timeoutMs: 5_000 });
    const hiddenElMs = performance.now() - t1;
    expect(hiddenElMs).toBeLessThan(50);

    const t2 = performance.now();
    await expectWeb(locator('#absent-el')).not.toBeVisible({ timeoutMs: 5_000 });
    const absentNotVisibleMs = performance.now() - t2;
    expect(absentNotVisibleMs).toBeLessThan(50);

    const t3 = performance.now();
    await expectWeb(locator('#hidden-el')).not.toBeVisible({ timeoutMs: 5_000 });
    const hiddenNotVisibleMs = performance.now() - t3;
    expect(hiddenNotVisibleMs).toBeLessThan(50);
  }, 25_000);

  it('timeoutMs: 0 still executes the initial probe', async () => {
    doc.body.innerHTML = '<div id="now">ready</div>';
    await expectWeb(locator('#now')).toBeVisible({ timeoutMs: 0 });
    await expectWeb(locator('#now')).toHaveText('ready', { timeoutMs: 0 });
    await expectWeb(locator('#absent')).toBeHidden({ timeoutMs: 0 });
    await expect(expectWeb(locator('#now')).toHaveText('wrong', { timeoutMs: 0 })).rejects.toThrow(
      /toHaveText/,
    );
  });

  it('supports SVG elements in toBeVisible / toBeHidden', async () => {
    doc.body.innerHTML = '<svg><rect id="svg-rect" width="10" height="10"></rect></svg>';
    await expectWeb(locator('#svg-rect')).toBeVisible({ timeoutMs: 100 });
    await expect(expectWeb(locator('#svg-rect')).toBeHidden({ timeoutMs: 60 })).rejects.toThrow(
      /toBeHidden/,
    );
  });

  it('enforces §6.1 9x2xnull truth matrix (missing element fails all 6 attr/state assertions even with .not)', async () => {
    const missing = locator('#does-not-exist');
    const short = { timeoutMs: 40 };

    // Visibility & count treat null as valid domain value (found: true)
    await expect(expectWeb(missing).toBeVisible(short)).rejects.toThrow(/toBeVisible/);
    await expectWeb(missing).not.toBeVisible({ timeoutMs: 5_000 });
    await expectWeb(missing).toBeHidden({ timeoutMs: 5_000 });
    await expect(expectWeb(missing).not.toBeHidden(short)).rejects.toThrow(/not toBeHidden/);
    await expectWeb(missing).toHaveCount(0, short);
    await expectWeb(missing).not.toHaveCount(1, short);
    await expect(expectWeb(missing).not.toHaveCount(0, short)).rejects.toThrow(/not toHaveCount/);

    // 6 property/state assertions MUST fail for null on BOTH positive and .not (strict existence; fixes v1 toBeDisabled false pass)
    await expect(expectWeb(missing).toContainText('x', short)).rejects.toThrow(/toContainText/);
    await expect(expectWeb(missing).not.toContainText('x', short)).rejects.toThrow(
      /not toContainText/,
    );

    await expect(expectWeb(missing).toHaveText('x', short)).rejects.toThrow(/toHaveText/);
    await expect(expectWeb(missing).not.toHaveText('x', short)).rejects.toThrow(/not toHaveText/);

    await expect(expectWeb(missing).toHaveAttribute('data-x', '1', short)).rejects.toThrow(
      /toHaveAttribute/,
    );
    await expect(expectWeb(missing).not.toHaveAttribute('data-x', '1', short)).rejects.toThrow(
      /not toHaveAttribute/,
    );
    await expect(
      expectWeb(missing).not.toHaveAttribute('data-x', undefined, short),
    ).rejects.toThrow(/not toHaveAttribute/);

    await expect(expectWeb(missing).toHaveValue('x', short)).rejects.toThrow(/toHaveValue/);
    await expect(expectWeb(missing).not.toHaveValue('x', short)).rejects.toThrow(/not toHaveValue/);

    await expect(expectWeb(missing).toBeEnabled(short)).rejects.toThrow(/toBeEnabled/);
    await expect(expectWeb(missing).not.toBeEnabled(short)).rejects.toThrow(/not toBeEnabled/);

    await expect(expectWeb(missing).toBeDisabled(short)).rejects.toThrow(/toBeDisabled/);
    await expect(expectWeb(missing).not.toBeDisabled(short)).rejects.toThrow(/not toBeDisabled/);
  }, 15_000);

  it('enforces §6.1 positive & .not matrix for present elements across all 9 assertions', async () => {
    doc.body.innerHTML = `
      <div id="vis">Hello World</div>
      <div id="hid" style="display:none">Hidden</div>
      <input id="inp" data-k="v" value="abc" />
      <button id="en">On</button>
      <button id="dis" disabled>Off</button>
    `;
    const short = { timeoutMs: 40 };

    await expectWeb(locator('#vis')).toBeVisible(short);
    await expect(expectWeb(locator('#vis')).not.toBeVisible(short)).rejects.toThrow(
      /not toBeVisible/,
    );
    await expectWeb(locator('#hid')).toBeHidden(short);
    await expectWeb(locator('#vis')).not.toBeHidden(short);

    await expectWeb(locator('#vis')).toContainText('World', short);
    await expectWeb(locator('#vis')).not.toContainText('Mars', short);
    await expectWeb(locator('#vis')).toHaveText('Hello World', short);
    await expectWeb(locator('#vis')).not.toHaveText('Hello', short);

    await expectWeb(locator('#inp')).toHaveAttribute('data-k', 'v', short);
    await expectWeb(locator('#inp')).not.toHaveAttribute('data-k', 'other', short);
    await expectWeb(locator('#inp')).toHaveValue('abc', short);
    await expectWeb(locator('#inp')).not.toHaveValue('xyz', short);

    await expectWeb(locator('#en')).toBeEnabled(short);
    await expectWeb(locator('#dis')).not.toBeEnabled(short);
    await expectWeb(locator('#dis')).toBeDisabled(short);
    await expectWeb(locator('#en')).not.toBeDisabled(short);
  });

  it('survives fake-clock overrides of performance.now and setTimeout without hanging', async () => {
    const origPerfNow = performance.now.bind(performance);
    const origSetTimeout = globalThis.setTimeout;
    const realStart = origPerfNow();
    performance.now = () => 0;
    globalThis.setTimeout = (() => {
      throw new Error('fake setTimeout should not be called by driver');
    }) as unknown as typeof globalThis.setTimeout;
    try {
      await expect(
        expectWeb(locator('#still-missing')).toBeVisible({ timeoutMs: 60 }),
      ).rejects.toThrow(/toBeVisible/);
      const realElapsed = origPerfNow() - realStart;
      expect(realElapsed).toBeLessThan(500);
    } finally {
      performance.now = origPerfNow;
      globalThis.setTimeout = origSetTimeout;
    }
  });
});
