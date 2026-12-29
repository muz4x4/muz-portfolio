import { expect, it } from 'vitest';
import { pairPrice } from './instrument';
import { findKnown, KNOWN_INSTRUMENTS } from './knownInstruments';

const ids = (text: string) => findKnown(text).map(({ id }) => id);

it('offers a coin in US$ first, then in A$, as two items', () => {
  expect(ids('bitcoin')).toEqual(['crypto:BTC/USD', 'crypto:BTC']);
  expect(findKnown('btc').map(({ symbol, currency }) => [symbol, currency])).toEqual([['BTC', 'USD'], ['BTC', 'AUD']]);
});

it('offers gold by name and by its code', () => {
  expect(ids('gold')).toEqual(['crypto:XAU/USD', 'crypto:XAU']);
  expect(ids('xau')).toEqual(['crypto:XAU/USD', 'crypto:XAU']);
});

it('finds an exchange rate with or without the stroke', () => {
  expect(ids('usdaud')).toEqual(['currency:USD/AUD']);
  expect(ids('AUD/USD')).toEqual(['currency:AUD/USD']);
});

it('gives every item its own id', () => {
  expect(new Set(KNOWN_INSTRUMENTS.map(({ id }) => id)).size).toBe(KNOWN_INSTRUMENTS.length);
});

it('shows a pair the way round it is written', () => {
  expect(pairPrice({ symbol: 'AUD/USD' }, 1.6)).toBe(0.625);
  expect(pairPrice({ symbol: 'USD/AUD' }, 1.6)).toBe(1.6);
});
