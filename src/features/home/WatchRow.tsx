import { isIndicator, nameOf, type Instrument } from '../../domain';
import { Amounts, formatPercent, Move, moveColour } from '../../ui';
import { useIndicatorProblem, useQuote } from '../hooks';
import { PROBLEM_WORDS } from '../indicators/problemWords';
import { go } from '../router';
import { showPrice } from '../showPrice';
import styles from './home.module.css';

/** A watched price, in its own currency, or an indicator's level. Never counted in a total. */
export function WatchRow({ instrument }: { instrument: Instrument }) {
  const quote = useQuote(instrument.id);
  const problem = useIndicatorProblem(instrument.id);
  const change = quote?.previousClose ? (quote.price / quote.previousClose - 1) * 100 : null;
  const isLevel = isIndicator(instrument);
  const name = instrument.kind === 'stock' && !isLevel ? instrument.symbol : nameOf(instrument);
  const price = quote ? showPrice(instrument, quote.price) : problem ? PROBLEM_WORDS[problem].short : 'No price yet';
  return (
    <button type="button" className={styles.watch} onClick={() => go({ screen: 'stock', id: instrument.id })}>
      <span>{name}{isLevel && name !== instrument.symbol && <small>{instrument.symbol}</small>}</span>
      <span><Amounts>{price}</Amounts></span>
      <Move direction={moveColour(change)}>{formatPercent(change)}</Move>
    </button>
  );
}
