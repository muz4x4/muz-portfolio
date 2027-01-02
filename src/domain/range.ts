import { addDays, localDate, subtractMonths } from './dates';
import { newestSession, sessionsBefore } from './marketCalendar';
import type { IsoDate, Timestamp } from './types';

export const RANGES = ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y', 'ALL'] as const;
export type Range = (typeof RANGES)[number];

export const RANGE_NAMES: Record<Range, string> = {
  '1D': 'today',
  '5D': 'past 5 days',
  '1M': 'past month',
  '6M': 'past 6 months',
  YTD: 'this year',
  '1Y': 'past year',
  '5Y': 'past 5 years',
  ALL: 'all time',
};

/** The day a range counts back from. For 5D that is the newest US session, which in Australia is often yesterday's date. */
export function rangeDay(range: Range, now: Timestamp): IsoDate {
  return range === '5D' ? newestSession(now) : localDate(now);
}

/**
 * The date whose close a range is measured from. Null for 1D, which uses the previous
 * close, and for ALL, which counts everything.
 * `today` is the `rangeDay`.
 */
export function rangeStart(range: Range, today: IsoDate): IsoDate | null {
  switch (range) {
    case '1D':
    case 'ALL':
      return null;
    case '5D':
      return sessionsBefore(today, 5);
    case '1M':
      return subtractMonths(today, 1);
    case '6M':
      return subtractMonths(today, 6);
    case 'YTD':
      return `${Number(today.slice(0, 4)) - 1}-12-31`;
    case '1Y':
      return subtractMonths(today, 12);
    case '5Y':
      return subtractMonths(today, 60);
  }
}

/** Weekends, holidays and a provider's own limit can put the first price a few days after the start, which is still the whole range. */
const LATE_START_DAYS = 7;

/** What a graph of one price covers. */
export interface PricePeriod {
  /** The date whose close it is measured from. */
  from: IsoDate;
  /** The day to name when the range's own name would be wrong: always for ALL, and when the prices begin after the range does. */
  since: IsoDate | null;
}

/**
 * The part of a range that has prices. ALL is every price there is, whether or not the user
 * ever held it, so it never shows less than a shorter range. Null without prices.
 * `today` is the `rangeDay`.
 */
export function pricePeriod(range: Range, today: IsoDate, firstPrice: IsoDate | null | undefined): PricePeriod | null {
  if (!firstPrice) return null;
  const start = rangeStart(range, today);
  if (start === null) return { from: firstPrice, since: range === 'ALL' ? firstPrice : null };
  return { from: start > firstPrice ? start : firstPrice, since: firstPrice > addDays(start, LATE_START_DAYS) ? firstPrice : null };
}
