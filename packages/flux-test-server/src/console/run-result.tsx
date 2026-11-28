import React from 'react';

/**
 * Error-shape normalization for the failure drawer: live WS payloads and the
 * persisted RunHistoryRecord both carry `error` as `{ message, stack }`, while
 * older producers sent a plain string. The drawer used to render the object
 * directly → React "Objects are not valid as a React child" crash (TR1 fix).
 */
interface NormalizedRunError {
  message: string;
  stack?: string;
}

export function normalizeRunError(error: string | { message?: unknown; stack?: unknown } | undefined | null): NormalizedRunError | null {
  if (error === undefined || error === null) return null;
  if (typeof error === 'string') return error ? { message: error } : null;
  if (typeof error.message === 'string' && error.message) {
    return { message: error.message, ...(typeof error.stack === 'string' && error.stack ? { stack: error.stack } : {}) };
  }
  return null;
}

export function RunErrorDetail(props: { error: string | { message?: unknown; stack?: unknown } | undefined | null }): React.ReactElement {
  const normalized = normalizeRunError(props.error);
  if (!normalized) {
    return <div style={{ opacity: 0.9, whiteSpace: 'pre-wrap' }}>（无错误详情）</div>;
  }
  return (
    <div>
      <div style={{ opacity: 0.9, whiteSpace: 'pre-wrap' }}>{normalized.message}</div>
      {normalized.stack ? (
        <div data-testid="run-error-stack" style={{ marginTop: 4, opacity: 0.7, fontFamily: 'ui-monospace, monospace', fontSize: 11, whiteSpace: 'pre-wrap' }}>
          {normalized.stack}
        </div>
      ) : null}
    </div>
  );
}
