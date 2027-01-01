// The scripts run this file without a build, so it needs the endings.
import { addDays, isWeekend, localDate, pad } from './dates.ts';
import { exchangeDate, exchangeTime } from './marketHours.ts';
import type { KeyDate } from './trends';
import type { IsoDate, Timestamp } from './types';

interface YearDays {
  holidays: Map<IsoDate, string>;
  /** The days it closes at 1 pm in New York. */
  earlyCloses: Map<IsoDate, string>;
}

/**
 * The New York Stock Exchange's holidays by its own rules, so that they never run out. The tests check them
 * against the dates it has published, from 2026 to 2029. A new law or a day of mourning isn't a rule: those
 * come from Insights, as a key date about hours.
 */
function workOutYear(year: number): YearDays {
  const on = (month: number, day: number): IsoDate => `${year}-${pad(month)}-${pad(day)}`;
  const holidays = new Map<IsoDate, string>();
  /** A holiday on a Sunday is taken on the Monday, and one on a Saturday on the Friday. */
  const addObserved = (date: IsoDate, name: string) => {
    const shift = { 0: 1, 6: -1 }[weekdayOf(date)] ?? 0;
    holidays.set(addDays(date, shift), shift === 0 ? name : `${name} (observed)`);
  };
  // The exception: on a Saturday no other day is taken, because the Friday ends the old year's accounts.
  if (weekdayOf(on(1, 1)) !== 6) addObserved(on(1, 1), 'New Year’s Day');
  holidays.set(nthWeekday(on(1, 1), MONDAY, 3), 'Martin Luther King Jr. Day');
  holidays.set(nthWeekday(on(2, 1), MONDAY, 3), 'Presidents Day');
  holidays.set(addDays(easterSunday(year), -2), 'Good Friday');
  // The last Monday in May.
  holidays.set(nthWeekday(on(5, 25), MONDAY, 1), 'Memorial Day');
  addObserved(on(6, 19), 'Juneteenth');
  addObserved(on(7, 4), 'Independence Day');
  holidays.set(nthWeekday(on(9, 1), MONDAY, 1), 'Labor Day');
  const thanksgiving = nthWeekday(on(11, 1), THURSDAY, 4);
  holidays.set(thanksgiving, 'Thanksgiving');
  addObserved(on(12, 25), 'Christmas Day');
  const earlyCloses = new Map([[on(7, 3), 'the day before Independence Day'], [addDays(thanksgiving, 1), 'the day after Thanksgiving'], [on(12, 24), 'Christmas Eve']]
    .filter((each): each is [IsoDate, string] => !isWeekend(each[0] ?? '') && !holidays.has(each[0] ?? '')));
  return { holidays, earlyCloses };
}

const MONDAY = 1;
const THURSDAY = 4;

const weekdayOf = (date: IsoDate) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Counts from a day, itself included. */
const nthWeekday = (from: IsoDate, weekday: number, count: number): IsoDate => addDays(from, ((weekday - weekdayOf(from) + 7) % 7) + (count - 1) * 7);

/** The Gregorian calendar's rule, in the form published by Meeus, Jones and Butcher. */
function easterSunday(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const days = h + l - 7 * m + 114;
  return `${year}-${pad(Math.floor(days / 31))}-${pad((days % 31) + 1)}`;
}

const years = new Map<number, YearDays>();

function daysOfYear(year: number): YearDays {
  const known = years.get(year) ?? workOutYear(year);
  years.set(year, known);
  return known;
}

const holidayOn = (date: IsoDate) => daysOfYear(Number(date.slice(0, 4))).holidays.get(date) ?? null;
const earlyCloseOn = (date: IsoDate) => daysOfYear(Number(date.slice(0, 4))).earlyCloses.get(date) ?? null;

/** One day's trading. */
export interface MarketDay {
  /** In New York. */
  date: IsoDate;
  /** Trading before the main session. */
  preOpens: Timestamp;
  opens: Timestamp;
  closes: Timestamp;
  /** The end of trading after it. */
  afterEnds: Timestamp;
  /** Why it closes early, or null. */
  early: string | null;
}

export interface MarketStatus {
  isOpen: boolean;
  /** The session going on, or else the next one. */
  day: MarketDay;
  /** Why no session comes sooner: each holiday, and `weekend`, in order. Empty on an ordinary night. */
  closedFor: string[];
  /** Trading going on before or after the main session, if any, and when it ends. */
  extended: { session: 'pre-market' | 'after-hours'; ends: Timestamp } | null;
}

const isTradingDay = (date: IsoDate) => !isWeekend(date) && holidayOn(date) === null;

