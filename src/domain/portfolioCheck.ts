import { closeOn } from './dailySeries';
import { addDays, isWeekend, subtractMonths } from './dates';
import { HOME_CURRENCY } from './instrument';
import type { CurrencyCode, DailyClose, IsoDate } from './types';

/**
 * The sums behind a look at the whole portfolio's risk. Fixed rules and numbers only, never advice.
 * Every percent is out of 100. Values are in the home currency.
 */
/** How far back prices are looked at. */
const MONTHS_BACK = 12;

interface Held {
  symbol: string;
  value: number;
}

export interface Concentration {
  /** What the shares are worth together. */
  total: number;
  /** The largest first. */
  holdings: { symbol: string; percent: number }[];
  largest: number;
  largestThree: number;
  /** How many of the largest it takes to reach half. */
  makingHalf: number;
}

/** How much rests on a few holdings. Null with nothing held. */
export function concentration(holdings: readonly Held[]): Concentration | null {
  const held = largestFirst(holdings);
  const total = valueOf(held);
  if (total === 0) return null;
  const shares = held.map(({ symbol, value }) => ({ symbol, percent: (value / total) * 100 }));
  const firstFew = (count: number) => (valueOf(held.slice(0, count)) / total) * 100;
  // The tiny allowance is for decimal arithmetic, so an exact half counts.
  const makingHalf = held.findIndex((_, index) => firstFew(index + 1) >= 50 - 1e-9) + 1;
  return { total, holdings: shares, largest: firstFew(1), largestThree: firstFew(3), makingHalf };
}

/** Half a year. Fewer weeks than this look related by chance too often. */
const FEWEST_WEEKS = 26;
const RELATED = 0.5;

export interface MovingTogether {
  /** The largest first. Empty when they were compared and no two move together. */
  symbols: string[];
  /** The group's part of the value of all shares, those left out included. */
  percent: number;
  /** Left out for too little history. */
  tooShort: string[];
}

/**
 * The largest group, by value, that rises and falls together. Null when fewer than two can be compared.
 * Give closes in each stock's own currency: in the home currency, one exchange rate would make unrelated
 * stocks look related, and `currencySplit` already counts that.
 */
export function movingTogether(holdings: readonly (Held & { closes: readonly DailyClose[] })[], today: IsoDate): MovingTogether | null {
  const held = largestFirst(holdings).map((holding) => ({ ...holding, moves: weeklyMoves(holding.closes, today) }));
  const compared = held.filter(({ moves }) => moves.size >= FEWEST_WEEKS);
  if (compared.length < 2) return null;
  const related = compared.map((one) => compared.map((other) => correlation(one.moves, other.moves)));
  const groups = joinRelated(related).map((group) => compared.filter((_, index) => group.includes(index)));
  const largest = largestFirst(groups.filter((group) => group.length > 1).map((group) => ({ group, value: valueOf(group) })))[0];
  return {
    symbols: largest?.group.map(({ symbol }) => symbol) ?? [],
    percent: ((largest?.value ?? 0) / valueOf(held)) * 100,
    tooShort: held.filter((holding) => !compared.includes(holding)).map(({ symbol }) => symbol),
  };
}

/**
 * Each finished week's change, by the week's Monday. Weekly, because daily moves are mostly noise. Weekend
 * closes are skipped, so a coin's week ends on the same day as a share's.
 */
function weeklyMoves(closes: readonly DailyClose[], today: IsoDate): Map<IsoDate, number> {
  const start = subtractMonths(today, MONTHS_BACK);
  const lastCloses = new Map<IsoDate, number>();
  for (const { date, close } of closes) {
    if (date < start || !(close > 0) || isWeekend(date)) continue;
    const monday = mondayOf(date);
    // The week still going would compare a few days of one with a few days of another.
    if (addDays(monday, 4) < today) lastCloses.set(monday, close);
  }
  const moves = new Map<IsoDate, number>();
  for (const [monday, close] of lastCloses) {
    const before = lastCloses.get(addDays(monday, -7));
    if (before !== undefined) moves.set(monday, close / before - 1);
  }
  return moves;
}

