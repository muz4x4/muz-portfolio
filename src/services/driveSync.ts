import {
  backupFileName, BackupError, createGoogleDrive, deriveLock, DriveError, fingerprint, isSameLock, openHistory, openSyncFile, readEnvelope, sealBackup, sealHistory, sealSyncFile, tidyPassphrase, toBase64, unseal,
  type BackupLock, type DriveFile, type DriveProblem, type Envelope, type GoogleDrive, type SyncContents,
} from '../backup';
import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, localDate, mergeChoices, mergeCopies, type ChoiceRecords, type IsoDate, type Timestamp, type UserData } from '../domain';
import { UnreadableDataError, type DriveRecord, type SavedHistory, type SettingsStore } from '../storage';
import type { Backups, OpenedBackup } from './backups';
import type { ChoiceStore } from './choices';
import type { GoogleSignIn, SignInProblem } from './googleSignIn';
import type { PortfolioStore } from './portfolioStore';
import type { SharedHistory } from './sharedHistory';
import { createStore, type Store } from './store';

const ignoreStep: OnStep = () => undefined;
const newest = (dates: Record<string, IsoDate>) => Object.values(dates).reduce((latest, date) => (date > latest ? date : latest), '');

const FOLDER = 'Muz Portfolio';
const KEPT_BACKUPS = 7;
/** Waits for a run of changes to end, so one backup holds them all. */
const BACK_UP_AFTER = 20_000;
/** The device that made a change backs it up. The others step in only if it hasn't. */
const BACK_UP_FOR_OTHERS_AFTER = 10 * 60_000;
/** Price history is megabytes, so a failed transfer isn't tried again at once. */
const RETRY_HISTORY_AFTER = 30 * 60_000;

export type DriveStatus = 'synced' | 'saving' | 'syncing' | 'sign-in' | 'offline' | 'problem' | 'passphrase';

export interface DriveState {
  /** `joining` is signed in to Google, but not yet sharing anything. */
  stage: 'off' | 'joining' | 'on';
  status: DriveStatus;
  /** What went wrong, in words the user can act on. */
  problem: string | null;
  lastSyncedAt: Timestamp | null;
  email: string | null;
}

export interface FoundInDrive {
  /** Whether another device already keeps its data there. */
  hasCopies: boolean;
  /** Whether that data is locked with a passphrase this device doesn't have. */
  needsPassphrase: boolean;
}

export interface DriveBackup {
  id: string;
  name: string;
  madeAt: Timestamp;
}

/** Says which step has started, and how much of the job was done before it, from 0 to 1. */
export type OnStep = (step: string, fraction: number) => void;

/**
 * Backs up to the user's Google Drive and keeps their devices in step. Each device writes only
 * its own file there and merges in the others', so two saving at once can't overwrite each other.
 */
export interface DriveSync {
  isOffered: boolean;
  state: Store<DriveState>;
  /** Whether anything is being sent, fetched or backed up right now. */
  isWorking(): boolean;
  /** Leaves for Google's sign-in page. False if Google can't be reached. */
  signIn(): Promise<boolean>;
  /** Looks at what is in Drive before anything is shared. */
  look(): Promise<FoundInDrive>;
  /** Starts sharing. `drive` replaces what is on this device with what is in Drive. Fails if the first sync doesn't finish, although it stays connected. */
  join(how: 'combine' | 'drive', passphrase: string | null, onStep?: OnStep): Promise<void>;
  /** Takes on the passphrase another device has changed to. */
  unlock(passphrase: string): Promise<void>;
  /** What is in Drive stays there. */
  disconnect(): Promise<void>;
  sync(): Promise<void>;
  backUpNow(onStep?: OnStep): Promise<void>;
  listBackups(): Promise<DriveBackup[]>;
  readBackup(id: string): Promise<string>;
  /** Restores on every device that shares this Drive. */
  restore(opened: OpenedBackup, onStep?: OnStep): Promise<void>;
}

interface Parts {
  settings: SettingsStore;
  portfolio: PortfolioStore;
  backups: Backups;
  choices: ChoiceStore;
  history: SharedHistory;
  signIn: GoogleSignIn;
  signInProblem: SignInProblem | null;
  justSignedIn: boolean;
  appVersion: string;
  drive?: GoogleDrive;
  now?: () => Timestamp;
  isOnline?: () => boolean;
}

