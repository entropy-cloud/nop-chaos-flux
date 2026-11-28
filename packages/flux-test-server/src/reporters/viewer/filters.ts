import type { ViewerSpec, ViewerStatus } from './types.js';

/**
 * Pure viewer interaction model (TR4 Phase 2): filtering, search, tag and
 * duration sorting plus URL-hash persistence are plain functions so they are
 * unit-testable without a DOM; the app layer only wires state to them.
 */

type StatusFilter = 'all' | ViewerStatus;
export type SortOrder = 'default' | 'duration-desc' | 'duration-asc';

export interface FilterState {
  status: StatusFilter;
  query: string;
  tag: string | null;
  sort: SortOrder;
}

export const DEFAULT_FILTER_STATE: FilterState = { status: 'all', query: '', tag: null, sort: 'default' };

export function matchesQuery(spec: ViewerSpec, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (spec.spec.toLowerCase().includes(q)) return true;
  for (const test of spec.tests) {
    if (test.title.toLowerCase().includes(q)) return true;
    const error = test.error?.message ?? spec.error?.message ?? '';
    if (error.toLowerCase().includes(q)) return true;
  }
  if (spec.error?.message.toLowerCase().includes(q)) return true;
  return false;
}

export function filterSpecs(specs: ViewerSpec[], state: FilterState): ViewerSpec[] {
  let result = specs;
  if (state.status !== 'all') result = result.filter((spec) => spec.status === state.status);
  if (state.tag) result = result.filter((spec) => spec.tags.includes(state.tag!));
  if (state.query.trim()) result = result.filter((spec) => matchesQuery(spec, state.query));
  return sortSpecs(result, state.sort);
}

export function sortSpecs(specs: ViewerSpec[], order: SortOrder): ViewerSpec[] {
  if (order === 'default') return specs;
  const sorted = [...specs].sort((a, b) => a.durationMs - b.durationMs);
  return order === 'duration-desc' ? sorted.reverse() : sorted;
}

/** All distinct tags across the visible run, ordered for stable chip rendering. */
export function collectTags(specs: ViewerSpec[]): string[] {
  const tags = new Set<string>();
  for (const spec of specs) for (const tag of spec.tags) tags.add(tag);
  return [...tags].sort();
}

export function serializeFilterState(state: FilterState): string {
  const parts: string[] = [];
  if (state.status !== 'all') parts.push(`status=${state.status}`);
  if (state.query) parts.push(`q=${encodeURIComponent(state.query)}`);
  if (state.tag) parts.push(`tag=${encodeURIComponent(state.tag)}`);
  if (state.sort !== 'default') parts.push(`sort=${state.sort}`);
  return parts.join('&');
}

export function parseFilterState(hash: string): FilterState {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return { ...DEFAULT_FILTER_STATE };
  const state: FilterState = { ...DEFAULT_FILTER_STATE };
  for (const part of raw.split('&')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1);
    if (key === 'status' && ['all', 'passed', 'failed', 'timeout', 'expected-failure'].includes(value)) {
      state.status = value as StatusFilter;
    } else if (key === 'q') {
      state.query = decodeURIComponent(value);
    } else if (key === 'tag') {
      state.tag = decodeURIComponent(value);
    } else if (key === 'sort' && ['default', 'duration-desc', 'duration-asc'].includes(value)) {
      state.sort = value as SortOrder;
    }
  }
  return state;
}
