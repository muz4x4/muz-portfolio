import type { BackupRecord, Portfolio } from '../domain';
import type { Database } from './database';
import { PORTFOLIO_FORMAT, readPortfolio } from './portfolioFormat';

export interface PortfolioState {
  portfolio: Portfolio;
  backup: BackupRecord;
}

export interface PortfolioRepository {
  /** Null on first use. Throws UnreadableDataError rather than returning damaged data. */
  load(): Promise<PortfolioState | null>;
  save(state: PortfolioState): Promise<void>;
}

export class ChangedElsewhereError extends Error {
  override name = 'ChangedElsewhereError';
  constructor() {
    super('Your data was changed in another window. Close and reopen the app, then try again.');
  }
}

export function createPortfolioRepository(database: Database): PortfolioRepository {
  let revision = 0;
  return {
    async load() {
      const saved = await database.get('portfolio', 'current');
      if (!saved) return null;
      const portfolio = readPortfolio(saved.format, saved.portfolio);
      revision = saved.revision;
      return { portfolio, backup: saved.backup };
    },
    async save({ portfolio, backup }) {
      const transaction = database.transaction('portfolio', 'readwrite');
      const saved = await transaction.store.get('current');
      if ((saved?.revision ?? 0) !== revision) {
        transaction.abort();
        await transaction.done.catch(() => undefined);
        throw new ChangedElsewhereError();
      }
      if (saved && saved.format < PORTFOLIO_FORMAT) await transaction.store.put(saved, `format-${saved.format}`);
      await transaction.store.put({ format: PORTFOLIO_FORMAT, revision: revision + 1, portfolio, backup }, 'current');
      await transaction.done;
      revision += 1;
    },
  };
}

/** Keeps data for as long as the app is open and no longer. Used by the demo. */
export function createMemoryRepository(initial: PortfolioState): PortfolioRepository {
  let state = initial;
  return {
    load: async () => state,
    save: async (next) => {
      state = next;
    },
  };
}
