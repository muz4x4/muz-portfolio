import { localDate, pad, type Portfolio, type Timestamp } from '../domain';
import { PORTFOLIO_FORMAT, readPortfolio } from '../storage';

/**
 * A backup is one JSON file. Its outside says how to unlock it, and everything else is
 * encrypted with AES-GCM, using a key made from the user's passphrase with PBKDF2.
 */
const APP = 'muz-portfolio';
const FILE_VERSION = 1;
/** OWASP's recommended minimum for PBKDF2 with SHA-256. Slows down guessing. */
const ITERATIONS = 600_000;
/** A damaged or hostile file could otherwise ask for hours of work. */
const MOST_ITERATIONS = 10_000_000;

export interface BackupContents {
  portfolio: Portfolio;
  createdAt: Timestamp;
  appVersion: string;
}

/** A passphrase turned into a key. Kept on the device so a backup needs only one tap. */
export interface BackupLock {
  key: CryptoKey;
  salt: Uint8Array<ArrayBuffer>;
  iterations: number;
}

export class BackupError extends Error {
  override name = 'BackupError';
}

export function createLock(passphrase: string, iterations = ITERATIONS): Promise<BackupLock> {
  return deriveLock(passphrase, crypto.getRandomValues(new Uint8Array(16)), iterations);
}

async function deriveLock(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<BackupLock> {
  // Keyboards can write the same accented letter in two ways. NFKC makes them equal.
  const typed = new TextEncoder().encode(passphrase.normalize('NFKC'));
  const material = await crypto.subtle.importKey('raw', typed, 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return { key, salt, iterations };
}

export async function sealBackup(contents: BackupContents, lock: BackupLock): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify({ ...contents, portfolioFormat: PORTFOLIO_FORMAT }));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock.key, plain);
  return JSON.stringify({
    app: APP,
    fileVersion: FILE_VERSION,
    iterations: lock.iterations,
    salt: toBase64(lock.salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(sealed)),
  });
}

export async function openBackup(text: string, passphrase: string): Promise<BackupContents & { lock: BackupLock }> {
  const file = readEnvelope(text);
  const lock = await deriveLock(passphrase, file.salt, file.iterations);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.iv }, lock.key, file.data);
  } catch {
    throw new BackupError('That passphrase doesn’t open this backup. If you’re sure it’s right, the file is damaged.');
  }
  const contents = JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
  return {
    portfolio: readPortfolio(contents['portfolioFormat'], contents['portfolio']),
    createdAt: Number(contents['createdAt']),
    appVersion: String(contents['appVersion']),
    lock,
  };
}

function readEnvelope(text: string) {
  let file: Record<string, unknown>;
  try {
    file = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw notABackup();
  }
  if (typeof file !== 'object' || file === null || file['app'] !== APP) throw notABackup();
  if (typeof file['fileVersion'] !== 'number') throw notABackup();
  if (file['fileVersion'] > FILE_VERSION) {
    throw new BackupError('A newer version of the app made this backup. Update the app, then try again.');
  }
  const { iterations, salt, iv, data } = file;
  if (typeof iterations !== 'number' || iterations < 1 || iterations > MOST_ITERATIONS) throw notABackup();
  if (typeof salt !== 'string' || typeof iv !== 'string' || typeof data !== 'string') throw notABackup();
  try {
    return { iterations, salt: fromBase64(salt), iv: fromBase64(iv), data: fromBase64(data) };
  } catch {
    throw notABackup();
  }
}

function notABackup(): BackupError {
  return new BackupError('That file isn’t a backup from this app.');
}

export function backupFileName(time: Timestamp): string {
  const at = new Date(time);
  return `portfolio-${localDate(time)}-${pad(at.getHours())}${pad(at.getMinutes())}.backup`;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}
