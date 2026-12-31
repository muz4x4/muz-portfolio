import { addDays, isWeekend } from './dates';
import { exchangeDate, exchangeTime } from './marketHours';
import type { IsoDate, Timestamp } from './types';

/** When the user's assistant writes Insights, by the clock where they live. */
export interface InsightsSchedule {
  /** Such as `07:15`. */
  times: string[];
  /** Such as `Australia/Brisbane`. */
  zone: string;
}

const DAY = 24 * 60;
/** Prices settle a few minutes after the close. */
const AFTER_CLOSE = 15;
/** The earlier one comes while the market is open. */
const APART = 3 * 60;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * One time while the US market is open and one after it closes. The clocks change on different days in
 * different places, so the second is after the latest close of the year where the user lives.
 */
export function suggestTimes(zone: string, now: Timestamp): string[] {
  const today = exchangeDate(now);
  let latest = 0;
  for (let week = 0; week < 53; week++) {
    const date = addDays(today, week * 7);
    const local = localClock(exchangeTime(date, 16, 0), zone);
    latest = Math.max(latest, (local.date > date ? DAY : 0) + local.minutes);
  }
  return [latest + AFTER_CLOSE - APART, latest + AFTER_CLOSE].map(toTime);
}

/** As the setup saves them: at most two, each on its own, earliest first. None when the user has emptied both boxes. */
export const areInsightsTimes = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 2 && value.every((time, index) => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) && (index === 0 || time > value[index - 1]));

/** The days in words. Each time runs on the days when the US market has opened since the day before. */
export function daysOf({ times, zone }: InsightsSchedule, now: Timestamp): string {
  const today = localClock(now, zone).date;
  const isOn = DAYS.map(() => false);
  for (let ahead = 0; ahead < 7; ahead++) {
    const date = addDays(today, ahead);
    if (times.some((time) => !isWeekend(lastOpening(atLocal(date, toMinutes(time), zone))))) isOn[weekdayOf(date)] = true;
  }
  if (isOn.every(Boolean)) return 'every day';
  const first = isOn.findIndex((on, day) => on && !isOn[(day + 6) % 7]);
  const count = isOn.filter(Boolean).length;
  return `from ${DAYS[first]} to ${DAYS[(first + count - 1) % 7]}`;
}

/** Such as `4:15 am and 7:15 am`. */
export const timesInWords = (times: readonly string[]) => times.map((time) => {
  const minutes = toMinutes(time);
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}).join(' and ');

/** Such as `Brisbane`. */
export const placeOf = (zone: string) => (zone.split('/').at(-1) ?? zone).replaceAll('_', ' ');

/** The date in New York when the main session last opened, by the clock alone. */
const lastOpening = (time: Timestamp): IsoDate => exchangeDate(time - (9 * 60 + 30) * 60_000);

const weekdayOf = (date: IsoDate) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

function localClock(time: Timestamp, zone: string): { date: IsoDate; minutes: number } {
  const [date = '', clock = ''] = new Date(time).toLocaleString('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).split(' ');
  return { date, minutes: toMinutes(clock) };
}

/** The moment a clock there shows this time. Right to within the hour on the night the clocks change. */
function atLocal(date: IsoDate, minutes: number, zone: string): Timestamp {
  const asIfUtc = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  const shown = localClock(asIfUtc, zone);
  return asIfUtc - (Date.parse(`${shown.date}T00:00:00Z`) + shown.minutes * 60_000 - asIfUtc);
}

function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function toTime(minutes: number): string {
  const ofDay = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(ofDay / 60)).padStart(2, '0')}:${String(ofDay % 60).padStart(2, '0')}`;
}
