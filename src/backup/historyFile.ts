import { readHistory, type SavedHistory } from '../storage';
import { readEnvelope, sealCompressed, unsealCompressed, type BackupLock, type Envelope } from './envelope';

/**
 * Price history as an encrypted file of its own. It is far larger than the user's data and can be
 * downloaded again, so it is compressed, kept apart, and never stops anything else from opening.
 */
export function sealHistory(history: SavedHistory, lock: BackupLock): Promise<string> {
  return sealCompressed({ history }, lock);
}

export async function openHistory(envelope: Envelope, lock: BackupLock): Promise<SavedHistory> {
  return readHistory((await unsealCompressed(envelope, lock))['history']);
}

/** Puts it beside the backup in the same file, where versions before 0.6.6 don't look. */
export function attachHistory(backup: string, sealedHistory: string): string {
  return JSON.stringify({ ...(JSON.parse(backup) as object), history: JSON.parse(sealedHistory) as object });
}

/** Null if there is none, or it can't be read. */
export async function openAttachedHistory(backup: string, lock: BackupLock): Promise<SavedHistory | null> {
  const { history } = JSON.parse(backup) as { history?: unknown };
  if (history === undefined) return null;
  return openHistory(readEnvelope(JSON.stringify(history)), lock).catch(() => null);
}
