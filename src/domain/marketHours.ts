// The scripts run this file without a build, so it needs the ending.
import { addDays, isWeekend } from './dates.ts';
import type { IsoDate, MarketSession, Timestamp } from './types';

/** US market hours, in minutes after midnight in New York. Public holidays are in `marketCalendar.ts`. */
const PRE_MARKET_OPENS = 4 * 60;
const REGULAR_OPENS = 9 * 60 + 30;
const REGULAR_CLOSES = 16 * 60;
const AFTER_HOURS_ENDS = 20 * 60;

const NEW_YORK = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hourCycle: 'h23',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

interface ExchangeClock {
  date: IsoDate;
  minutes: number;
  weekday: string;
}

// Formatting a date is slow and prices arrive many times a second, so remember the last minute.
let cachedMinute = -1;
let cachedClock: ExchangeClock = { date: '', minutes: 0, weekday: '' };

function exchangeClock(time: Timestamp): ExchangeClock {
  const minute = Math.floor(time / 60_000);
  if (minute === cachedMinute) return cachedClock;
  const parts = Object.fromEntries(NEW_YORK.formatToParts(time).map((part) => [part.type, part.value]));
  cachedMinute = minute;
  cachedClock = {
    date: `${parts['year']}-${parts['month']}-${parts['day']}`,
    minutes: Number(parts['hour']) * 60 + Number(parts['minute']),
    weekday: parts['weekday'] ?? '',
  };
  return cachedClock;
}

export function sessionAt(time: Timestamp): MarketSession {
  const { minutes, weekday } = exchangeClock(time);
  if (weekday === 'Sat') return 'closed';
  if (weekday === 'Sun') return minutes >= AFTER_HOURS_ENDS ? 'overnight' : 'closed';
  if (minutes < PRE_MARKET_OPENS) return 'overnight';
  if (minutes < REGULAR_OPENS) return 'pre-market';
  if (minutes < REGULAR_CLOSES) return 'regular';
  if (minutes < AFTER_HOURS_ENDS) return 'after-hours';
  return weekday === 'Fri' ? 'closed' : 'overnight';
}

/** The calendar date in New York. */
export function exchangeDate(time: Timestamp): IsoDate {
  return exchangeClock(time).date;
}

/** The moment a New York clock shows this time on this date. */
export function exchangeTime(date: IsoDate, hours: number, minutes: number): Timestamp {
  const asIfUtc = Date.parse(`${date}T00:00:00Z`) + (hours * 60 + minutes) * 60_000;
  const winter = asIfUtc + 5 * 3_600_000;
  const clock = exchangeClock(winter);
  // In summer the same moment reads an hour later in New York.
  return clock.date === date && clock.minutes === hours * 60 + minutes ? winter : winter - 3_600_000;
}

/**
 * The latest moment the main session was open: now while it is, and otherwise when it last closed.
 * Prices saved since then can't be out of date. A public holiday counts as open, which costs one needless download.
 */
export function lastRegularMoment(now: Timestamp): Timestamp {
  let date = exchangeDate(now);
  while (isWeekend(date) || extendedDay(date).regularOpens > now) date = addDays(date, -1);
  return Math.min(now, extendedDay(date).regularCloses);
}

/** The frame of a one-day stock chart: 4am to 8pm in New York. */
export function extendedDay(date: IsoDate) {
  return {
    opens: exchangeTime(date, 4, 0),
    regularOpens: exchangeTime(date, 9, 30),
    regularCloses: exchangeTime(date, 16, 0),
    closes: exchangeTime(date, 20, 0),
  };
}