/** The date, in New York, of the newest main session to have begun. In Australia that is often yesterday. */
export function newestSession(now: Timestamp): IsoDate {
  let date = exchangeDate(now);
  while (!isTradingDay(date) || exchangeTime(date, 9, 30) > now) date = addDays(date, -1);
  return date;
}

/** The trading day this many sessions before a date, or before the last trading day if it isn't one. */
export function sessionsBefore(date: IsoDate, count: number): IsoDate {
  let day = date;
  for (let left = isTradingDay(date) ? count : count + 1; left > 0;) {
    day = addDays(day, -1);
    if (isTradingDay(day)) left -= 1;
  }
  return day;
}

function marketDay(date: IsoDate): MarketDay {
  const early = earlyCloseOn(date);
  const closeHour = early ? 13 : 16;
  return { date, preOpens: exchangeTime(date, 4, 0), opens: exchangeTime(date, 9, 30), closes: exchangeTime(date, closeHour, 0), afterEnds: exchangeTime(date, closeHour + 4, 0), early };
}

export function marketStatus(now: Timestamp): MarketStatus {
  let date = exchangeDate(now);
  const today = isTradingDay(date) ? marketDay(date) : null;
  const hasClosed = today !== null && today.closes <= now;
  if (hasClosed) date = addDays(date, 1);
  const closedFor = new Set<string>();
  for (; !isTradingDay(date); date = addDays(date, 1)) closedFor.add(holidayOn(date) ?? 'weekend');
  const day = marketDay(date);
  const isOpen = day.opens <= now;
  let extended: MarketStatus['extended'] = null;
  if (hasClosed && now < today.afterEnds) extended = { session: 'after-hours', ends: today.afterEnds };
  else if (!isOpen && day.preOpens <= now) extended = { session: 'pre-market', ends: day.opens };
  return { isOpen, day, closedFor: [...closedFor], extended };
}

/** A day that isn't an ordinary one. */
export interface SpecialDay {
  date: IsoDate;
  name: string;
  /** When it closes early. Null for a whole day closed. */
  closes: Timestamp | null;
}

/** The next holidays and early closes, today's included. */
export function specialDays(now: Timestamp, count: number): SpecialDay[] {
  const today = exchangeDate(now);
  const found: SpecialDay[] = [];
  for (let year = Number(today.slice(0, 4)); found.length < count; year++) {
    const { holidays, earlyCloses } = daysOfYear(year);
    const days = [...[...holidays].map(([date, name]) => ({ date, name, closes: null })), ...[...earlyCloses].map(([date, name]) => ({ date, name, closes: marketDay(date).closes }))];
    found.push(...days.filter(({ date }) => date >= today).sort((one, other) => one.date.localeCompare(other.date)));
  }
  return found.slice(0, count);
}

/** The first session that opens at another time by the clock where the user lives, or null within a year. One side's clocks changed. */
export function nextClockChange(now: Timestamp): MarketDay | null {
  const clock = (time: Timestamp) => new Date(time).getHours() * 60 + new Date(time).getMinutes();
  let { day } = marketStatus(now);
  const usual = clock(day.opens);
  for (let end = addDays(day.date, 366); day.date < end;) {
    day = marketStatus(day.closes).day;
    if (clock(day.opens) !== usual) return day;
  }
  return null;
}

/** The moment of a key date, or null when only its day is known. */
export function momentOf({ date, time }: Pick<KeyDate, 'date' | 'time'>): Timestamp | null {
  if (time === null) return null;
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return exchangeTime(date, hours, minutes);
}

/** Those still to come, soonest first. A change to trading hours that the calendar here already has is left out. */
export function keyDatesAhead(dates: readonly KeyDate[], now: Timestamp): KeyDate[] {
  const today = exchangeDate(now);
  return dates
    .filter((each) => each.date >= today && (momentOf(each) ?? Infinity) > now && !(each.kind === 'hours' && (earlyCloseOn(each.date) !== null || !isTradingDay(each.date))))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
}

/**
 * A change to this session's hours that only Insights knows of, such as a day of mourning. It comes from a
 * web search, so it is shown beside the usual hours and never in place of them.
 */
export const hoursWarning = (dates: readonly KeyDate[], { date }: MarketDay): KeyDate | null => dates.find((each) => each.kind === 'hours' && each.date === date) ?? null;

/** The evening a moment belongs to, on this device: 12:30 am on Wednesday is part of Tuesday night. Null by day. */
export function nightOf(time: Timestamp): IsoDate | null {
  const hour = new Date(time).getHours();
  if (hour >= 5 && hour < 17) return null;
  return localDate(hour < 5 ? time - 5 * 3_600_000 : time);
}
