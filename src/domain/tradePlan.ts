import type { PriceSignal } from './priceSignal';
import type { BigMove } from './settling';
import type { Instrument } from './types';

/**
 * Works out which shares to sell to raise an amount of cash, or to buy with it. Only a calculator:
 * nothing here is a trade until the user makes it with their broker.
 *
 * `rankShares` does the slow part once. `planTrades` then runs on every move of the slider.
 */
export type PlanSide = 'sell' | 'buy';

/** A share the user holds, with everything known about it now. */
export interface PlanShare {
  instrument: Instrument;
  units: number;
  /** For one unit, in its own currency and in the home currency. */
  price: number;
  priceHome: number;
  /** Null when there is too little history, so it gets its plain part. */
  signal: PriceSignal | null;
  /** How far the price is from the average paid, and from the last sale, in %. Only told to the user, and never used to choose. */
  sincePaid: number | null;
  sinceSold: number | null;
  /** Moves too big and too recent to trade on. A drop stops a sale, and a jump a purchase. */
  drop: BigMove | null;
  jump: BigMove | null;
}

export interface RankedShare extends PlanShare {
  value: number;
  /** From −1 to 1. Above zero, it takes more than its plain part of the amount. */
  lean: number;
  /** Its value, moved by its lean. Amounts are split in proportion to this. */
  weight: number;
}

export interface PlannedTrade {
  share: RankedShare;
  units: number;
  totalHome: number;
  /** True when it would have taken more, but for `HOLDING_LIMIT`. */
  isLimited: boolean;
}

export interface TradePlan {
  /** Largest total first. */
  trades: PlannedTrade[];
  totalHome: number;
  /** What whole shares can't make up. Never below zero, so buying never costs more than the amount. */
  leftOver: number;
}

/** The smallest trade worth making (owner, 31 December 2026). */
export const SMALLEST_TRADE = 500;
/** Up to this amount, at most `FEW` trades (owner, 31 December 2026). */
const FEW_UP_TO = 10_000;
const FEW = 3;
/** Above it, one more share for each of these. */
const NEXT_SHARE_EACH = 5_000;
/** The most of one holding to sell or add, where that needs no more trades than the amount allows. */
export const HOLDING_LIMIT = 0.25;
/** Fewer trades matter more than the limit above, but no holding goes almost whole while others can still join (owner, 31 December 2026). */
const MOST_OF_ONE = 0.75;
/** Once every share is in, each can go this far past its plain part. */
const LIMIT_ROOM = 1.5;
/** Left alone if smaller, so the units don't jump about for the sake of a few dollars. */
const SMALL_CHANGE = 10;
/** A plan this near the amount is kept. One further off is set against others. */
const SMALL_GAP = 50;
const CLOSE_ENOUGH = 0.05;

/** The move that keeps a share out of a plan until it has settled. */
export function settlingMove(side: PlanSide, { drop, jump }: Pick<PlanShare, 'drop' | 'jump'>): BigMove | null {
  return side === 'sell' ? drop : jump;
}

/** The shares in the order they join a plan, without any that are settling. Do this once for each side, then plan as often as you like. */
export function rankShares(side: PlanSide, shares: readonly PlanShare[]): RankedShare[] {
  return shares
    .filter((share) => share.units > 0 && share.priceHome > 0 && settlingMove(side, share) === null)
    .map((share) => {
      const value = share.units * share.priceHome;
      const lean = leanOf(side, share.signal);
      return { ...share, value, lean, weight: value * 2 ** lean };
    })
    // Twice the lean, because with only a few trades the choice of shares matters more than their size.
    .sort((a, b) => b.weight * 2 ** b.lean - a.weight * 2 ** a.lean || a.instrument.id.localeCompare(b.instrument.id));
}

/**
 * Overbought shares are sold first and oversold ones bought first, but the long trend counts for as much. On past
 * prices the trend helped a little, and overbought and oversold alone didn't (docs/screens.md, Cash and shares).
 */
function leanOf(side: PlanSide, signal: PriceSignal | null): number {
  if (!signal) return 0;
  const trend = { rise: 1, neither: 0, fall: -1 }[signal.trend?.direction ?? 'neither'];
  const toSell = signal.stretch - trend;
  return Math.min(1, Math.max(-1, side === 'sell' ? toSell : -toSell));
}

