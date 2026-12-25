import { describe, expect, it } from 'vitest';
import { shallowEqual } from '@nop-chaos/flux-core';
import { createStateKernel } from '../kernel.js';
// Registers the test-level 'stage-a' backend (Decision D1 replica).
import './stage-a-kernel-replica.js';
import type { StateKernel } from '../kernel-contract.js';

// WI11 backend-switch harness (plan 2026-12-24-0900-1 Phase 2): the frozen
// S-01..S-15 suite runs unmodified against both record-storage backends via
// the test-level `options.backend` seam. Production default is untouched
// here; the frozen `kernel-contract.ts` surface is untouched. The backend is
// bound per describe closure — no module-top mutable harness state (test
// module-top containers are a registered scanner surface).
const BACKENDS = ['stage-a', 'signal'] as const;

function describeBothBackends(
  name: string,
  body: (createKernel: () => StateKernel) => void,
): void {
  for (const backend of BACKENDS) {
    describe(`${name} [backend=${backend}]`, () => {
      body(() => createStateKernel({ backend }));
    });
  }
}

// S-01 — design §6.5 (glitch-free): batch 内连续写互依赖双路径，batch 结束前零
// 中间态通知，受影响 listener 恰好一次。
describeBothBackends('S-01 batch glitch-free', (createKernel) => {
  it('S-01 holds intermediate state silent and notifies each affected listener exactly once', () => {
    const kernel = createKernel();
    const observed: string[] = [];
    let aCalls = 0;
    let bCalls = 0;
    kernel.subscribeDeps(['a'], () => {
      aCalls += 1;
      observed.push(`a:${kernel.get('b')}`);
    });
    kernel.subscribeDeps(['b'], () => {
      bCalls += 1;
      observed.push(`b:${kernel.get('a')}`);
    });

    kernel.batch(() => {
      kernel.set('a', 1);
      kernel.set('b', 2);
      expect(aCalls).toBe(0);
      expect(bCalls).toBe(0);
    });

    expect(aCalls).toBe(1);
    expect(bCalls).toBe(1);
    expect(observed).toEqual(['a:2', 'b:1']);
    expect(kernel.get('a')).toBe(1);
    expect(kernel.get('b')).toBe(2);
  });
});

// S-02 — design §6.5 (glitch-free): computed 链 A→B→C 级联写入后单次读取
// C.get() 得到一致终态，不暴露中间值。
describeBothBackends('S-02 computed chain consistent final state', (createKernel) => {
  it('S-02 single read of C yields the consistent final state across an A→B→C chain', () => {
    const kernel = createKernel();
    kernel.set('a', 1);
    const b = kernel.computed(() => (Number(kernel.get('a')) || 0) + 1);
    const c = kernel.computed(() => (b.get() || 0) * 2);
    expect(c.get()).toBe(4);

    kernel.set('a', 10);
    expect(c.get()).toBe(22);

    let notified = 0;
    const unsubscribe = c.subscribe(() => {
      notified += 1;
    });
    kernel.set('a', 10);
    kernel.set('a', 11);
    expect(notified).toBe(1);
    expect(c.get()).toBe(24);
    unsubscribe();
  });
});

// S-03 — design §6.5 (等值剪枝): watch 重跑 Object.is 相等 listener 不触发。
describeBothBackends('S-03 watch equality pruning (default Object.is)', (createKernel) => {
  it('S-03 does not invoke the listener when the re-evaluated value is Object.is-equal', () => {
    const kernel = createKernel();
    kernel.set('x', '1');
    kernel.set('y', '2');
    let calls = 0;
    const values: string[] = [];
    kernel.watch(
      () => `${kernel.get('x')}${kernel.get('y')}`,
      (next) => {
        calls += 1;
        values.push(next);
      },
    );

    kernel.set('y', '2');
    expect(calls).toBe(0);

    kernel.batch(() => {
      kernel.set('x', '12');
      kernel.set('y', '');
    });
    expect(calls).toBe(0);

    kernel.batch(() => {
      kernel.set('x', '1');
      kernel.set('y', '2');
    });
    expect(calls).toBe(0);

    kernel.set('y', '2x');
    expect(calls).toBe(1);
    expect(values).toEqual(['12x']);
  });
});

