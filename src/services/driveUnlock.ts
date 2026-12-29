import { BackupError, deriveLock, isSameLock, readEnvelope, tidyPassphrase, unseal, type BackupLock, type DriveFile, type Envelope, type GoogleDrive } from '../backup';
import type { Backups } from './backups';
import { othersIn } from './driveCopies';

/** The other devices' files, the one with the newest passphrase first. */
export async function openEnvelopes(drive: GoogleDrive, ownId: string): Promise<{ file: DriveFile; envelope: Envelope }[]> {
  const opened = [];
  for (const file of othersIn(await drive.list(), ownId)) opened.push({ file, envelope: readEnvelope(await drive.read(file.id)) });
  return opened.sort((a, b) => b.envelope.lockMadeAt - a.envelope.lockMadeAt);
}

/** This device's own lock if it fits, or one made from the passphrase. */
export async function lockFor(envelope: Envelope, passphrase: string | null, backups: Backups): Promise<BackupLock> {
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
