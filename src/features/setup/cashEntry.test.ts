import { expect, it } from 'vitest';
import { readCash } from './cashEntry';

it('never takes an empty box as zero', () => {
  expect(readCash('')).toEqual({ balance: null, action: 'Save cash' });
  expect(readCash('  ')).toEqual({ balance: null, action: 'Save cash' });
  expect(readCash('$')).toEqual({ balance: null, action: 'Save cash' });
});

it('shows the figure it would save', () => {
  expect(readCash('25,000')).toEqual({ balance: 25_000, action: 'Save A$25,000.00 as my cash' });
  expect(readCash('$1234.5')).toEqual({ balance: 1234.5, action: 'Save A$1,234.50 as my cash' });
});

it('spells out what a typed zero means', () => {
  expect(readCash('0')).toEqual({ balance: 0, action: 'Save A$0.00: I hold no cash' });
});
