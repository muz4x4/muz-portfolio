import { addDays } from './dates';
import { SPLIT_GAP_DAYS, splitRatio, splitsOf, unitsNow } from './splits';
import type { IsoDate, StockSplit, Trade } from './types';

/**
 * A broker's own record of a split: everything sold in the old units, and bought back in the new ones for
 * the same money. It is found among the trades each time and never saved, so it makes no difference
 * whether the split or the broker's file came first.
 */
export interface SplitRecord {
  sells: Trade[];
  buys: Trade[];
}

/** The parts of the money that may differ: fees, and an exchange rate that moved between the two. */
const SAME_MONEY = 0.05;
const DUST = 1e-9;

/**
 * Pairs where everything held was sold, and something bought back within days for about the same money.
 * The trades are one stock's, just as they were made, and `ownSplits` are the ones already dealt with.
 * `splitDay` is when the new units began, if that is known. Otherwise it is the day of the sale.
 */
export function findRebuys(trades: readonly Trade[], ownSplits: readonly StockSplit[], splitDay?: IsoDate): SplitRecord[] {
  const buys = groupsOf(trades.filter(({ side }) => side === 'buy'));
  if (buys.length === 0) return [];
  return groupsOf(trades.filter(({ side }) => side === 'sell')).flatMap((sells) => {
    const date = recordDay({ sells });
    const near = buys.filter(([buy]) => buy && addDays(buy.date, SPLIT_GAP_DAYS) >= date && buy.date <= addDays(date, SPLIT_GAP_DAYS));
    return near.map((bought) => ({ sells, buys: bought })).filter((record) => isSameMoney(record) && isEverything(record, trades, ownSplits, splitDay ?? date));
  });
}

/** The day the broker sold the old units. */
export function recordDay({ sells }: Pick<SplitRecord, 'sells'>): IsoDate {
  return sells[0]?.date ?? '';
}

/** One position can come back as several rows, so a day's trades count together as well as one by one. */
function groupsOf(trades: readonly Trade[]): Trade[][] {
  const days = new Map<string, Trade[]>();
  for (const trade of trades) days.set(trade.date, [...(days.get(trade.date) ?? []), trade]);
  return [...days.values()].flatMap((day) => (day.length === 1 ? [day] : [day, ...day.map((trade) => [trade])]));
}

function isSameMoney({ sells, buys }: SplitRecord): boolean {
  const [sold, bought] = [moneyOf(sells), moneyOf(buys)];
  // Part of a unit is paid out in cash, and after a reverse split one unit can be much of the holding.
  const oneUnitEach = (bought / unitsOf(buys)) * buys.length;
  return Math.abs(sold - bought) <= Math.max(sold, bought) * SAME_MONEY + oneUnitEach;
}

/**
 * Whether the sale took all that was held when the new units began. That day decides which units every other
 * trade is in, so it must decide it here too, or more could be sold than is held.
 */
function isEverything({ sells, buys }: SplitRecord, trades: readonly Trade[], ownSplits: readonly StockSplit[], splitDay: IsoDate): boolean {
  const soFar = ownSplits.filter(({ date }) => date < splitDay);
  const held = trades.reduce((sum, trade) => {
    if (sells.includes(trade) || buys.includes(trade) || trade.date >= splitDay) return sum;
    return sum + (trade.side === 'sell' ? -1 : 1) * unitsNow(trade.units, trade.date, soFar);
  }, 0);
  return Math.abs(held - unitsOf(sells)) < 1e-6;
}

/** Whether so many units became so many more, or fewer. Each new row may be rounded to a whole unit. */
export function isInRatio({ sells, buys }: SplitRecord, ratio: number): boolean {
  return Math.abs(unitsOf(buys) - unitsOf(sells) * ratio) < buys.length;
}

