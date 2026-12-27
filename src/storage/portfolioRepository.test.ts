import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_PORTFOLIO, NEVER_CHANGED } from '../domain';
import { openDatabase, type Database } from './database';
import { ChangedElsewhereError, createPortfolioRepository } from './portfolioRepository';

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
    await createPortfolioRepository(database).save({ portfolio: cash, backup: NEVER_CHANGED });
    expect(await createPortfolioRepository(database).load()).toEqual({ portfolio: cash, backup: NEVER_CHANGED });
  });

  it('refuses to save over a change made in another window', async () => {
    const here = createPortfolioRepository(database);
    const elsewhere = createPortfolioRepository(database);
    await here.load();
    await elsewhere.load();
    await elsewhere.save({ portfolio: cash, backup: NEVER_CHANGED });
    await expect(here.save({ portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED })).rejects.toThrow(ChangedElsewhereError);
    expect((await createPortfolioRepository(database).load())?.portfolio).toEqual(cash);
  });

  it('stops on data it cannot read, and leaves it in place', async () => {
    const damaged = { format: 1, revision: 1, portfolio: { trades: 'oops' }, backup: NEVER_CHANGED };
    await database.put('portfolio', damaged, 'current');
    await expect(createPortfolioRepository(database).load()).rejects.toThrow(/can’t be read/);
    expect(await database.get('portfolio', 'current')).toEqual(damaged);
  });
});
