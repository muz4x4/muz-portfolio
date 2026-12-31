import { describe, expect, it } from 'vitest';
import { findPersonalData, isPrivateAddress, parseWordLine, parseWordList } from './personalData.ts';

const kinds = (text: string, words: string[] = []) => findPersonalData(text, words).map(({ line, kind }) => `${line} ${kind}`);
// Built from parts, so this file doesn't trip the check itself.
const address = ['someone', 'mail.test'].join('@');
const finnhubLike = 'abcdefghi1'.repeat(2);
const twelveDataLike = '0123456789abcdef'.repeat(2);

describe('findPersonalData', () => {
  it('passes made-up data', () => {
    expect(kinds('DEMO1, 100 units at $10\nconst total = 1000;')).toEqual([]);
  });

  it('finds an email address, and gives the line but never the text', () => {
    const found = findPersonalData(`fine\nwrite to ${address}`, []);
    expect(found).toEqual([{ line: 2, kind: 'email address' }]);
  });

  it('allows addresses that belong to nobody', () => {
    expect(kinds('a noreply@github.com b 123+someone@users.noreply.github.com c noreply@anthropic.com')).toEqual([]);
    expect(isPrivateAddress(address)).toBe(true);
    expect(isPrivateAddress('noreply@github.com')).toBe(false);
  });

  it('finds the shapes of the price keys in use', () => {
    expect(kinds(`token=${finnhubLike}`)).toEqual(['1 possible key']);
    expect(kinds(`token=${finnhubLike}${finnhubLike}`)).toEqual(['1 possible key']);
    expect(kinds(`apikey: "${twelveDataLike}"`)).toEqual(['1 possible key']);
  });

  it('finds other common secrets', () => {
    expect(kinds(['-----BEGIN', 'PRIVATE KEY-----'].join(' '))).toEqual(['1 possible key']);
    expect(kinds(`GOCSPX${'-'}${'Ab1'.repeat(8)}`)).toEqual(['1 possible key']);
    expect(kinds(`ghp${'_'}${'Ab1'.repeat(12)}`)).toEqual(['1 possible key']);
  });

  it('finds private words in any case, but only as whole words', () => {
    expect(kinds('Owned by the EXAMPLE FAMILY fund', ['example family'])).toEqual(['1 private word']);
    expect(kinds('A henhouse', ['hen'])).toEqual([]);
    expect(kinds('exampleFund_2', ['a.b', 'examplefund'])).toEqual(['1 private word']);
  });
});

it('reads a word list, skipping blank lines, notes and words too short to mean anything', () => {
  expect(parseWordList('# names\nExample Family\n\n  Demo Fund \nab\n')).toEqual(['Example Family', 'Demo Fund']);
});

it('reads the same list from one line, with items separated by |', () => {
  expect(parseWordLine('Example Family| Demo Fund |ab||A & B Sample')).toEqual(['Example Family', 'Demo Fund', 'A & B Sample']);
  expect(parseWordLine('')).toEqual([]);
});

it('refuses a one-line list with no |, without repeating it', () => {
  expect(() => parseWordLine('Example, Sample')).toThrow('The one-line word list needs a | between its items.');
});
