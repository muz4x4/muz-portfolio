import { describe, expect, it } from 'vitest';
import { createInstrument, EMPTY_PORTFOLIO, type Portfolio, type Trade } from '../domain';
import type { FileTrade, StatementFile } from './importedRecords';
import { cashChange, listStockChanges } from './statementChanges';

const stock = createInstrument('stock', 'DEMA', 'Demo Company One', 'USD');
const NAME = 'Demo Company One';

const line = (id: string, side: 'buy' | 'sell', units: number, totalHome: number, date = '2026-01-06'): FileTrade =>
  ({ id, stock: NAME, side, units, priceEach: 10, currency: 'USD', totalHome, date, time: Date.parse(date), reference: null });
const saved = ({ stock: _, time, ...trade }: FileTrade, extra: Partial<Trade> = {}): Trade => ({ ...trade, totalHome: trade.totalHome ?? 0, instrumentId: stock.id, source: 'file', enteredAt: time, ...extra });
const holding = (trades: Trade[], extra: Partial<Portfolio> = {}): Portfolio => ({ ...EMPTY_PORTFOLIO, instruments: { [stock.id]: stock }, brokerNames: { [NAME]: stock.id }, trades, ...extra });
const statement = (trades: FileTrade[]): StatementFile => ({ kind: 'broker-statement', account: 'demo', printedAt: 0, printedOn: '2026-01-07', opening: 0, closing: 0, trades, movements: [] });

const first = saved(line('first', 'buy', 100, 1000, '2026-01-02'));

describe('listStockChanges', () => {
  it('gives units and average cost before and after a buy, leaving out what came later', () => {
    const buy = line('buy', 'buy', 100, 2000);
    const later = saved(line('later', 'sell', 150, 9000, '2026-02-02'));
    expect(listStockChanges(holding([first, saved(buy), later]), statement([buy]))).toEqual([
      { instrument: stock, unitsBefore: 100, unitsAfter: 200, averageBefore: 10, averageAfter: 15, salesProfit: null },
    ]);
  });

  it('gives the profit on a sale, and nothing held after selling it all', () => {
    const sale = line('sale', 'sell', 100, 1500);
    expect(listStockChanges(holding([first, saved(sale)]), statement([sale]))).toMatchObject([{ unitsBefore: 100, unitsAfter: 0, averageAfter: null, salesProfit: 500 }]);
  });

  it('counts only what the statement added, not what a screenshot had already', () => {
    const [known, fresh] = [line('known', 'buy', 100, 2000), line('fresh', 'buy', 50, 1000)];
    const portfolio = holding([first, saved(known, { id: 'from-slip' }), saved(fresh)]);
    expect(listStockChanges(portfolio, statement([known, fresh]), ['fresh'])).toMatchObject([{ unitsBefore: 200, unitsAfter: 250 }]);
    expect(listStockChanges(portfolio, statement([known, fresh]))).toMatchObject([{ unitsBefore: 100, unitsAfter: 250 }]);
    expect(listStockChanges(portfolio, statement([known, fresh]), [])).toEqual([]);
  });

  it('uses the units of that day, whatever has split since', () => {
    const buy = line('buy', 'buy', 100, 2000);
    const splits = [{ id: 's', instrumentId: stock.id, date: '2026-03-01', newUnits: 2, oldUnits: 1, enteredAt: 1 }] as unknown as Portfolio['splits'];
    expect(listStockChanges(holding([first, saved(buy)], { splits }), statement([buy]))).toMatchObject([{ unitsBefore: 100, unitsAfter: 200 }]);
  });

  it('says nothing about a trade that has been deleted or corrected since', () => {
    const buy = line('buy', 'buy', 100, 2000);
    expect(listStockChanges(holding([first]), statement([buy]))).toEqual([]);
  });
});

it('adds up only the new trades and cash lines', () => {
  const movements: StatementFile['movements'] = [{ id: 'dividend', kind: 'dividend', amount: 15.1, date: '2026-01-06', time: 0, note: 'Dividend', reference: null }];
  const both = { ...statement([line('buy', 'buy', 1, 100.2), line('sale', 'sell', 1, 50)]), movements };
  expect(cashChange(both, ['buy', 'sale', 'dividend'])).toBe(-35.1);
  expect(cashChange(both, ['dividend'])).toBe(15.1);
  expect(cashChange(both, [])).toBe(0);
});
