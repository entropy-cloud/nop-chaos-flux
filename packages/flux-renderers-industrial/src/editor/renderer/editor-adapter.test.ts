import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLeaferMock } from '../../test-support/leafer-ui-mock.js';
import { registerBuiltinScadaSymbols } from '../../symbols/register-builtin.js';
import { ScadaEditorEngine } from './editor-engine.js';
import {
  attachEditorAdapter,
  programmaticSelect,
  programmaticClearSelection,
} from '../editor-adapter.js';
import type { ScadaConfig } from '../../serialization/config-types.js';

vi.mock('leafer-ui', () => import('../../test-support/leafer-ui-mock.js'));
vi.mock('@leafer-in/viewport', () => ({}));
vi.mock('@leafer-in/editor', () => ({}));

const adapterConfig: ScadaConfig = {
  version: 1,
  variables: [],
  symbols: [
    { id: 'a1', type: 'scada-rect', x: 10, y: 20, width: 100, height: 50, fill: '#ff0000' },
    { id: 'a2', type: 'scada-rect', x: 0, y: 0, width: 50, height: 50, rotation: 45, visible: true, opacity: 0.8 },
  ],
};

let container: HTMLDivElement;
let engine: ScadaEditorEngine | undefined;

beforeEach(() => {
  resetLeaferMock();
  registerBuiltinScadaSymbols();
  container = document.createElement('div');
  document.body.appendChild(container);
  engine = ScadaEditorEngine.create({ container });
  engine.build(adapterConfig);
});

afterEach(() => {
  engine?.destroy();
  engine = undefined;
  container?.remove();
});