// S-04 — design §6.5 (等值剪枝): computed 上游写入但重算值相等时，下游订阅者
// 不收到通知、引用保持稳定。
describeBothBackends('S-04 computed equality pruning', (createKernel) => {
  it('S-04 keeps the reference stable and skips downstream notification on equal recompute', () => {
    const kernel = createKernel();
    kernel.set('n', 1);
    const computed = kernel.computed(() => ({ v: Math.max(Number(kernel.get('n')), 1) }), shallowEqual);
    const first = computed.get();
    expect(first).toEqual({ v: 1 });

    let notified = 0;
    const unsubscribe = computed.subscribe(() => {
      notified += 1;
    });

    kernel.set('n', -5);
    expect(notified).toBe(0);
    expect(computed.get()).toBe(first);

    kernel.set('n', 2);
    expect(notified).toBe(1);
    const next = computed.get();
    expect(next).toEqual({ v: 2 });
    expect(next).not.toBe(first);
    unsubscribe();
  });
});

// S-05 — design §6.5 (动态依赖): watch fn 条件分支切换后，旧分支依赖的写入
// 不再触发、新分支依赖的写入触发。
describeBothBackends('S-05 watch dynamic dependencies', (createKernel) => {
  it('S-05 stops firing on old-branch writes and fires on new-branch writes after the switch', () => {
    const kernel = createKernel();
    let branch: 'a' | 'b' = 'a';
    let calls = 0;
    kernel.watch(
      () => (branch === 'a' ? kernel.get('a') : kernel.get('b')),
      () => {
        calls += 1;
      },
    );

    kernel.set('b', 1);
    expect(calls).toBe(0);

    branch = 'b';
    kernel.set('a', 2);
    expect(calls).toBe(1);

    kernel.set('a', 3);
    expect(calls).toBe(1);

    kernel.set('b', 5);
    expect(calls).toBe(2);
  });
});

// S-06 — design §6.5 (动态依赖): 依赖集在重跑时整体替换（新增+移除路径混合），
// 订阅面与最新一次求值读取集严格一致。
describeBothBackends('S-06 dependency set fully replaced per evaluation', (createKernel) => {
  it('S-06 matches the latest read set exactly for watch and computed.dependencies', () => {
    const kernel = createKernel();
    let useAdded = false;
    let calls = 0;
    kernel.watch(
      () => {
        const base = Number(kernel.get('base')) || 0;
        return useAdded ? base + (Number(kernel.get('added')) || 0) : base + (Number(kernel.get('stale')) || 0);
      },
      () => {
        calls += 1;
      },
    );

    kernel.set('stale', 1);
    expect(calls).toBe(1);
    kernel.set('added', 1);
    expect(calls).toBe(1);

    useAdded = true;
    kernel.set('base', 10);
    expect(calls).toBe(2);

    kernel.set('stale', 99);
    expect(calls).toBe(2);
    kernel.set('added', 2);
    expect(calls).toBe(3);

    const computed = kernel.computed(() => (Number(kernel.get('p')) || 0) + (Number(kernel.get('q')) || 0));
    computed.get();
    expect([...computed.dependencies].sort()).toEqual(['p', 'q']);
  });
});

// S-07 — design §6.5 (batch): 嵌套 batch 归并到最外层边界，每个受影响 listener
// 只通知一次。
describeBothBackends('S-07 nested batch collapses', (createKernel) => {
  it('S-07 collapses nested batches into the outermost boundary with one notify', () => {
    const kernel = createKernel();
    let calls = 0;
    kernel.subscribeDeps(['a'], () => {
      calls += 1;
    });

    kernel.batch(() => {
      kernel.set('a', 1);
      kernel.batch(() => {
        kernel.set('a', 2);
        kernel.set('b', 3);
      });
      expect(calls).toBe(0);
    });

    expect(calls).toBe(1);
    expect(kernel.get('a')).toBe(2);
  });
});

