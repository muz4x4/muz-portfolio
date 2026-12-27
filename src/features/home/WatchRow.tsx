import type { Instrument } from '../../domain';
import { formatPercent, formatPrice, Move, moveColour } from '../../ui';
import { useQuote } from '../hooks';
import { go } from '../router';
import { currencySymbol } from '../currencySymbol';
import styles from './home.module.css';

/** A watched price, in its own currency. Never counted in a total. */
export function WatchRow({ instrument }: { instrument: Instrument }) {
  const quote = useQuote(instrument.id);
  const change = quote?.previousClose ? (quote.price / quote.previousClose - 1) * 100 : null;
  const name = instrument.kind === 'stock' ? instrument.symbol : instrument.name;
  const price = !quote ? 'No price yet' : instrument.kind === 'currency' ? quote.price.toFixed(4) : formatPrice(quote.price, currencySymbol(instrument.currency));
  return (
    <button type="button" className={styles.watch} onClick={() => go({ screen: 'stock', id: instrument.id })}>
      <span>{name}</span>
      <span>{price}</span>
      <Move direction={moveColour(change)}>{formatPercent(change)}</Move>
    </button>
  );
}
