import { describe, expect, it } from 'vitest';
import { cashRecord } from './cashRecord';
import type { Movement, Trade } from './types';

const move = (date: string, amount: number): Movement => ({
  id: `${date} ${amount}`, kind: 'other', amount, date, note: null, reference: null, source: 'typed', enteredAt: 1,
});
const trade = (date: string, side: Trade['side'], totalHome: number): Trade => ({
  id: `${date} ${side}`, instrumentId: 'stock:DEMO1', side, units: 1, priceEach: 1, totalHome, date, reference: null, source: 'typed', enteredAt: 1,
});

describe('cashRecord', () => {
  it('is nothing without records', () => {
    expect(cashRecord({ movements: [], trades: [] })).toEqual({ balance: 0, shortOn: null });
  });

  it('adds movements and sales, and takes off buys', () => {
    const movements = [move('2026-01-01', 1000), move('2026-01-09', -200), move('2026-01-08', 5)];
    const trades = [trade('2026-01-02', 'buy', 700), trade('2026-01-05', 'sell', 300)];
    expect(cashRecord({ movements, trades })).toEqual({ balance: 405, shortOn: null });
  });

  it('leaves out opening positions, which were paid for before the records began', () => {
    expect(cashRecord({ movements: [], trades: [trade('2026-01-02', 'opening', 700)] }).balance).toBe(0);
  });

  it('names the first day more was spent than there was', () => {
    const movements = [move('2026-01-04', 1000)];
    const trades = [trade('2026-01-02', 'buy', 700)];
    expect(cashRecord({ movements, trades })).toEqual({ balance: 300, shortOn: '2026-01-02' });
  });

  it('allows money in and a buy on one day, in any order', () => {
    expect(cashRecord({ movements: [move('2026-01-02', 700)], trades: [trade('2026-01-02', 'buy', 700)] }).shortOn).toBeNull();
  });
});
