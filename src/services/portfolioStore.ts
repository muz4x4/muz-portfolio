import {
  answerClash, deleteSplit, deleteTrades, dropSetAside, EMPTY_SYNC_RECORD, isSamePortfolio, mergeCopies, NEVER_CHANGED, putBack, recordBackup, recordBackupElsewhere, recordChange, recordEdit,
  restoreEverywhere, saveAsset, saveSplit, saveValuation, saveTrade, snoozeReminder, typeCash,
  type Asset, type CashEntry, type Clash, type EditResult, type Instrument, type Portfolio, type StockSplit, type Timestamp, type Trade, type UserData, type Valuation,
} from '../domain';
import { SaveRefusedError, type PortfolioRepository, type PortfolioState } from '../storage';
import { createStore, type Store } from './store';

const MOST_STEPS = 50;
const NOT_SAVED = 'This device wouldn’t save it. Close and reopen the app, then try again.';

/** One change the user made: when, and the data on the far side of it. That is before it, or after it once it is undone. */
export interface Step {
  portfolio: Portfolio;
  at: Timestamp;
}

/** The changes that can be undone and redone, nearest last. Kept only while the app is open. */
export interface Steps {
  past: Step[];
  undone: Step[];
}
const NO_STEPS: Steps = { past: [], undone: [] };

/** Takes changes one at a time from the end of one list to the end of the other. */
function walk(from: readonly Step[], to: readonly Step[], current: Portfolio, count: number): { from: Step[]; to: Step[]; portfolio: Portfolio } {
  const left = [...from];
  const reached = [...to];
  let portfolio = current;
  for (let step = left.at(-1); step && count > 0; step = left.at(-1), count -= 1) {
    left.pop();
    reached.push({ portfolio, at: step.at });
    portfolio = step.portfolio;
  }
  return { from: left, to: reached, portfolio };
}

/**
 * The user's data. Every change is saved to the device first, and shown only once that has worked.
 * Each change resolves to the reason it wasn't made, or null.
 */
export interface PortfolioStore extends Store<PortfolioState> {
  /** Why the last save failed, until dismissed. The app shows it over any screen, so no screen can forget to. */
  saveProblem: Store<string | null>;
  dismissSaveProblem(): void;
  steps: Store<Steps>;
  /** Takes back the last change, or the last few in one go. */
  undo(count?: number): Promise<string | null>;
  redo(count?: number): Promise<string | null>;
  /** Gives up Undo, once the user is happy. The app updates and renews its sign-in by itself only when nothing could be undone. */
  forgetSteps(): void;
  edit(change: (portfolio: Portfolio) => Portfolio): Promise<string | null>;
  /** The new cash balance is saved with the trade, or not at all. */
  saveTrade(instrument: Instrument, trade: Trade, cash?: CashEntry): Promise<string | null>;
  /** All of them, or none if what is left wouldn't add up. */
  deleteTrades(tradeIds: readonly string[]): Promise<string | null>;
  /** Adds or renames an asset. A new one is saved with its first valuation, or not at all. */
  saveAsset(asset: Asset, first?: Valuation): Promise<string | null>;
  saveSplit(split: StockSplit): Promise<string | null>;
  deleteSplit(splitId: string): Promise<string | null>;
  /** Goes back to the broker's own figures for a trade the user corrected or deleted. */
  putBack(tradeId: string): Promise<string | null>;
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
        const problem = error instanceof SaveRefusedError ? error.message : NOT_SAVED;
        saveProblem.set(problem);
        return problem;
      }
    });
    lastSave = save;
    return save;
  }

  function editPortfolio(
    change: (portfolio: Portfolio) => Portfolio,
    nextSteps = (before: Portfolio, at: Timestamp): Steps => ({ past: [...steps.get().past, { portfolio: before, at }].slice(-MOST_STEPS), undone: [] }),
  ): Promise<string | null> {
    let at = 0;
    return update((state) => {
      const portfolio = change(state.portfolio);
      if (portfolio === state.portfolio) return state;
      at = now();
      return { ...recordEdit(state, portfolio, at), backup: recordChange(state.backup, at) };
    }, (before) => nextSteps(before, at));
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
    undo: (count = 1) => editPortfolio((current) => walk(steps.get().past, [], current, count).portfolio, (before) => {
      const { from: past, to: undone } = walk(steps.get().past, steps.get().undone, before, count);
      return { past, undone };
    }),
    redo: (count = 1) => editPortfolio((current) => walk(steps.get().undone, [], current, count).portfolio, (before) => {
      const { from: undone, to: past } = walk(steps.get().undone, steps.get().past, before, count);
      return { past, undone };
    }),
    forgetSteps: () => steps.set(NO_STEPS),
    edit: editPortfolio,
    saveTrade: (instrument, trade, cash) =>
      tryEdit((portfolio) => {
        const result = saveTrade(portfolio, instrument, trade);
        return result.ok && cash ? { ok: true, portfolio: typeCash(result.portfolio, cash) } : result;
      }),
    deleteTrades: (tradeIds) => tryEdit((portfolio) => deleteTrades(portfolio, tradeIds)),
    saveAsset: (asset, first) => tryEdit((portfolio) => {
      const result = saveAsset(portfolio, asset);
      return result.ok && first ? { ok: true, portfolio: saveValuation(result.portfolio, first) } : result;
    }),
    saveSplit: (split) => tryEdit((portfolio) => saveSplit(portfolio, split)),
    deleteSplit: (splitId) => tryEdit((portfolio) => deleteSplit(portfolio, splitId)),
    putBack: (tradeId) => tryEdit((portfolio) => putBack(portfolio, tradeId)),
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
