import type { Doubt, InboxItem } from '../../services';
import { formatMoney } from '../../ui';

export function countOf(count: number, thing: string): string {
  return `${count} ${thing}${count === 1 ? '' : 's'}`;
}

export function describeAdded({ trades, movements }: { trades: number; movements: number }): string {
  if (trades + movements === 0) return 'Nothing new to add. Your cash agrees to the cent.';
  const added = [trades > 0 && countOf(trades, 'trade'), movements > 0 && countOf(movements, 'cash line')].filter(Boolean).join(' and ');
  return `Added ${added}. Your cash agrees to the cent.`;
}

/** One loaded statement in a few words, such as `1 trade, 2 cash lines`. */
export function describeLoaded({ trades, movements }: InboxItem['statement'], newIds: readonly string[]): string {
  if (trades.length + movements.length === 0) return 'No trades or payments, so nothing changed';
  if (newIds.length === 0) return 'You already had everything on it';
  const added = (records: readonly { id: string }[]) => records.filter(({ id }) => newIds.includes(id)).length;
  return [added(trades) > 0 && countOf(added(trades), 'trade'), added(movements) > 0 && countOf(added(movements), 'cash line')].filter(Boolean).join(', ');
}

/** What the inbox says about one statement. */
export function describeState({ state }: InboxItem, isHidden: boolean): string {
  switch (state.is) {
    case 'here': return 'In your portfolio';
    case 'left-out': return 'Left out';
    case 'ready': return 'New, and it all adds up';
    case 'behind': return 'Waiting for the one before it';
    case 'new-account': return 'From an account you haven’t loaded before';
    case 'unclear': return describeDoubt(state.doubt, isHidden);
  }
}

function describeDoubt(doubt: Doubt, isHidden: boolean): string {
  switch (doubt.reason) {
    case 'new-stock': return `A stock name the app doesn’t know: ${doubt.names.join(', ')}`;
    case 'maybe-here': return 'Something on it may be here already';
    case 'oversold': return 'It sells more than you hold';
    case 'no-history': return 'Load your broker’s Transactions and Trade history files first, so its cash can be checked';
    case 'older': return 'It’s older than your records, and has something they don’t';
    case 'replaces': return 'It would correct something you typed';
    case 'cash': return `Its cash is ${formatMoney(Math.abs(doubt.outBy), { decimals: 2, isHidden })} ${doubt.outBy > 0 ? 'more' : 'less'} than your records come to. A statement may be missing`;
  }
}
