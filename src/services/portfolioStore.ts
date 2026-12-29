import {
  answerClash, deleteTrade, dropSetAside, EMPTY_SYNC_RECORD, isSamePortfolio, mergeCopies, NEVER_CHANGED, recordBackup, recordBackupElsewhere, recordChange, recordEdit,
  restoreEverywhere, saveTrade, snoozeReminder, typeCash,
  type CashEntry, type Clash, type EditResult, type Instrument, type Portfolio, type Timestamp, type Trade, type UserData,
} from '../domain';
import { ChangedElsewhereError, type PortfolioRepository, type PortfolioState } from '../storage';
import { createStore, type Store } from './store';

const MOST_STEPS = 50;
const NOT_SAVED = 'This device wouldn’t save it. Close and reopen the app, then try again.';

/** Earlier and undone versions of the data, nearest last. Kept only while the app is open. */
interface Steps {
  past: Portfolio[];
  undone: Portfolio[];
}
const NO_STEPS: Steps = { past: [], undone: [] };

/**
 * The user's data. Every change is saved to the device first, and shown only once that has worked.
 * Each change resolves to the reason it wasn't made, or null.
 */
export interface PortfolioStore extends Store<PortfolioState> {
  /** Why the last save failed, until dismissed. The app shows it over any screen, so no screen can forget to. */
  saveProblem: Store<string | null>;
  dismissSaveProblem(): void;
  steps: Store<Steps>;
  undo(): Promise<string | null>;
  redo(): Promise<string | null>;
  /** Gives up Undo, once the user is happy. The app updates and renews its sign-in by itself only when nothing could be undone. */
  forgetSteps(): void;
  edit(change: (portfolio: Portfolio) => Portfolio): Promise<string | null>;
  /** The new cash balance is saved with the trade, or not at all. */
  saveTrade(instrument: Instrument, trade: Trade, cash?: CashEntry): Promise<string | null>;
  deleteTrade(tradeId: string): Promise<string | null>;
  /** Can't be undone, except from a backup. `everywhere` makes the user's other devices follow. */
  restore(portfolio: Portfolio, everywhere?: boolean): Promise<string | null>;
  /** Adds what another device has. `backedUpAt` is set if a backup holds exactly that copy. */
  merge(copy: UserData, backedUpAt: Timestamp | null): Promise<string | null>;
  /** Uses another device's copy in place of what is here. */
  replaceWith(copy: UserData, backedUpAt: Timestamp | null): Promise<string | null>;
  answerClash(clash: Clash, answer: 'kept' | 'other'): Promise<string | null>;
  /** Deletes a sale that didn't fit the other trades. */
  dropSetAside(tradeId: string): Promise<string | null>;
  /** Something else that backups hold has changed, such as a price alert. */
  noteChange(): Promise<string | null>;
  confirmBackup(madeAt: Timestamp): Promise<string | null>;
  snoozeBackupReminder(): Promise<string | null>;
}

