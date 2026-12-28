import type { SyncRecord, Timestamp } from '../domain';
import { PORTFOLIO_FORMAT, readSyncRecord } from '../storage';
import { readContents, type BackupContents } from './backupFile';
import { seal, unseal, type BackupLock, type Envelope } from './envelope';

/** One device's copy in Google Drive. It is a backup file with more inside, so it could be restored by hand if all else failed. */
export interface SyncContents extends BackupContents {
  sync: SyncRecord;
  /** Set if a backup holds exactly this data, so the light can turn green on every device. */
  backedUpAt: Timestamp | null;
}

export function sealSyncFile(contents: SyncContents, lock: BackupLock): Promise<string> {
  return seal({ ...contents, portfolioFormat: PORTFOLIO_FORMAT }, lock);
}

export async function openSyncFile(envelope: Envelope, lock: BackupLock): Promise<SyncContents> {
  const contents = await unseal(envelope, lock);
  const backedUpAt = contents['backedUpAt'];
  return {
    ...readContents(contents),
    sync: readSyncRecord(contents['sync']),
    backedUpAt: typeof backedUpAt === 'number' ? backedUpAt : null,
  };
}
