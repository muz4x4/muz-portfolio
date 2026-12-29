import { isDealCode, isSameDeal, type Trade } from '../domain';
import type { ImportContents } from './importContents';
import { daysApart, isYahoos, NEAR_DAYS, SAME_DAY, type Ask, type Merged } from './importMatching';

/**
 * A trade from the broker has the final word over one the user typed or read from a photo.
 * Its reference settles which is which. Without that, the stock, day, units and money do.
 * A statement outranks what was typed too, but gives way to the broker's other files.
 */
export function mergeTrades(saved: readonly Trade[], incoming: readonly Trade[], source: ImportContents['source'] | 'statement', ask: Ask): Merged<Trade> {
  const replacements = new Map<string, Trade>();
  const dropped = new Set<string>();
  const unmatched: Trade[] = [];
  const matched = new Set<Trade>();
  const unchanged = new Set<string>();

  const byKey = new Map<string, Trade>();
  for (const trade of saved) for (const key of keysOf(trade)) byKey.set(key, trade);

  for (const trade of incoming) {
    const match = keysOf(trade).map((key) => byKey.get(key)).find((found) => found !== undefined)
      ?? saved.find((other) => !matched.has(other) && isSameDeal(other, trade, other.instrumentId === trade.instrumentId));
    if (match) matched.add(match);
    if (!match) unmatched.push(trade);
    // Even an exact short copy gains the full reference, or the next statement could not be told from another trade.
    else if (isRoundedCopy(match, trade)) replacements.set(match.id, { ...trade, id: match.id });
    // Yahoo's copy of a trade never outranks what the broker's file has already settled, and nor does a statement's.
    else if (hasSameValues(match, trade) || (source === 'yahoo' && match.reference !== null) || (source === 'statement' && isSettled(match))) unchanged.add(match.id);
    else if (match.source === 'typed' || ask({ id: `changed ${match.id}`, kind: 'changed-trade', saved: match, incoming: trade })) {
      replacements.set(match.id, { ...trade, id: match.id });
    } else unchanged.add(match.id);
  }

  // Whatever has the broker's own reference is settled. The rest may be a file's trade in other words.
  const incomingKeys = new Set(incoming.flatMap(keysOf));
  const loose = saved.filter((trade) => trade.side !== 'opening' && !matched.has(trade) && !keysOf(trade).some((key) => incomingKeys.has(key))
    && (source === 'yahoo' || !(trade.source === 'file' && trade.reference !== null)));
  const taken = new Set<Trade>();
  const settle = (trade: Trade, match: Trade) => {
    taken.add(match);
    // The broker's record outranks Yahoo's, so Yahoo's copy of it is simply left out.
    if (source === 'yahoo') unchanged.add(trade.id);
    else replacements.set(trade.id, { ...match, id: trade.id });
  };
  const unsure: Trade[] = [];
  for (const trade of loose) {
    const match = closest(trade, unmatched.filter((other) => !taken.has(other) && isSureMatch(trade, other)));
    if (match) settle(trade, match);
    // Yahoo's leftovers get one question between them, not one each.
    else if (source === 'yahoo' || !isYahoos(trade)) unsure.push(trade);
  }
  for (const trade of unsure) {
    const match = closest(trade, unmatched.filter((other) => !taken.has(other) && isPossibleMatch(trade, other)));
    if (match && ask({ id: `same ${trade.id} ${match.id}`, kind: 'same-trade', saved: trade, incoming: match })) settle(trade, match);
  }
  let fresh = unmatched.filter((trade) => !taken.has(trade));

  for (const opening of saved.filter((trade) => trade.side === 'opening')) {
    if (source === 'statement') {
      // One day's trades can't stand in for the whole position, only be part of it.
      const inside = fresh.filter((trade) => trade.instrumentId === opening.instrumentId && trade.date <= opening.date);
      if (inside.length > 0 && ask({ id: `in-opening ${opening.id}`, kind: 'in-opening', saved: opening, incoming: inside })) fresh = fresh.filter((trade) => !inside.includes(trade));
      continue;
    }
    const counted = countedInOpening(opening, fresh);
    if (counted.length === 0) continue;
    if (ask({ id: `opening ${opening.id}`, kind: 'opening', saved: opening, incoming: counted })) dropped.add(opening.id);
    else fresh = fresh.filter((trade) => !counted.includes(trade));
  }

  return {
    records: [...saved.filter((trade) => !dropped.has(trade.id)).map((trade) => replacements.get(trade.id) ?? trade), ...fresh],
    unchanged,
  };
}

