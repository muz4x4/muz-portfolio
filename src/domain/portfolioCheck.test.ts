import { describe, expect, it } from 'vitest';
import { addDays, isWeekend } from './dates';
import { concentration, currencySplit, howLongItLasts, movingTogether, withdrawalRate, worstFall } from './portfolioCheck';
import type { DailyClose, IsoDate } from './types';

/** A Wednesday. */
const TODAY = '2026-06-17';

describe('concentration', () => {
  it('puts the largest first and counts how many make up half', () => {
    const result = concentration([
      { symbol: 'DEMO1', value: 100 },
      { symbol: 'DEMO2', value: 400 },
      { symbol: 'DEMO3', value: 300 },
      { symbol: 'DEMO4', value: 200 },
      { symbol: 'DEMO5', value: 0 },
    ]);
    expect(result?.total).toBe(1000);
    expect(result?.holdings).toEqual([
      { symbol: 'DEMO2', percent: 40 },
      { symbol: 'DEMO3', percent: 30 },
      { symbol: 'DEMO4', percent: 20 },
      { symbol: 'DEMO1', percent: 10 },
    ]);
    expect(result).toMatchObject({ largest: 40, largestThree: 90, makingHalf: 2 });
  });
  it('counts exactly half as half', () => {
    expect(concentration([{ symbol: 'DEMO1', value: 500 }, { symbol: 'DEMO2', value: 300 }, { symbol: 'DEMO3', value: 200 }])?.makingHalf).toBe(1);
  });
  it('copes with a single holding', () => {
    expect(concentration([{ symbol: 'DEMO1', value: 50 }])).toMatchObject({ largest: 100, largestThree: 100, makingHalf: 1 });
  });
  it('has nothing to say about nothing', () => {
    expect(concentration([])).toBeNull();
    expect(concentration([{ symbol: 'DEMO1', value: 0 }, { symbol: 'DEMO2', value: NaN }])).toBeNull();
  });
});

/** Two price patterns that have nothing to do with each other: over four weeks their moves cancel out. */
const first = (week: number) => (week % 2 === 0 ? 1 : -1);
const second = (week: number) => (week % 4 < 2 ? 1 : -1);

/** Daily closes that move once a week, on Monday, by a small percent. */
function weekly(move: (week: number) => number, { weeks = 60, weekends = false, noise = 0 } = {}): DailyClose[] {
  const start = addDays('2026-06-15', -7 * weeks);
  let price = 100;
  return Array.from({ length: weeks * 7 + 3 }, (_, day) => {
    if (day % 7 === 0) price *= 1 + move(day / 7) / 100;
    const date = addDays(start, day);
    // A wild price on Sunday, which shares never see.
    return { date, close: isWeekend(date) ? price * (1 + noise * first(Math.floor(day / 7))) : price };
  }).filter(({ date }) => weekends || !isWeekend(date));
}

describe('movingTogether', () => {
  it('finds the largest group by value, not by number', () => {
    const result = movingTogether(
      [
        { symbol: 'DEMO1', value: 100, closes: weekly(first) },
        { symbol: 'DEMO2', value: 100, closes: weekly(first) },
        { symbol: 'DEMO3', value: 100, closes: weekly(first) },
        { symbol: 'DEMO4', value: 200, closes: weekly(second) },
        { symbol: 'DEMO5', value: 500, closes: weekly(second) },
      ],
      TODAY,
    );
    expect(result).toEqual({ symbols: ['DEMO5', 'DEMO4'], percent: 70, tooShort: [] });
  });
  it('lines up a coin with a share, whatever the coin did at the weekend', () => {
    const coin = weekly(first, { weekends: true, noise: 0.3 });
    const result = movingTogether([{ symbol: 'DEMO1', value: 50, closes: weekly(first) }, { symbol: 'DEMO2', value: 50, closes: coin }], TODAY);
    expect(result?.symbols).toHaveLength(2);
  });
  it('does not chain two that are unrelated through one in the middle', () => {
    // The middle one is related to each side by about 0.71, but the sides not at all, so a third joins at only 0.35.
    const middle = weekly((week) => first(week) + second(week));
    const result = movingTogether(
      [
        { symbol: 'DEMO1', value: 100, closes: weekly(first) },
        { symbol: 'DEMO2', value: 100, closes: middle },
        { symbol: 'DEMO3', value: 100, closes: weekly(second) },
      ],
      TODAY,
    );
    expect(result?.symbols).toHaveLength(2);
    expect(result?.symbols).toContain('DEMO2');
  });
  it('does not group opposites', () => {
    const opposite = weekly((week) => -first(week));
    expect(movingTogether([{ symbol: 'DEMO1', value: 1, closes: weekly(first) }, { symbol: 'DEMO2', value: 1, closes: opposite }], TODAY)?.symbols).toEqual([]);
  });
  it('names those with too little history, and still counts their value', () => {
    const holdings = [
      { symbol: 'DEMO1', value: 100, closes: weekly(first) },
      { symbol: 'DEMO2', value: 100, closes: weekly(first) },
      { symbol: 'DEMO3', value: 200, closes: weekly(first, { weeks: 20 }) },
    ];
    expect(movingTogether(holdings, TODAY)).toEqual({ symbols: ['DEMO1', 'DEMO2'], percent: 50, tooShort: ['DEMO3'] });
  });
  it('needs 26 weekly moves, and leaves out the week that has not ended', () => {
    const pair = (weeks: number) => ['DEMO1', 'DEMO2'].map((symbol) => ({ symbol, value: 1, closes: weekly(first, { weeks }) }));
    // 27 finished weeks have 26 moves between them.
    expect(movingTogether(pair(27), TODAY)?.symbols).toHaveLength(2);
    expect(movingTogether(pair(26), TODAY)).toBeNull();
  });
  it('looks back no more than 12 months', () => {
    // The same long ago, unrelated since.
    const changed = weekly((week) => (week < 80 ? first(week) : second(week)), { weeks: 140 });
    expect(movingTogether([{ symbol: 'DEMO1', value: 1, closes: weekly(first, { weeks: 140 }) }, { symbol: 'DEMO2', value: 1, closes: changed }], TODAY)?.symbols).toEqual([]);
  });
  it('treats a price that never moves as unrelated', () => {
    expect(movingTogether([{ symbol: 'DEMO1', value: 1, closes: weekly(() => 0) }, { symbol: 'DEMO2', value: 1, closes: weekly(() => 0) }], TODAY)?.symbols).toEqual([]);
  });
  it('is null when there are not two to compare', () => {
    expect(movingTogether([], TODAY)).toBeNull();
    expect(movingTogether([{ symbol: 'DEMO1', value: 1, closes: weekly(first) }, { symbol: 'DEMO2', value: 0, closes: weekly(first) }], TODAY)).toBeNull();
  });
});