// S-08 — design §6.5 (batch): batch 内 listener 级联写入排队到下一个 batch
// 边界，按登记序 BFS 处理，不递归（无栈溢出/无重入通知）。
describeBothBackends('S-08 cascaded listener writes queue to the next batch boundary', (createKernel) => {
  it('S-08 processes cascades BFS in registration order without recursion', () => {
    const kernel = createKernel();
    const order: string[] = [];
    kernel.subscribeDeps(['a'], () => {
      order.push('s1');
      kernel.set('b', 'set-by-s1');
    });
    kernel.subscribeDeps(['b'], () => {
      order.push(`s2:${String(kernel.get('a'))}`);
    });

    kernel.batch(() => {
      kernel.set('a', 1);
    });

    expect(order).toEqual(['s1', 's2:1']);
    expect(kernel.get('b')).toBe('set-by-s1');
  });

  it('S-08 drains a long cascaded chain without stack overflow', () => {
    const kernel = createKernel();
    const depth = 500;
    for (let i = 0; i < depth; i += 1) {
      const next = `k${i + 1}`;
      kernel.subscribeDeps([`k${i}`], () => {
        kernel.set(next, i);
      });
    }
    kernel.batch(() => {
      kernel.set('k0', 0);
    });
    expect(kernel.has(`k${depth}`)).toBe(true);
  });
});

// S-09 — design §6.5 (dispose): subscribeDeps 退订后同 key 写入不再通知该
// listener，且不影响其它订阅者。
describeBothBackends('S-09 subscribeDeps unsubscribe', (createKernel) => {
  it('S-09 cuts only the unsubscribed listener', () => {
    const kernel = createKernel();
    let first = 0;
    let second = 0;
    const unsubscribe = kernel.subscribeDeps(['a'], () => {
      first += 1;
    });
    kernel.subscribeDeps(['a'], () => {
      second += 1;
    });

    kernel.set('a', 1);
    expect(first).toBe(1);
    expect(second).toBe(1);

    unsubscribe();
    kernel.set('a', 2);
    expect(first).toBe(1);
    expect(second).toBe(2);
  });
});

// S-10 — design §6.5 (dispose): watch/computed.subscribe dispose 后对象被切断
// 依赖（后续写入不触发其求值）。
describeBothBackends('S-10 dispose cuts dependencies', (createKernel) => {
  it('S-10 disposed watch no longer re-runs its fn', () => {
    const kernel = createKernel();
    let runs = 0;
    const stop = kernel.watch(
      () => {
        runs += 1;
        return kernel.get('a');
      },
      () => {},
    );
    expect(runs).toBe(1);
    kernel.set('a', 1);
    expect(runs).toBe(2);

    stop();
    kernel.set('a', 2);
    expect(runs).toBe(2);
  });

  it('S-10 computed with no subscribers left is not re-evaluated by upstream writes', () => {
    const kernel = createKernel();
    let runs = 0;
    const computed = kernel.computed(() => {
      runs += 1;
      return (Number(kernel.get('a')) || 0) * 2;
    });
    const unsubscribe = computed.subscribe(() => {});
    computed.get();
    expect(runs).toBe(1);
    kernel.set('a', 1);
    expect(runs).toBe(2);

    unsubscribe();
    kernel.set('a', 3);
    expect(runs).toBe(2);
  });
});

// S-11 — design §6.5 (cycle): computed fn 重入自身 → fail-fast 抛错，不死循环、
// kernel 状态保持一致。
describeBothBackends('S-11 computed cycle fail-fast', (createKernel) => {
  it('S-11 throws on self re-entry and keeps kernel state consistent', () => {
    const kernel = createKernel();
    const computed: ReturnType<StateKernel['computed']> = kernel.computed(() =>
      Number(computed.get()) + 1,
    );
    expect(() => computed.get()).toThrow();

    kernel.set('a', 1);
    const other = kernel.computed(() => (Number(kernel.get('a')) || 0) + 41);
    expect(other.get()).toBe(42);
    kernel.set('a', 2);
    expect(other.get()).toBe(43);
  });
});

// S-12 — design §6.5 (untracked): fn 内对 kernel 外部数据的访问不进入依赖集，
// 其变化不触发通知。
describeBothBackends('S-12 untracked external reads', (createKernel) => {
  it('S-12 external mutations never trigger the watch', () => {
    const kernel = createKernel();
    let external = 0;
    let calls = 0;
    kernel.watch(
      () => (Number(kernel.get('a')) || 0) + external,
      () => {
        calls += 1;
      },
    );

    external = 100;
    kernel.set('b', 'unrelated');
    expect(calls).toBe(0);

    kernel.set('a', 1);
    expect(calls).toBe(1);
  });
});

