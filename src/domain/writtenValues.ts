import type { Timestamp } from './types';

/**
 * Reads what an assistant wrote into a sheet. Its words come from news pages and anyone who can write to
 * the sheet, so each part is checked, and the first fault throws an error that says what is wrong.
 */

export interface InsightLink {
  /** Who published it. */
  title: string;
  url: string;
}

const MOST_ITEMS = 60;
const LINE = 160;
/** The most characters in a paragraph. */
export const PARAGRAPH = 1_200;
const DATE_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/;

/** Only an ordinary secure web address, because the user will tap it. */
export function readLink(value: unknown, at: string): InsightLink | null {
  if (value == null) return null;
  const link = record(value, at);
  const title = text(link['title'], `${at}.title`, 60);
  const url = webAddress(text(link['url'], `${at}.url`, 2_000));
  if (url === null) throw new Error(`${at}.url must be an https address`);
  return { title, url };
}

export function webAddress(address: string): string | null {
  try {
    const { protocol, username, password, hostname, href } = new URL(address);
    return protocol === 'https:' && username === '' && password === '' && hostname.includes('.') ? href : null;
  } catch {
    return null;
  }
}

export function record(value: unknown, at: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${at} must be an object`);
  return value as Record<string, unknown>;
}

export function list<T>(value: unknown, at: string, read: (item: Record<string, unknown>, at: string) => T): T[] {
  if (!Array.isArray(value) || value.length > MOST_ITEMS) throw new Error(`${at} must be a list of at most ${MOST_ITEMS}`);
  return value.map((item, index) => read(record(item, `${at}[${index}]`), `${at}[${index}]`));
}

export function number(value: unknown, at: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${at} must be a number`);
  return value;
}

export function text(value: unknown, at: string, most = LINE): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > most) throw new Error(`${at} must be text of 1 to ${most} characters`);
  // Marks that turn text around could make a line read as something else.
  if (/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value.replaceAll('\n', ''))) throw new Error(`${at} has characters that can’t be shown`);
  return value.trim();
}

export function moment(value: unknown, at: string): Timestamp {
  const time = typeof value === 'string' && DATE_TIME.test(value) ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time)) throw new Error(`${at} must be a UTC time such as 2026-01-31T21:15:00Z`);
  return time;
}
