import type { Timestamp } from '../domain';

/**
 * The outside of every file that leaves the device. It says how to unlock the file, and
 * everything else is encrypted with AES-GCM, using a key made from the user's passphrase
 * with PBKDF2.
 */
const APP = 'muz-portfolio';
const FILE_VERSION = 1;
/** OWASP's recommended minimum for PBKDF2 with SHA-256. Slows down guessing. */
const ITERATIONS = 600_000;
/** A damaged or hostile file could otherwise ask for hours of work. */
const MOST_ITERATIONS = 10_000_000;

/** A passphrase turned into a key. Kept on the device so a backup needs only one tap. */
export interface BackupLock {
  key: CryptoKey;
  salt: Uint8Array<ArrayBuffer>;
  iterations: number;
  /** When the passphrase was chosen, so devices can tell which one is current. Missing from locks made by version 0.1.0. */
  madeAt?: Timestamp;
}

export interface Envelope {
  iterations: number;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  data: Uint8Array<ArrayBuffer>;
  lockMadeAt: Timestamp;
}

export class BackupError extends Error {
  override name = 'BackupError';
}

export async function createLock(passphrase: string, iterations = ITERATIONS): Promise<BackupLock> {
  return deriveLock(passphrase, { salt: crypto.getRandomValues(new Uint8Array(16)), iterations, lockMadeAt: Date.now() });
}

/** The lock that a file was sealed with, if the passphrase is right. */
export async function deriveLock(
  passphrase: string,
  { salt, iterations, lockMadeAt }: Pick<Envelope, 'salt' | 'iterations' | 'lockMadeAt'>,
): Promise<BackupLock> {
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
  return { key, salt, iterations, madeAt: lockMadeAt };
}

export function seal(contents: object, lock: BackupLock): Promise<string> {
  return encrypt(new TextEncoder().encode(JSON.stringify(contents)), lock);
}

/** The same, compressed first. For large contents only, because versions before 0.6.6 can't open it. */
export async function sealCompressed(contents: object, lock: BackupLock): Promise<string> {
  return encrypt(await pass(JSON.stringify(contents), new CompressionStream('gzip')), lock);
}

async function encrypt(plain: Uint8Array<ArrayBuffer>, lock: BackupLock): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock.key, plain);
  return JSON.stringify({
    app: APP,
    fileVersion: FILE_VERSION,
    iterations: lock.iterations,
    salt: toBase64(lock.salt),
    lockMadeAt: lock.madeAt ?? 0,
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(sealed)),
  });
}

export async function unseal(envelope: Envelope, lock: BackupLock): Promise<Record<string, unknown>> {
  const plain = new TextDecoder().decode(await decrypt(envelope, lock));
  try {
    return JSON.parse(plain) as Record<string, unknown>;
  } catch {
    // Such as the price history file, which looks the same from outside.
    throw notABackup();
  }
}

export async function unsealCompressed(envelope: Envelope, lock: BackupLock): Promise<Record<string, unknown>> {
  const plain = await pass(await decrypt(envelope, lock), new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
}

async function pass(contents: BlobPart, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([contents]).stream().pipeThrough(through)).arrayBuffer());
}

async function decrypt(envelope: Envelope, lock: BackupLock): Promise<ArrayBuffer> {
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: envelope.iv }, lock.key, envelope.data);
  } catch {
    throw new BackupError('That passphrase doesn’t open this backup. If you’re sure it’s right, the file is damaged.');
  }
}

export function isSameLock(envelope: Envelope, lock: BackupLock): boolean {
  return envelope.iterations === lock.iterations && toBase64(envelope.salt) === toBase64(lock.salt);
}

export function readEnvelope(text: string): Envelope {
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
  const { iterations, salt, iv, data, lockMadeAt } = file;
  if (typeof iterations !== 'number' || iterations < 1 || iterations > MOST_ITERATIONS) throw notABackup();
  if (typeof salt !== 'string' || typeof iv !== 'string' || typeof data !== 'string') throw notABackup();
  try {
    return {
      iterations, salt: fromBase64(salt), iv: fromBase64(iv), data: fromBase64(data),
      lockMadeAt: typeof lockMadeAt === 'number' ? lockMadeAt : 0,
    };
  } catch {
    throw notABackup();
  }
}

function notABackup(): BackupError {
  return new BackupError('That file isn’t a backup from this app.');
}

/** A short text that differs whenever the contents do. */
export async function fingerprint(text: string): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}
