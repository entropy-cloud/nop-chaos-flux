import { describe, expect, it, afterEach, vi } from 'vitest';
import {
  FAIL_ON_SCHEMA_DIAGNOSTICS_KEY,
  STRICT_VALIDATION_KEY,
  isStrictValidationEnabled,
  setFailOnSchemaDiagnosticsGlobal,
  setStrictValidationGlobal,
  shouldFailOnSchemaDiagnostics,
} from './strict-mode.js';

describe('isStrictValidationEnabled', () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>)[STRICT_VALIDATION_KEY];
  });

  it('returns explicit true override regardless of global state', () => {
    setStrictValidationGlobal(false);
    expect(isStrictValidationEnabled(true)).toBe(true);
  });

  it('returns explicit false override regardless of global state', () => {
    setStrictValidationGlobal(true);
    expect(isStrictValidationEnabled(false)).toBe(false);
  });

  it('reads global flag when no override is given', () => {
    setStrictValidationGlobal(true);
    expect(isStrictValidationEnabled()).toBe(true);
  });

  it('returns false when global flag is set to false', () => {
    setStrictValidationGlobal(false);
    expect(isStrictValidationEnabled()).toBe(false);
  });

  it('reads DEV mode fallback when global flag is absent', () => {
    expect(isStrictValidationEnabled()).toBe(true);
  });

  it('global flag takes precedence over DEV mode', () => {
    setStrictValidationGlobal(false);
    expect(isStrictValidationEnabled()).toBe(false);
  });
});

describe('setStrictValidationGlobal', () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>)[STRICT_VALIDATION_KEY];
  });

  it('sets the global flag to true', () => {
    setStrictValidationGlobal(true);
    expect((globalThis as Record<string, unknown>)[STRICT_VALIDATION_KEY]).toBe(true);
  });

  it('sets the global flag to false', () => {
    setStrictValidationGlobal(false);
    expect((globalThis as Record<string, unknown>)[STRICT_VALIDATION_KEY]).toBe(false);
  });
});

describe('shouldFailOnSchemaDiagnostics (guide-audit reconciliation Phase 4)', () => {
  const envRecord = (globalThis as { process?: { env: Record<string, string | undefined> } })
    .process?.env ?? {};

  afterEach(() => {
    vi.unstubAllEnvs();
    delete (globalThis as Record<string, unknown>)[FAIL_ON_SCHEMA_DIAGNOSTICS_KEY];
  });

  it('returns true under ambient VITEST=true', () => {
    vi.stubEnv('VITEST', 'true');
    delete envRecord[FAIL_ON_SCHEMA_DIAGNOSTICS_KEY];
    expect(shouldFailOnSchemaDiagnostics()).toBe(true);
  });

  it('ignores ambient PLAYWRIGHT=true (probe removed 2026-12-22)', () => {
    vi.stubEnv('VITEST', '');
    vi.stubEnv('PLAYWRIGHT', 'true');
    delete envRecord[FAIL_ON_SCHEMA_DIAGNOSTICS_KEY];
    expect(shouldFailOnSchemaDiagnostics()).toBe(false);
  });

  it('explicit process.env switch wins over ambient detection', () => {
    vi.stubEnv('VITEST', '');
    vi.stubEnv(FAIL_ON_SCHEMA_DIAGNOSTICS_KEY, 'true');
    expect(shouldFailOnSchemaDiagnostics()).toBe(true);
    vi.stubEnv(FAIL_ON_SCHEMA_DIAGNOSTICS_KEY, 'false');
    expect(shouldFailOnSchemaDiagnostics()).toBe(false);
  });

  it('in-memory global outranks process.env and can flip the flag off for one case', () => {
    vi.stubEnv(FAIL_ON_SCHEMA_DIAGNOSTICS_KEY, 'true');
    setFailOnSchemaDiagnosticsGlobal(false);
    expect(shouldFailOnSchemaDiagnostics()).toBe(false);
    setFailOnSchemaDiagnosticsGlobal(true);
    expect(shouldFailOnSchemaDiagnostics()).toBe(true);
  });
});
