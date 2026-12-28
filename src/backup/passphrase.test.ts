import { describe, expect, it } from 'vitest';
import { isSamePassphrase, passphraseProblem, pickWords, SHORTEST_PASSPHRASE, suggestPassphrase, tidyPassphrase } from './passphrase';
import { PASSPHRASE_WORDS } from './passphraseWords';

/** Hands out these numbers in turn, in place of the browser's random ones. */
const draws = (...numbers: number[]) => () => numbers.shift() ?? 0;

describe('pickWords', () => {
  it('picks one word for each number drawn', () => {
    expect(pickWords(['ant', 'bee', 'cat'], 3, draws(2, 0, 4))).toEqual(['cat', 'ant', 'bee']);
  });

  it('draws again when a number would favour the first words', () => {
    // 65,536 numbers shared by 3 words leave one over: 65,535, which would give the first word an extra chance.
    expect(pickWords(['ant', 'bee', 'cat'], 1, draws(65_535, 1))).toEqual(['bee']);
    expect(pickWords(['ant', 'bee', 'cat'], 1, draws(65_534))).toEqual(['cat']);
  });
});

describe('suggestPassphrase', () => {
  it('suggests four words from the list, always long enough to use', async () => {
    for (let round = 0; round < 200; round += 1) {
      const passphrase = await suggestPassphrase();
      const words = passphrase.split(' ');
      expect(words).toHaveLength(4);
      expect(words.every((word) => PASSPHRASE_WORDS.includes(word))).toBe(true);
      expect(passphraseProblem(passphrase)).toBeNull();
    }
  });
});

it('has a word list with no repeats, in plain small letters', () => {
  expect(new Set(PASSPHRASE_WORDS).size).toBe(PASSPHRASE_WORDS.length);
  expect(PASSPHRASE_WORDS.length).toBeGreaterThan(1_200);
  expect(PASSPHRASE_WORDS.filter((word) => !/^[a-z]{3,5}$/.test(word))).toEqual([]);
});

it('ignores stray spaces, which can’t be seen', () => {
  expect(tidyPassphrase('  acorn  banjo cedar ')).toBe('acorn banjo cedar');
});

it('refuses a short passphrase, however many spaces it has', () => {
  expect(passphraseProblem('acorn           ')).toContain(String(SHORTEST_PASSPHRASE));
  expect(passphraseProblem('a'.repeat(SHORTEST_PASSPHRASE - 1))).not.toBeNull();
  expect(passphraseProblem('a'.repeat(SHORTEST_PASSPHRASE))).toBeNull();
});

it('compares two typings whatever the spacing, but never the letters', () => {
  expect(isSamePassphrase('ant bee cat dog', '  ant  bee cat dog ')).toBe(true);
  expect(isSamePassphrase('caf\u00e9 bee cat dog', 'cafe\u0301 bee cat dog')).toBe(true);
  expect(isSamePassphrase('ant bee cat dog', 'Ant bee cat dog')).toBe(false);
  expect(isSamePassphrase('ant bee cat dog', '')).toBe(false);
});