export async function createDriveSync({
  settings, portfolio, backups, choices, history, signIn, signInProblem, justSignedIn, appVersion,
  drive = createGoogleDrive(signIn.token), now = Date.now, isOnline = () => navigator.onLine,
}: Parts): Promise<DriveSync> {
  let record: DriveRecord = (await settings.get('drive')) ?? { deviceId: crypto.randomUUID(), hasJoined: false, sent: null, merged: {}, lastSyncedAt: null };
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
  let folderId: string | null = null;
  let historyFileId: string | null = null;
  let isSharingHistory = false;
  let historyWaitsUntil = 0;
  /** A price history file that couldn't be opened, so it isn't downloaded again just to fail. */
  let unreadableHistory: string | null = null;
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
      await keepRecord({ lastSyncedAt: now() });
      say({ status: outcome ? 'problem' : 'synced', problem: outcome, lastSyncedAt: record.lastSyncedAt });
      void shareHistory(files);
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
    const lock = needLock();
    for (const file of othersIn(files)) {
      if (record.merged[file.id] === file.checksum) continue;
      say({ status: 'syncing' });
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
        problem = error instanceof UnreadableDataError ? error.message : 'The copy from your other device can’t be read. Open the app on that device, so it can send it again.';
      }
    }
    return problem;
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

    // A file made a moment ago can be missing from the list, but so is one the user has deleted.
    if (!mine) ownFileId = await stillThere(ownFileId);
    if (!mine && ownFileId && record.sent?.fingerprint === print) return;

    say({ status: 'saving' });
    const contents: SyncContents = { portfolio: data, choices: chosen, sync: syncRecord, backedUpAt, createdAt: now(), appVersion };
    const text = await sealSyncFile(contents, lock);
    const known = mine?.id ?? ownFileId;
    const saved = known
      ? await drive.replace(known, text)
      : await drive.create({ name: `Sync ${record.deviceId.slice(0, 8)}.backup`, role: 'device', deviceId: record.deviceId, text }, await folderIn(files));
    ownFileId = saved.id;
    await keepRecord({ sent: { fingerprint: print, checksum: saved.checksum } });
    for (const { id } of extra) await drive.bin(id);
  }

  const stillThere = async (id: string | null) => (id !== null && (await drive.isThere(id)) ? id : null);

  /**
   * Shares the daily prices through one more file, so a new device can draw its charts at once.
   * It is large and can be downloaded again, so it goes after everything else, only when a day's
   * new prices are in, and never shows as a sync problem.
   */
  async function shareHistory(files: readonly DriveFile[]): Promise<void> {
    if (isSharingHistory || now() < historyWaitsUntil) return;
    isSharingHistory = true;
    try {
      await takeHistory(files, needLock());
      await sendHistory(files, needLock());
    } catch {
      historyWaitsUntil = now() + RETRY_HISTORY_AFTER;
    } finally {
      isSharingHistory = false;
    }
  }

  const historyFilesIn = (files: readonly DriveFile[]) => files.filter(({ role }) => role === 'history').sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));

  async function takeHistory(files: readonly DriveFile[], lock: BackupLock): Promise<void> {
    const [file] = historyFilesIn(files);
    if (!file || file.checksum === record.history?.checksum || file.checksum === unreadableHistory) return;
    const text = await drive.read(file.id, file.size);
    try {
      const shared = await openHistory(readEnvelope(text), lock);
      await history.take(shared);
      await keepHistoryRecord(file.checksum, shared, lock);
    } catch {
      // Damaged, or locked with an older passphrase. This device's own prices replace it.
      unreadableHistory = file.checksum;
    }
  }

  async function sendHistory(files: readonly DriveFile[], lock: BackupLock): Promise<void> {
    const [file, ...extra] = historyFilesIn(files);
    if (!file) historyFileId = await stillThere(historyFileId);
    const id = file?.id ?? historyFileId;
    const isKnown = id !== null && (!file || record.history?.checksum === file.checksum) && record.history?.salt === toBase64(lock.salt);
    const there = isKnown ? (record.history?.dates ?? {}) : {};
    const here = await history.dates();
    const isMissing = Object.keys(here).some((series) => !(series in there));
    if (history.isSettled() && (isMissing || newest(here) > newest(there))) {
      const all = await history.all();
      const text = await sealHistory(all, lock);
      const saved = id ? await drive.replace(id, text) : await drive.create({ name: 'Price history', role: 'history', text }, await folderIn(files));
      historyFileId = saved.id;
      await keepHistoryRecord(saved.checksum, all, lock);
    }
    for (const each of extra) await drive.bin(each.id);
  }

  async function keepHistoryRecord(checksum: string, shared: SavedHistory, lock: BackupLock): Promise<void> {
    if (state.get().stage === 'off') return;
    const dates = Object.fromEntries(Object.entries(shared).map(([id, { checkedOn }]) => [id, checkedOn]));
    await keepRecord({ history: { checksum, dates, salt: toBase64(lock.salt) } });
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
    const made = await drive.create({ name: backupFileName(madeAt), role: 'backup', isAutomatic, text }, await folderIn(files));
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
    try {
      await makeBackup(await drive.list(), false, onStep);
      onStep('Telling your other devices…', 0.9);
      await sendMine(await drive.list());
      say({ status: 'synced' });
    } catch (error) {
      await fail(error);
      throw new Error(state.get().problem ?? STATUS_PROBLEMS[state.get().status] ?? textOf(error), { cause: error });
    }
  }

  async function folderIn(files: readonly DriveFile[]): Promise<string> {
    const oldest = files.filter(({ role }) => role === 'folder').sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))[0];
    if (!oldest) folderId = await stillThere(folderId);
    folderId = oldest?.id ?? folderId ?? (await drive.createFolder(FOLDER)).id;
    return folderId;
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
    isWorking: () => running !== null || isBackingUp || isSharingHistory,
    signIn: signIn.begin,
    async look() {
      const email = await drive.email();
      if (email) await signIn.setEmail(email);
      say({ email });
      const [newest] = await openEnvelopes();
      const lock = backups.lock();
      return { hasCopies: newest !== undefined, needsPassphrase: newest !== undefined && !(lock && isSameLock(newest.envelope, lock)) };
    },
    async join(how, passphrase, onStep = ignoreStep) {
      onStep('Looking in your Google Drive…', 0.1);
      const others = await openEnvelopes();
      const [newest] = others;
      if (newest) {
        onStep('Unlocking the data from your other device…', 0.3);
        const lock = await lockFor(newest.envelope, passphrase);
        onStep('Getting your price history…', 0.4);
        // Before the stocks arrive, or this device would start downloading them all again.
        await drive.list().then((files) => takeHistory(files, lock)).catch(() => undefined);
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
      const [newest] = await openEnvelopes();
      if (newest) await backups.useLock(await lockFor(newest.envelope, passphrase));
      await sync();
    },
    async disconnect() {
      await running?.catch(() => undefined);
      await signIn.forget();
      await settings.remove('drive');
      // A fresh name next time, so an old copy of this device's data is merged like any other.
      record = { deviceId: crypto.randomUUID(), hasJoined: false, sent: null, merged: {}, lastSyncedAt: null };
      ownFileId = null;
      folderId = null;
      historyFileId = null;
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
        needSynced();
        await backUp(onStep);
      } finally {
        isBackingUp = false;
      }
    },
    async listBackups() {
      await checkAccount();
      const files = await drive.list();
      return files.filter(({ role }) => role === 'backup').sort((a, b) => b.createdAt - a.createdAt).map(({ id, name, createdAt }) => ({ id, name, madeAt: createdAt }));
    },
    readBackup: drive.read,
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

const SIGN_IN_PROBLEMS: Record<SignInProblem, string> = {
  cancelled: 'You didn’t finish signing in to Google, so nothing was connected.',
  'no-permission': 'Google didn’t give the app permission to keep its own files. Sign in again and leave that box ticked.',
  'needs-user': 'Google wants you to sign in again.',
  refused: 'Google refused the sign-in. Try again in a few minutes.',
};

const DRIVE_PROBLEMS: Record<Exclude<DriveProblem, 'signed-out' | 'unreachable'>, string> = {
  full: 'Your Google Drive is full. Free some space, then sync again.',
  gone: 'A file in Drive was removed. Sync again to put it back.',
  busy: 'Google Drive is busy. The app will try again by itself.',
  refused: 'Google Drive refused. Disconnect, then connect again.',
};

const STATUS_PROBLEMS: Partial<Record<DriveStatus, string>> = {
  'sign-in': 'Sign in to Google again first.',
  offline: 'You’re offline. Try again when you’re connected.',
  passphrase: 'Type the passphrase you use on your other device first.',
};

function textOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong with Google Drive.';
}