export function planTrades(side: PlanSide, ranked: readonly RankedShare[], amount: number): TradePlan {
  if (amount <= 0) return { trades: [], totalHome: 0, leftOver: 0 };
  const affordable = ranked.filter(({ priceHome, value }) => priceHome <= amount || (side === 'sell' && value <= amount));
  let best = planFrom(side, affordable, amount, 0);
  const isClose = ({ leftOver }: TradePlan) => leftOver <= Math.max(SMALL_GAP, amount * CLOSE_ENOUGH);
  if (isClose(best)) return best;
  // Dear shares may not divide into a small amount. Another trade, or a different share, often does.
  const others = [
    ...(best.trades.length < FEW ? [() => planFrom(side, affordable, amount, 1)] : []),
    ...best.trades.slice(0, FEW).map(({ share: left }) => () => planFrom(side, affordable.filter((each) => each !== left), amount, 0)),
  ];
  for (const other of others) {
    const plan = other();
    if (plan.leftOver < best.leftOver) best = plan;
    if (isClose(best)) break;
  }
  return best;
}

function planFrom(side: PlanSide, shares: readonly RankedShare[], amount: number, extra: number): TradePlan {
  let pool = shares;
  for (;;) {
    const { chosen, limit } = choose(pool, amount, limitWithAllIn(side, amount / valueOf(pool)), extra);
    const targets = splitByWeight(chosen, amount, limit);
    // A trade too small to bother with, or for less than one share, makes way for the next share in line.
    const misfit = smallestOf(chosen, targets, ({ priceHome }, target) => target < Math.max(SMALLEST_TRADE, priceHome));
    const others = pool.filter((each) => each !== misfit);
    const canSpare = side === 'buy' ? others.length > 0 : valueOf(others) >= amount;
    if (!misfit || !canSpare) return inWholeUnits(side, chosen, targets, amount, limit);
    pool = others;
  }
}

/**
 * Few shares for a small amount, and more for a larger one. Within that count it takes little of each if it can, and
 * more of each if it can't. Only when the holdings are too small for the amount does it go over the count.
 */
function choose(pool: readonly RankedShare[], amount: number, wholeLimit: number, extra: number): { chosen: readonly RankedShare[]; limit: number } {
  const wanted = extra + (amount <= FEW_UP_TO ? Math.ceil((amount * FEW) / FEW_UP_TO) : FEW + Math.floor((amount - FEW_UP_TO) / NEXT_SHARE_EACH));
  const usable = pool.filter(({ value }) => value * MOST_OF_ONE >= SMALLEST_TRADE);
  const most = Math.max(wanted, FEW);
  for (let count = wanted; count <= most && count < usable.length; count += 1) {
    const chosen = usable.slice(0, count);
    if (valueOf(chosen) * HOLDING_LIMIT >= amount) return { chosen, limit: HOLDING_LIMIT };
  }
  for (let count = most; count < usable.length; count += 1) {
    const chosen = coverWith(usable, count, amount / MOST_OF_ONE);
    if (chosen) return { chosen, limit: Math.min(MOST_OF_ONE, Math.max(HOLDING_LIMIT, (amount / valueOf(chosen)) * LIMIT_ROOM)) };
  }
  // Every share that is large enough is in. The rest join only if they are needed.
  return { chosen: valueOf(usable) * MOST_OF_ONE >= amount ? usable : pool, limit: wholeLimit };
}

/** The first shares in line that are worth enough together. A larger one further back takes the smallest one's place only if it must. */
function coverWith(usable: readonly RankedShare[], count: number, value: number): readonly RankedShare[] | null {
  let chosen = usable.slice(0, count);
  for (const next of usable.slice(count)) {
    if (valueOf(chosen) >= value) break;
    const smallest = chosen.reduce((least, each) => (each.value < least.value ? each : least));
    if (next.value > smallest.value) chosen = [...chosen.filter((each) => each !== smallest), next];
  }
  return valueOf(chosen) >= value ? chosen : null;
}

/** The limit once every share is in. It rises with the amount, until selling everything sells all of each. */
function limitWithAllIn(side: PlanSide, fraction: number): number {
  const limit = Math.max(HOLDING_LIMIT, fraction * LIMIT_ROOM);
  return side === 'sell' ? Math.min(1, limit) : limit;
}

