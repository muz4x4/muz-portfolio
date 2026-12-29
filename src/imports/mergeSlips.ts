import { isSameDeal, tidyReference, type Trade } from '../domain';
import { isSureMatch, type Ask, type Merged } from './importMatching';

/**
 * A slip fills the gap until the broker's own record arrives, so it never changes a trade that is
 * already here under the same reference. It outranks only one typed without a reference.
 */
export function mergeSlips(saved: readonly Trade[], incoming: readonly Trade[], ask: Ask): Merged<Trade> {
  const unchanged = new Set<string>();
  const replacements = new Map<string, Trade>();
  const isTaken = ({ id }: Trade) => unchanged.has(id) || replacements.has(id);
  const others: Trade[] = [];
  for (const trade of incoming) {
    const match = saved.find((other) => !isTaken(other) && isSameTrade(other, trade));
    if (match) unchanged.add(match.id);
    else others.push(trade);
  }

  let fresh: Trade[] = [];
  for (const trade of others) {
    const twin = saved.find((other) => other.side !== 'opening' && !isTaken(other) && isSureMatch(other, trade));
    if (!twin) fresh.push(trade);
    else if (tidyReference(twin.reference) === '') replacements.set(twin.id, { ...trade, id: twin.id });
    // Alike in everything but the reference: one character misread, or two orders the broker filled the same way.
    else if (ask({ id: `slip ${twin.id} ${trade.id}`, kind: 'slip-again', saved: twin, incoming: trade })) unchanged.add(twin.id);
    else fresh.push(trade);
  }

  for (const opening of saved.filter(({ side }) => side === 'opening')) {
    const inside = fresh.filter((trade) => trade.instrumentId === opening.instrumentId && trade.date <= opening.date);
    if (inside.length > 0 && ask({ id: `in-opening ${opening.id}`, kind: 'in-opening', saved: opening, incoming: inside })) fresh = fresh.filter((trade) => !inside.includes(trade));
  }
  return { records: [...saved.map((trade) => replacements.get(trade.id) ?? trade), ...fresh], unchanged };
}

/** Whether the broker's reference, whole or as a statement's short code, shows that these are one trade. */
function isSameTrade(a: Trade, b: Trade): boolean {
  const reference = tidyReference(a.reference);
  return (reference !== '' && reference === tidyReference(b.reference)) || isSameDeal(a, b, a.instrumentId === b.instrumentId);
}