// S-13 — design §6.5 (untracked) + §6 不变量 9: materializeVisible() 全量读
// 等价于 wildcard 依赖（保守），任意写入触发。kernel 侧的对应读取形态是
// wildcard 读（get('*')），与 collector 的 recordWildcard 对齐。
describeBothBackends('S-13 wildcard read is a conservative full dependency', (createKernel) => {
  it('S-13 any kernel write triggers a wildcard-reading watch', () => {
    const kernel = createKernel();
    let evaluations = 0;
    let calls = 0;
    kernel.watch(
      () => {
        kernel.get('*');
        evaluations += 1;
        return evaluations;
      },
      () => {
        calls += 1;
      },
    );

    kernel.set('anything', 1);
    expect(evaluations).toBe(2);
    expect(calls).toBe(1);
    kernel.set('other', 2);
    expect(evaluations).toBe(3);
    expect(calls).toBe(2);
  });
});

// S-14 — design §6.5 (自定义 equals): 显式 shallowEqual equals 下 props/meta
// 对象引用跨渲染保持稳定。
describeBothBackends('S-14 explicit shallowEqual keeps object references stable', (createKernel) => {
  it('S-14 keeps the same reference across shallow-equal recomputations', () => {
    const kernel = createKernel();
    kernel.set('disabled', false);
    kernel.set('className', 'a');
    const props = kernel.computed(
      () => ({ disabled: Boolean(kernel.get('disabled')), className: kernel.get('className') }),
      shallowEqual,
    );
    const first = props.get();

    kernel.batch(() => {
      kernel.set('disabled', 0);
      kernel.set('className', 'a');
    });
    expect(props.get()).toBe(first);

    kernel.set('className', 'b');
    const second = props.get();
    expect(second).not.toBe(first);
    expect(second).toEqual({ disabled: false, className: 'b' });
  });
});

// S-15 — design §6.5 (自定义 equals)。WI11 落地口径：跨后端真形态断言在本
// 套件转真——同一 equals 在 stage-a 与 signal 两后端给出相同剪枝决策
// （差分验收工件 legacy zustand 链对比已随 WI9 退役，证据版本钉死 06f3f751c）。
describeBothBackends('S-15 equals pruning decisions', (createKernel) => {
  it('S-15 prunes with Object.is and shallowEqual per the equals contract', () => {
    const kernel = createKernel();

    const runEqualsCase = <T>(
      label: string,
      path: string,
      equals: (a: T, b: T) => boolean,
      writes: unknown[],
    ) => {
      const decisions: string[] = [];

      kernel.watch(
        () => kernel.get(path) as T,
        () => {
          decisions.push(`${label}:notify`);
        },
        equals,
      );

      writes.forEach((value) => {
        kernel.set(path, value);
      });

      return decisions;
    };

    const objectIsCase = runEqualsCase<number>('is', 'a', Object.is, [2, 2, 3]);
    expect(objectIsCase).toEqual(['is:notify', 'is:notify']);

    const shallowCase = runEqualsCase<Record<string, unknown>>(
      'shallow',
      'obj',
      shallowEqual,
      [{ v: 2 }, { v: 2 }, { v: 3 }],
    );
    expect(shallowCase).toEqual(['shallow:notify', 'shallow:notify']);
  });

  it('S-15 cross-backend half: identical equals pruning decisions across stage-a and signal', () => {
    const collectDecisions = (backend: (typeof BACKENDS)[number]): string[] => {
      const kernel = createStateKernel({ backend });
      const decisions: string[] = [];
      kernel.watch(
        () => kernel.get('num') as number,
        () => {
          decisions.push('is:notify');
        },
        Object.is,
      );
      kernel.watch(
        () => kernel.get('obj') as Record<string, unknown>,
        () => {
          decisions.push('shallow:notify');
        },
        shallowEqual,
      );
      ([2, 2, 3] as number[]).forEach((value) => {
        kernel.set('num', value);
      });
      ([{ v: 2 }, { v: 2 }, { v: 3 }] as Record<string, unknown>[]).forEach((value) => {
        kernel.set('obj', value);
      });
      return decisions;
    };

    const stageADecisions = collectDecisions('stage-a');
    const signalDecisions = collectDecisions('signal');
    expect(stageADecisions).toEqual(['is:notify', 'is:notify', 'shallow:notify', 'shallow:notify']);
    expect(signalDecisions).toEqual(stageADecisions);
  });
});