/** Splits the amount by weight. Whatever one share can't take, because of its limit, goes to the rest. */
function splitByWeight(chosen: readonly RankedShare[], amount: number, limit: number): number[] {
  const targets = chosen.map(() => 0);
  let open = chosen.map((_, index) => index);
  let left = amount;
  while (open.length > 0) {
    const perWeight = left / open.reduce((sum, index) => sum + (chosen[index]?.weight ?? 0), 0);
    const full = open.filter((index) => { const each = chosen[index]; return each && each.weight * perWeight >= each.value * limit; });
    for (const index of full.length > 0 ? full : open) {
      const each = chosen[index];
      if (!each) continue;
      targets[index] = full.length > 0 ? each.value * limit : each.weight * perWeight;
      left -= targets[index] ?? 0;
    }
    if (full.length === 0) break;
    open = open.filter((index) => !full.includes(index));
  }
  return targets;
}

function inWholeUnits(side: PlanSide, chosen: readonly RankedShare[], targets: readonly number[], amount: number, limit: number): TradePlan {
  // Rounding may take a holding one unit past its limit, and no further.
  const most = chosen.map(({ units }) => (side === 'sell' ? Math.min(units, Math.ceil(units * limit)) : Math.ceil(units * limit)));
  const prices = chosen.map(({ priceHome }) => priceHome);
  // Part of a share can only go when all of that holding does.
  const units = chosen.map((each, index) => {
    const target = targets[index] ?? 0;
    return side === 'sell' && target >= each.value * (1 - 1e-9) ? each.units : Math.floor(target / each.priceHome + 1e-9);
  });
  let left = amount - units.reduce((sum, count, index) => sum + count * (prices[index] ?? 0), 0);

  const add = (index: number, count: number): void => {
    units[index] = (units[index] ?? 0) + count;
    left -= count * (prices[index] ?? 0);
  };
  const roomFor = (index: number, money: number): number =>
    Math.max(0, Math.floor(Math.min(money / (prices[index] ?? Infinity) + 1e-9, (most[index] ?? 0) - (units[index] ?? 0))));

  // One more of whichever fell furthest short of its target, then as many of the cheapest as fit.
  const shortfall = (index: number) => (targets[index] ?? 0) - (units[index] ?? 0) * (prices[index] ?? 0);
  const order = chosen.map((_, index) => index).sort((a, b) => shortfall(b) - shortfall(a));
  for (const index of order) if (roomFor(index, left) > 0) add(index, 1);
  for (const index of order.sort((a, b) => (prices[a] ?? 0) - (prices[b] ?? 0))) add(index, roomFor(index, left));
  if (left > SMALL_CHANGE) swapOne();

  /** Gives up one share for as many of another as fit, if that comes closer to the amount. */
  function swapOne(): void {
    let best = { from: -1, to: -1, count: 0, left };
    for (const from of order) {
      const price = prices[from] ?? 0;
      if (((units[from] ?? 0) - 1) * price < SMALLEST_TRADE) continue;
      for (const to of order) {
        if (to === from) continue;
        const count = roomFor(to, left + price);
        const leftThen = left + price - count * (prices[to] ?? 0);
        if (leftThen < best.left - 0.005) best = { from, to, count, left: leftThen };
      }
    }
    if (best.count === 0) return;
    add(best.from, -1);
    add(best.to, best.count);
  }

  const trades = chosen
    .map((each, index) => ({
      share: each,
      units: units[index] ?? 0,
      totalHome: (units[index] ?? 0) * each.priceHome,
      isLimited: limit === HOLDING_LIMIT && (targets[index] ?? 0) >= each.value * limit * (1 - 1e-9),
    }))
    .filter((trade) => trade.units > 0)
    .sort((a, b) => b.totalHome - a.totalHome || a.share.instrument.id.localeCompare(b.share.instrument.id));
  const totalHome = trades.reduce((sum, trade) => sum + trade.totalHome, 0);
  return { trades, totalHome, leftOver: Math.max(0, amount - totalHome) };
}

/** The most a plan can come to: everything held, or all the cash. */
export function valueOf(shares: readonly Pick<RankedShare, 'value'>[]): number {
  return shares.reduce((sum, { value }) => sum + value, 0);
}

function smallestOf(chosen: readonly RankedShare[], targets: readonly number[], isWanted: (each: RankedShare, target: number) => boolean): RankedShare | null {
  let smallest: { each: RankedShare; target: number } | null = null;
  chosen.forEach((each, index) => {
    const target = targets[index] ?? 0;
    if (isWanted(each, target) && (!smallest || target < smallest.target)) smallest = { each, target };
  });
  return (smallest as { each: RankedShare } | null)?.each ?? null;
}
