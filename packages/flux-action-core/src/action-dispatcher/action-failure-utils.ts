import type { ActionResult } from '@nop-chaos/flux-core';

function createFailureError(message: string, cause?: unknown): Error {
  const error = new Error(message);

  if (cause !== undefined) {
    (error as Error & { cause?: unknown }).cause = cause;
  }

  return error;
}

export function createParallelFailureError(result: ActionResult): Error {
  if (result.error instanceof Error) {
    return result.error;
  }

  const message =
    typeof result.error === 'string' && result.error.length > 0
      ? result.error
      : result.cancelled
        ? 'Parallel action was cancelled'
        : result.timedOut
          ? 'Parallel action timed out'
          : 'Parallel action failed';

  return createFailureError(message, result);
}

export function hasOwnDefined<T extends object, K extends keyof T>(value: T, key: K): boolean {
  return Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined;
}

export function getFailureMetadata(
  error: unknown,
): Partial<Pick<ActionResult, 'componentId' | 'componentName' | 'componentType' | 'namespace' | 'sourceScopeId' | 'providerKind'>> {
  const errorMetadata =
    error && typeof error === 'object' ? (error as Partial<ActionResult>) : undefined;

  return {
    componentId: errorMetadata?.componentId,
    componentName: errorMetadata?.componentName,
    componentType: errorMetadata?.componentType,
    namespace: errorMetadata?.namespace,
    sourceScopeId: errorMetadata?.sourceScopeId,
    providerKind: errorMetadata?.providerKind,
  };
}
