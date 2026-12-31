import { describe, expect, it } from 'vitest';
import { rangeStart } from './range';

describe('rangeStart', () => {
  it.each([
    ['5D', '2026-03-24'], ['1M', '2026-02-28'], ['6M', '2025-09-30'],
    ['YTD', '2025-12-31'], ['1Y', '2025-03-31'], ['5Y', '2021-03-31'], ['1D', null], ['ALL', null],
  ] as const)('%s', (range, start) => {
    expect(rangeStart(range, '2026-03-31')).toBe(start);
  });
});