const closes = (...entries: [IsoDate, number][]): DailyClose[] => entries.map(([date, close]) => ({ date, close }));

describe('worstFall', () => {
  it('finds the largest fall from a peak, not from the start', () => {
    const history = closes(['2025-06-10', 10], ['2025-09-01', 20], ['2025-10-01', 15], ['2025-12-01', 40], ['2026-02-02', 10], ['2026-05-01', 30]);
    expect(worstFall([{ symbol: 'DEMO1', units: 100, value: 3000, closes: history }], TODAY)).toEqual({
      fall: { percent: 75, from: '2025-12-01', to: '2026-02-02' },
      covered: 100,
      tooShort: [],
    });
  });
  it('adds holdings up, carrying the last close over days without one', () => {
    const share = closes(['2025-06-17', 10], ['2026-01-05', 5]);
    const coin = closes(['2025-06-17', 1], ['2026-01-03', 3], ['2026-01-04', 2], ['2026-01-06', 2]);
    // 100 × 10 + 1000 × 3 = 4,000 on the 3rd, then 100 × 5 + 1000 × 2 = 2,500 on the 5th.
    const result = worstFall([{ symbol: 'DEMO1', units: 100, value: 500, closes: share }, { symbol: 'DEMO2', units: 1000, value: 2000, closes: coin }], TODAY);
    expect(result?.fall).toEqual({ percent: 37.5, from: '2026-01-03', to: '2026-01-05' });
  });
  it('names a holding with less than the 12 months, and says how much is covered', () => {
    const long = closes(['2025-06-17', 10], ['2026-01-05', 8]);
    const short = closes(['2026-01-05', 10], ['2026-01-06', 1]);
    const result = worstFall(
      [
        { symbol: 'DEMO1', units: 100, value: 750, closes: long },
        { symbol: 'DEMO2', units: 100, value: 200, closes: short },
        { symbol: 'DEMO3', units: 100, value: 50, closes: [] },
      ],
      TODAY,
    );
    expect(result).toEqual({ fall: { percent: 20, from: '2025-06-17', to: '2026-01-05' }, covered: 75, tooShort: ['DEMO2', 'DEMO3'] });
  });
  it('starts when all have a price, so a late first close is never a rise', () => {
    const early = closes(['2025-06-17', 10], ['2025-06-18', 5], ['2025-06-20', 5]);
    const late = closes(['2025-06-20', 10], ['2025-06-23', 10]);
    expect(worstFall([{ symbol: 'DEMO1', units: 1, value: 5, closes: early }, { symbol: 'DEMO2', units: 1, value: 10, closes: late }], TODAY)?.fall).toBeNull();
  });
  it('ignores a fall from more than 12 months ago', () => {
    const history = closes(['2025-01-02', 100], ['2025-06-02', 10], ['2025-07-01', 11]);
    expect(worstFall([{ symbol: 'DEMO1', units: 1, value: 11, closes: history }], TODAY)).toEqual({ fall: null, covered: 100, tooShort: [] });
  });
  it('is null when nothing has enough history', () => {
    expect(worstFall([], TODAY)).toBeNull();
    expect(worstFall([{ symbol: 'DEMO1', units: 1, value: 1, closes: [] }], TODAY)).toBeNull();
  });
});

