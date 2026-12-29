import { describe, expect, it } from 'vitest';
import { readIgSlip } from './igSlip';

const BUY = {
  ISIN: 'US0000000002', Direction: 'BUY', Quantity: '100', Price: '1000', Consideration: '-$1,000.00', Commission: '$0.00',
  Charges: 'A$0.00', 'Total Value': '-A$1,500.00', 'Trade Date': '05-01-2026 15:30:00', 'Settled?': 'Yes',
  'Settlement Date': '06-01-2026', 'Order Type': 'LIMIT', Venue: 'XLON', Reference: 'DEMO1:1000001~1001',
};
const SELL = { ...BUY, Direction: 'SELL', Quantity: '-100', Consideration: '$1,000.00', 'Total Value': 'A$1,500.00' };

function slip(fields: Partial<typeof BUY>, name = 'Demo Company One (24 Hours)'): string[] {
  return ['5:21 mm ull = &D', '', name, ...Object.entries(fields).map(([label, value]) => `${label} ${value}`)];
}

function read(fields: Partial<typeof BUY>) {
  const reading = readIgSlip(slip(fields));
  if (!reading?.ok) throw new Error('not read');
  return reading.slip;
}

describe('readIgSlip', () => {
  it('reads a buy, turning US cents into US dollars', () => {
    expect(read(BUY)).toEqual({
      stock: 'Demo Company One',
      entry: { side: 'buy', units: '100', priceEach: '10', totalHome: '1500', date: '2026-01-05', reference: 'DEMO1:1000001~1001' },
      time: Date.UTC(2026, 0, 5, 15, 30),
      doubts: [],
      lines: { first: 2, last: 16 },
    });
  });

  it('reads a sale, whose quantity is negative', () => {
    expect(read(SELL)).toMatchObject({ entry: { side: 'sell', units: '100', totalHome: '1500' }, doubts: [] });
  });

  it('keeps a fraction of a cent exactly', () => {
    expect(read({ ...BUY, Quantity: '2000', Price: '50.123', Consideration: '-$1,002.46' })).toMatchObject({ entry: { priceEach: '0.50123' }, doubts: [] });
  });

  it.each([['10015', 'one'], ['100150', 'two']])('puts back a lost decimal point in %s, when the consideration shows where it was', (Price) => {
    expect(read({ ...BUY, Price, Consideration: '-$1,001.50' })).toMatchObject({ entry: { priceEach: '10.015' }, doubts: [] });
  });

  it('copes with a picture’s usual misreadings of symbols and spaces', () => {
    expect(read({ ...BUY, Consideration: '—S1,000.00', 'Total Value': '- AS1,500.00', Reference: 'DEMO1: 1000001 ~1001' }))
      .toMatchObject({ entry: { totalHome: '1500', reference: 'DEMO1:1000001~1001' }, doubts: [] });
  });

  it.each(['=', '~', '_', '“', '- ', '.'])('takes %s before an amount for the minus sign it was', (mark) => {
    expect(read({ ...BUY, Consideration: `${mark}$1,000.00`, 'Total Value': `${mark}A$1,500.00` })).toMatchObject({ entry: { side: 'buy', totalHome: '1500' }, doubts: [] });
  });

  it.each(['A%$', 'A§', 'A$S', 'AS'])('knows %s as A$', (sign) => {
    expect(read({ ...BUY, 'Total Value': `-${sign}1,500.00` })).toMatchObject({ entry: { totalHome: '1500' }, doubts: [] });
  });

  it('asks for a total whose currency sign makes no sense, instead of refusing the picture', () => {
    const { entry, doubts } = read({ ...BUY, 'Total Value': '-Ab1,500.00' });
    expect([entry.totalHome, doubts]).toEqual(['', ['Couldn’t be read, so type it in: total.']]);
  });

  it.each(['-£1,500.00', '-€1,500.00', '-C$1,500.00', '-NZ$1,500.00', '-GBP1,500.00'])('refuses a total in another currency: %s', (total) => {
    expect(readIgSlip(slip({ ...BUY, 'Total Value': total }))).toMatchObject({ ok: false });
  });

  describe('casts doubt instead of trusting a misreading', () => {
    it.each([
      ['units', { Quantity: '700' }],
      ['price', { Price: '7000' }],
      ['a lost decimal point', { Price: '10.00' }],
    ])('in the %s, which no longer multiply to the consideration', (_name, change) => {
      expect(read({ ...BUY, ...change }).doubts).toEqual([expect.stringContaining('don’t multiply')]);
    });
    it('in the direction', () => {
      expect(read({ ...BUY, Direction: 'SELL' }).doubts).toEqual([expect.stringContaining('buy or a sale')]);
      expect(read({ ...SELL, Quantity: '100' }).doubts).toEqual([expect.stringContaining('buy or a sale')]);
      expect(read({ ...SELL, 'Total Value': '-A$1,500.00' }).doubts).toEqual([expect.stringContaining('buy or a sale')]);
    });
    it.each(['05-07-2026', '09-01-2026', '05-01-2025'])('in a trade date of %s, too far from settlement', (date) => {
      expect(read({ ...BUY, 'Trade Date': date }).doubts).toEqual([expect.stringContaining('trade date')]);
    });
    it('in an oddly shaped reference', () => {
      expect(read({ ...BUY, Reference: 'DEMO1:1000001-1001' }).doubts).toEqual([expect.stringContaining('reference')]);
    });
    it('when what it checks against can’t be read', () => {
      expect(read({ ...BUY, Consideration: '?' }).doubts).toEqual([expect.stringContaining('Check the units and price')]);
      expect(read({ ...BUY, 'Settlement Date': '?' }).doubts).toEqual([expect.stringContaining('trade date')]);
    });
  });

  it('leaves a field blank, and says so, when it can’t be read', () => {
    const slipRead = read({ ...BUY, Quantity: '1O0', 'Total Value': '-A$150000', 'Trade Date': '35-01-2026' });
    expect(slipRead.entry).toMatchObject({ units: '', totalHome: '', date: '' });
    expect(slipRead.doubts[0]).toBe('Couldn’t be read, so type it in: units, total, trade date.');
  });

  it('refuses a slip in another currency', () => {
    expect(readIgSlip(slip({ ...BUY, Consideration: '-£1,000.00' }))).toMatchObject({ ok: false, problem: expect.stringContaining('US$') });
    expect(readIgSlip(slip({ ...BUY, 'Total Value': '-£1,500.00' }))).toMatchObject({ ok: false });
    expect(readIgSlip(slip({ ...BUY, Consideration: '-A$1,000.00' }))).toMatchObject({ ok: false });
  });

  it('knows when a picture isn’t a slip', () => {
    expect(readIgSlip(['Price list', 'Reference manual', 'Hello'])).toBeNull();
    expect(readIgSlip([])).toBeNull();
  });
});
