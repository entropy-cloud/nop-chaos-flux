export interface IsolatedReplayRuntime {
  dispatch(action: unknown, ctx?: unknown): Promise<unknown>;
  getStabilityTracker?(): { whenStable(timeoutMs?: number): Promise<{ stable: boolean }> } | undefined;
}

export interface IsolatedReplayTarget {
  runtime: IsolatedReplayRuntime;
  getScopes(): Record<string, Record<string, unknown>>;
  waitForStable?(): Promise<void>;
  dispose?(): void;
}

export type IsolatedReplayFactory = () => IsolatedReplayTarget;
