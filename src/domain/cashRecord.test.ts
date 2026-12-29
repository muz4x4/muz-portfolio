import { describe, expect, it } from 'vitest';
import { cashByDay, cashNow, cashRecord, checkCash, dropOverride, typeCash } from './cashRecord';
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

describe('cashByDay', () => {
  it('gives the balance, the change and its causes for each day', () => {
    const [payment, buy] = [move('2026-01-02', 1000), trade('2026-01-05', 'buy', 700)];
    const dividend = move('2026-01-05', 5);
    expect(cashByDay({ movements: [dividend, payment], trades: [buy, trade('2026-01-03', 'opening', 9)] })).toEqual([
      { date: '2026-01-02', value: 1000, change: 1000, movements: [payment], trades: [] },
      { date: '2026-01-05', value: 305, change: -695, movements: [dividend], trades: [buy] },
    ]);
  });
});

describe('the cash in use', () => {
  const entry = (id: string, balance: number, enteredAt: number) => ({ id, balance, enteredAt, note: null });
  const old = { ...EMPTY_PORTFOLIO, cashEntries: [entry('old', 70, 5)] };
  const withFile = { ...old, movements: [{ ...move('2026-01-01', 100.1), kind: 'money-in' as const }], cashFileOn: '2026-01-10' };

  it('is the latest typed balance until a file is loaded', () => {
    expect(cashNow(EMPTY_PORTFOLIO)).toBeNull();
    expect(cashNow(typeCash(old, entry('new', 80, 6)))).toEqual({ balance: 80, source: 'typed', enteredAt: 6 });
    // Movements typed by hand may be only some of them.
    expect(cashNow({ ...withFile, cashFileOn: null })).toMatchObject({ balance: 70, source: 'typed' });
  });
  it('comes from the file once there is one, whatever was typed before', () => {
    expect(cashNow(withFile)).toEqual({ balance: 100.1, source: 'records', enteredAt: null });
  });
  it('follows trades and payments added after the file, even below zero', () => {
    expect(cashNow({ ...withFile, trades: [trade('2026-01-20', 'buy', 40)] })?.balance).toBe(60.1);
    expect(cashNow({ ...withFile, trades: [trade('2026-01-20', 'buy', 200)] })?.balance).toBe(-99.9);
  });
  it('can be overridden, keeping only the latest override', () => {
    const twice = typeCash(typeCash(withFile, entry('a', 90, 6)), entry('b', 95, 7));
    expect(cashNow(twice)).toEqual({ balance: 95, source: 'override', enteredAt: 7 });
    expect(twice.cashEntries.map(({ balance }) => balance)).toEqual([70, 95]);
  });
  it('goes back to the file when the override is dropped', () => {
    expect(cashNow(dropOverride(typeCash(withFile, entry('a', 90, 6))))).toMatchObject({ balance: 100.1, source: 'records' });
    expect(dropOverride(withFile)).toBe(withFile);
  });
  it('is checked only when it is typed', () => {
    expect(checkCash(withFile, '2026-01-12')?.outBy).toBeNull();
    expect(checkCash(typeCash(withFile, entry('a', 90, 6)), '2026-01-12')?.outBy).toBe(-10.1);
  });
});

describe('checkCash', () => {
  const portfolio = {
    ...EMPTY_PORTFOLIO, movements: [{ ...move('2026-01-01', 100.1), kind: 'money-in' as const }, move('2026-01-02', -0.2)], cashFileOn: '2026-01-10',
  };
  const typed = (balance: number) => typeCash(portfolio, { id: 'c', balance, enteredAt: 1, note: null });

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
