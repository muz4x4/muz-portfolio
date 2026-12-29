import { homeStockId, localDate, readRange, summarise, writeSummary, type AnalysisOptions, type ChartOptions, type Range, type TickerPeriod } from '../domain';
import type { ProviderKeys } from '../providers';
import { testFinnhubKey, testTwelveDataKey } from '../providers';
import {
  createHistoryCache, createPortfolioRepository, createSettingsStore, NewerVersionError, openDatabase, UnreadableDataError, type SettingsStore,
  type HomeList,
} from '../storage';
import { createBackups, type Backups } from './backups';
import { createChoices } from './choices';
import { scheduleDriveSync } from './driveSchedule';
import type { DriveSync } from './driveState';
import { createDriveSync } from './driveSync';
import { openGoogleSignIn } from './googleSignIn';
import { isResting } from './resting';
import { createSharedHistory } from './sharedHistory';
import { createSharedSummary, type SharedSummary } from './sharedSummary';
import { createStatementLoader, type StatementLoader } from './statementLoader';
import { createStore, type Store, type WritableStore } from './store';
import { createUnfinishedBackups, type UnfinishedBackups } from './unfinishedBackup';
import { createUpdates, type Updates } from './updates';
import { openDemoWorkspace, openRealWorkspace, withNewKeys, type Workspace } from './workspace';

export type KeyName = 'finnhub' | 'twelveData';

/** How many times the bar after a change says where the list is. */
const MOST_UNDO_HINTS = 3;

/** Everything the screens can use. */
export interface AppServices {
  workspace: Store<Workspace>;
  /** Why the saved data couldn't be read, until a good copy has taken its place. No other screen may open meanwhile. */
  damage: Store<string | null>;
  /** The user has their data back. */
  endRecovery(): void;
  enterDemo(): Promise<void>;
  leaveDemo(): Promise<void>;
  /** Starts the demo again from its first data. */
  resetDemo(): Promise<void>;
  keys: Store<Record<KeyName, boolean>>;
  /** Tries the key first and rejects if it doesn't work, so a bad key is never saved. */
  saveKey(name: KeyName, key: string): Promise<void>;
  removeKey(name: KeyName): Promise<void>;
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
  /** The lists on Home that are folded away. */
  foldedLists: Store<readonly HomeList[]>;
  toggleList(list: HomeList): void;
  /** Whether to say where the list of changes is. Only the first few times, on this device. */
  needsUndoHint(): boolean;
  noteUndoHint(): void;
  /** The one time range that Home and the charts share. */
  range: Store<Range>;
  setRange(range: Range): void;
  /** The ticker display's period for each ticker, by instrument id. */
  tickerPeriods: Store<Readonly<Record<string, TickerPeriod>>>;
  setTickerPeriod(instrumentId: string, period: TickerPeriod): void;
  /** What every chart shows, chosen by the user. */
  chartOptions: Store<ChartOptions>;
  setChartOptions(options: ChartOptions): void;
  /** The same for the full-screen analysis chart. */
  analysisOptions: Store<AnalysisOptions>;
  setAnalysisOptions(options: AnalysisOptions): void;
  backups: Backups;
  unfinishedBackups: UnfinishedBackups;
  /** Always the user's own data, even while the demo is showing. */
  drive: DriveSync;
  /** The statement inbox. Always the user's own data too. */
  statements: StatementLoader;
  /** The summary an assistant may read. Always the user's own data too. */
  summary: SharedSummary;
  updates: Updates;
  /** A choice, such as the range, is in use but couldn't be saved. */
  isSettingUnsaved: Store<boolean>;
  dismissUnsavedSetting(): void;
}

const SETTING = { finnhub: 'finnhubKey', twelveData: 'twelveDataKey' } as const;

