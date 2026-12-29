import type { StatementFile } from './importedRecords';

/** The headings of the statement inbox, in order. */
export const INBOX_COLUMNS = ['version', 'key', 'contents', 'checksum'] as const;
export type InboxRow = Record<(typeof INBOX_COLUMNS)[number], string>;

/** Raise it when `StatementFile` changes, because a row can wait in the sheet across an update. */
const VERSION = '1';

/**
 * One statement as a row of the statement inbox. The checksum shows if anything changed on the way.
 * The key and checksum start with words, so Google Sheets can't turn them into a date or a number.
 */
export async function toInboxRow(statement: StatementFile): Promise<InboxRow> {
  const contents = JSON.stringify({ ...statement, account: await accountFingerprint(statement.account) });
  return { version: VERSION, key: `ig-statement:${statement.printedOn}`, contents, checksum: await checksumOf(contents) };
}

/**
 * Tells accounts apart without keeping the holder's name, on the device or in the inbox.
 * Titles come and go between one account's statements, so they don't count.
 */
export async function accountFingerprint(account: string): Promise<string> {
  return account.startsWith(FINGERPRINT) ? account : checksumOf(account.toUpperCase().replace(TITLES, '').replace(/\s+/g, ' ').trim());
}

const FINGERPRINT = 'sha256:';
const TITLES = /\b(MR|MRS|MS|MISS|MX|DR)\b\.?/g;

async function checksumOf(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return `${FINGERPRINT}${[...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}