/** The broker's own record of a split the user has added, if there is one. */
export function recordOf(split: StockSplit, trades: readonly Trade[], ownSplits: readonly StockSplit[]): SplitRecord | null {
  const start = addDays(split.date, -SPLIT_GAP_DAYS);
  const end = addDays(split.date, SPLIT_GAP_DAYS);
  if (!trades.some(({ side, date }) => side === 'sell' && date >= start && date <= end)) return null;
  const earlier = ownSplits.filter(({ date }) => date < split.date);
  const found = findRebuys(withoutRecords(trades, earlier), earlier, split.date).filter((record) =>
    [...record.sells, ...record.buys].every(({ date }) => date >= start && date <= end) && isInRatio(record, splitRatio(split)));
  // Rows split between several trades belong together, so the pair with the most of them is the whole record.
  return found.reduce<SplitRecord | null>((best, record) => (best === null || record.sells.length + record.buys.length > best.sells.length + best.buys.length ? record : best), null);
}

/** Starts the id of what a split left over, which is no trade of its own. */
const LEFT_OVER = 'left-over:';

export function isLeftOver({ id }: Pick<Trade, 'id'>): boolean {
  return id.startsWith(LEFT_OVER);
}

/**
 * What the broker's record leaves once the split is taken out: usually nothing, or part of a unit paid out
 * in cash. It is counted as a small sale (or buy), so that units and money still add up to the cent.
 */
export function leftOver(split: StockSplit, { sells, buys }: SplitRecord): Trade | null {
  const units = unitsOf(sells) * splitRatio(split) - unitsOf(buys);
  const money = moneyOf(sells) - moneyOf(buys);
  if (Math.abs(units) < DUST && Math.abs(money) < 0.005) return null;
  const isSale = units > -DUST;
  const count = Math.abs(units) < DUST ? 0 : Math.abs(units);
  const own = ownMoneyOf(sells) === null || ownMoneyOf(buys) === null ? null : (ownMoneyOf(sells) ?? 0) - (ownMoneyOf(buys) ?? 0);
  return {
    id: `${LEFT_OVER}${split.id}`, instrumentId: split.instrumentId, side: isSale ? 'sell' : 'buy', units: count,
    priceEach: own === null || count === 0 ? null : (isSale ? own : -own) / count, totalHome: isSale ? money : -money,
    // First on its day, before any trade in the new units.
    date: split.date, reference: null, source: 'file', enteredAt: 0,
  };
}

/** One stock's trades with the broker's records of its splits taken out, still in the units of their own day. */
export function withoutRecords(trades: readonly Trade[], ownSplits: readonly StockSplit[]): readonly Trade[] {
  let settled = trades;
  for (const split of ownSplits) {
    const record = recordOf(split, trades, ownSplits);
    if (!record) continue;
    const taken = new Set([...record.sells, ...record.buys].map(({ id }) => id));
    const rest = leftOver(split, record);
    settled = [...settled.filter(({ id }) => !taken.has(id)), ...(rest ? [rest] : [])];
  }
  return settled;
}

/**
 * Trades as if every split had already happened when they were made. A broker's own record of a split is
 * left out, because it would count the split twice and look like a real sale.
 */
export function inUnitsNow(trades: readonly Trade[], splits: readonly StockSplit[]): Trade[] {
  if (splits.length === 0) return [...trades];
  const stocks = new Set(splits.map(({ instrumentId }) => instrumentId));
  const others = trades.filter(({ instrumentId }) => !stocks.has(instrumentId));
  return [...stocks].reduce<Trade[]>((all, id) => {
    const ownSplits = splitsOf(splits, id);
    return all.concat(withoutRecords(trades.filter(({ instrumentId }) => instrumentId === id), ownSplits).map((trade) => inUnitsOf(trade, ownSplits)));
  }, others);
}

function inUnitsOf(trade: Trade, ownSplits: readonly StockSplit[]): Trade {
  const units = unitsNow(trade.units, trade.date, ownSplits);
  return units === trade.units ? trade : { ...trade, units, priceEach: trade.priceEach === null ? null : (trade.priceEach * trade.units) / units };
}

function unitsOf(trades: readonly Trade[]): number {
  return trades.reduce((sum, { units }) => sum + units, 0);
}

function moneyOf(trades: readonly Trade[]): number {
  return trades.reduce((sum, { totalHome }) => sum + totalHome, 0);
}

function ownMoneyOf(trades: readonly Trade[]): number | null {
  return trades.reduce<number | null>((sum, { units, priceEach }) => (sum === null || priceEach === null ? null : sum + units * priceEach), 0);
}
