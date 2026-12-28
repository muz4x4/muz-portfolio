import { describe, expect, it } from 'vitest';
import { cashRecord, checkCash } from './cashRecord';
import { EMPTY_PORTFOLIO } from './portfolio';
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

describe('checkCash', () => {
  const portfolio = {
    ...EMPTY_PORTFOLIO, movements: [{ ...move('2026-01-01', 100.1), kind: 'money-in' as const }, move('2026-01-02', -0.2)], cashFileOn: '2026-01-10',
  };
  const typed = (balance: number) => ({ ...portfolio, cashEntries: [{ id: 'c', balance, enteredAt: 1, note: null }] });

  it('gives the exact amount a typed balance is out by', () => {
    expect(checkCash(typed(100), '2026-01-12')).toEqual({ workedOut: 99.9, outBy: 0.1, fileOn: '2026-01-10', freshness: 'fresh' });
    expect(checkCash(typed(0), '2026-01-12')?.outBy).toBe(-99.9);
    expect(checkCash(typed(99.9), '2026-01-12')?.outBy).toBe(0);
    expect(checkCash(portfolio, '2026-01-12')?.outBy).toBeNull();
  });
  it.each([['2026-01-10', 'fresh'], ['2026-01-16', 'fresh'], ['2026-01-17', 'ageing'], ['2026-02-09', 'ageing'], ['2026-02-10', 'old']])('on %s calls the file %s', (today, freshness) => {
    expect(checkCash(portfolio, today)?.freshness).toBe(freshness);
  });
  it('says nothing until money in is recorded, and has no age without a file', () => {
    expect(checkCash({ ...portfolio, movements: [] }, '2026-01-12')).toBeNull();
    expect(checkCash({ ...portfolio, cashFileOn: null }, '2026-01-12')).toMatchObject({ workedOut: 99.9, freshness: null });
  });
});
