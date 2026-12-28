import { memo } from 'react';
import type { CurrencyCode, InstrumentKind } from '../../domain';
import { Move } from '../../ui';
import { useQuote, useWorkspace } from '../hooks';
import { PriceAge } from '../PriceAge';
import { go } from '../router';
import { showPrice } from '../showPrice';
import styles from './home.module.css';

interface HoldingRowProps {
  id: string;
  symbol: string;
  kind: InstrumentKind;
  /** What the price is quoted in. The value and gain are in the home currency. */
  currency: CurrencyCode;
  value: string | null;
  percent: string;
  gain: string;
  direction: 'up' | 'down' | 'flat';
  isOpen: boolean;
}

/** Takes finished text, so a row redraws only when something on it really changes. */
export const HoldingRow = memo(function HoldingRow({ id, symbol, kind, currency, value, percent, gain, direction, isOpen }: HoldingRowProps) {
  const quote = useQuote(id);
  const { market } = useWorkspace();
  return (
    <button type="button" className={styles.holding} aria-current={isOpen} onClick={() => go({ screen: 'stock', id })}>
      <span>
        <b>{symbol}</b>
        <small>{quote ? <>{showPrice({ kind, currency }, quote.price)}, <PriceAge kind={kind} quote={quote} /></> : 'Left out of the total'}</small>
      </span>
      {value === null ? (
        <span className={styles.missing}>{missingReason(market.hasStockFeed, quote !== undefined)}</span>
      ) : (
        <>
          <span className={styles.right}><b>{value}</b></span>
          <Move direction={direction}>
            <span className={styles.right}><b>{percent}</b><small>{gain}</small></span>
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
