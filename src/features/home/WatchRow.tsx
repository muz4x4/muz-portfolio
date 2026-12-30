import { isIndicator, type Instrument } from '../../domain';
import { Amounts, formatPercent, Move, moveColour } from '../../ui';
import { useQuote } from '../hooks';
import { go } from '../router';
import { showPrice } from '../showPrice';
import styles from './home.module.css';

/** A watched price, in its own currency, or an indicator's level. Never counted in a total. */
export function WatchRow({ instrument }: { instrument: Instrument }) {
  const quote = useQuote(instrument.id);
  const change = quote?.previousClose ? (quote.price / quote.previousClose - 1) * 100 : null;
  const name = instrument.kind === 'stock' && !isIndicator(instrument) ? instrument.symbol : instrument.name;
  const price = quote ? showPrice(instrument, quote.price) : 'No price yet';
  return (
    <button type="button" className={styles.watch} onClick={() => go({ screen: 'stock', id: instrument.id })}>
      <span>{name}</span>
      <span><Amounts>{price}</Amounts></span>
      <Move direction={moveColour(change)}>{formatPercent(change)}</Move>
    </button>
  );
}
