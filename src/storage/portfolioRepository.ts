import { EMPTY_SYNC_RECORD, isEmptyPortfolio, type BackupRecord, type Portfolio, type SyncRecord } from '../domain';
import type { Database, SavedPortfolio } from './database';
import { PORTFOLIO_FORMAT, readPortfolio } from './portfolioFormat';
import { NewerVersionError, UnreadableDataError } from './savedFields';
import { createSaveLimit, StuckSaveError } from './saveLimit';
import { readSyncRecord } from './syncFormat';

export interface PortfolioState {
  portfolio: Portfolio;
  backup: BackupRecord;
  sync: SyncRecord;
}

export interface PortfolioRepository {
  /** Null on first use. Throws UnreadableDataError rather than returning damaged data, and leaves it in place. */
  load(): Promise<PortfolioState | null>;
  /** After damaged data, the first good copy takes its place, and the damaged one is kept aside. */
  save(state: PortfolioState): Promise<void>;
}

/** A save that would lose something. The message says why, in words for the user. */
export class SaveRefusedError extends Error {
  override name = 'SaveRefusedError';
}

const CHANGED_ELSEWHERE = 'Your data was changed in another window. Close and reopen the app, then try again.';
const NOTHING_IN_IT = 'That copy has nothing in it, so it wasn’t used. Try another one.';

export function createPortfolioRepository(database: Database): PortfolioRepository {
  let revision = 0;
  let isDamaged = false;
  /** Kept until the app is reopened. If that save goes in late after all, the data here is older than what is saved, and must not replace it. */
  let stuck: StuckSaveError | null = null;
  const limit = createSaveLimit();

  function read(saved: SavedPortfolio): PortfolioState {
    const portfolio = readPortfolio(saved.format, saved.portfolio);
    const sync = saved.sync === undefined ? EMPTY_SYNC_RECORD : readSyncRecord(saved.sync);
    revision = saved.revision;
    return { portfolio, backup: saved.backup, sync };
  }

  return {
    async load() {
      const saved = await database.get('portfolio', 'current');
      if (!saved) return null;
      try {
        return read(saved);
      } catch (error) {
        // Data from a newer version isn't damaged, so nothing may take its place.
        if (error instanceof UnreadableDataError && !(error instanceof NewerVersionError)) {
          isDamaged = true;
          revision = saved.revision ?? 0;
        }
        throw error;
      }
    },
    async save(state) {
      if (stuck) throw stuck;
      if (isDamaged && isEmptyPortfolio(state.portfolio)) throw new SaveRefusedError(NOTHING_IN_IT);
      try {
        await limit(() => write(state));
      } catch (error) {
        if (error instanceof StuckSaveError) stuck = error;
        throw error;
      }
    },
  };

  async function write({ portfolio, backup, sync }: PortfolioState): Promise<void> {
    const transaction = database.transaction(['portfolio', 'settings'], 'readwrite');
    const store = transaction.objectStore('portfolio');
    const saved = await store.get('current');
    if ((saved?.revision ?? 0) !== revision) {
      transaction.abort();
      await transaction.done.catch(() => undefined);
      throw new SaveRefusedError(CHANGED_ELSEWHERE);
    }
    if (saved && isDamaged) {
      await store.put(saved, `unreadable-${revision}`);
      // It says which of Drive's copies are already in the data, which is no longer true.
      await transaction.objectStore('settings').delete('drive');
    } else if (saved && saved.format < PORTFOLIO_FORMAT) await store.put(saved, `format-${saved.format}`);
    await store.put({ format: PORTFOLIO_FORMAT, revision: revision + 1, portfolio, backup, sync }, 'current');
    await transaction.done;
    revision += 1;
    isDamaged = false;
  }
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
