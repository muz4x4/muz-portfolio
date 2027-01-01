import { describe, expect, it } from 'vitest';
import { localDate } from './dates';
import { isSincePreviousClose, latestDay } from './tradingDay';
import type { Quote, Trade } from './types';

const at = (text: string) => Date.parse(text);
/** Priced at the close on Monday 5 January 2026 in New York. */
const quote: Quote = { price: 10, previousClose: 9, time: at('2026-01-05T21:00:00Z'), delivery: 'live', extended: null };
const trade = (changes: Partial<Trade>): Trade => ({
  id: 't', instrumentId: 'stock:DEMO1', side: 'buy', units: 1, priceEach: 1, totalHome: 1, date: '2026-01-05', reference: 'R1', source: 'file', enteredAt: at('2026-01-05T15:00:00Z'), ...changes,
});
const typed = (moment: string, date = localDate(at(moment))) => trade({ source: 'typed', reference: null, enteredAt: at(moment), date });

describe('isSincePreviousClose', () => {
  it('goes by the moment in a broker’s file, whatever date it is on this device', () => {
    expect(isSincePreviousClose('stock', trade({}), quote)).toBe(true);
    expect(isSincePreviousClose('stock', trade({ date: '2026-01-06' }), quote)).toBe(true);
    expect(isSincePreviousClose('stock', trade({ date: '2026-01-02', enteredAt: at('2026-01-02T20:00:00Z') }), quote)).toBe(false);
  });

  it('goes by the US date of a trade from a file with no time, such as Yahoo’s', () => {
    const undated = (date: string) => trade({ reference: null, date, enteredAt: at(`${date}T00:00:00Z`) });
    expect(isSincePreviousClose('stock', undated('2026-01-05'), quote)).toBe(true);
    expect(isSincePreviousClose('stock', undated('2026-01-04'), quote)).toBe(false);
  });

  it('takes one typed after the close as made in the session before it', () => {
    expect(isSincePreviousClose('stock', typed('2026-01-06T02:00:00Z'), quote)).toBe(true);
    // Typed on the Sunday, so it was made on the Friday at the latest.
    expect(isSincePreviousClose('stock', typed('2026-01-04T12:00:00Z'), quote)).toBe(false);
    const next: Quote = { ...quote, time: at('2026-01-06T15:00:00Z') };
    expect(isSincePreviousClose('stock', typed('2026-01-06T02:00:00Z'), next)).toBe(false);
  });

  it('goes by the date of an older trade that was typed, or corrected, today', () => {
    expect(isSincePreviousClose('stock', typed('2026-01-06T02:00:00Z', '2025-12-01'), quote)).toBe(false);
    expect(isSincePreviousClose('stock', trade({ date: '2025-12-01' }), quote)).toBe(false);
  });

  it('counts the last 24 hours for a coin', () => {
    expect(isSincePreviousClose('crypto', trade({ enteredAt: quote.time - 23 * 3_600_000 }), quote)).toBe(true);
    expect(isSincePreviousClose('crypto', trade({ enteredAt: quote.time - 25 * 3_600_000, date: '2026-01-04' }), quote)).toBe(false);
  });
});

describe('latestDay', () => {
  const now = at('2026-01-11T12:00:00Z');
  const friday = at('2026-01-09T21:00:00Z');
  it('names the last day stocks traded, unless that is today', () => {
    expect(latestDay([{ kind: 'stock', time: friday }, { kind: 'stock', time: friday - 86_400_000 }], now)).toEqual({ isToday: false, localDate: localDate(friday), usDate: '2026-01-09' });
    expect(latestDay([{ kind: 'stock', time: now - 60_000 }], now)).toEqual({ isToday: true, localDate: localDate(now), usDate: null });
  });
  it('gives no single date once coins are counted too, and today with no stocks', () => {
    expect(latestDay([{ kind: 'stock', time: friday }, { kind: 'crypto', time: now }], now)).toMatchObject({ isToday: false, usDate: null });
    expect(latestDay([{ kind: 'crypto', time: now }], now).isToday).toBe(true);
    expect(latestDay([], now).isToday).toBe(true);
  });
});
