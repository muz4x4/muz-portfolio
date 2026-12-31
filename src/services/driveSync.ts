import { createGoogleDrive, DriveError, type BackupLock, type GoogleDrive } from '../backup';
import type { Timestamp } from '../domain';
import { StuckSaveError, type DriveRecord, type SettingsStore } from '../storage';
import type { Backups } from './backups';
import type { ChoiceStore } from './choices';
import { createDriveAccount } from './driveAccount';
import { createDriveBackups } from './driveBackups';
import { createDriveCopies } from './driveCopies';
import { watchEdits } from './driveEdits';
import { createDriveFolder } from './driveFolder';
import { createDriveHistory } from './driveHistory';
import { createDriveSheet } from './driveSheet';
import { createDriveJoin } from './driveJoin';
import { DRIVE_PROBLEMS, SIGN_IN_PROBLEMS, STATUS_PROBLEMS, textOf, wordsFor } from './driveProblems';
import { ignoreStep, type DriveState, type DriveSync, type OnStep } from './driveState';
import type { GoogleSignIn, SignInProblem } from './googleSignIn';
import type { PortfolioStore } from './portfolioStore';
import type { SharedHistory } from './sharedHistory';
import { createDriveText } from './driveText';
import { INSIGHTS_SHEET, WISHES_FILE } from './insightsFeed';
import { SUMMARY_FILE } from './sharedSummary';
import { createStatementInbox, INBOX_SHEET } from './statementInbox';
import { createStore } from './store';

interface Parts {
  settings: SettingsStore;
  portfolio: PortfolioStore;
  backups: Backups;
  choices: ChoiceStore;
  history: SharedHistory;
  signIn: GoogleSignIn;
  signInProblem: SignInProblem | null;
  justSignedIn: boolean;
  /** The data here was lost. As a new device it takes in every copy in Drive, its own old one included. */
  isStartingOver?: boolean;
  appVersion: string;
  drive?: GoogleDrive;
  now?: () => Timestamp;
  isOnline?: () => boolean;
}

const newDevice = (): DriveRecord => ({ deviceId: crypto.randomUUID(), hasJoined: false, sent: null, merged: {}, lastSyncedAt: null });