export function createPortfolioStore(
  repository: PortfolioRepository,
  initial: PortfolioState,
  now: () => Timestamp = Date.now,
): PortfolioStore {
  const store = createStore(initial);
  const steps = createStore(NO_STEPS);
  const saveProblem = createStore<string | null>(null);
  let lastSave: Promise<unknown> = Promise.resolve();

  /** One at a time, so each change builds on the one before it. */
  function update(change: (state: PortfolioState) => PortfolioState, nextSteps: (before: Portfolio) => Steps = steps.get): Promise<string | null> {
    const save = lastSave.then(async () => {
      const before = store.get();
      try {
        const next = change(before);
        if (next === before) return null;
        await repository.save(next);
        steps.set(nextSteps(before.portfolio));
        store.set(next);
        return null;
      } catch (error) {
        const problem = error instanceof ChangedElsewhereError ? error.message : NOT_SAVED;
        saveProblem.set(problem);
        return problem;
      }
    });
    lastSave = save;
    return save;
  }

  function editPortfolio(
    change: (portfolio: Portfolio) => Portfolio,
    nextSteps = (before: Portfolio): Steps => ({ past: [...steps.get().past, before].slice(-MOST_STEPS), undone: [] }),
  ): Promise<string | null> {
    return update((state) => {
      const portfolio = change(state.portfolio);
      if (portfolio === state.portfolio) return state;
      const at = now();
      return { ...recordEdit(state, portfolio, at), backup: recordChange(state.backup, at) };
    }, nextSteps);
  }

  /** A change to what two devices share. Undo can't cross it, or it would take back the other device's work too. */
  function updateShared(change: (data: UserData, at: Timestamp) => UserData): Promise<string | null> {
    return update((state) => {
      const at = now();
      const data = change(state, at);
      return data === state ? state : { ...data, backup: recordChange(state.backup, at) };
    }, () => NO_STEPS);
  }

  function takeCopy(copy: UserData, backedUpAt: Timestamp | null, change: (data: UserData) => UserData): Promise<string | null> {
    let isPortfolioChanged = false;
    return update((state) => {
      const data = change(state);
      const isBackedUp = backedUpAt !== null && isSamePortfolio(data.portfolio, copy.portfolio)
        && (state.backup.firstUnsavedChangeAt !== null || backedUpAt > (state.backup.lastBackupAt ?? 0));
      isPortfolioChanged = data.portfolio !== state.portfolio;
      if (data === state && !isBackedUp) return state;
      const backup = isBackedUp ? recordBackupElsewhere(state.backup, backedUpAt)
        : isPortfolioChanged ? recordChange(state.backup, now()) : state.backup;
      return { portfolio: data.portfolio, sync: data.sync, backup };
    }, () => (isPortfolioChanged ? NO_STEPS : steps.get()));
  }

  async function tryEdit(change: (portfolio: Portfolio) => EditResult): Promise<string | null> {
    let refusal: string | null = null;
    const problem = await editPortfolio((portfolio) => {
      const result = change(portfolio);
      if (result.ok) return result.portfolio;
      refusal = result.problem;
      return portfolio;
    });
    return refusal ?? problem;
  }

  return {
    get: store.get,
    subscribe: store.subscribe,
    saveProblem,
    dismissSaveProblem: () => saveProblem.set(null),
    steps,
    undo: () => editPortfolio((current) => steps.get().past.at(-1) ?? current, (before) => {
      const { past, undone } = steps.get();
      return { past: past.slice(0, -1), undone: [...undone, before] };
    }),
    redo: () => editPortfolio((current) => steps.get().undone.at(-1) ?? current, (before) => {
      const { past, undone } = steps.get();
      return { past: [...past, before], undone: undone.slice(0, -1) };
    }),
    forgetSteps: () => steps.set(NO_STEPS),
    edit: editPortfolio,
    saveTrade: (instrument, trade, cash) =>
      tryEdit((portfolio) => {
        const result = saveTrade(portfolio, instrument, trade);
        return result.ok && cash ? { ok: true, portfolio: typeCash(result.portfolio, cash) } : result;
      }),
    deleteTrade: (tradeId) => tryEdit((portfolio) => deleteTrade(portfolio, tradeId)),
    // What was just restored is, by definition, backed up.
    restore: (portfolio, everywhere = false) => update((state) => {
      const at = now();
      const data = everywhere ? restoreEverywhere(state, portfolio, at) : { portfolio, sync: EMPTY_SYNC_RECORD };
      return { ...data, backup: { ...NEVER_CHANGED, lastBackupAt: at } };
    }, () => NO_STEPS),
    merge: (copy, backedUpAt) => takeCopy(copy, backedUpAt, (data) => mergeCopies(data, copy)),
    replaceWith: (copy, backedUpAt) => takeCopy(copy, backedUpAt, () => copy),
    answerClash: (clash, answer) => updateShared((data, at) => answerClash(data, clash, answer, at, crypto.randomUUID())),
    dropSetAside: (tradeId) => updateShared((data, at) => dropSetAside(data, tradeId, at)),
    noteChange: () => update((state) => ({ ...state, backup: recordChange(state.backup, now()) })),
    confirmBackup: (madeAt) => update((state) => ({ ...state, backup: recordBackup(state.backup, madeAt, now()) })),
    snoozeBackupReminder: () => update((state) => ({ ...state, backup: snoozeReminder(state.backup, now()) })),
  };
}
