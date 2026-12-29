import { isSameLock, openSyncFile, type BackupLock, type GoogleDrive } from '../backup';
import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, mergeChoices, mergeCopies, type ChoiceRecords, type UserData } from '../domain';
import type { Backups } from './backups';
import type { ChoiceStore } from './choices';
import type { DriveEdits } from './driveEdits';
import type { DriveHistory } from './driveHistory';
import { ignoreStep, type DriveState, type DriveSync } from './driveState';
import { lockFor, openEnvelopes } from './driveUnlock';
import type { GoogleSignIn } from './googleSignIn';
import type { PortfolioStore } from './portfolioStore';

interface Parts {
  drive: GoogleDrive;
  signIn: GoogleSignIn;
  portfolio: PortfolioStore;
  backups: Backups;
  choices: ChoiceStore;
  sharedPrices: DriveHistory;
  ownId(): string;
  say(change: Partial<DriveState>): void;
  /** Runs a request the user is waiting for, and fails with words they can act on. */
  request<T>(work: () => Promise<T>): Promise<T>;
  checkAccount(): Promise<void>;
  takeIn: DriveEdits['takeIn'];
  needLock(): BackupLock;
  /** Begins syncing, and fails unless the first sync works. */
  start(): Promise<void>;
  sync(): Promise<void>;
}

/** Connecting this device to what the user's other devices keep in Drive. */
export function createDriveJoin(
  { drive, signIn, portfolio, backups, choices, sharedPrices, ownId, say, request, checkAccount, takeIn, needLock, start, sync }: Parts,
): Pick<DriveSync, 'look' | 'join' | 'unlock'> {
  const openOthers = () => openEnvelopes(drive, ownId());

  return {
    look: () => request(async () => {
      const email = await drive.email();
      if (email) await signIn.setEmail(email);
      say({ email });
      const [newest] = await openOthers();
      const lock = backups.lock();
      return { hasCopies: newest !== undefined, needsPassphrase: newest !== undefined && !(lock && isSameLock(newest.envelope, lock)) };
    }),
    async join(how, passphrase, onStep = ignoreStep) {
      onStep('Looking in your Google Drive…', 0.1);
      const others = await request(openOthers);
      const [newest] = others;
      if (newest) {
        onStep('Unlocking the data from your other device…', 0.3);
        const lock = await lockFor(newest.envelope, passphrase, backups);
        onStep('Getting your price history…', 0.4);
        // Before the stocks arrive, or this device would start downloading them all again.
        await drive.list().then((files) => sharedPrices.take(files, lock)).catch(() => undefined);
        if (how === 'drive') {
          const theirs = await Promise.all(others.filter(({ envelope }) => isSameLock(envelope, lock)).map(({ envelope }) => openSyncFile(envelope, lock)));
          const all = theirs.reduce<UserData>(mergeCopies, { portfolio: EMPTY_PORTFOLIO, sync: EMPTY_SYNC_RECORD });
          const refused = await takeIn(() => portfolio.replaceWith(all, null));
          if (refused) throw new Error(refused);
          await choices.replaceWith(theirs.reduce<ChoiceRecords>((sum, copy) => mergeChoices(sum, copy.choices ?? {}), {}));
        }
        if (lock !== backups.lock()) await backups.useLock(lock);
      }
      needLock();
      onStep('Syncing this device…', 0.6);
      await start();
    },
    async unlock(passphrase) {
      await checkAccount();
      const [newest] = await request(openOthers);
      if (newest) await backups.useLock(await lockFor(newest.envelope, passphrase, backups));
      await sync();
    },
  };
}
