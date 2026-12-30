import type { Timestamp } from '../domain';
import type { OpenedBackup } from './backups';
import type { DriveSheet } from './driveSheet';
import type { DriveText } from './driveText';
import type { StatementInbox } from './statementInbox';
import type { Store } from './store';

export type DriveStatus = 'synced' | 'saving' | 'syncing' | 'sign-in' | 'offline' | 'problem' | 'passphrase' | 'old-version';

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
export const ignoreStep: OnStep = () => undefined;

/**
 * Backs up to the user's Google Drive and keeps their devices in step. Each device writes only
 * its own file there and merges in the others', so two saving at once can't overwrite each other.
 */
export interface DriveSync {
  isOffered: boolean;
  state: Store<DriveState>;
  inbox: StatementInbox;
  insightsSheet: DriveSheet;
  insightsWishes: DriveText;
  summaryFile: DriveText;
  /** Whether anything is being sent, fetched or backed up right now. */
  isWorking(): boolean;
  /** Whether nothing can sync until the user signs in, because the app can't renew the sign-in by itself. */
  needsUser(): boolean;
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