function mondayOf(date: IsoDate): IsoDate {
  return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** From −1 to 1 over the weeks both have. Zero, or unrelated, when they share too few or one never moves. */
function correlation(one: ReadonlyMap<IsoDate, number>, other: ReadonlyMap<IsoDate, number>): number {
  const pairs = [...one].flatMap(([week, a]) => {
    const b = other.get(week);
    return b === undefined ? [] : [{ a, b }];
  });
  if (pairs.length < FEWEST_WEEKS) return 0;
  const averageA = pairs.reduce((sum, { a }) => sum + a, 0) / pairs.length;
  const averageB = pairs.reduce((sum, { b }) => sum + b, 0) / pairs.length;
  let both = 0;
  let spreadA = 0;
  let spreadB = 0;
  for (const { a, b } of pairs) {
    both += (a - averageA) * (b - averageB);
    spreadA += (a - averageA) ** 2;
    spreadB += (b - averageB) ** 2;
  }
  return spreadA === 0 || spreadB === 0 ? 0 : both / Math.sqrt(spreadA * spreadB);
}

/**
 * Joins the two most related groups, again and again, while the average between them is high enough. Going by
 * the average stops a chain, where each is like the next but the ends have nothing in common.
 */
function joinRelated(related: readonly (readonly number[])[]): number[][] {
  const groups = related.map((_, index) => [index]);
  for (;;) {
    let best = { average: -1, one: 0, other: 0 };
    groups.forEach((group, one) => {
      for (let other = one + 1; other < groups.length; other++) {
        const between = group.flatMap((a) => (groups[other] ?? []).map((b) => related[a]?.[b] ?? 0));
        const average = between.reduce((sum, value) => sum + value, 0) / between.length;
        if (average > best.average) best = { average, one, other };
      }
    });
    if (best.average < RELATED) return groups;
    const [joined = []] = groups.splice(best.other, 1);
    groups[best.one]?.push(...joined);
  }
}

/** How late in the 12 months a first close may come: long enough for a holiday, too short to matter. */
const LATE_START_DAYS = 7;

export interface WorstFall {
  /** Null when it never fell. The percent is positive. */
  fall: { percent: number; from: IsoDate; to: IsoDate } | null;
  /** The percent of today's value that this is based on. */
  covered: number;
  /** Left out, because their prices don't go back the whole 12 months. */
  tooShort: string[];
}

/**
 * The largest fall from a peak over 12 months, had today's units been held all along. Null when nothing
 * goes back that far. Closes must be in the home currency and in today's units, oldest first.
 */
export function worstFall(holdings: readonly (Held & { units: number; closes: readonly DailyClose[] })[], today: IsoDate): WorstFall | null {
  const start = subtractMonths(today, MONTHS_BACK);
  const held = largestFirst(holdings).map((holding) => ({ ...holding, closes: holding.closes.filter(({ date, close }) => close > 0 && date <= today) }));
  const included = held.filter(({ closes }) => (closes[0]?.date ?? '9999') <= addDays(start, LATE_START_DAYS));
  if (included.length === 0) return null;

  // Starting before all have a price would count a late first close as a rise.
  const from = included.reduce((latest, { closes }) => (closes[0] && closes[0].date > latest ? closes[0].date : latest), start);
  const dates = new Set([from, ...included.flatMap(({ closes }) => closes.map(({ date }) => date))]);
  let peak = { date: from, value: 0 };
  let fall: WorstFall['fall'] = null;
  for (const date of [...dates].filter((day) => day >= from).sort()) {
    // `closeOn` carries the last close over days without one.
    const value = included.reduce((sum, { units, closes }) => sum + units * (closeOn({ currency: HOME_CURRENCY, closes }, date) ?? 0), 0);
    if (value >= peak.value) peak = { date, value };
    const percent = ((peak.value - value) / peak.value) * 100;
    if (percent > (fall?.percent ?? 0)) fall = { percent, from: peak.date, to: date };
  }
  return {
    fall,
    covered: (valueOf(included) / valueOf(held)) * 100,
    tooShort: held.filter((holding) => !included.includes(holding)).map(({ symbol }) => symbol),
  };
}

const HOME_RISE = 0.1;

export interface CurrencySplit {
  /** Every currency but the home one, the largest first. Percents are of shares and cash together. */
  others: { currency: CurrencyCode; percent: number }[];
  /** All of them together. */
  percent: number;
  /** In home dollars, if the home currency rises 10% against all of them. Zero or less. */
  changeIfHomeRises: number;
}

/**
 * How much depends on exchange rates. It goes by the currency a price is quoted in, so a coin quoted in the
 * home currency counts as home. Overdrawn or missing cash counts as none. Null with nothing held.
 */
export function currencySplit(holdings: readonly { value: number; currency: CurrencyCode }[], cash: number | null): CurrencySplit | null {
  const held = largestFirst(holdings);
  const total = valueOf(held) + Math.max(moneyIn(cash), 0);
  if (total === 0) return null;
  const values = new Map<CurrencyCode, number>();
  for (const { value, currency } of held) if (currency !== HOME_CURRENCY) values.set(currency, (values.get(currency) ?? 0) + value);
  const others = largestFirst([...values].map(([currency, value]) => ({ currency, value })));
  const away = valueOf(others);
  return {
    others: others.map(({ currency, value }) => ({ currency, percent: (value / total) * 100 })),
    percent: (away / total) * 100,
    // The other currency then buys 1 ÷ 1.1 as many home dollars, a fall of 9.1%, not 10%.
    changeIfHomeRises: away === 0 ? 0 : away / (1 + HOME_RISE) - away,
  };
}

const MOST_MONTHS = 50 * 12;
/** Less than a cent is decimal arithmetic, not money. */
const HALF_CENT = 0.005;

export interface Withdrawals {
  shares: number;
  cash: number | null;
  /** Taken out at the start of each month, the first one now. */
  monthly: number;
  /** The shares' growth in percent a year, such as 5. */
  growth: number;
  /** How much the withdrawal rises, in percent a year. */
  prices: number;
  /** A fall in the shares before the first withdrawal, in percent, such as 30. */
  fall: number;
}

export interface HowLong {
  /** Withdrawals paid in full before the money runs out. Null if it pays for at least 50 years. */
  months: number | null;
  /** Withdrawals that cash alone pays for, after which shares are sold. Null if cash lasts 50 years. */
  cashMonths: number | null;
}

/**
 * How long shares and cash last, spending the cash first. Cash earns nothing here: its interest is small
 * beside the withdrawals, and leaving it out errs towards running out sooner.
 */
export function howLongItLasts({ shares, cash, monthly, growth, prices, fall }: Withdrawals): HowLong {
  if (!(monthly > 0)) return { months: null, cashMonths: null };
  const growthStep = monthlyStep(growth);
  const pricesStep = monthlyStep(prices);
  let cashLeft = moneyIn(cash);
  let sharesLeft = Math.max(moneyIn(shares), 0) * (1 - Math.min(Math.max(fall, 0), 100) / 100);
  if (cashLeft < 0) {
    // Overdrawn cash is owed, so shares pay it back first.
    sharesLeft = Math.max(sharesLeft + cashLeft, 0);
    cashLeft = 0;
  }
  let need = monthly;
  let cashMonths: number | null = null;
  for (let month = 0; month < MOST_MONTHS; month++) {
    const fromCash = Math.min(cashLeft, need);
    const fromShares = need - fromCash;
    if (fromShares > HALF_CENT) cashMonths ??= month;
    if (fromShares > sharesLeft + HALF_CENT) return { months: month, cashMonths };
    cashLeft -= fromCash;
    sharesLeft = Math.max(sharesLeft - fromShares, 0) * growthStep;
    need *= pricesStep;
  }
  return { months: null, cashMonths };
}

/** One month of a yearly percent. Twelve of them compound to exactly the yearly figure; a twelfth of it would not. */
const monthlyStep = (percent: number) => Math.max(1 + percent / 100, 0) ** (1 / 12);

/** A year of withdrawals as a percent of what there is. Null with nothing to draw on. */
export function withdrawalRate(total: number, monthly: number): number | null {
  return total > 0 ? ((monthly * 12) / total) * 100 : null;
}

const moneyIn = (amount: number | null) => (amount !== null && Number.isFinite(amount) ? amount : 0);

const valueOf = (items: readonly { value: number }[]) => items.reduce((sum, { value }) => sum + value, 0);

/** Drops anything worth nothing, or with no price to value it by. */
function largestFirst<T extends { value: number }>(items: readonly T[]): T[] {
  return items.filter(({ value }) => Number.isFinite(value) && value > 0).sort((a, b) => b.value - a.value);
}