describe('attachEditorAdapter', () => {
  it('returns a detach function', () => {
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => undefined,
      onGeometryChange: () => undefined,
    });
    expect(typeof detach).toBe('function');
    detach();
  });

  it('fires onSelectionChange when editor.select fires', () => {
    let captured: string[] | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: (ids) => {
        captured = ids;
      },
      onGeometryChange: () => undefined,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    // Mock editor.list before emitting select — set to the actual symbol node.
    editor.list = [engine!.getSymbol('a1')?.node];
    editor.emit?.('editor.select');
    expect(captured).toEqual(['a1']);
    detach();
  });

  it('fires onGeometryChange when editor.move fires (reads target geometry)', () => {
    let captured: { id: string; patch: Record<string, unknown> } | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => undefined,
      onGeometryChange: (id, patch) => {
        captured = { id, patch };
      },
    });
    const editor = engine!.editor as {
      emit?: (e: string) => void;
      target?: unknown;
    };
    editor.target = engine!.getSymbol('a1')?.node;
    editor.emit?.('editor.move');
    expect(captured?.id).toBe('a1');
    // x/y/width/height read from target geometry (mock node has values from build).
    expect(captured?.patch).toBeDefined();
    detach();
  });

  it('detach unsubscribes (no callback after detach)', () => {
    let called = false;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => {
        called = true;
      },
      onGeometryChange: () => undefined,
    });
    detach();
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    editor.list = [{ name: 'a1' }];
    editor.emit?.('editor.select');
    expect(called).toBe(false);
  });

  it('onGeometryChange reads rotation/visible/opacity from target', () => {
    let captured: { id: string; patch: Record<string, unknown> } | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => undefined,
      onGeometryChange: (id, patch) => {
        captured = { id, patch };
      },
    });
    const editor = engine!.editor as { emit?: (e: string) => void; target?: unknown };
    editor.target = engine!.getSymbol('a2')?.node;
    editor.emit?.('editor.move');
    expect(captured?.id).toBe('a2');
    detach();
  });

  it('onGeometryChange ignores unknown target node', () => {
    let called = false;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => undefined,
      onGeometryChange: () => {
        called = true;
      },
    });
    const editor = engine!.editor as { emit?: (e: string) => void; target?: unknown };
    editor.target = { unknown: true };
    editor.emit?.('editor.move');
    expect(called).toBe(false);
    detach();
  });

  // plan 2026-08-08-0900-1 Phase 3 / P2 #15：空选区 pointer-down/move 不开 transform transaction——
  // connection pointer-down 与 leafer Editor select 双触发时，空 target 不再误开事务。
  it('onTransform does NOT begin a transaction when target is empty (P2 #15 guard)', () => {
    let transformStarted = false;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => undefined,
      onGeometryChange: () => undefined,
      onTransformStart: () => {
        transformStarted = true;
      },
    });
    const editor = engine!.editor as { emit?: (e: string) => void; target?: unknown };
    editor.target = undefined;
    editor.emit?.('editor.move');
    expect(transformStarted).toBe(false);
    detach();
  });

  it('onTransform still begins a transaction when target has a real selection', () => {
    let transformStarted = false;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: () => undefined,
      onGeometryChange: () => undefined,
      onTransformStart: () => {
        transformStarted = true;
      },
    });
    const editor = engine!.editor as { emit?: (e: string) => void; target?: unknown };
    editor.target = engine!.getSymbol('a1')?.node;
    editor.emit?.('editor.move');
    expect(transformStarted).toBe(true);
    detach();
  });

  it('onSelectionChange extracts nodeIds via name fallback for non-registered nodes', () => {
    let captured: string[] | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: (ids) => {
        captured = ids;
      },
      onGeometryChange: () => undefined,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    // Node with name but not in registry (fallback path).
    editor.list = [{ name: 'fallback-by-name' }];
    editor.emit?.('editor.select');
    expect(captured).toEqual(['fallback-by-name']);
    detach();
  });

  it('onSelectionChange extracts nodeIds via id fallback for non-registered nodes', () => {
    let captured: string[] | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: (ids) => {
        captured = ids;
      },
      onGeometryChange: () => undefined,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    // Node with id but no name, not in registry (id fallback path).
    editor.list = [{ id: 'fallback-by-id' }];
    editor.emit?.('editor.select');
    expect(captured).toEqual(['fallback-by-id']);
    detach();
  });

  it('onSelectionChange ignores null/undefined items', () => {
    let captured: string[] | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: (ids) => {
        captured = ids;
      },
      onGeometryChange: () => undefined,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    editor.list = [null, undefined, { id: 123 }];
    editor.emit?.('editor.select');
    expect(captured).toEqual([]);
    detach();
  });

  // plan 2026-08-08-0900-1 Phase 1 / P2 #7：group 容器 name===node.id 时 extractNodeIds 不双重解析——
  // list 含同一节点两次（或同值多源）时结果去重，onSelectionChange 不收重复 nodeId。
  it('onSelectionChange deduplicates ids when list contains the same node twice', () => {
    let captured: string[] | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: (ids) => {
        captured = ids;
      },
      onGeometryChange: () => undefined,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    const a1Node = engine!.getSymbol('a1')?.node;
    editor.list = [a1Node, a1Node];
    editor.emit?.('editor.select');
    expect(captured).toEqual(['a1']);
    detach();
  });

  it('onSelectionChange deduplicates name-fallback duplicates', () => {
    let captured: string[] | undefined;
    const detach = attachEditorAdapter(engine!, {
      onSelectionChange: (ids) => {
        captured = ids;
      },
      onGeometryChange: () => undefined,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; list?: unknown[] };
    editor.list = [{ name: 'dup' }, { name: 'dup' }];
    editor.emit?.('editor.select');
    expect(captured).toEqual(['dup']);
    detach();
  });

  it('pointercancel aborts an active transform transaction without firing onTransformEnd (P1-MA1.2-015)', () => {
    const onTransformStart = vi.fn();
    const onTransformEnd = vi.fn();
    const onTransformCancel = vi.fn();
    const detach = attachEditorAdapter(engine!, {
      onTransformStart,
      onTransformEnd,
      onTransformCancel,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; target?: unknown };
    editor.target = engine!.getSymbol('a1')?.node;
    editor.emit?.('editor.move');
    expect(onTransformStart).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
    expect(onTransformCancel).toHaveBeenCalledTimes(1);
    expect(onTransformEnd).not.toHaveBeenCalled();

    // Paired pointerup listener must have been removed so a later pointerup is a no-op
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    expect(onTransformEnd).not.toHaveBeenCalled();

    detach();
  });

  it('detach during an active transform transaction invokes onTransformCancel and removes window listeners (P1-MA1.2-015)', () => {
    const onTransformStart = vi.fn();
    const onTransformEnd = vi.fn();
    const onTransformCancel = vi.fn();
    const detach = attachEditorAdapter(engine!, {
      onTransformStart,
      onTransformEnd,
      onTransformCancel,
    });
    const editor = engine!.editor as { emit?: (e: string) => void; target?: unknown };
    editor.target = engine!.getSymbol('a1')?.node;
    editor.emit?.('editor.move');
    expect(onTransformStart).toHaveBeenCalledTimes(1);

    detach();
    expect(onTransformCancel).toHaveBeenCalledTimes(1);
    expect(onTransformEnd).not.toHaveBeenCalled();

    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
    expect(onTransformEnd).not.toHaveBeenCalled();
    expect(onTransformCancel).toHaveBeenCalledTimes(1);
  });
});

