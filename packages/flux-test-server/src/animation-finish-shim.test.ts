import { describe, expect, it } from 'vitest';
import { buildAnimationFinishShimSource } from './animation-finish-shim.js';

interface AnimationStub {
  finish(): void;
}

interface ObserverStub {
  callback: (records: Array<{ addedNodes?: unknown[]; type?: string; target?: unknown }>) => void;
  observeCalls: Array<{ target: unknown; options: unknown }>;
}

function createStubDom() {
  const styleNodes: Array<{ textContent: string }> = [];
  const finishedAnimations: string[] = [];
  const observers: ObserverStub[] = [];
  let rafQueue: Array<() => void> = [];

  const documentElement = {
    attrs: new Map<string, string>(),
    setAttribute(name: string, value: string) {
      this.attrs.set(name, value);
    },
    getAttribute(name: string) {
      return this.attrs.get(name) ?? null;
    },
    getAnimations: (): AnimationStub[] => [
      {
        finish() {
          finishedAnimations.push('root');
        },
      },
    ],
  };

  const document = {
    head: { appendChild: (node: { textContent: string }) => styleNodes.push(node) },
    documentElement,
    createElement() {
      return {
        attrs: new Map<string, string>(),
        textContent: '',
        setAttribute(name: string, value: string) {
          this.attrs.set(name, value);
        },
        getAttribute(name: string) {
          return this.attrs.get(name) ?? null;
        },
      };
    },
  };

  const MutationObserver = class {
    callback: ObserverStub['callback'];
    observeCalls: ObserverStub['observeCalls'] = [];
    constructor(callback: ObserverStub['callback']) {
      this.callback = callback;
      observers.push(this as unknown as ObserverStub);
    }
    observe(target: unknown, options: unknown) {
      this.observeCalls.push({ target, options });
    }
    disconnect() {}
  };

  const requestAnimationFrame = (cb: () => void) => {
    rafQueue.push(cb);
    return rafQueue.length;
  };

  const flushFrames = () => {
    const queue = rafQueue;
    rafQueue = [];
    for (const cb of queue) cb();
  };

  const window: Record<string, unknown> = {};

  // Indirect eval inside a function scope: the shim sources reference
  // window/document as free identifiers and return their completion value
  // (new Function bodies do NOT propagate completion values).
  const evalSource = (source: string) =>
    // eslint-disable-next-line no-new-func -- shim sources are plain IIFE strings by contract
    new Function(
      'src',
      'window',
      'document',
      'MutationObserver',
      'requestAnimationFrame',
      'return eval(src);',
    )(source, window, document, MutationObserver, requestAnimationFrame);

  const initialResult = evalSource(buildAnimationFinishShimSource()) as Record<string, unknown>;

  const shim = window.__fluxAnimFinish as {
    apply: () => void;
    scrubbed: { count: number };
  };
  return {
    window,
    documentElement,
    styleNodes,
    finishedAnimations,
    observers,
    flushFrames,
    shim,
    evalSource,
    initialResult,
  };
}

function makeElement(label: string, finished: string[]) {
  return {
    nodeType: 1,
    getAnimations: (): AnimationStub[] => [
      {
        finish() {
          finished.push(label);
        },
      },
    ],
  };
}

describe('animation finish shim', () => {
  it('defines the arm face without setting the marker attribute at define time', () => {
    const harness = createStubDom();
    expect(harness.initialResult).toEqual({ applied: false });
    expect(typeof harness.shim.apply).toBe('function');
    expect(harness.documentElement.getAttribute('data-flux-test-anim')).toBeNull();
  });

  it('apply() marks the document root and finishes mounted animations', () => {
    const harness = createStubDom();
    harness.shim.apply();
    expect(harness.documentElement.getAttribute('data-flux-test-anim')).toBe('finish');
    expect(harness.finishedAnimations).toContain('root');
    expect(harness.shim.scrubbed.count).toBeGreaterThan(0);
    // scoped zero-duration stylesheet injected exactly once, under the marker
    expect(harness.styleNodes).toHaveLength(1);
    expect(harness.styleNodes[0]!.textContent).toContain("html[data-flux-test-anim='finish']");
    expect(harness.styleNodes[0]!.textContent).toContain('animation-duration: 0s !important');
    expect(harness.styleNodes[0]!.textContent).toContain('transition-duration: 0s !important');
  });

  it('scrubs newly added subtrees and data-closed flips through the MutationObserver', () => {
    const harness = createStubDom();
    const observer = harness.observers[0]!;
    expect(observer.observeCalls).toHaveLength(1);
    expect(observer.observeCalls[0]!.options).toMatchObject({
      subtree: true,
      childList: true,
      attributes: true,
    });

    const mountFinished: string[] = [];
    observer.callback([{ addedNodes: [makeElement('mount', mountFinished)] }]);
    harness.flushFrames();
    expect(mountFinished).toEqual(['mount']);

    const exitFinished: string[] = [];
    observer.callback([{ type: 'attributes', target: makeElement('exit', exitFinished) }]);
    harness.flushFrames();
    expect(exitFinished).toEqual(['exit']);
  });

  it('is idempotent once defined', () => {
    const harness = createStubDom();
    // second eval against the same window hits the __fluxAnimFinish guard
    const again = harness.evalSource(buildAnimationFinishShimSource());
    expect(again).toEqual({ applied: false, already: true });
  });
});
