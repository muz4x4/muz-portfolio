import {
  backupFileName, BackupError, createGoogleDrive, deriveLock, DriveError, fingerprint, isSameLock, openSyncFile, readEnvelope, sealBackup, sealSyncFile, tidyPassphrase, toBase64, unseal,
  type BackupLock, type DriveFile, type Envelope, type GoogleDrive, type SyncContents,
} from '../backup';
import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, localDate, mergeChoices, mergeCopies, type ChoiceRecords, type Timestamp, type UserData } from '../domain';
import { NewerVersionError, UnreadableDataError, type DriveRecord, type SettingsStore } from '../storage';
import type { Backups } from './backups';
import type { ChoiceStore } from './choices';
import { createDriveFolder } from './driveFolder';
import { createDriveHistory } from './driveHistory';
import { DRIVE_PROBLEMS, SIGN_IN_PROBLEMS, STATUS_PROBLEMS, textOf, wordsFor } from './driveProblems';
import type { DriveState, DriveSync, OnStep } from './driveState';
import type { GoogleSignIn, SignInProblem } from './googleSignIn';
import type { PortfolioStore } from './portfolioStore';
import type { SharedHistory } from './sharedHistory';
import { createSummaryFile } from './sharedSummary';
import { createStatementInbox } from './statementInbox';
import { createStore } from './store';

const ignoreStep: OnStep = () => undefined;

