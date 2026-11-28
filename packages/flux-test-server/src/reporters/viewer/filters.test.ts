import { describe, expect, it } from 'vitest';
import { collectTags, DEFAULT_FILTER_STATE, filterSpecs, matchesQuery, parseFilterState, serializeFilterState, sortSpecs } from './filters.js';
import { deriveTags, countByStatus, type ViewerSpec } from './types.js';

function specWith(overrides: Partial<ViewerSpec>): ViewerSpec {
  return {
    spec: 'a.flux-spec.ts',
    status: 'passed',
    durationMs: 10,
    tests: [{ title: 'case one', status: 'passed', durationMs: 5, assertions: [], commands: [] }],
    tags: [],
    console: [],
    network: [],
    missingArtifacts: [],
    ...overrides,
  };
}

function titledSpec(name: string, title: string, overrides: Partial<ViewerSpec> = {}): ViewerSpec {
  return specWith({ spec: name, tests: [{ title, status: 'passed', durationMs: 5, assertions: [], commands: [] }], ...overrides });
}

const fixtures: ViewerSpec[] = [
  titledSpec('alpha.flux-spec.ts', 'alpha case', { status: 'passed', durationMs: 100 }),
  titledSpec('beta-must-fail.flux-spec.ts', 'beta case', { status: 'failed', durationMs: 500, error: { message: 'expect-web blew up' }, tags: ['expected-fail'] }),
  titledSpec('gamma.flux-spec.ts', 'gamma case', { status: 'timeout', durationMs: 30 }),
  titledSpec('delta.flux-spec.ts', 'delta case', { status: 'expected-failure', durationMs: 5, tags: ['expected-fail'] }),
];

describe('viewer filter model (TR4 Phase 2, pure functions)', () => {
  it('filters by each of the four statuses plus all', () => {
    for (const status of ['passed', 'failed', 'timeout', 'expected-failure'] as const) {
      const visible = filterSpecs(fixtures, { ...DEFAULT_FILTER_STATE, status });
      expect(visible.map((s) => s.status)).toEqual([status]);
    }
    expect(filterSpecs(fixtures, DEFAULT_FILTER_STATE)).toHaveLength(4);
  });

  it('searches spec names, case titles and error text case-insensitively', () => {
    expect(filterSpecs(fixtures, { ...DEFAULT_FILTER_STATE, query: 'ALPHA' })).toHaveLength(1);
    expect(filterSpecs(fixtures, { ...DEFAULT_FILTER_STATE, query: 'beta case' })).toHaveLength(1);
    expect(filterSpecs(fixtures, { ...DEFAULT_FILTER_STATE, query: 'blew up' })).toHaveLength(1);
    expect(matchesQuery(fixtures[0]!, 'no-match-anywhere')).toBe(false);
  });

  it('filters by tag and sorts by duration both directions', () => {
    expect(filterSpecs(fixtures, { ...DEFAULT_FILTER_STATE, tag: 'expected-fail' }).map((s) => s.spec)).toEqual(['beta-must-fail.flux-spec.ts', 'delta.flux-spec.ts']);
    expect(sortSpecs(fixtures, 'duration-desc').map((s) => s.durationMs)).toEqual([500, 100, 30, 5]);
    expect(sortSpecs(fixtures, 'duration-asc').map((s) => s.durationMs)).toEqual([5, 30, 100, 500]);
    expect(sortSpecs(fixtures, 'default').map((s) => s.durationMs)).toEqual([100, 500, 30, 5]);
  });

  it('round-trips the URL hash (filter state persistence)', () => {
    const state = { status: 'failed' as const, query: 'boom &</script>', tag: 'expected-fail', sort: 'duration-desc' as const };
    const hash = serializeFilterState(state);
    expect(parseFilterState(`#${hash}`)).toEqual(state);
    expect(parseFilterState('')).toEqual(DEFAULT_FILTER_STATE);
    expect(parseFilterState('#status=passed').status).toBe('passed');
    // unknown values fall back to defaults instead of poisoning the viewer
    expect(parseFilterState('#status=nope&sort=nope')).toEqual(DEFAULT_FILTER_STATE);
  });

  it('derives expected-fail tags from the naming convention and aggregates counts', () => {
    expect(deriveTags('plain.flux-spec.ts', 'passed')).toEqual([]);
    expect(deriveTags('beta-must-fail.flux-spec.ts', 'failed')).toEqual(['expected-fail']);
    expect(deriveTags('ok.flux-spec.ts', 'expected-failure')).toEqual(['expected-fail']);
    expect(countByStatus(fixtures)).toEqual({ passed: 1, failed: 1, timeout: 1, 'expected-failure': 1 });
    expect(collectTags(fixtures)).toEqual(['expected-fail']);
  });
});
