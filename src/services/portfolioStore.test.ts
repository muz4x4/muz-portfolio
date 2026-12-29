import { expect, it, vi } from 'vitest';
import { createInstrument, EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, NEVER_CHANGED, setCash } from '../domain';
import { createMemoryRepository, type PortfolioRepository } from '../storage';
import { createPortfolioStore } from './portfolioStore';

const start = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
const cash = (balance: number) => (p: typeof EMPTY_PORTFOLIO) => setCash(p, { id: String(balance), balance, enteredAt: balance, note: null });

it('saves a change before showing it, and turns the backup light yellow', async () => {
  const repository = createMemoryRepository(start);
  const store = createPortfolioStore(repository, start, () => 5);
  await store.edit(cash(1));
  expect((await repository.load())?.portfolio.cashEntries).toHaveLength(1);
  expect(store.get().backup.firstUnsavedChangeAt).toBe(5);
});

it('notes the time of every change, so two devices can be merged later', async () => {
  const demo = createInstrument('stock', 'DEMO1', '', 'USD');
  const store = createPortfolioStore(createMemoryRepository(start), start, () => 5);
  await store.saveTrade(demo, { id: 'a', instrumentId: demo.id, side: 'buy', units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, source: 'typed', enteredAt: 1 });
  expect(store.get().portfolio.changes.trades).toEqual({ a: 5 });
  await store.deleteTrades(['a']);
  expect(store.get().portfolio.changes).toMatchObject({ trades: {}, deletedTrades: { a: 6 } }); // Always later than the version it replaces.
});

it('applies changes made at the same moment one after the other', async () => {
  const store = createPortfolioStore(createMemoryRepository(start), start);
  await Promise.all([store.edit(cash(1)), store.edit(cash(2)), store.edit(cash(3))]);
  expect(store.get().portfolio.cashEntries).toHaveLength(3);
});

it('counts nothing as changed when an edit makes no difference', async () => {
  const store = createPortfolioStore(createMemoryRepository(start), start);
  await store.edit((portfolio) => portfolio);
  expect(store.get().backup).toEqual(NEVER_CHANGED);
});

it('passes on the reason a trade was refused', async () => {
  const demo = createInstrument('stock', 'DEMO1', '', 'USD');
  const store = createPortfolioStore(createMemoryRepository(start), start);
  const sell = { id: 'a', instrumentId: demo.id, side: 'sell' as const, units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, source: 'typed' as const, enteredAt: 1 };
  expect(await store.saveTrade(demo, sell)).toMatch(/only 0 were held/);
  expect(store.get().portfolio.trades).toEqual([]);
});

it('is green straight after a restore', async () => {
  const store = createPortfolioStore(createMemoryRepository(start), start, () => 9);
  await store.edit(cash(1));
  await store.restore(EMPTY_PORTFOLIO);
  expect(store.get()).toMatchObject({ portfolio: EMPTY_PORTFOLIO, backup: { firstUnsavedChangeAt: null, lastBackupAt: 9 } });
});

it('says why a save failed, and changes nothing', async () => {
  const repository: PortfolioRepository = { load: async () => start, save: vi.fn().mockRejectedValue(new Error('disk full')) };
  const store = createPortfolioStore(repository, start);
  expect(await store.edit(cash(1))).toMatch(/wouldn’t save/);
  expect(store.get()).toBe(start);
  expect(store.steps.get().past).toEqual([]);
  expect(store.saveProblem.get()).toMatch(/wouldn’t save/);
  store.dismissSaveProblem();
  expect(store.saveProblem.get()).toBeNull();
});

it('undoes and redoes saved changes, and a new change ends the redo', async () => {
  const repository = createMemoryRepository(start);
  const store = createPortfolioStore(repository, start);
  const balances = () => store.get().portfolio.cashEntries.map((entry) => entry.balance);
  await store.edit(cash(1));
  await store.edit(cash(2));
  await store.undo();
  expect(balances()).toEqual([1]);
  expect((await repository.load())?.portfolio.cashEntries).toHaveLength(1);
  await store.redo();
  expect(balances()).toEqual([1, 2]);
  await store.undo();
  await store.edit(cash(3));
  await store.redo();
  expect(balances()).toEqual([1, 3]);
});

it('brings back a deleted trade, and no longer calls it deleted', async () => {
  const demo = createInstrument('stock', 'DEMO1', '', 'USD');
  let time = 0;
  const store = createPortfolioStore(createMemoryRepository(start), start, () => (time += 1));
  await store.saveTrade(demo, { id: 'a', instrumentId: demo.id, side: 'buy', units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, source: 'typed', enteredAt: 1 });
  await store.deleteTrades(['a']);
  await store.undo();
  expect(store.get().portfolio.instruments).toHaveProperty([demo.id]);
  expect(store.get().portfolio.changes).toMatchObject({ trades: { a: 3 }, deletedTrades: {} });
});

it('can’t undo past a restore', async () => {
  const store = createPortfolioStore(createMemoryRepository(start), start);
  await store.edit(cash(1));
  await store.restore(EMPTY_PORTFOLIO);
  await store.undo();
  expect(store.get().portfolio).toBe(EMPTY_PORTFOLIO);
});

it('undoes and redoes several changes in one go, and keeps when each was made', async () => {
  let time = 0;
  const state = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  const store = createPortfolioStore(createMemoryRepository(state), state, () => (time += 10));
  const balances = () => store.get().portfolio.cashEntries.map(({ balance }) => balance);
  for (const balance of [1, 2, 3]) await store.edit((data) => ({ ...data, cashEntries: [...data.cashEntries, { id: `c${balance}`, balance, enteredAt: balance, note: null }] }));
  const times = store.steps.get().past.map(({ at }) => at);
  await store.undo(2);
  expect([balances(), store.steps.get().undone.map(({ at }) => at)]).toEqual([[1], [times[2], times[1]]]);
  await store.redo();
  expect(balances()).toEqual([1, 2]);
  await store.redo(5);
  expect([balances(), store.steps.get().past.map(({ at }) => at)]).toEqual([[1, 2, 3], times]);
  await store.undo(99);
  expect([balances(), store.steps.get().past]).toEqual([[], []]);
});
