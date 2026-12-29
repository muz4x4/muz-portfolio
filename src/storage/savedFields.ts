import { isIsoDate } from '../domain';

/** Saved data that cannot be trusted. The app must stop and say so, never replace it. */
export class UnreadableDataError extends Error {
  override name = 'UnreadableDataError';
}

/** Nothing is wrong with the data. This version of the app is too old to read it. */
export class NewerVersionError extends UnreadableDataError {}

export function fail(reason: string): never {
  throw new UnreadableDataError(`The saved data can’t be read: ${reason}.`);
}

export function record(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(`${name} is missing`);
  return value as Record<string, unknown>;
}

export function list(value: unknown, name: string): unknown[] {
  if (!Array.isArray(value)) fail(`${name} is missing`);
  return value;
}

export function text(value: unknown, name: string): string {
  if (typeof value !== 'string') fail(`${name} is not text`);
  return value;
}

/** Zero or more. */
export function amount(value: unknown, name: string): number {
  const checked = number(value, name);
  if (checked < 0) fail(`${name} is not an amount`);
  return checked;
}

export function number(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${name} is not a number`);
  return value;
}

export function isoDate(value: unknown): string {
  const date = text(value, 'date');
  if (!isIsoDate(date)) fail('a record has a wrong date');
  return date;
}

export function oneOf<T extends string>(value: unknown, options: readonly T[], name: string): T {
  const match = options.find((option) => option === value);
  if (match === undefined) fail(`${name} is not known`);
  return match;
}
