import { describe, expect, it } from 'vitest';
import {
  createRootDependencySet,
  filterScopeChangeByIgnoredRoots,
  scopeChangeHitsDependencies,
} from '../scope-change.js';

describe('scopeChangeHitsDependencies', () => {
  it('matches child-path changes against root dependencies', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['user.name'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['user'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);
  });

  it('normalizes dependency roots before matching', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['user'], sourceScopeId: 'scope', kind: 'merge' },
        { paths: ['user.name'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);
  });

  it('invalidates wildcard dependencies for any change', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['other'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['*'], wildcard: true, broadAccess: true },
      ),
    ).toBe(true);
  });

  it('ignores unrelated paths when dependency set is precise', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['settings.theme'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['user.name'], wildcard: false, broadAccess: false },
      ),
    ).toBe(false);
  });

  it('conservatively invalidates when no dependency set is tracked', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['note'], sourceScopeId: 'scope', kind: 'update' },
        undefined,
      ),
    ).toBe(true);
  });

  it('filters ignored self roots before dependency matching', () => {
    expect(
      filterScopeChangeByIgnoredRoots(
        { paths: ['payload.total', 'note'], sourceScopeId: 'scope', kind: 'merge', revision: 7 },
        ['payload'],
      ),
    ).toEqual({
      paths: ['note'],
      sourceScopeId: 'scope',
      kind: 'merge',
      revision: 7,
    });
  });

  it('builds normalized root dependency sets from explicit roots', () => {
    expect(createRootDependencySet(['user.name', 'filters.status'])).toEqual({
      paths: ['filters', 'user'],
      wildcard: false,
      broadAccess: false,
    });
  });

  it('matches deep descendant dependency paths without pairwise overlap scanning', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['user.profile.contact.email'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['user.profile'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);
  });

  it('matches ancestor writes against deep dependency paths', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['user.profile'], sourceScopeId: 'scope', kind: 'merge' },
        { paths: ['user.profile.contact.email'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);
  });

  it('does not treat deep sibling paths as overlapping dependencies', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['user.name'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['user.email'], wildcard: false, broadAccess: false },
      ),
    ).toBe(false);
  });

  it('normalizes bracket-notation paths for root, exact, ancestor, and sibling matching (P1-MA2.1-010)', () => {
    expect(
      scopeChangeHitsDependencies(
        { paths: ['items[0].name'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['items'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);

    expect(
      scopeChangeHitsDependencies(
        { paths: ['items[0].name'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['items.0.name'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);

    expect(
      scopeChangeHitsDependencies(
        { paths: ['items[0]'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['items.0.name'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);

    expect(
      scopeChangeHitsDependencies(
        { paths: ["data['foo'].bar"], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['data.foo'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);

    expect(
      scopeChangeHitsDependencies(
        { paths: ['items.0.name'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['items[0].name'], wildcard: false, broadAccess: false },
      ),
    ).toBe(true);

    expect(
      scopeChangeHitsDependencies(
        { paths: ['items[1].name'], sourceScopeId: 'scope', kind: 'update' },
        { paths: ['items.0.name'], wildcard: false, broadAccess: false },
      ),
    ).toBe(false);
  });
});
