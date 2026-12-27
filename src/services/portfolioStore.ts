import {
  deleteTrade, logChanges, NEVER_CHANGED, recordBackup, recordChange, saveTrade, setCash, snoozeReminder,
  type CashEntry, type EditResult, type Instrument, type Portfolio, type Timestamp, type Trade,
} from '../domain';
import type { PortfolioRepository, PortfolioState } from '../storage';
import { createStore, type Store } from './store';

/** The user's data. Every change is saved to the device first, and shown only once that has worked. */
export interface PortfolioStore extends Store<PortfolioState> {
  edit(change: (portfolio: Portfolio) => Portfolio): Promise<void>;
  /** Resolves to the reason the trade was refused, or null. The new cash balance is saved with it, or not at all. */
  saveTrade(instrument: Instrument, trade: Trade, cash?: CashEntry): Promise<string | null>;
  deleteTrade(tradeId: string): Promise<string | null>;
  restore(portfolio: Portfolio): Promise<void>;
  confirmBackup(madeAt: Timestamp): Promise<void>;
  snoozeBackupReminder(): Promise<void>;
}

export function createPortfolioStore(
  repository: PortfolioRepository,
  initial: PortfolioState,
  now: () => Timestamp = Date.now,
): PortfolioStore {
  const store = createStore(initial);
  let lastSave: Promise<unknown> = Promise.resolve();

  /** One at a time, so each change builds on the one before it. */
  function update(change: (state: PortfolioState) => PortfolioState): Promise<void> {
    const save = lastSave
      .catch(() => undefined)
      .then(async () => {
        const next = change(store.get());
        if (next === store.get()) return;
        await repository.save(next);
        store.set(next);
      });
    lastSave = save;
    return save;
  }

  function editPortfolio(change: (portfolio: Portfolio) => Portfolio): Promise<void> {
    return update((state) => {
      const portfolio = change(state.portfolio);
      if (portfolio === state.portfolio) return state;
      const at = now();
      return { portfolio: logChanges(state.portfolio, portfolio, at), backup: recordChange(state.backup, at) };
    });
  }

  async function tryEdit(change: (portfolio: Portfolio) => EditResult): Promise<string | null> {
    let problem: string | null = null;
    await editPortfolio((portfolio) => {
      const result = change(portfolio);
      if (result.ok) return result.portfolio;
      problem = result.problem;
      return portfolio;
    });
    return problem;
  }

  return {
    get: store.get,
    subscribe: store.subscribe,
    edit: editPortfolio,
    saveTrade: (instrument, trade, cash) =>
      tryEdit((portfolio) => {
        const result = saveTrade(portfolio, instrument, trade);
        return result.ok && cash ? { ok: true, portfolio: setCash(result.portfolio, cash) } : result;
      }),
    deleteTrade: (tradeId) => tryEdit((portfolio) => deleteTrade(portfolio, tradeId)),
    // What was just restored is, by definition, backed up.
    restore: (portfolio) => update(() => ({ portfolio, backup: { ...NEVER_CHANGED, lastBackupAt: now() } })),
    confirmBackup: (madeAt) => update((state) => ({ ...state, backup: recordBackup(state.backup, madeAt, now()) })),
    snoozeBackupReminder: () => update((state) => ({ ...state, backup: snoozeReminder(state.backup, now()) })),
  };
}
