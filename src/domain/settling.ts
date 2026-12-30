import { addDays, isWeekend } from './dates';
import type { DailyClose, IsoDate } from './types';

/**
 * A share that has just moved a lot is given time to settle: it isn't sold for two trading days after a big
 * drop, or bought for two after a big jump (owner, 31 December 2026).
 */
export interface BigMove {
  /** In %. Below zero for a drop. */
  percent: number;
  date: IsoDate;
  /** The first day it can be traded again. Public holidays aren't known, so one may make this a day early. */
  clearOn: IsoDate;
}

const DAYS_TO_SETTLE = 2;
/** Big means this many times the share's usual daily move, and never a move this small, in %. */
const TIMES_USUAL = 2;
const NEVER_BIG = 3;
/** How many days say what is usual. */
const USUAL_DAYS = 60;
const FEWEST_DAYS = 20;

/** The latest big drop and jump that haven't settled by `today`, in New York. Takes the days oldest first, ending with the price now. */
export function findBigMoves(days: readonly DailyClose[], today: IsoDate): { drop: BigMove | null; jump: BigMove | null } {
  const recent = days.slice(-USUAL_DAYS - DAYS_TO_SETTLE - 2);
  const moves = recent.slice(1).map(({ date, close }, index) => ({ date, percent: (close / (recent[index]?.close ?? close) - 1) * 100 }));
  const found: { drop: BigMove | null; jump: BigMove | null } = { drop: null, jump: null };
  moves.forEach(({ date, percent }, index) => {
    const clearOn = addTradingDays(date, DAYS_TO_SETTLE);
    if (clearOn <= today) return;
    // Judged by the days before it, so that a big move can't make itself look usual.
    const before = moves.slice(0, index);
    if (before.length < FEWEST_DAYS) return;
    const usual = Math.sqrt(before.reduce((sum, move) => sum + move.percent ** 2, 0) / before.length);
    if (Math.abs(percent) >= Math.max(NEVER_BIG, usual * TIMES_USUAL)) found[percent < 0 ? 'drop' : 'jump'] = { percent, date, clearOn };
  });
  return found;
}

function addTradingDays(date: IsoDate, count: number): IsoDate {
  let day = date;
  for (let left = count; left > 0; ) {
    day = addDays(day, 1);
    if (!isWeekend(day)) left -= 1;
  }
  return day;
}