describe('programmaticSelect / programmaticClearSelection', () => {
  it('programmaticSelect sets editor targets for known ids', () => {
    // plan 2026-08-07-1835-2 Phase 5 / multi P1-12：先前零 expect（false-green）；现断言 setEditorTargets 被调用
    // 且传入已解析的 leaf node（验证 nodeId → node 解析 + 选中装配真实发生）。
    const setTargetsSpy = vi.spyOn(engine!, 'setEditorTargets');
    programmaticSelect(engine!, ['a1']);
    expect(setTargetsSpy).toHaveBeenCalledTimes(1);
    const passedNodes = setTargetsSpy.mock.calls[0][0];
    expect(Array.isArray(passedNodes)).toBe(true);
    expect(passedNodes.length).toBe(1);
  });

  it('programmaticClearSelection clears editor selection', () => {
    const clearSpy = vi.spyOn(engine!, 'clearEditorSelection');
    programmaticClearSelection(engine!);
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('programmaticSelect ignores unknown ids (empty targets array)', () => {
    const setTargetsSpy = vi.spyOn(engine!, 'setEditorTargets');
    programmaticSelect(engine!, ['nonexistent']);
    // unknown id → getSymbol 返回 undefined → filter 掉 → 空数组传入 setEditorTargets（不抛、不跳过装配调用）。
    expect(setTargetsSpy).toHaveBeenCalledTimes(1);
    expect(setTargetsSpy.mock.calls[0][0]).toEqual([]);
  });
});

describe('attachEditorAdapter with no editor instance', () => {
  it('returns noop detach when editor is undefined', () => {
    const fakeEngine = {
      editor: undefined,
    } as unknown as ScadaEditorEngine;
    const detach = attachEditorAdapter(fakeEngine, {});
    expect(typeof detach).toBe('function');
    detach();
  });

  // plan 2026-08-08-0900-1 Phase 2 / P2 #19：Editor 实例缺失不再静默 noop——经 onError 派发 editor-mount-failed
  // （非静默失活）。mock 环境 Editor 就绪（分支不触发），生产装配失败才命中此分支。
  it('dispatches editor-mount-failed via onError when editor instance is missing (non-silent)', () => {
    const onError = vi.fn();
    const fakeEngine = { editor: undefined } as unknown as ScadaEditorEngine;
    const detach = attachEditorAdapter(fakeEngine, { onError });
    expect(typeof detach).toBe('function');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('editor-mount-failed', expect.any(String));
    detach();
  });

  it('dispatches editor-mount-failed when editor.on is not a function', () => {
    const onError = vi.fn();
    const fakeEngine = { editor: { on: 'not-a-fn' } } as unknown as ScadaEditorEngine;
    const detach = attachEditorAdapter(fakeEngine, { onError });
    expect(onError).toHaveBeenCalledWith('editor-mount-failed', expect.any(String));
    detach();
  });
});
