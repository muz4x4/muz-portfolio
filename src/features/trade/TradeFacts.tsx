import type { ReactNode } from 'react';
import type { Instrument, Trade } from '../../domain';
import { Amounts, formatDate, formatMoney, formatPrice, formatUnits, MASK } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useApp, useStore } from '../hooks';
import styles from './trade.module.css';

/** Everything about one trade, to read and not to change. */
export function TradeFacts({ trade, instrument, action }: { trade: Trade; instrument: Instrument; action?: ReactNode }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const facts: [string, string][] = [
    ['Company', instrument.name],
    [trade.side === 'opening' ? 'Average price' : 'Price', trade.priceEach === null ? 'Not given' : formatPrice(trade.priceEach, currencySymbol(instrument.currency))],
    [trade.side === 'sell' ? 'Total received' : 'Total cost', formatMoney(trade.totalHome, { decimals: 2, isHidden })],
    [trade.side === 'opening' ? 'Count it from' : 'Trade date', formatDate(trade.date)],
    ...(trade.reference ? [['Reference', trade.reference] as [string, string]] : []),
  ];
  return (
    <>
      <div className={styles.what}>
        <span className={styles.side} data-side={trade.side}>{{ buy: 'Buy', sell: 'Sell', opening: 'Held' }[trade.side]}</span>
        <strong>{isHidden ? MASK : formatUnits(trade.units)} {instrument.symbol}</strong>
        {action}
      </div>
      <dl className={styles.facts}>
        {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd><Amounts>{value}</Amounts></dd></div>)}
      </dl>
    </>
  );
}