describe('currencySplit', () => {
  it('counts cash as home currency, and divides by 1.1', () => {
    const result = currencySplit([{ value: 5500, currency: 'USD' }, { value: 1100, currency: 'USD' }, { value: 2400, currency: 'AUD' }], 1000);
    expect(result?.others).toEqual([{ currency: 'USD', percent: 66 }]);
    expect(result?.percent).toBe(66);
    // 6,600 ÷ 1.1 = 6,000.
    expect(result?.changeIfHomeRises).toBeCloseTo(-600, 8);
  });
  it('has no change when all is in the home currency', () => {
    expect(currencySplit([{ value: 100, currency: 'AUD' }], 0)).toEqual({ others: [], percent: 0, changeIfHomeRises: 0 });
  });
  it('counts missing or overdrawn cash as none', () => {
    for (const cash of [null, -500]) expect(currencySplit([{ value: 100, currency: 'USD' }], cash)?.percent).toBe(100);
  });
  it('is null with nothing at all', () => expect(currencySplit([], 0)).toBeNull());
});

describe('howLongItLasts', () => {
  const plain = { shares: 0, cash: 0, monthly: 1000, growth: 0, prices: 0, fall: 0 };
  /** Months n, paid at the start of each, solve: money = monthly × (1 − v^n) ÷ (1 − v), with v one month's price rise over growth. */
  const closedForm = (money: number, monthly: number, growth: number, prices: number) => {
    const v = ((1 + prices / 100) / (1 + growth / 100)) ** (1 / 12);
    return Math.floor(Math.log(1 - (money * (1 - v)) / monthly) / Math.log(v));
  };

  it('spends cash first, then sells shares', () => {
    expect(howLongItLasts({ ...plain, shares: 12_000, cash: 6000 })).toEqual({ months: 18, cashMonths: 6 });
  });
  it('sells shares for the part of a month that cash cannot pay', () => {
    expect(howLongItLasts({ ...plain, shares: 1500, cash: 2500 })).toEqual({ months: 4, cashMonths: 2 });
  });
  it('agrees with the closed form', () => {
    // By hand: v = 1.05^(−1/12) = 0.995942; 1 − 100 × 0.0040576 = 0.594235; ln(0.594235) ÷ ln(0.995942) = 128.02.
    expect(howLongItLasts({ ...plain, shares: 100_000, growth: 5 }).months).toBe(128);
    for (const [growth, prices] of [[5, 0], [5, 3], [0, 3], [-4, 2], [8, 2.5]] as const) {
      expect(howLongItLasts({ ...plain, shares: 100_000, growth, prices }).months).toBe(closedForm(100_000, 1000, growth, prices));
    }
  });
  it('raises the withdrawal by the yearly rate over a whole year', () => {
    // At 100% a year, the 13 withdrawals from 1,000 to 2,000 add up to 1000 × (2^(13/12) − 1) ÷ (2^(1/12) − 1) = 18,817.
    expect(howLongItLasts({ ...plain, cash: 18_818, prices: 100 }).months).toBe(13);
    expect(howLongItLasts({ ...plain, cash: 18_816, prices: 100 }).months).toBe(12);
  });
  it('takes the fall from shares only', () => {
    expect(howLongItLasts({ ...plain, shares: 10_000, cash: 2000, fall: 50 })).toEqual({ months: 7, cashMonths: 2 });
  });
  it('is null when it is still there after 50 years', () => {
    expect(howLongItLasts({ ...plain, shares: 1_000_000, growth: 5 })).toEqual({ months: null, cashMonths: 0 });
    expect(howLongItLasts({ ...plain, cash: 1000, monthly: 0 })).toEqual({ months: null, cashMonths: null });
    expect(howLongItLasts({ ...plain, cash: 599_000 }).months).toBe(599);
  });
  it('repays overdrawn cash from shares first', () => {
    expect(howLongItLasts({ ...plain, shares: 5000, cash: -2000 })).toEqual({ months: 3, cashMonths: 0 });
  });
  it('copes with nothing, and with missing cash', () => {
    expect(howLongItLasts(plain)).toEqual({ months: 0, cashMonths: 0 });
    expect(howLongItLasts({ ...plain, shares: 1000, cash: -2000 })).toEqual({ months: 0, cashMonths: 0 });
    expect(howLongItLasts({ ...plain, shares: 3000, cash: null })).toEqual({ months: 3, cashMonths: 0 });
  });
  it('is not a month short because of decimal arithmetic', () => {
    expect(howLongItLasts({ ...plain, cash: 1.2, monthly: 0.1 }).months).toBe(12);
  });
});

describe('withdrawalRate', () => {
  it('is a year of withdrawals', () => expect(withdrawalRate(120_000, 1000)).toBe(10));
  it('is null with nothing to draw on', () => {
    expect(withdrawalRate(0, 1000)).toBeNull();
    expect(withdrawalRate(-5, 1000)).toBeNull();
  });
});