/** Opens the user's data and starts prices. Throws, and changes nothing, if a newer version saved the data or it can't be reached. */
export async function startApp(version: string): Promise<AppServices> {
  const database = await openDatabase();
  const settings = createSettingsStore(database);
  const { signIn, justSignedIn, problem: signInProblem } = await openGoogleSignIn(settings);
  const providerKeys = await readKeys(settings);
  const isSettingUnsaved = createStore(false);
  const onUnsaved = () => isSettingUnsaved.set(true);
  const choices = await createChoices(settings, undefined, onUnsaved);
  /** Exchange rates are kept beside the prices of what the user follows. */
  const history = createSharedHistory(createHistoryCache(database), (id) => {
    const { instruments } = real.portfolio.get().portfolio;
    return id.startsWith('rate:') || Object.hasOwn(instruments, id) || Object.hasOwn(instruments, homeStockId(id));
  });

  const repository = createPortfolioRepository(database);
  const damage = createStore<string | null>(null);
  const saved = await repository.load().catch((error: unknown) => {
    if (!(error instanceof UnreadableDataError) || error instanceof NewerVersionError) throw error;
    damage.set(error.message);
    return null;
  });

  let real = await openRealWorkspace(repository, saved, history.cache, settings, choices, providerKeys);
  let demo: Workspace | null = null;
  const workspace = createStore(real);
  const keys = createStore(whichKeys(providerKeys));
  const setupStep = createStore((await settings.get('setupStep')) ?? 0);
  // Someone who closed the guide before 0.14.2 may well have finished it, so they aren't asked again.
  const setupLeft = createStore((await settings.get('setupLeftAt')) ?? (setupStep.get() === 'done' ? 'finished' : null));
  const areAmountsHidden = createStore((await settings.get('hideAmounts')) ?? false);
  let undoHints = (await settings.get('undoHints')) ?? 0;
  const isProfitSplitOpen = createStore((await settings.get('showProfitSplit')) ?? false);
  const foldedLists = createStore((await settings.get('foldedLists')) ?? []);
  const range = createStore(readRange(await settings.get('range')));
  const tickerPeriods = createStore((await settings.get('tickerPeriods')) ?? {});
  const saveTickerPeriods = remember(tickerPeriods, (periods) => settings.set('tickerPeriods', periods), onUnsaved);

  // Asks the browser not to clear this app's data when space runs low.
  void navigator.storage?.persist?.().catch(() => false);

  followVisibility(workspace);

  const backups = await createBackups(settings, version, choices, history);
  const drive = await createDriveSync({ settings, portfolio: real.portfolio, backups, choices, history, signIn, signInProblem, justSignedIn, isStartingOver: damage.get() !== null, appVersion: version });
  const statements = createStatementLoader({ inbox: drive.inbox, driveState: drive.state, portfolio: real.portfolio, choices });
  const summary = createSharedSummary({
    file: drive.summaryFile, driveState: drive.state, portfolio: real.portfolio, choices,
    write() {
      const [data, view, today] = [real.portfolio.get().portfolio, real.market.view, localDate(Date.now())];
      return { text: writeSummary(data, view, today, Date.now()), isComplete: summarise(data, view, '1D', today).missingPrices === 0 };
    },
  });
  const unfinishedBackups = await createUnfinishedBackups(settings);
  const ownPortfolio = real.portfolio;
  const isAppResting = () => isResting(workspace, ownPortfolio, setupStep);
  const updates = createUpdates(version, () => isAppResting() && !drive.isWorking() && drive.state.get().stage !== 'joining');
  let lastStatus = drive.state.get().status;
  drive.state.subscribe(() => {
    const { status } = drive.state.get();
    if (status === 'old-version' && status !== lastStatus) void updates.check();
    lastStatus = status;
  });
  if (signIn.isOffered) scheduleDriveSync(drive, signIn, ownPortfolio, isAppResting);

  async function show(next: Workspace): Promise<void> {
    await workspace.get().market.stop();
    next.market.start();
    workspace.set(next);
  }

  async function changeKeys(): Promise<void> {
    const next = await readKeys(settings);
    const isShowingReal = workspace.get() === real;
    real = await withNewKeys(real, history.cache, settings, choices, next);
    keys.set(whichKeys(next));
    if (isShowingReal) await show(real);
  }

  const setSetupStep = remember(setupStep, (step) => settings.set('setupStep', step), onUnsaved);
  const setSetupLeft = remember(setupLeft, (left: number | 'finished' | null) => (left === null ? settings.remove('setupLeftAt') : settings.set('setupLeftAt', left)), onUnsaved);

  const showProfitSplit = remember(isProfitSplitOpen, (isOpen) => settings.set('showProfitSplit', isOpen), onUnsaved);
  const foldLists = remember(foldedLists, (lists) => settings.set('foldedLists', lists), onUnsaved);
  const hideAmounts = remember(areAmountsHidden, (isHidden) => settings.set('hideAmounts', isHidden), onUnsaved);

  return {
    workspace,
    damage,
    endRecovery: () => damage.set(null),
    async enterDemo() {
      demo ??= await openDemoWorkspace();
      await show(demo);
    },
    leaveDemo: () => show(real),
    async resetDemo() {
      await demo?.close();
      demo = await openDemoWorkspace();
      await show(demo);
    },
    keys,
    async saveKey(name, key) {
      const tidy = key.trim();
      await (name === 'finnhub' ? testFinnhubKey(tidy) : testTwelveDataKey(tidy));
      await settings.set(SETTING[name], tidy);
      await changeKeys();
    },
    async removeKey(name) {
      await settings.remove(SETTING[name]);
      await changeKeys();
    },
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
    isProfitSplitOpen,
    toggleProfitSplit() {
      showProfitSplit(!isProfitSplitOpen.get());
    },
    foldedLists,
    toggleList(list) {
      const folded = foldedLists.get();
      foldLists(folded.includes(list) ? folded.filter((other) => other !== list) : [...folded, list]);
    },
    toggleAmounts() {
      hideAmounts(!areAmountsHidden.get());
    },
    range,
    setRange: remember(range, (chosen) => settings.set('range', chosen), onUnsaved),
    tickerPeriods,
    setTickerPeriod: (id, period) => saveTickerPeriods({ ...tickerPeriods.get(), [id]: period }),
    chartOptions: { get: () => choices.get().chart, subscribe: choices.subscribe },
    setChartOptions: (chart) => choices.change({ chart }),
    analysisOptions: { get: () => choices.get().analysis, subscribe: choices.subscribe },
    setAnalysisOptions: (analysis) => choices.change({ analysis }),
    backups,
    unfinishedBackups,
    drive,
    statements,
    summary,
    updates,
    isSettingUnsaved,
    dismissUnsavedSetting: () => isSettingUnsaved.set(false),
  };
}

/** Prices run only while the app can be seen, to save battery and data. */
function followVisibility(workspace: Store<Workspace>): void {
  const follow = () => {
    const { market } = workspace.get();
    if (document.hidden) void market.stop();
    else market.start();
  };
  document.addEventListener('visibilitychange', follow);
  // Reconnect at once when the phone comes back online, rather than waiting for the next try.
  window.addEventListener('online', () => {
    void workspace.get().market.stop();
    follow();
  });
  follow();
}

async function readKeys(settings: SettingsStore): Promise<ProviderKeys> {
  const [finnhub, twelveData] = await Promise.all([settings.get('finnhubKey'), settings.get('twelveDataKey')]);
  return { finnhub: finnhub ?? null, twelveData: twelveData ?? null };
}

function whichKeys(keys: ProviderKeys): Record<KeyName, boolean> {
  return { finnhub: keys.finnhub !== null, twelveData: keys.twelveData !== null };
}

/** Uses a choice at once and saves it, saying so if that fails. */
function remember<T>(store: WritableStore<T>, save: (value: T) => Promise<void>, onUnsaved: () => void): (value: T) => void {
  return (value) => {
    store.set(value);
    save(value).catch(onUnsaved);
  };
}
