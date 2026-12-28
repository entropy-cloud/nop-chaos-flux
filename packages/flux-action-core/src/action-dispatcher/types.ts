import type {
  ActionContext,
  ActionResult,
  ActionRuntimeAdapter,
  ActionSchema,
  CompiledActionProgram,
  ExpressionCompiler,
  RendererEnv,
  RendererMonitor,
  RendererPlugin,
} from '@nop-chaos/flux-core';
import type { ActionEvaluator } from '../action-core.js';

export interface ActionProgramCompiler {
  compile(
    action: ActionSchema | ActionSchema[],
    compiler: ExpressionCompiler,
  ): CompiledActionProgram;
}

export interface ActionDispatcherConfig {
  getEnv: () => RendererEnv;
  plugins?: RendererPlugin[];
  onActionError?: (error: unknown, ctx: ActionContext) => void;
  monitor?: RendererMonitor;
  evaluator: ActionEvaluator;
  adapter: ActionRuntimeAdapter;
  expressionCompiler?: ExpressionCompiler;
  actionProgramCompiler?: ActionProgramCompiler;
  /**
   * FW-6: optional framework-level write-batching window. When present, the
   * dispatcher opens the window at dispatch start and closes it in the
   * dispatch `finally`, so store writes executed by action handlers (across
   * await segments of one dispatch) batch into a single state-notification
   * flush. Kernel-decoupled: the implementation lives in the runtime layer.
   */
  writeBatch?: { begin(): void; end(): void };
}

export interface PendingDebounceEntry {
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: ActionResult) => void;
  reject: (error: unknown) => void;
  // P1-MA2.1-003: detaches the debounce window's abort listener when the entry
  // is settled by any path other than the abort itself (supersede/dispose).
  cleanup?: () => void;
}

export interface PendingDebounceMeta {
  executionId: string;
  parentExecutionId?: string;
  interactionId?: string;
  actionType: string;
  source?: import('@nop-chaos/flux-core').ActionSourceOrigin;
}

export interface ActionDispatcherContext {
  getEnv: () => RendererEnv;
  plugins?: RendererPlugin[];
  onActionError?: (error: unknown, ctx: ActionContext) => void;
  monitor?: RendererMonitor;
  evaluator: ActionEvaluator;
  adapter: ActionRuntimeAdapter;
  expressionCompiler?: ExpressionCompiler;
  actionProgramCompiler?: ActionProgramCompiler;
  writeBatch?: { begin(): void; end(): void };
  compiledProgramCache: WeakMap<object, CompiledActionProgram>;
  pendingDebounces: Map<string, PendingDebounceEntry>;
  pendingDebounceMeta: Map<string, PendingDebounceMeta>;
  executionSeq: number;
  rootAbortController: AbortController;
}