export async function createDriveSync({
  settings, portfolio, backups, choices, history, signIn, signInProblem, justSignedIn, isStartingOver = false, appVersion,
  drive = createGoogleDrive(signIn.token), now = Date.now, isOnline = () => navigator.onLine,
}: Parts): Promise<DriveSync> {
  let record = (isStartingOver ? undefined : await settings.get('drive')) ?? newDevice();
  const isStarted = justSignedIn || record.hasJoined;
  const state = createStore<DriveState>({
    stage: record.hasJoined ? 'on' : justSignedIn ? 'joining' : 'off',
    status: signIn.token() || !isStarted ? 'synced' : 'sign-in',
    problem: signInProblem ? SIGN_IN_PROBLEMS[signInProblem] : null,
    lastSyncedAt: record.lastSyncedAt,
    email: signIn.email(),
  });
  let running: Promise<void> | null = null;
  let isAskedAgain = false;
  let isBackingUp = false;

  const { lastHereAt, takeIn } = watchEdits(portfolio, now);

  const say = (change: Partial<DriveState>) => state.set({ ...state.get(), ...change });

  async function keepRecord(change: Partial<DriveRecord>): Promise<void> {
    record = { ...record, ...change };
    // An iPad can cut a save short, leaving what was saved before. That is thought to happen when it pauses the app, so try once more.
    await settings.set('drive', record).catch((error: unknown) => {
      if (error instanceof StuckSaveError) throw error;
      return settings.set('drive', record);
    });
  }

  const folder = createDriveFolder(drive);
  const sharedPrices = createDriveHistory({
    drive, folder, history, now,
    record: () => record.history,
    keepRecord: async (known) => {
      if (state.get().stage !== 'off') await keepRecord({ history: known });
    },
  });

  const account = createDriveAccount({ drive, signIn, isOn: () => state.get().stage === 'on', onEmail: (email) => say({ email }) });
  const parts = { drive, folder, portfolio, choices, needLock, takeIn, now, appVersion };
  const copies = createDriveCopies({ ...parts, record: () => record, keepRecord, status: () => state.get().status, say });
  const driveBackups = createDriveBackups({ ...parts, lastHereAt });

  /** One at a time. Asking during a run brings one more run after it. */
  function sync(): Promise<void> {
    if (running) {
      isAskedAgain = true;
      void sayWaiting();
      return running;
    }
    running = (async () => {
      do {
        isAskedAgain = false;
        await runOnce();
      } while (isAskedAgain && ['synced', 'saving'].includes(state.get().status));
    })().finally(() => {
      running = null;
    });
    return running;
  }

  /** Google can take a long time to answer, or never do it. Until it has a change made here, it must not say synced. */
  async function sayWaiting(): Promise<void> {
    if (state.get().stage !== 'on' || state.get().status !== 'synced' || !backups.lock() || (await copies.isAllSent())) return;
    if (state.get().stage === 'on' && state.get().status === 'synced') say({ status: isOnline() ? 'saving' : 'offline' });
  }

  async function runOnce(): Promise<void> {
    if (state.get().stage !== 'on') return;
    await sayWaiting();
    // Not whether the device says it is online: an iPhone app can go on saying no after the connection is back. So it tries.
    if (!signIn.token()) {
      const isOffline = !isOnline() && !(await signIn.canReach());
      return isOffline ? say({ status: 'offline', problem: null }) : say({ status: 'sign-in', problem: account.problem() });
    }
    try {
      await account.needSame();
      const files = await drive.list();
      const outcome = await copies.mergeOthers(files);
      if (outcome === 'needs-passphrase') return say({ status: 'passphrase', problem: null });
      await copies.sendMine(files);
      if (driveBackups.isDue()) {
        await driveBackups.make(files, true);
        await copies.sendMine(files);
      }
      if (outcome !== 'old-version') await keepRecord({ lastSyncedAt: now() });
      if (outcome === 'old-version') say({ status: 'old-version', problem: null });
      else say({ status: outcome ? 'problem' : 'synced', problem: outcome, lastSyncedAt: record.lastSyncedAt });
      void sharedPrices.share(files, needLock);
    } catch (error) {
      await fail(error);
    }
  }

  async function fail(error: unknown): Promise<void> {
    if (!(error instanceof DriveError)) return say({ status: 'problem', problem: textOf(error) });
    if (error.reason === 'signed-out') {
      await signIn.dropToken(account.problem() !== null);
      return say({ status: 'sign-in', problem: account.problem() });
    }
    if (error.reason === 'unreachable') return say({ status: 'offline', problem: null });
    say({ status: 'problem', problem: DRIVE_PROBLEMS[error.reason] });
  }

  /** At the user's request. Fails with words they can act on. */
  async function backUp(onStep: OnStep): Promise<void> {
    const { status: before } = state.get();
    try {
      await driveBackups.make(await drive.list(), false, onStep);
      onStep('Telling your other devices…', 0.9);
      await copies.sendMine(await drive.list());
      say({ status: before === 'old-version' ? before : 'synced' });
    } catch (error) {
      await fail(error);
      throw new Error(state.get().problem ?? STATUS_PROBLEMS[state.get().status] ?? textOf(error), { cause: error });
    }
  }

  /** For work that doesn't begin with a sync. Fails with words the user can act on. */
  async function checkAccount(): Promise<void> {
    try {
      await account.needSame();
    } catch (error) {
      await fail(error);
      throw new Error(state.get().problem ?? STATUS_PROBLEMS[state.get().status] ?? textOf(error), { cause: error });
    }
  }

  /** Runs a request the user is waiting for. A lapsed sign-in goes on the status, so the screen can offer Google's page. */
  async function request<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof DriveError)) throw error;
      if (error.reason === 'signed-out') await fail(error);
      throw new Error(wordsFor(error.reason), { cause: error });
    }
  }

  /** For files that aren't part of the sync. */
  const apart = {
    drive, folder,
    prepare: async () => {
      if (state.get().stage !== 'on') throw new Error('Connect Google Drive first.');
      await checkAccount();
    },
    onSignedOut: fail,
  };
  const inbox = createStatementInbox(createDriveSheet(apart, INBOX_SHEET));
  const insightsWishes = createDriveText(apart, WISHES_FILE);
  const insightsSheet = createDriveSheet(apart, INSIGHTS_SHEET);
  const summaryFile = createDriveText(apart, SUMMARY_FILE);

  function needSynced(): void {
    const { status, problem } = state.get();
    if (status !== 'synced') throw new Error(problem ?? STATUS_PROBLEMS[status] ?? 'Drive isn’t ready. Try again in a moment.');
  }

  async function start(): Promise<void> {
    await keepRecord({ hasJoined: true, merged: {}, sent: null });
    say({ stage: 'on', status: 'syncing', problem: null });
    await sync();
    needSynced();
  }

  function needLock(): BackupLock {
    const lock = backups.lock();
    if (!lock) throw new Error('Choose a backup passphrase first.');
    return lock;
  }

  return {
    isOffered: signIn.isOffered,
    state,
    inbox,
    insightsSheet,
    insightsWishes,
    summaryFile,
    isWorking: () => running !== null || isBackingUp || inbox.isWorking() || insightsSheet.isWorking() || insightsWishes.isWorking() || summaryFile.isWorking() || sharedPrices.isSharing(),
    needsUser: () => state.get().stage === 'on' && state.get().status === 'sign-in' && signIn.needsUser(),
    signIn: signIn.begin,
    ...createDriveJoin({ drive, signIn, portfolio, backups, choices, sharedPrices, ownId: () => record.deviceId, say, request, checkAccount, takeIn, needLock, start, sync }),
    async disconnect() {
      await running?.catch(() => undefined);
      await signIn.forget();
      await settings.remove('drive');
      // A fresh name next time, so an old copy of this device's data is merged like any other.
      record = newDevice();
      copies.forget();
      folder.forget();
      inbox.forget();
      insightsSheet.forget();
      insightsWishes.forget();
      summaryFile.forget();
      sharedPrices.forget();
      account.forget();
      state.set({ stage: 'off', status: 'synced', problem: null, lastSyncedAt: null, email: null });
    },
    sync,
    async backUpNow(onStep = ignoreStep) {
      isBackingUp = true;
      try {
        onStep('Checking for newer changes…', 0.1);
        await sync();
        // Worth having before an update, and complete without the other devices' newest changes.
        if (state.get().status !== 'old-version') needSynced();
        await backUp(onStep);
      } finally {
        isBackingUp = false;
      }
    },
    async listBackups() {
      await checkAccount();
      const files = await request(drive.list);
      return files.filter(({ role }) => role === 'backup').sort((a, b) => b.createdAt - a.createdAt).map(({ id, name, createdAt }) => ({ id, name, madeAt: createdAt }));
    },
    readBackup: (id) => request(() => drive.read(id)),
    async restore(opened, onStep = ignoreStep) {
      onStep('Checking for newer changes…', 0.1);
      // The newest from every device first, so the restore replaces all of it.
      await sync();
      onStep('Putting the backup in place…', 0.5);
      await backups.restore(portfolio, opened, true);
      onStep('Sending it to Google Drive…', 0.7);
      await sync();
    },
  };
}
