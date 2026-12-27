import { describe, expect, it } from 'vitest';
import { parseLoadAverage, isContractWindow } from '../bench/lib/load-window.mjs';

describe('parseLoadAverage', () => {
  it('parses macOS "load averages" sample', () => {
    expect(
      parseLoadAverage('22:30 up 12 days, 3 users, load averages: 12.35 14.02 13.77'),
    ).toBe(12.35);
  });

  it('parses Linux "load average" sample', () => {
    expect(parseLoadAverage(' 22:30:01 up 8 days,  1:42,  5 users,  load average: 0.52, 0.58, 0.59')).toBe(
      0.52,
    );
  });

  it('parses a bare high-load sample', () => {
    expect(parseLoadAverage('load average: 87.10, 80.02, 79.90')).toBe(87.1);
  });

  it('falls back to -1 on malformed output', () => {
    expect(parseLoadAverage('garbage')).toBe(-1);
    expect(parseLoadAverage('')).toBe(-1);
    expect(parseLoadAverage('load average: notanumber, 1, 2')).toBe(-1);
  });
});

describe('isContractWindow', () => {
  it('contract window only when 0 <= load < max (default 40)', () => {
    expect(isContractWindow(39.9)).toBe(true);
    expect(isContractWindow(40)).toBe(false);
    expect(isContractWindow(-1)).toBe(false);
    expect(isContractWindow(24, 25)).toBe(true);
    expect(isContractWindow(25, 25)).toBe(false);
  });
});
