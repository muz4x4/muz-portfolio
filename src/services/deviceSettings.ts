import { nextHoldingOrder, readHoldingOrder, readHoldingView, type HoldingOrder, type HoldingView, type Range, type TickerPeriod } from '../domain';
import type { HomeList, SettingsStore, TransactionKind } from '../storage';
import { createStore, type Store, type WritableStore } from './store';

/** How many times the bar after a change says where the list is. */
const MOST_UNDO_HINTS = 3;
const PUT_OFF_FOR = 24 * 60 * 60_000;

/** What this device remembers about how the user likes the screens. Never in a backup, and never synced. */
export interface DeviceSettings {
  /** The setup guide's current step, or `done`. */
  setupStep: Store<number | 'done'>;
  setSetupStep(step: number | 'done'): void;
  /** The step to come back to, if the user left the guide part way the first time. */
  setupLeftAt: Store<number | null>;
  leaveSetup(step: number): void;
  finishSetup(): void;
  areAmountsHidden: Store<boolean>;
  toggleAmounts(): void;
  /** Whether Home shows the profit split under the total. */
  isProfitSplitOpen: Store<boolean>;
  toggleProfitSplit(): void;
  /** Whether a stock's own screen shows the parts of its profit. */
  isStockProfitOpen: Store<boolean>;
  toggleStockProfit(): void;
  /** The lists on Home that are folded away. */
  foldedLists: Store<readonly HomeList[]>;
  toggleList(list: HomeList): void;
  /** What is switched off in every stock's list of transactions. */
  hiddenTransactions: Store<readonly TransactionKind[]>;
  toggleTransactions(kind: TransactionKind): void;
  /** What each of Home's shares shows. */
  holdingView: Store<HoldingView>;
  setHoldingView(view: HoldingView): void;
  /** The order of Home's shares. */
  holdingOrder: Store<HoldingOrder>;
  changeHoldingOrder(): void;
  /** Splits the user has said never happened, so the app stops asking. */
  declinedSplits: Store<readonly string[]>;
  declineSplit(key: string): void;
  /** Whether to say where the list of changes is. Only the first few times, on this device. */
  needsUndoHint(): boolean;
  noteUndoHint(): void;
  /** Whether the user has put off signing in to Google again within the last day. */
  isSignInPutOff(): boolean;
  putOffSignIn(): void;
  /** The one time range that Home and the charts share. Never saved, so that each opening starts on 1D and an older loss isn't taken for today's. */
  range: Store<Range>;
  setRange(range: Range): void;
  /** The ticker display's period for each ticker, by instrument id. */
  tickerPeriods: Store<Readonly<Record<string, TickerPeriod>>>;
  setTickerPeriod(instrumentId: string, period: TickerPeriod): void;
}

