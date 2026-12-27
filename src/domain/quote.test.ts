import { describe, expect, it } from 'vitest';
import { applySnapshot, applyTrade, quoteAge, typedQuote } from './quote';
import type { Quote } from './types';

const at = (iso: string) => Date.parse(iso);
const close: Quote = { price: 100, time: at('2026-01-05T21:00:00Z'), previousClose: 98, delivery: 'live', extended: null };

describe('applyTrade', () => {
  it('moves the price during the regular session and keeps the previous close', () => {
    const morning = { ...close, time: at('2026-01-05T15:00:00Z') };
    const next = applyTrade(morning, { price: 101, time: at('2026-01-05T15:00:05Z') });
    expect(next).toMatchObject({ price: 101, previousClose: 98, extended: null });
  });

  it('keeps after-hours trades apart, so they never reach a total', () => {
    const next = applyTrade(close, { price: 105, time: at('2026-01-05T22:00:00Z') });
    expect(next.price).toBe(100);
    expect(next.extended).toMatchObject({ price: 105, session: 'after-hours' });
  });

  it('starts a new day from yesterday’s close', () => {
    const preMarket = applyTrade(close, { price: 103, time: at('2026-01-06T12:00:00Z') });
    const open = applyTrade(preMarket, { price: 104, time: at('2026-01-06T14:30:01Z') });
    expect(open).toMatchObject({ price: 104, previousClose: 100, extended: null });
  });

  it('ignores a trade older than the one it has', () => {
    expect(applyTrade(close, { price: 1, time: at('2026-01-05T20:00:00Z') })).toBe(close);
  });

  it('knows the price but not the day’s move when a trade arrives first', () => {
    const next = applyTrade(undefined, { price: 101, time: at('2026-01-05T15:00:05Z') });
    expect(next).toMatchObject({ price: 101, previousClose: null });
  });
});

describe('applySnapshot', () => {
  it('fills in the previous close but keeps a newer live price', () => {
    const live = applyTrade(undefined, { price: 101, time: at('2026-01-05T15:00:05Z') });
    const next = applySnapshot(live, { price: 100.5, time: at('2026-01-05T15:00:00Z'), previousClose: 98 });
    expect(next).toMatchObject({ price: 101, previousClose: 98 });
  });

  it('does not take yesterday’s previous close for today', () => {
    const live = applyTrade(close, { price: 104, time: at('2026-01-06T14:30:01Z') });
    const next = applySnapshot(live, { price: 100, time: at('2026-01-05T21:00:00Z'), previousClose: 98 });
    expect(next.previousClose).toBe(100);
  });

  it('keeps a newer after-hours price', () => {
    const late = applyTrade(close, { price: 105, time: at('2026-01-05T22:00:00Z') });
    const next = applySnapshot(late, { price: 100, time: at('2026-01-05T21:00:00Z'), previousClose: 98 });
    expect(next.extended?.price).toBe(105);
  });
});

describe('quoteAge', () => {
  it('is stale after 15 minutes while the market is open', () => {
    const open = { ...close, time: at('2026-01-05T15:00:00Z') };
    expect(quoteAge('stock', open, at('2026-01-05T15:00:02Z'))).toEqual({ text: '2 s', isStale: false });
    expect(quoteAge('stock', open, at('2026-01-05T15:18:00Z'))).toEqual({ text: '18 min', isStale: true });
  });

  it('does not call the closing price stale overnight or over a long weekend', () => {
    expect(quoteAge('stock', close, at('2026-01-06T03:00:00Z'))).toEqual({ text: '6 h', isStale: false });
    expect(quoteAge('stock', close, at('2026-01-12T03:00:00Z')).isStale).toBe(true);
  });

  it('calls an old crypto price stale at any hour', () => {
    expect(quoteAge('crypto', close, at('2026-01-05T21:16:00Z')).isStale).toBe(true);
  });

  it('always marks a price typed by hand', () => {
    const typed = typedQuote({ price: 5, enteredAt: at('2026-01-01T00:00:00Z') });
    expect(quoteAge('stock', typed, at('2026-01-04T00:00:00Z'))).toEqual({ text: 'typed 3 d', isStale: true });
  });
});
