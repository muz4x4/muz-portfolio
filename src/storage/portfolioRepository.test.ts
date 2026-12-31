import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, NEVER_CHANGED } from '../domain';
import { openDatabase, type Database } from './database';
import { PORTFOLIO_FORMAT } from './portfolioFormat';
import { createPortfolioRepository } from './portfolioRepository';
import { StuckSaveError } from './saveLimit';

let database: Database;
let count = 0;
beforeEach(async () => {
  count += 1;
  database = await openDatabase(`test-${count}`);
});

const cash = { ...EMPTY_PORTFOLIO, cashEntries: [{ id: 'a', balance: 5, enteredAt: 1, note: null }] };

describe('portfolio repository', () => {
  it('starts with nothing saved', async () => {
    expect(await createPortfolioRepository(database).load()).toBeNull();
  });

  it('gives back what was saved', async () => {
    await createPortfolioRepository(database).save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD });
    expect(await createPortfolioRepository(database).load()).toEqual({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD });
  });

  it('refuses to save over a change made in another window', async () => {
    const here = createPortfolioRepository(database);
    const elsewhere = createPortfolioRepository(database);
    await here.load();
    await elsewhere.load();
    await elsewhere.save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD });
    await expect(here.save({ portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD })).rejects.toThrow(/another window/);
    expect((await createPortfolioRepository(database).load())?.portfolio).toEqual(cash);
  });

  it('stops waiting for a save that never ends, and never saves over it if it goes in late', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let release = () => {};
    const isReleased = new Promise<void>((resolve) => (release = resolve));
    const slow = new Proxy(database, {
      get: (target, name) => name !== 'transaction' ? Reflect.get(target, name) as unknown : () => ({
        objectStore: () => ({ get: async () => isReleased.then(() => undefined), put: async (value: never, key: 'current') => database.put('portfolio', value, key) }),
        done: Promise.resolve(),
      }),
    });
    const repository = createPortfolioRepository(slow);
    const failed = expect(repository.save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD })).rejects.toThrow(StuckSaveError);
    await vi.advanceTimersByTimeAsync(15_000);
    await failed;
    vi.useRealTimers();

    release();
    await vi.waitFor(async () => expect((await createPortfolioRepository(database).load())?.portfolio).toEqual(cash));
    await expect(repository.save({ portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD })).rejects.toThrow(StuckSaveError);
    expect((await createPortfolioRepository(database).load())?.portfolio).toEqual(cash);
  });

  it('keeps the data as it was before an upgrade', async () => {
    const { movements: _movements, brokerNames: _names, ...rest } = cash;
    const old = { format: 1, revision: 4, portfolio: { ...rest, changes: { trades: {}, deletedTrades: {}, watchlist: null } }, backup: NEVER_CHANGED };
    await database.put('portfolio', old, 'current');
    const repository = createPortfolioRepository(database);
    const loaded = await repository.load();
    expect(loaded?.portfolio).toEqual(cash);
    await repository.save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD });
    await repository.save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD });
    expect(await database.get('portfolio', 'format-1')).toEqual(old);
    expect((await database.get('portfolio', 'current'))?.format).toBe(PORTFOLIO_FORMAT);
  });

  it('stops on data it cannot read, and leaves it in place', async () => {
    const damaged = { format: 1, revision: 1, portfolio: { trades: 'oops' }, backup: NEVER_CHANGED };
    await database.put('portfolio', damaged, 'current');
    await expect(createPortfolioRepository(database).load()).rejects.toThrow(/can’t be read/);
    expect(await database.get('portfolio', 'current')).toEqual(damaged);
  });
  it('puts a good copy in place of damaged data, and keeps the damaged one', async () => {
    const damaged = { format: 1, revision: 7, portfolio: { trades: 'oops' }, backup: NEVER_CHANGED };
    await database.put('portfolio', damaged, 'current');
    await database.put('settings', { deviceId: 'old' }, 'drive');
    const repository = createPortfolioRepository(database);
    await expect(repository.load()).rejects.toThrow();
    await repository.save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD });
    expect((await createPortfolioRepository(database).load())?.portfolio).toEqual(cash);
    expect(await database.get('portfolio', 'unreadable-7')).toEqual(damaged);
    expect(await database.get('settings', 'drive')).toBeUndefined();
  });

  it('never puts an empty copy in place of damaged data', async () => {
    const damaged = { format: 1, revision: 1, portfolio: { trades: 'oops' }, backup: NEVER_CHANGED };
    await database.put('portfolio', damaged, 'current');
    const repository = createPortfolioRepository(database);
    await expect(repository.load()).rejects.toThrow();
    await expect(repository.save({ portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD })).rejects.toThrow(/nothing in it/);
    expect(await database.get('portfolio', 'current')).toEqual(damaged);
  });

  it('never replaces data from a newer version of the app', async () => {
    const newer = { format: PORTFOLIO_FORMAT + 1, revision: 3, portfolio: {}, backup: NEVER_CHANGED };
    await database.put('portfolio', newer, 'current');
    const repository = createPortfolioRepository(database);
    await expect(repository.load()).rejects.toThrow(/newer version/);
    await expect(repository.save({ portfolio: cash, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD })).rejects.toThrow();
    expect(await database.get('portfolio', 'current')).toEqual(newer);
  });
});
