import { expect, it } from 'vitest';
import { lastChange, logChanges } from './changeLog';
import { createInstrument } from './instrument';
import { addToWatchlist, deleteTrade, EMPTY_PORTFOLIO, moveInWatchlist, saveTrade, setCash, setTypedPrice, type EditResult, deleteMovement, saveMovement } from './portfolio';
import type { Portfolio, Trade } from './types';

const demo = createInstrument('stock', 'DEMO1', '', 'USD');
const coin = createInstrument('crypto', 'DEMO', '', 'AUD');
const trade = (id: string): Trade => ({ id, instrumentId: demo.id, side: 'buy', units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, source: 'typed', enteredAt: 1 });
const must = (result: EditResult): Portfolio => {
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
};
const start = logChanges(EMPTY_PORTFOLIO, must(saveTrade(must(saveTrade(EMPTY_PORTFOLIO, demo, trade('a'))), demo, trade('b'))), 10);

it('notes when each trade was added or changed, and no others', () => {
  expect(start.changes.trades).toEqual({ a: 10, b: 10 });
  const edited = logChanges(start, must(saveTrade(start, demo, { ...trade('b'), units: 2 })), 20);
  expect(edited.changes.trades).toEqual({ a: 10, b: 20 });
});

it('remembers a deleted trade, so another device can’t bring it back', () => {
  const after = logChanges(start, must(deleteTrade(start, 'a')), 30);
  expect(after.changes).toMatchObject({ trades: { b: 10 }, deletedTrades: { a: 30 } });
});

it('notes when the watchlist or its order changed', () => {
  expect(start.changes.watchlist).toBeNull();
  const listed = logChanges(start, addToWatchlist(addToWatchlist(start, demo), coin), 40);
  expect(listed.changes.watchlist).toBe(40);
  expect(logChanges(listed, moveInWatchlist(listed, coin.id, -1), 50).changes.watchlist).toBe(50);
});

it('leaves cash alone, because every balance already has its own time', () => {
  const after = logChanges(start, setCash(start, { id: 'c', balance: 1, enteredAt: 60, note: null }), 60);
  expect(after.changes).toEqual(start.changes);
});

it('finds the last change of any kind, so an older backup can be spotted', () => {
  expect(lastChange(EMPTY_PORTFOLIO)).toBeNull();
  expect(lastChange(start)).toBe(10);
  expect(lastChange(logChanges(start, must(deleteTrade(start, 'a')), 30))).toBe(30);
  expect(lastChange(logChanges(start, addToWatchlist(start, coin), 40))).toBe(40);
  expect(lastChange(setCash(start, { id: 'c', balance: 1, enteredAt: 50, note: null }))).toBe(50);
  expect(lastChange(setTypedPrice(start, demo.id, { price: 1, enteredAt: 60 }))).toBe(60);
});

it('notes changed and deleted movements in the same way as trades', () => {
  const movement = { id: 'm', kind: 'money-in' as const, amount: 5, date: '2026-01-01', note: null, reference: null, source: 'typed' as const, enteredAt: 1 };
  const added = logChanges(EMPTY_PORTFOLIO, saveMovement(EMPTY_PORTFOLIO, movement), 5);
  expect(added.changes.movements).toEqual({ m: 5 });
  const deleted = logChanges(added, deleteMovement(added, 'm'), 9);
  expect(deleted.changes).toMatchObject({ movements: {}, deletedMovements: { m: 9 } });
  expect(lastChange(deleted)).toBe(9);
});
