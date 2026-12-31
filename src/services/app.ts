import { homeStockId, localDate, summarise, writeSummary } from '../domain';
import type { ProviderKeys } from '../providers';
import { testFinnhubKey, testModelingPrepKey, testTwelveDataKey } from '../providers';
import {
  createHistoryCache, createPortfolioRepository, createSettingsStore, NewerVersionError, openDatabase, UnreadableDataError, type SettingsStore,
} from '../storage';
import type { AppServices, KeyName } from './appServices';
import { createBackups } from './backups';
import { createChoices } from './choices';
import { openDeviceSettings } from './deviceSettings';
import { onReturn } from './freshOpening';
import { scheduleDriveSync } from './driveSchedule';
import { createDriveSync } from './driveSync';
import { openGoogleSignIn } from './googleSignIn';
import { watchTyping, whatHolds } from './resting';
import { createInsightsFeed } from './insightsFeed';
import { createSharedHistory } from './sharedHistory';
import { createSharedSummary } from './sharedSummary';
import { createStatementLoader } from './statementLoader';
import { createStore, type Store } from './store';
import { createUnfinishedBackups } from './unfinishedBackup';
import { createUpdates } from './updates';
import { openDemoWorkspace, openRealWorkspace, withNewKeys, type Workspace } from './workspace';

const TEST = { finnhub: testFinnhubKey, twelveData: testTwelveDataKey, modelingPrep: testModelingPrepKey } as const;
const SETTING = { finnhub: 'finnhubKey', twelveData: 'twelveDataKey', modelingPrep: 'modelingPrepKey' } as const;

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
  const deviceSettings = await openDeviceSettings(settings, onUnsaved);
  onReturn(() => deviceSettings.setRange('1D'));

  // Asks the browser not to clear this app's data when space runs low.
  void navigator.storage?.persist?.().catch(() => false);

  followVisibility(workspace);
  // The last move of the slider may not be saved yet, and an iPhone can close the app without another word.
  document.addEventListener('visibilitychange', () => { if (document.hidden) real.plannedAmount.flush(); });

  const backups = await createBackups(settings, version, choices, history);
  const drive = await createDriveSync({ settings, portfolio: real.portfolio, backups, choices, history, signIn, signInProblem, justSignedIn, isStartingOver: damage.get() !== null, appVersion: version });
  const statements = createStatementLoader({ inbox: drive.inbox, driveState: drive.state, portfolio: real.portfolio, choices });
  const insights = await createInsightsFeed({ sheet: drive.insightsSheet, wishes: drive.insightsWishes, driveState: drive.state, choices, settings });
  const summary = createSharedSummary({
    file: drive.summaryFile, driveState: drive.state, portfolio: real.portfolio, choices,
    write() {
      const [data, view, today] = [real.portfolio.get().portfolio, real.market.view, localDate(Date.now())];
      return { text: writeSummary(data, view, today, Date.now()), isComplete: summarise(data, view, '1D', today).missingPrices === 0 };
    },
  });
  const unfinishedBackups = await createUnfinishedBackups(settings);
  const ownPortfolio = real.portfolio;
  watchTyping();
  const holdNow = () => whatHolds(workspace, ownPortfolio, deviceSettings.setupStep);
  const isAppResting = () => holdNow() === null;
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

  return {
    workspace,
    whatHolds: holdNow,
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
      await TEST[name](tidy);
      await settings.set(SETTING[name], tidy);
      await changeKeys();
    },
    async removeKey(name) {
      await settings.remove(SETTING[name]);
      await changeKeys();
    },
    ...deviceSettings,
    chartOptions: { get: () => choices.get().chart, subscribe: choices.subscribe },
    setChartOptions: (chart) => choices.change({ chart }),
    analysisOptions: { get: () => choices.get().analysis, subscribe: choices.subscribe },
    setAnalysisOptions: (analysis) => choices.change({ analysis }),
    backups,
    unfinishedBackups,
    drive,
    statements,
    insights,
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
  const [finnhub, twelveData, modelingPrep] = await Promise.all([settings.get('finnhubKey'), settings.get('twelveDataKey'), settings.get('modelingPrepKey')]);
  return { finnhub: finnhub ?? null, twelveData: twelveData ?? null, modelingPrep: modelingPrep ?? null };
}

function whichKeys(keys: ProviderKeys): Record<KeyName, boolean> {
  return { finnhub: keys.finnhub !== null, twelveData: keys.twelveData !== null, modelingPrep: keys.modelingPrep !== null };
}
