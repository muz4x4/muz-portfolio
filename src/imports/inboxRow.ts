import { CURRENCIES, isDealCode, isIsoDate, isStatementNumber, type IsoDate } from '../domain';
import { statementMovementId, statementTradeId } from './igStatement';
import type { FileMovement, FileTrade, StatementFile } from './importedRecords';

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

/**
 * The statement in a row, or null if anything about it is wrong. Anyone who can write to the sheet can
 * write anything, so nothing is taken on trust: each part must be what the app's own reader would give.
 */
export async function readInboxRow(row: Partial<Record<string, string>>): Promise<StatementFile | null> {
  const { version, key, contents = '', checksum } = row;
  if (version !== VERSION || contents.length > MOST_CHARACTERS || checksum !== await checksumOf(contents)) return null;
  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch {
    return null;
  }
  const statement = readStatement(value);
  return statement !== null && key === `ig-statement:${statement.printedOn}` ? statement : null;
}

function readStatement(value: unknown): StatementFile | null {
  if (!isRecord(value) || value['kind'] !== 'broker-statement' || !Array.isArray(value['trades']) || !Array.isArray(value['movements'])) return null;
  const { account, printedAt, printedOn, opening, closing } = value;
  if (typeof account !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(account)) return null;
  if (!isNumber(printedAt) || !isDate(printedOn) || !isNumber(opening) || !isNumber(closing)) return null;
  if (Math.abs(printedAt - Date.parse(printedOn)) > 2 * DAY) return null;
  const isInTime = (record: { date: string; time: number }) => record.date <= printedOn && record.time <= printedAt;

  const trades = value['trades'].map(readTrade);
  const movements = value['movements'].map(readMovement);
  if (!trades.every((trade) => trade !== null && isInTime(trade)) || !movements.every((movement) => movement !== null && isInTime(movement))) return null;
  const [allTrades, allMovements] = [trades.filter((trade) => trade !== null), movements.filter((movement) => movement !== null)];
  const total = allTrades.reduce((sum, { side, totalHome }) => sum + (side === 'sell' ? totalHome ?? 0 : -(totalHome ?? 0)), opening) + allMovements.reduce((sum, { amount }) => sum + amount, 0);
  if (Math.abs(total - closing) >= 0.005) return null;
  return { kind: 'broker-statement', account, printedAt, printedOn, opening, closing, trades: allTrades, movements: allMovements };
}

function readTrade(value: unknown): FileTrade | null {
  if (!isRecord(value)) return null;
  const { stock, side, units, priceEach, totalHome, date, time, reference } = value;
  const currency = CURRENCIES.find((known) => known === value['currency']);
  if (!isText(stock) || (side !== 'buy' && side !== 'sell') || !currency || typeof reference !== 'string' || !isDealCode(reference)) return null;
  if (![units, priceEach, totalHome].every((number) => isNumber(number) && number > 0) || !isDate(date) || !isNumber(time)) return null;
  const [count, price, total] = [units, priceEach, totalHome] as [number, number, number];
  const id = statementTradeId(reference, date, side === 'sell' ? -count : count, total);
  return value['id'] === id ? { id, stock, side, units: count, priceEach: price, currency, totalHome: total, date, time, reference } : null;
}

function readMovement(value: unknown): FileMovement | null {
  if (!isRecord(value)) return null;
  const { amount, date, time, note, reference } = value;
  const kind = (['money-in', 'money-out', 'dividend'] as const).find((known) => known === value['kind']);
  if (!kind || !isNumber(amount) || amount === 0 || amount < 0 !== (kind === 'money-out') || !isDate(date) || !isNumber(time)) return null;
  if (!isText(note) || typeof reference !== 'string' || !isStatementNumber(reference)) return null;
  const id = statementMovementId(reference, amount);
  return value['id'] === id ? { id, kind, amount, date, time, note, reference } : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isDate = (value: unknown): value is IsoDate => typeof value === 'string' && isIsoDate(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= 300;
const DAY = 86_400_000;
/** Far more than any day needs. Google Sheets allows 50,000 in a cell. */
const MOST_CHARACTERS = 50_000;

const FINGERPRINT = 'sha256:';
const TITLES = /\b(MR|MRS|MS|MISS|MX|DR)\b\.?/g;

async function checksumOf(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return `${FINGERPRINT}${[...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}
