import { expect, it } from 'vitest';
import { changedDigits } from './changedDigits';

it.each([
  ['US$100.10', 'US$100.25', ['US$100.', '25']],
  ['$1,234.56', '$1,241.50', ['$1,2', '41.50']],
  ['$1,234.56', '$1,234.57', ['$1,234.5', '7']],
])('splits a price where it first differs: %s to %s', (before, after, parts) => {
  expect(changedDigits(before, after)).toEqual(parts);
});

it('counts every digit as changed when the price gains or loses one, but not the currency', () => {
  expect(changedDigits('US$99.99', 'US$100.00')).toEqual(['US$', '100.00']);
  expect(changedDigits('US$100.00', 'US$99.99')).toEqual(['US$', '99.99']);
  expect(changedDigits('US$199.99', 'US$1,000.00')).toEqual(['US$', '1,000.00']);
});

it('has nothing changed when the prices look the same', () => {
  expect(changedDigits('$100.00', '$100.00')).toEqual(['$100.00', '']);
});
