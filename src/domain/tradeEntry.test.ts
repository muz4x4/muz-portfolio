import { describe, expect, it } from 'vitest';
import { parseAmount, readTradeEntry, type TradeEntry } from './tradeEntry';

const entry: TradeEntry = { side: 'buy', units: '20', priceEach: '280.00', totalHome: '8,000', date: '2026-01-24', reference: ' DEMO-001 ' };
const context = { today: '2026-01-30', needsPrice: true };

describe('parseAmount', () => {
  it.each([['1,234.50', 1234.5], ['$20', 20], ['A$8 000', 8000], ['.5', 0.5]])('%s', (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });
  it.each(['', 'abc', '1.2.3', '-5', '1e5', 'Infinity', '1,2'])('rejects %s', (text) => {
    expect(parseAmount(text)).toBeNull();
  });
});

describe('readTradeEntry', () => {
  it('reads a complete entry', () => {
    expect(readTradeEntry(entry, context)).toEqual({
      ok: true,
      values: { side: 'buy', units: 20, priceEach: 280, totalHome: 8000, date: '2026-01-24', reference: 'DEMO-001' },
    });
  });
  it('names each field that is wrong', () => {
    const result = readTradeEntry({ ...entry, units: '0', priceEach: 'x', totalHome: '', date: '2026-02-30' }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.problems)).toEqual(['units', 'priceEach', 'totalHome', 'date']);
  });
  it('rejects a date in the future', () => {
    const result = readTradeEntry({ ...entry, date: '2026-01-31' }, context);
    expect(result).toMatchObject({ ok: false, problems: { date: expect.stringContaining('future') } });
  });
  it('lets the own-currency price be blank for an opening position', () => {
    const result = readTradeEntry({ ...entry, side: 'opening', priceEach: '' }, { ...context, needsPrice: false });
    expect(result).toMatchObject({ ok: true, values: { priceEach: null } });
  });
});
