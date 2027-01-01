/** Turns numbers into text. Rounding happens here and nowhere else. */

export const MASK = '••••';
/** Numbers stay in one style, because the forms read typed amounts that way. Dates and times follow the device. */
const LOCALE = 'en-AU';
const MINUS = '\u2212';

interface MoneyOptions {
  symbol?: string;
  decimals?: number;
  isHidden?: boolean;
}

function digits(value: number, decimals: number): string {
  return Math.abs(value).toLocaleString(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function isZeroOnceRounded(value: number, decimals: number): boolean {
  return Math.abs(value) < 0.5 / 10 ** decimals;
}

export function formatMoney(value: number, { symbol = '$', decimals = 0, isHidden = false }: MoneyOptions = {}): string {
  if (isHidden) return `${symbol}${MASK}`;
  const sign = value < 0 && !isZeroOnceRounded(value, decimals) ? MINUS : '';
  return `${sign}${symbol}${digits(value, decimals)}`;
}

/** Cash is always shown to the cent, because it can be checked against a broker's own figure. */
export function formatCash(value: number, options: Omit<MoneyOptions, 'decimals'> = {}): string {
  return formatMoney(value, { ...options, decimals: 2 });
}

/** A price of one unit. Cheap things get more decimals, and dear ones none unless asked for. */
export function formatPrice(price: number, symbol = '$', { hasCents = false } = {}): string {
  const decimals = price >= 10_000 && !hasCents ? 0 : price >= 1 ? 2 : 4;
  return `${symbol}${digits(price, decimals)}`;
}

/** A change in value, always with its direction. */
export function formatMove(value: number, { symbol = '$', decimals = 0, isHidden = false }: MoneyOptions = {}): string {
  if (isHidden) return MASK;
  return `${signOf(value, decimals)}${symbol}${digits(value, decimals)}`;
}

export function formatPercent(value: number | null): string {
  return value === null ? '–' : `${signOf(value, 1)}${digits(value, 1)}%`;
}

/** One price divided by another, which may be tiny or large. */
export function formatRatio(ratio: number): string {
  return digits(ratio, ratio >= 100 ? 1 : ratio >= 1 ? 3 : 4);
}

/** A large count in a few letters, such as `4.2M`. */
export function formatCount(count: number): string {
  return count.toLocaleString(LOCALE, { notation: 'compact', maximumSignificantDigits: 3 }).toUpperCase();
}

/** A change in value for a tight spot, such as `+$12.5K`. */
export function formatShortMove(value: number): string {
  return `${signOf(value, 0)}$${formatCount(Math.abs(value))}`;
}

export function formatUnits(units: number): string {
  return units.toLocaleString(LOCALE, { maximumFractionDigits: 8 });
}

function signOf(value: number, decimals: number): string {
  if (isZeroOnceRounded(value, decimals)) return '';
  return value < 0 ? MINUS : '+';
}

/** `2026-01-31` as `31 Jan 2026`, or however the device's own language writes it. */
export function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Without the year, for a tight spot such as a graph that names its years along the bottom. */
export function formatDayMonth(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** A moment, in the device's time zone. */
export function formatDateTime(time: number): string {
  const day = new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day}, ${formatTime(time)}`;
}

export function formatWeekdayTime(time: number): string {
  return new Date(time).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function formatTime(time: number): string {
  return new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function moveColour(value: number | null): 'up' | 'down' | 'flat' {
  if (value === null || value === 0) return 'flat';
  return value < 0 ? 'down' : 'up';
}
