import { describe, expect, it } from 'vitest';
import { averagePaidIn, buildPosition, checkTrades, isDuplicateReference } from './position';
import type { Trade } from './types';

let nextId = 0;
function trade(side: Trade['side'], units: number, totalHome: number, date: string, extra: Partial<Trade> = {}): Trade {
  nextId += 1;
  return {
    id: `t${nextId}`, instrumentId: 'stock:DEMO1', side, units, totalHome, date,
    priceEach: null, reference: null, source: 'typed', enteredAt: nextId, ...extra,
  };
}

describe('buildPosition', () => {
  it('is empty with no trades', () => {
    expect(buildPosition([])).toMatchObject({ units: 0, costHome: 0, averageHome: null });
  });

  it('re-averages the cost on a buy', () => {
    const position = buildPosition([trade('opening', 60, 18_600, '2026-01-05'), trade('buy', 20, 8_000, '2026-02-05')]);
    expect(position.units).toBe(80);
    expect(position.averageHome).toBe(332.5);
  });

  it('leaves the average cost alone on a sale and reports the profit on it', () => {
    const position = buildPosition([trade('buy', 200, 19_000, '2026-01-05'), trade('sell', 50, 7_500, '2026-02-05')]);
    expect(position.units).toBe(150);
    expect(position.averageHome).toBe(95);
    expect(position.salesProfit).toBe(2_750);
  });

  it('takes the same share of a sale from each earlier buy', () => {
    const first = trade('buy', 100, 8_000, '2026-01-05');
    const second = trade('buy', 100, 11_000, '2026-01-06');
    const position = buildPosition([first, second, trade('sell', 50, 7_500, '2026-02-05')]);
    expect(position.unitsLeft.get(first.id)).toBe(75);
    expect(position.unitsLeft.get(second.id)).toBe(75);
  });

  it('starts afresh after everything is sold', () => {
    const position = buildPosition([
      trade('buy', 10, 100, '2026-01-01'), trade('sell', 10, 150, '2026-01-02'), trade('buy', 5, 100, '2026-01-03'),
    ]);
    expect(position.units).toBe(5);
    expect(position.averageHome).toBe(20);
  });

  it('leaves no dust when fractions are sold in parts', () => {
    const position = buildPosition([
      trade('buy', 0.3, 30, '2026-01-01'), trade('sell', 0.1, 10, '2026-01-02'), trade('sell', 0.2, 20, '2026-01-03'),
    ]);
    expect(position.units).toBe(0);
    expect(position.costHome).toBe(0);
  });

  it('uses trade dates, not the order they were typed in', () => {
    const later = trade('sell', 5, 100, '2026-03-01');
    const earlier = trade('buy', 10, 100, '2026-01-01');
    expect(buildPosition([later, earlier]).units).toBe(5);
  });

  it('averages the own-currency price only when every buy has one', () => {
    const known = [trade('buy', 10, 150, '2026-01-01', { priceEach: 10 }), trade('buy', 30, 600, '2026-01-02', { priceEach: 14 })];
    expect(buildPosition(known).averageOwn).toBe(13);
    expect(buildPosition([...known, trade('opening', 5, 100, '2026-01-01')]).averageOwn).toBeNull();
  });
});

describe('checkTrades', () => {
  it('accepts selling the whole position', () => {
    expect(checkTrades([trade('buy', 10, 100, '2026-01-01'), trade('sell', 10, 100, '2026-01-02')], [])).toBeNull();
  });

  it('rejects a sale larger than the position on that date, even if a later buy covers it', () => {
    const problem = checkTrades([
      trade('buy', 10, 100, '2026-01-01'), trade('sell', 11, 100, '2026-01-02'), trade('buy', 10, 100, '2026-01-03'),
    ], []);
    expect(problem).toEqual({ kind: 'oversold', date: '2026-01-02', held: 10, sold: 11 });
  });
});

describe('isDuplicateReference', () => {
  const existing = [trade('buy', 1, 1, '2026-01-01', { reference: 'DEMO-001' })];
  it('matches a reference for the same stock, ignoring case and spaces', () => {
    expect(isDuplicateReference(existing, trade('buy', 1, 1, '2026-01-01', { reference: ' demo-001' }))).toBe(true);
  });
  it('does not match itself, another stock or a blank', () => {
    expect(isDuplicateReference(existing, existing[0] as Trade)).toBe(false);
    expect(isDuplicateReference(existing, trade('buy', 1, 1, '2026-01-01', { reference: 'DEMO-001', instrumentId: 'stock:DEMO2' }))).toBe(false);
    expect(isDuplicateReference(existing, trade('buy', 1, 1, '2026-01-01'))).toBe(false);
  });
});

describe('averagePaidIn', () => {
  it('uses the price paid in the stock’s own currency, and never guesses one', () => {
    expect(averagePaidIn('USD', { averageHome: 15, averageOwn: 10 })).toBe(10);
    expect(averagePaidIn('USD', { averageHome: 15, averageOwn: null })).toBeNull();
  });
  it('uses the A$ cost for something priced in A$', () => expect(averagePaidIn('AUD', { averageHome: 15, averageOwn: null })).toBe(15));
});
