import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { RunErrorDetail, normalizeRunError } from './run-result.js';

// Regression fixture uses the `console.run.finished` WS payload shape:
// `error` is a `{ message, stack }` object, not a string (TR1 crash fix).
describe('normalizeRunError', () => {
  it('accepts the persisted/WS {message, stack} object shape', () => {
    expect(normalizeRunError({ message: 'boom', stack: 'Error: boom\n    at x' })).toEqual({
      message: 'boom',
      stack: 'Error: boom\n    at x',
    });
  });

  it('accepts the legacy string shape', () => {
    expect(normalizeRunError('legacy boom')).toEqual({ message: 'legacy boom' });
    expect(normalizeRunError(undefined)).toBeNull();
  });
});

describe('RunErrorDetail (failure drawer crash fix)', () => {
  it('renders a {message, stack} object error without throwing a React child error', () => {
    const html = renderToString(
      <RunErrorDetail error={{ message: 'boom', stack: 'Error: boom\n    at runSpecs (runner.ts:1:1)' }} />,
    );
    expect(html).toContain('boom');
    expect(html).toContain('at runSpecs (runner.ts:1:1)');
  });

  it('renders a string error and the empty placeholder', () => {
    expect(renderToString(<RunErrorDetail error="string boom" />)).toContain('string boom');
    expect(renderToString(<RunErrorDetail error={undefined} />)).toContain('无错误详情');
  });
});