/** The file's trades that a typed "Already hold" probably includes: same stock, or the same units under another ticker. */
function countedInOpening(opening: Trade, trades: readonly Trade[]): Trade[] {
  const before = trades.filter((trade) => trade.date <= opening.date);
  const own = before.filter((trade) => trade.instrumentId === opening.instrumentId);
  if (own.length > 0) return own;
  const units = new Map<string, number>();
  for (const { instrumentId, side, units: count } of before) units.set(instrumentId, (units.get(instrumentId) ?? 0) + (side === 'sell' ? -count : count));
  const [same, another] = [...units].filter(([, held]) => Math.abs(held - opening.units) < 1e-6).map(([id]) => id);
  return same === undefined || another !== undefined ? [] : before.filter((trade) => trade.instrumentId === same);
}

/** Loaded from the broker's own history, which nothing outranks. */
function isSettled({ source, reference }: Trade): boolean {
  return source === 'file' && reference !== null && !isDealCode(reference);
}

/** A statement's record of the same trade, right but for its price, which a statement rounds to the cent. */
function isRoundedCopy(saved: Trade, trade: Trade): boolean {
  return isDealCode(saved.reference) && trade.reference !== null && !isDealCode(trade.reference) && hasSameValues({ ...saved, priceEach: trade.priceEach }, trade);
}

/** What identifies a trade for certain. An edited trade keeps its id, and a slip shares its broker's reference. */
function keysOf(trade: Trade): string[] {
  const reference = trade.reference?.trim().toUpperCase();
  return [`id ${trade.id}`, ...(reference ? [`reference ${reference}`] : [])];
}

function hasSameValues(a: Trade, b: Trade): boolean {
  return a.instrumentId === b.instrumentId && a.side === b.side && a.date === b.date && a.units === b.units
    && Math.abs(a.totalHome - b.totalHome) < 0.005 && (a.priceEach === b.priceEach || isClose(a.priceEach, b.priceEach, 1e-6));
}

function isSureMatch(a: Trade, b: Trade): boolean {
  return a.instrumentId === b.instrumentId && a.side === b.side && a.units === b.units && daysApart(a, b) <= SAME_DAY
    && (isClose(a.priceEach, b.priceEach, 0.005) || isClose(a.totalHome, b.totalHome, 0.03));
}

/** The same trade with something mistyped, or under another ticker. */
function isPossibleMatch(a: Trade, b: Trade): boolean {
  if (a.side !== b.side) return false;
  const isSameMoney = isClose(a.totalHome, b.totalHome, 0.03);
  if (a.instrumentId !== b.instrumentId) return a.units === b.units && daysApart(a, b) <= SAME_DAY && isSameMoney;
  return (a.units === b.units && daysApart(a, b) <= NEAR_DAYS) || (daysApart(a, b) <= SAME_DAY && isSameMoney);
}

function closest(trade: Trade, candidates: readonly Trade[]): Trade | null {
  const distance = (other: Trade) => daysApart(trade, other) + Math.abs(other.totalHome - trade.totalHome) / (trade.totalHome || 1);
  return candidates.reduce<Trade | null>((best, other) => (best === null || distance(other) < distance(best) ? other : best), null);
}

function isClose(a: number | null, b: number | null, share: number): boolean {
  return a !== null && b !== null && Math.abs(a - b) <= share * Math.max(Math.abs(a), Math.abs(b));
}
