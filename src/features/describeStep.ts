import { isOverride, type Portfolio, type StockSplit, type Trade } from '../domain';
import { formatCash, formatMoney, formatUnits, MASK } from '../ui';
import { describeSplit } from './describeSplit';

const MOST_LINES = 3;
const DONE = { buy: 'Bought', sell: 'Sold', opening: 'Already held' };

/** One change in plain words, worked out from the data just before and just after it. */
export function describeStep(before: Portfolio, after: Portfolio, isHidden: boolean): string {
  const symbolOf = ({ instrumentId }: Trade | StockSplit) => (after.instruments[instrumentId] ?? before.instruments[instrumentId])?.symbol ?? '';
  const units = (trade: Trade) => (isHidden ? MASK : formatUnits(trade.units));
  const name = (trade: Trade) => `${DONE[trade.side]} ${units(trade)} ${symbolOf(trade)}`;
  const trades = compare(before.trades, after.trades);
  const splits = compare(before.splits, after.splits);
  const movements = compare(before.movements, after.movements);

  const lines = [
    ...several(trades.added, 'trades added', (trade) => `Added: ${name(trade)}`),
    ...several(trades.changed, 'trades changed', ([was, now]) => (was.units === now.units ? `Changed: ${name(now)}` : `Changed: ${name(was)}, now ${units(now)}`)),
    ...several(trades.removed, 'trades deleted', (trade) => `Deleted: ${name(trade)}`),
    ...several(splits.added, 'splits added', (split) => `Added: ${symbolOf(split)} ${describeSplit(split)}`),
    ...several(splits.removed, 'splits deleted', (split) => `Deleted: ${symbolOf(split)} ${describeSplit(split)}`),
    ...several(movements.added, 'cash lines added', ({ amount }) => `Added money in or out: ${formatMoney(amount, { decimals: 2, isHidden })}`),
    ...several(movements.changed, 'cash lines changed', ([, { amount }]) => `Changed money in or out: ${formatMoney(amount, { decimals: 2, isHidden })}`),
    ...several(movements.removed, 'cash lines deleted', ({ amount }) => `Deleted money in or out: ${formatMoney(amount, { decimals: 2, isHidden })}`),
  ];

  const cash = compare(before.cashEntries, after.cashEntries);
  const [set] = cash.added;
  if (set) lines.push(`${isOverride(set) ? 'Your own cash figure' : 'Cash'} set to ${formatCash(set.balance, { isHidden })}`);
  else if (cash.removed.length > 0) lines.push('Your own cash figure turned off');

  if (before.watchlist !== after.watchlist) {
    const symbol = (id: string) => (after.instruments[id] ?? before.instruments[id])?.symbol ?? '';
    const added = after.watchlist.filter((id) => !before.watchlist.includes(id)).map(symbol);
    const removed = before.watchlist.filter((id) => !after.watchlist.includes(id)).map(symbol);
    if (added.length > 0) lines.push(`Watching ${added.join(', ')}`);
    if (removed.length > 0) lines.push(`Stopped watching ${removed.join(', ')}`);
    if (added.length + removed.length === 0) lines.push('Watchlist put in a new order');
  }
  const priced = Object.keys(after.typedPrices).filter((id) => after.typedPrices[id] !== before.typedPrices[id]);
  if (priced.length > 0) lines.push(`Price typed for ${priced.map((id) => after.instruments[id]?.symbol).join(', ')}`);

  if (lines.length === 0) return 'Details updated';
  return lines.length <= MOST_LINES ? lines.join('. ') : `${lines.slice(0, MOST_LINES).join('. ')}, and more`;
}

/** One is named, and more are only counted. */
function several<T>(items: readonly T[], what: string, describe: (item: T) => string): string[] {
  const [only] = items;
  if (only === undefined) return [];
  return [items.length === 1 ? describe(only) : `${items.length} ${what}`];
}

/** An untouched record is still the very same object. */
function compare<T extends { id: string }>(before: readonly T[], after: readonly T[]) {
  const was = new Map(before.map((record) => [record.id, record]));
  const now = new Set(after.map(({ id }) => id));
  return {
    added: after.filter(({ id }) => !was.has(id)),
    changed: after.flatMap((record): [T, T][] => {
      const old = was.get(record.id);
      return old && old !== record ? [[old, record]] : [];
    }),
    removed: before.filter(({ id }) => !now.has(id)),
  };
}