/** `onUnsaved` is told when a choice couldn't be saved. It still works until the app closes. */
export async function openDeviceSettings(settings: SettingsStore, onUnsaved: () => void): Promise<DeviceSettings> {
  const setupStep = createStore((await settings.get('setupStep')) ?? 0);
  // Someone who closed the guide before 0.14.2 may well have finished it, so they aren't asked again.
  const setupLeft = createStore((await settings.get('setupLeftAt')) ?? (setupStep.get() === 'done' ? 'finished' : null));
  const areAmountsHidden = createStore((await settings.get('hideAmounts')) ?? false);
  let undoHints = (await settings.get('undoHints')) ?? 0;
  let signInPutOffAt = (await settings.get('signInPutOffAt')) ?? 0;
  const isProfitSplitOpen = createStore((await settings.get('showProfitSplit')) ?? false);
  const isStockProfitOpen = createStore((await settings.get('showStockProfit')) ?? false);
  const showStockProfit = remember(isStockProfitOpen, (isOpen) => settings.set('showStockProfit', isOpen), onUnsaved);
  const foldedLists = createStore((await settings.get('foldedLists')) ?? []);
  const holdingView = createStore(readHoldingView(await settings.get('holdingView'), await settings.get('showPriceFirst')));
  const holdingOrder = createStore(readHoldingOrder(await settings.get('holdingOrder')));
  const saveHoldingOrder = remember(holdingOrder, (order) => settings.set('holdingOrder', order), onUnsaved);
  const declinedSplits = createStore((await settings.get('declinedSplits')) ?? []);
  const saveDeclined = remember(declinedSplits, (keys) => settings.set('declinedSplits', keys), onUnsaved);
  const range = createStore<Range>('1D');
  const tickerPeriods = createStore((await settings.get('tickerPeriods')) ?? {});
  const saveTickerPeriods = remember(tickerPeriods, (periods) => settings.set('tickerPeriods', periods), onUnsaved);

  const setSetupStep = remember(setupStep, (step) => settings.set('setupStep', step), onUnsaved);
  const setSetupLeft = remember(setupLeft, (left: number | 'finished' | null) => (left === null ? settings.remove('setupLeftAt') : settings.set('setupLeftAt', left)), onUnsaved);

  const showProfitSplit = remember(isProfitSplitOpen, (isOpen) => settings.set('showProfitSplit', isOpen), onUnsaved);
  const foldLists = remember(foldedLists, (lists) => settings.set('foldedLists', lists), onUnsaved);
  const hiddenTransactions = createStore((await settings.get('hiddenTransactions')) ?? []);
  const hideTransactions = remember(hiddenTransactions, (kinds) => settings.set('hiddenTransactions', kinds), onUnsaved);
  const hideAmounts = remember(areAmountsHidden, (isHidden) => settings.set('hideAmounts', isHidden), onUnsaved);

  return {
    setupStep,
    setSetupStep,
    setupLeftAt: { get: () => { const left = setupLeft.get(); return left === 'finished' ? null : left; }, subscribe: setupLeft.subscribe },
    leaveSetup(step) {
      if (setupLeft.get() !== 'finished') setSetupLeft(step);
      setSetupStep('done');
    },
    finishSetup() {
      setSetupLeft('finished');
      setSetupStep('done');
    },
    areAmountsHidden,
    needsUndoHint: () => undoHints < MOST_UNDO_HINTS,
    noteUndoHint() {
      if (undoHints >= MOST_UNDO_HINTS) return;
      undoHints += 1;
      // If it can't be saved, the only loss is one more hint.
      void settings.set('undoHints', undoHints).catch(() => undefined);
    },
    isSignInPutOff: () => Date.now() - signInPutOffAt < PUT_OFF_FOR,
    putOffSignIn() {
      signInPutOffAt = Date.now();
      // If it can't be saved, the only loss is being asked again sooner.
      void settings.set('signInPutOffAt', signInPutOffAt).catch(() => undefined);
    },
    isProfitSplitOpen,
    toggleProfitSplit() {
      showProfitSplit(!isProfitSplitOpen.get());
    },
    isStockProfitOpen,
    toggleStockProfit() {
      showStockProfit(!isStockProfitOpen.get());
    },
    foldedLists,
    toggleList(list) {
      foldLists(toggled(foldedLists.get(), list));
    },
    hiddenTransactions,
    toggleTransactions: (kind) => hideTransactions(toggled(hiddenTransactions.get(), kind)),
    holdingView,
    setHoldingView: remember(holdingView, (view) => settings.set('holdingView', view), onUnsaved),
    holdingOrder,
    changeHoldingOrder: () => saveHoldingOrder(nextHoldingOrder(holdingOrder.get())),
    toggleAmounts() {
      hideAmounts(!areAmountsHidden.get());
    },
    declinedSplits,
    declineSplit: (key) => saveDeclined([...declinedSplits.get(), key]),
    range,
    setRange: range.set,
    tickerPeriods,
    setTickerPeriod: (id, period) => saveTickerPeriods({ ...tickerPeriods.get(), [id]: period }),
  };
}

/** The list without an item it had, or with one it hadn't. */
function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
}

/** Uses a choice at once and saves it, saying so if that fails. */
function remember<T>(store: WritableStore<T>, save: (value: T) => Promise<void>, onUnsaved: () => void): (value: T) => void {
  return (value) => {
    store.set(value);
    save(value).catch(onUnsaved);
  };
}
