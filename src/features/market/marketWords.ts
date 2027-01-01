import { addDays, localDate, nightOf, type MarketDay, type MarketStatus, type Timestamp } from '../../domain';
import { formatTime } from '../../ui';

const MINUTE = 60_000;
/** A space that keeps a length of time on one line. */
const JOINED = '\u00a0';

const weekday = (time: Timestamp, length: 'long' | 'short') => new Date(time).toLocaleDateString(undefined, { weekday: length });
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });

/** When the market opens, as people say it: `tonight`, `tomorrow night`, `Monday night`, `today` or `Monday`. */
export function dayInWords(time: Timestamp, now: Timestamp): string {
  const night = nightOf(time);
  const date = night ?? localDate(time);
  // After midnight, `tonight` is still the night that began the evening before.
  const today = night ? (nightOf(now) ?? localDate(now)) : localDate(now);
  if (date === today) return night ? 'tonight' : 'today';
  const name = date === addDays(today, 1) ? 'tomorrow' : weekdayOf(date);
  return night ? `${name} night` : name;
}

/** Such as `12:30 am to 7:00 am Tue`. The day is given because a night has two. */
export const hoursInWords = ({ opens, closes }: Pick<MarketDay, 'opens' | 'closes'>) => (localDate(opens) === localDate(closes)
  ? `${formatTime(opens)} to ${formatTime(closes)} ${weekday(closes, 'short')}`
  : `${formatTime(opens)} ${weekday(opens, 'short')} to ${formatTime(closes)} ${weekday(closes, 'short')}`);

/** Such as `2 days 3 h`, `2 h 10 min` or `8 min`. */
export function timeLeft(until: Timestamp, now: Timestamp): string {
  const minutes = Math.max(1, Math.ceil((until - now) / MINUTE));
  const [days, hours] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60)];
  if (days > 0) return `${days} ${days === 1 ? 'day' : 'days'}${hours > 0 ? ` ${hours} h` : ''}`.replaceAll(' ', JOINED);
  return [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(' ').replaceAll(' ', JOINED);
}

/** What the small label on Home says, which also picks its colour. `soon` is later today or tonight. */
type MarketState = 'open' | 'pre-market' | 'after-hours' | 'soon' | 'closed';

/** The small label on Home, in the owner's own words (2 January 2027). */
export function marketLabel({ isOpen, day, extended }: MarketStatus, now: Timestamp): { state: MarketState; words: string } {
  if (isOpen) return { state: 'open', words: `US Open until ${formatTime(day.closes)}` };
  if (extended?.session === 'pre-market') return { state: 'pre-market', words: `US Early trading until ${formatTime(extended.ends)}` };
  // Where a narrow phone can't fit it on one line, it breaks after `US Closed.`
  if (extended) return { state: 'after-hours', words: `US Closed. ${`After hours trading until ${formatTime(extended.ends)}`.replaceAll(' ', JOINED)}` };
  if (['today', 'tonight'].includes(dayInWords(day.opens, now))) return { state: 'soon', words: `US Opening ${formatTime(day.opens)}` };
  return { state: 'closed', words: `US Closed until ${weekday(day.opens, 'short')}${JOINED}${formatTime(day.opens)}` };
}

/** The state of the market in two lines. */
export function marketInWords({ isOpen, day, closedFor }: MarketStatus, now: Timestamp): { title: string; detail: string; early: string | null } {
  const early = day.early && `Closes early: ${day.early}.`;
  if (isOpen) return { title: 'US market open', detail: `Closes ${formatTime(day.closes)}, in${JOINED}${timeLeft(day.closes, now)}`, early };
  const when = dayInWords(day.opens, now);
  const opening = `${hoursInWords(day)}, in${JOINED}${timeLeft(day.opens, now)}`;
  if (closedFor.length === 0) return { title: `US market opens ${when}`, detail: opening, early };
  return { title: `US closed: ${closedFor.join(', then ')}`, detail: `Opens ${when}, ${opening}`, early };
}
