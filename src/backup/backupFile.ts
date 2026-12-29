import { localDate, pad, type ChoiceRecords, type Portfolio, type Timestamp } from '../domain';
import { PORTFOLIO_FORMAT, readChoices, readPortfolio } from '../storage';
import { deriveLock, readEnvelope, seal, unseal, type BackupLock } from './envelope';

export interface BackupContents {
  portfolio: Portfolio;
  /** Chart options and price alerts. Null in backups from before 0.6.6. */
  choices: ChoiceRecords | null;
  createdAt: Timestamp;
  appVersion: string;
}

export type OpenedBackup = BackupContents & { lock: BackupLock };

export function sealBackup(contents: BackupContents, lock: BackupLock): Promise<string> {
  return seal({ ...contents, portfolioFormat: PORTFOLIO_FORMAT }, lock);
}

export async function openBackup(text: string, passphrase: string): Promise<OpenedBackup> {
  return openBackupWithLock(text, await deriveLock(passphrase, readEnvelope(text)));
}

export async function openBackupWithLock(text: string, lock: BackupLock): Promise<OpenedBackup> {
  return { ...readContents(await unseal(readEnvelope(text), lock)), lock };
}

export function readContents(contents: Record<string, unknown>): BackupContents {
  return {
    portfolio: readPortfolio(contents['portfolioFormat'], contents['portfolio']),
    choices: contents['choices'] ? readChoices(contents['choices']) : null,
    createdAt: Number(contents['createdAt']),
    appVersion: String(contents['appVersion']),
  };
}

export function backupFileName(time: Timestamp): string {
  const at = new Date(time);
  return `portfolio-${localDate(time)}-${pad(at.getHours())}${pad(at.getMinutes())}.backup`;
}
