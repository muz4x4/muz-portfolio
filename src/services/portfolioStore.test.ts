import { expect, it, vi } from 'vitest';
import { createInstrument, EMPTY_PORTFOLIO, NEVER_CHANGED, setCash } from '../domain';
import { createMemoryRepository, type PortfolioRepository } from '../storage';
import { createPortfolioStore } from './portfolioStore';

const start = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED };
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
  await store.saveTrade(demo, { id: 'a', instrumentId: demo.id, side: 'buy', units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, enteredAt: 1 });
  expect(store.get().portfolio.changes.trades).toEqual({ a: 5 });
  await store.deleteTrade('a');
  expect(store.get().portfolio.changes).toMatchObject({ trades: {}, deletedTrades: { a: 5 } });
});

it('shows nothing new when saving fails', async () => {
  const repository: PortfolioRepository = { load: async () => start, save: vi.fn().mockRejectedValue(new Error('disk full')) };
  const store = createPortfolioStore(repository, start);
  await expect(store.edit(cash(1))).rejects.toThrow('disk full');
  expect(store.get()).toBe(start);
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
  const sell = { id: 'a', instrumentId: demo.id, side: 'sell' as const, units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, enteredAt: 1 };
  expect(await store.saveTrade(demo, sell)).toMatch(/only 0 were held/);
  expect(store.get().portfolio.trades).toEqual([]);
});

it('is green straight after a restore', async () => {
  const store = createPortfolioStore(createMemoryRepository(start), start, () => 9);
  await store.edit(cash(1));
  await store.restore(EMPTY_PORTFOLIO);
  expect(store.get()).toMatchObject({ portfolio: EMPTY_PORTFOLIO, backup: { firstUnsavedChangeAt: null, lastBackupAt: 9 } });
});
