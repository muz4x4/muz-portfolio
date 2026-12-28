import { expect, it } from 'vitest';
import { describeLookup } from './instrumentLookup';

it.each([
  ['before typing', 'done', '', false, 'Start typing'],
  ['before typing, with no key', 'no-key', '', false, 'Finnhub key'],
  ['while asking', 'looking', 'dem', true, 'Looking…'],
  ['when nothing matches', 'done', 'zzzz', false, 'Nothing found for “zzzz”'],
  ['with no key', 'no-key', 'demo', false, 'Finnhub key'],
  ['when offline', 'offline', 'demo', false, 'offline'],
  ['when the search fails', 'failed', 'demo', false, 'isn’t answering'],
] as const)('says what is happening %s', (_, lookup, wanted, hasOptions, words) => {
  expect(describeLookup(lookup, wanted, hasOptions)).toContain(words);
});

it('says what to do once there is something to pick', () => {
  expect(describeLookup('done', 'demo', true)).toBe('Pick it from the list');
});
