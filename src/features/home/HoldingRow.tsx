import { memo } from 'react';
import type { CurrencyCode, InstrumentKind } from '../../domain';
import { Amounts, Move } from '../../ui';
import { useQuote, useWorkspace } from '../hooks';
import { PriceAge } from '../PriceAge';
import { go } from '../router';
import { showPrice } from '../showPrice';
import styles from './home.module.css';

interface HoldingRowProps {
  id: string;
  symbol: string;
  name: string;
  kind: InstrumentKind;
  /** What the price is quoted in. The value and gain are in the home currency. */
  currency: CurrencyCode;
  value: string | null;
  percent: string;
  gain: string;
  direction: 'up' | 'down' | 'flat';
  isOpen: boolean;
  /** Which of the two is on the top line. */
  isPriceFirst: boolean;
}

/** Takes finished text, so a row redraws only when something on it really changes. */
export const HoldingRow = memo(function HoldingRow({ id, symbol, name, kind, currency, value, percent, gain, direction, isOpen, isPriceFirst }: HoldingRowProps) {
  const quote = useQuote(id);
  const { market } = useWorkspace();
  const price = quote && <Amounts>{showPrice({ kind, symbol, currency }, quote.price)}</Amounts>;
  const age = quote && <PriceAge kind={kind} quote={quote} />;
  const [top, bottom] = isPriceFirst && price ? [price, value] : [value, price];
  return (
    <button type="button" className={styles.holding} aria-current={isOpen} onClick={() => go({ screen: 'stock', id })}>
      <span>
        <b>{symbol}</b>
        {/* A ticker typed without a name has only itself. */}
        {name !== symbol && <small>{name}</small>}
      </span>
      {value === null ? (
        <span className={styles.missing}>{missingReason(market.hasStockFeed, quote !== undefined)}{quote ? <small>{price}, {age}</small> : <small>Left out of the total</small>}</span>
      ) : (
        <>
          <span className={styles.right}><b>{top}</b>{quote && <small>{bottom}, {age}</small>}</span>
          <Move direction={direction}>
            <span className={styles.right}><b>{percent}</b><small className={styles.gained}>{gain}</small></span>
          </Move>
        </>
      )}
    </button>
  );
});

function missingReason(hasStockFeed: boolean, hasQuote: boolean): string {
  if (hasQuote) return 'No exchange rate yet';
  return hasStockFeed ? 'No price yet' : 'Needs a price key';
}