const KEPT_BACKUPS = 7;
/** Waits for a run of changes to end, so one backup holds them all. */
const BACK_UP_AFTER = 20_000;
/** The device that made a change backs it up. The others step in only if it hasn't. */
const BACK_UP_FOR_OTHERS_AFTER = 10 * 60_000;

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
  /** True while the sync itself changes the data, which must not look like the user's own edit. */
  let isMerging = false;
  let editedHereAt = 0;
  /** Made since the app opened, so perhaps too new for a list of files made a moment ago. */
  let ownFileId: string | null = null;
  /** The pass already known to be for this device's account. */
  let checkedToken: string | null = null;
  let wrongAccount: string | null = null;

  portfolio.subscribe(() => {
    if (!isMerging) editedHereAt = now();
  });

  const say = (change: Partial<DriveState>) => state.set({ ...state.get(), ...change });

  async function keepRecord(change: Partial<DriveRecord>): Promise<void> {
    record = { ...record, ...change };
    await settings.set('drive', record);
  }

  const folder = createDriveFolder(drive);
  const sharedPrices = createDriveHistory({
    drive, folder, history, now,
    record: () => record.history,
    keepRecord: async (known) => {
      if (state.get().stage !== 'off') await keepRecord({ history: known });
    },
  });

  /** One at a time. Asking during a run brings one more run after it. */
  function sync(): Promise<void> {
    if (running) {
      isAskedAgain = true;
      return running;
    }
    running = (async () => {
      do {
        isAskedAgain = false;
        await runOnce();
      } while (isAskedAgain && state.get().status === 'synced');
    })().finally(() => {
      running = null;
    });
    return running;
  }

  async function runOnce(): Promise<void> {
    if (state.get().stage !== 'on') return;
    if (!isOnline()) return say({ status: 'offline', problem: null });
    if (!signIn.token()) return say({ status: 'sign-in', problem: wrongAccount });
    try {
      await needSameAccount();
      const files = await drive.list();
      const outcome = await mergeOthers(files);
      if (outcome === 'needs-passphrase') return say({ status: 'passphrase', problem: null });
      await sendMine(files);
      if (isBackupDue()) {
        await makeBackup(files, true);
        await sendMine(files);
      }
      if (outcome !== 'old-version') await keepRecord({ lastSyncedAt: now() });
      if (outcome === 'old-version') say({ status: 'old-version', problem: null });
      else say({ status: outcome ? 'problem' : 'synced', problem: outcome, lastSyncedAt: record.lastSyncedAt });
      void sharedPrices.share(files, needLock);
    } catch (error) {
      await fail(error);
    }
  }

  /** Another account's Drive looks empty, so syncing there would seem to work while the devices drift apart. */
  async function needSameAccount(): Promise<void> {
    const token = signIn.token();
    if (state.get().stage !== 'on' || token === null || token === checkedToken) return;
    const email = await drive.email();
    const expected = signIn.email();
    if (email && expected && email.toLowerCase() !== expected.toLowerCase()) {
      wrongAccount = `You signed in as ${email}, but this device syncs with ${expected}. Nothing was sent. Sign in as ${expected}, or disconnect first if you want to change accounts.`;
      throw new DriveError('signed-out');
    }
    if (email && !expected) {
      await signIn.setEmail(email);
      say({ email });
    }
    wrongAccount = null;
    checkedToken = token;
  }

  async function fail(error: unknown): Promise<void> {
    if (!(error instanceof DriveError)) return say({ status: 'problem', problem: textOf(error) });
    if (error.reason === 'signed-out') {
      await signIn.dropToken(wrongAccount !== null);
      return say({ status: 'sign-in', problem: wrongAccount });
    }
    if (error.reason === 'unreachable') return say({ status: 'offline', problem: null });
    say({ status: 'problem', problem: DRIVE_PROBLEMS[error.reason] });
  }

  /** Gives a problem with one device's file in words, once every other file has been merged. */
  async function mergeOthers(files: readonly DriveFile[]): Promise<string | null> {
    let problem: string | null = null;
    let isTooOld = false;
    const lock = needLock();
    for (const file of othersIn(files)) {
      if (record.merged[file.id] === file.checksum) continue;
      // It is read again each time, in case that device goes back, and the message mustn't flicker.
      if (state.get().status !== 'old-version') say({ status: 'syncing' });
      try {
        const envelope = readEnvelope(await drive.read(file.id));
        if (!isSameLock(envelope, lock)) {
          // The device with the older passphrase is the one to be asked.
          if (envelope.lockMadeAt >= (lock.madeAt ?? 0)) return 'needs-passphrase';
          continue;
        }
        const copy = await openSyncFile(envelope, lock);
        const refused = await takeIn(() => portfolio.merge(copy, copy.backedUpAt));
        if (refused) return refused;
        if (copy.choices) await choices.merge(copy.choices);
        await keepRecord({ merged: { ...record.merged, [file.id]: file.checksum } });
      } catch (error) {
        if (error instanceof DriveError) throw error;
        // The other devices can still read this one's copy, so only their changes wait.
        if (error instanceof NewerVersionError) isTooOld = true;
        else problem = error instanceof UnreadableDataError ? error.message : 'The copy from your other device can’t be read. Open the app on that device, so it can send it again.';
      }
    }
    return isTooOld ? 'old-version' : problem;
  }

  async function takeIn(change: () => Promise<string | null>): Promise<string | null> {
    isMerging = true;
    try {
      return await change();
    } finally {
      isMerging = false;
    }
  }

  async function sendMine(files: readonly DriveFile[]): Promise<void> {
    const lock = needLock();
    const { portfolio: data, sync: syncRecord, backup } = portfolio.get();
    const backedUpAt = backup.firstUnsavedChangeAt === null ? backup.lastBackupAt : null;
    const chosen = choices.records();
    const print = await fingerprint(JSON.stringify([data, syncRecord, chosen, backedUpAt, toBase64(lock.salt)]));
    const [mine, ...extra] = files.filter(({ role, deviceId }) => role === 'device' && deviceId === record.deviceId);
    if (mine && record.sent?.fingerprint === print && record.sent.checksum === mine.checksum) return;

    if (!mine) ownFileId = await folder.stillThere(ownFileId);
    if (!mine && ownFileId && record.sent?.fingerprint === print) return;

    say({ status: 'saving' });
    const contents: SyncContents = { portfolio: data, choices: chosen, sync: syncRecord, backedUpAt, createdAt: now(), appVersion };
    const text = await sealSyncFile(contents, lock);
    const known = mine?.id ?? ownFileId;
    const saved = known
      ? await drive.replace(known, text)
      : await drive.create({ name: `Sync ${record.deviceId.slice(0, 8)}.backup`, role: 'device', deviceId: record.deviceId, text }, await folder.idIn(files));
    ownFileId = saved.id;
    await keepRecord({ sent: { fingerprint: print, checksum: saved.checksum } });
    for (const { id } of extra) await drive.bin(id);
  }

  function isBackupDue(): boolean {
    const { firstUnsavedChangeAt, lastChangeAt } = portfolio.get().backup;
    if (firstUnsavedChangeAt === null) return false;
    const wait = editedHereAt >= (lastChangeAt ?? 0) ? BACK_UP_AFTER : BACK_UP_FOR_OTHERS_AFTER;
    return now() - (lastChangeAt ?? 0) >= wait;
  }

  /** A day's later automatic backup takes the place of its earlier one, so seven always reach back seven days of changes. */
  async function makeBackup(files: readonly DriveFile[], isAutomatic: boolean, onStep: OnStep = ignoreStep): Promise<void> {
    onStep('Locking your data with your passphrase…', 0.3);
    const madeAt = now();
    const text = await sealBackup({ portfolio: portfolio.get().portfolio, choices: choices.records(), createdAt: madeAt, appVersion }, needLock());
    onStep('Sending it to Google Drive…', 0.45);
    const made = await drive.create({ name: backupFileName(madeAt), role: 'backup', isAutomatic, text }, await folder.idIn(files));
    const refused = await takeIn(() => portfolio.confirmBackup(madeAt));
    if (refused) throw new Error(refused);

    onStep('Tidying up old backups…', 0.75);
    // Nothing old goes until the new one is safely there.
    const before = files.filter((file) => file.role === 'backup' && file.id !== made.id).sort((a, b) => b.createdAt - a.createdAt);
    const replaced = isAutomatic ? before.filter((file) => file.isAutomatic && localDate(file.createdAt) === localDate(madeAt)) : [];
    const tooMany = before.filter((file) => !replaced.includes(file)).slice(KEPT_BACKUPS - 1);
    for (const { id } of [...replaced, ...tooMany]) await drive.bin(id);
  }

  /** At the user's request. Fails with words they can act on. */
  async function backUp(onStep: OnStep): Promise<void> {
    const { status: before } = state.get();
    try {
      await makeBackup(await drive.list(), false, onStep);
      onStep('Telling your other devices…', 0.9);
      await sendMine(await drive.list());
      say({ status: before === 'old-version' ? before : 'synced' });
    } catch (error) {
      await fail(error);
      throw new Error(state.get().problem ?? STATUS_PROBLEMS[state.get().status] ?? textOf(error), { cause: error });
    }
  }

  /** For work that doesn't begin with a sync. Fails with words the user can act on. */
  async function checkAccount(): Promise<void> {
    try {
      await needSameAccount();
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
  const inbox = createStatementInbox(apart);
  const summaryFile = createSummaryFile(apart);

  function needSynced(): void {
    const { status, problem } = state.get();
    if (status !== 'synced') throw new Error(problem ?? STATUS_PROBLEMS[status] ?? 'Drive isn’t ready. Try again in a moment.');
  }

  const othersIn = (files: readonly DriveFile[]) => files.filter(({ role, deviceId }) => role === 'device' && deviceId !== record.deviceId);

  function needLock(): BackupLock {
    const lock = backups.lock();
    if (!lock) throw new Error('Choose a backup passphrase first.');
    return lock;
  }

  /** The other devices' files, the one with the newest passphrase first. */
  async function openEnvelopes(): Promise<{ file: DriveFile; envelope: Envelope }[]> {
    const opened = [];
    for (const file of othersIn(await drive.list())) opened.push({ file, envelope: readEnvelope(await drive.read(file.id)) });
    return opened.sort((a, b) => b.envelope.lockMadeAt - a.envelope.lockMadeAt);
  }

  async function lockFor(envelope: Envelope, passphrase: string | null): Promise<BackupLock> {
    const lock = backups.lock();
    if (lock && isSameLock(envelope, lock)) return lock;
    if (!passphrase) throw new BackupError('Type the passphrase you use on your other device.');
    const derived = await deriveLock(tidyPassphrase(passphrase), envelope);
    try {
      await unseal(envelope, derived);
    } catch {
      throw new BackupError('That isn’t the passphrase your other device uses.');
    }
    return derived;
  }

  return {
    isOffered: signIn.isOffered,
    state,
    inbox,
    summaryFile,
    isWorking: () => running !== null || isBackingUp || inbox.isWorking() || summaryFile.isWorking() || sharedPrices.isSharing(),
    signIn: signIn.begin,
    look: () => request(async () => {
      const email = await drive.email();
      if (email) await signIn.setEmail(email);
      say({ email });
      const [newest] = await openEnvelopes();
      const lock = backups.lock();
      return { hasCopies: newest !== undefined, needsPassphrase: newest !== undefined && !(lock && isSameLock(newest.envelope, lock)) };
    }),
    async join(how, passphrase, onStep = ignoreStep) {
      onStep('Looking in your Google Drive…', 0.1);
      const others = await request(openEnvelopes);
      const [newest] = others;
      if (newest) {
        onStep('Unlocking the data from your other device…', 0.3);
        const lock = await lockFor(newest.envelope, passphrase);
        onStep('Getting your price history…', 0.4);
        // Before the stocks arrive, or this device would start downloading them all again.
        await drive.list().then((files) => sharedPrices.take(files, lock)).catch(() => undefined);
        if (how === 'drive') {
          const copies = await Promise.all(others.filter(({ envelope }) => isSameLock(envelope, lock)).map(({ envelope }) => openSyncFile(envelope, lock)));
          const all = copies.reduce<UserData>(mergeCopies, { portfolio: EMPTY_PORTFOLIO, sync: EMPTY_SYNC_RECORD });
          const refused = await takeIn(() => portfolio.replaceWith(all, null));
          if (refused) throw new Error(refused);
          await choices.replaceWith(copies.reduce<ChoiceRecords>((sum, copy) => mergeChoices(sum, copy.choices ?? {}), {}));
        }
        if (lock !== backups.lock()) await backups.useLock(lock);
      }
      needLock();
      await keepRecord({ hasJoined: true, merged: {}, sent: null });
      say({ stage: 'on', status: 'syncing', problem: null });
      onStep('Syncing this device…', 0.6);
      await sync();
      needSynced();
    },
    async unlock(passphrase) {
      await checkAccount();
      const [newest] = await request(openEnvelopes);
      if (newest) await backups.useLock(await lockFor(newest.envelope, passphrase));
      await sync();
    },
    async disconnect() {
      await running?.catch(() => undefined);
      await signIn.forget();
      await settings.remove('drive');
      // A fresh name next time, so an old copy of this device's data is merged like any other.
      record = newDevice();
      ownFileId = null;
      folder.forget();
      inbox.forget();
      summaryFile.forget();
      sharedPrices.forget();
      checkedToken = null;
      wrongAccount = null;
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
