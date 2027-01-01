import { listSold } from '../../domain';
import { formatDate, formatMove, formatPercent, Icon, Move, moveColour } from '../../ui';
import { useApp, usePortfolio, useStore } from '../hooks';
import { go } from '../router';
import styles from './home.module.css';

/** Stocks sold completely, and how each turned out. Tapping one opens the same screen as a holding's. */
export function NoLongerHeld({ openId }: { openId: string | null }) {
  const sold = listSold(usePortfolio());
  const isHidden = useStore(useApp().areAmountsHidden);
  if (sold.length === 0) return null;
  const total = sold.reduce((sum, { profit }) => sum + profit, 0);
  return (
    <details className={`${styles.panel} ${styles.sold}`}>
      <summary>
        <Icon name="next" size={18} />
        <h2>No longer held ({sold.length})</h2>
        <small>all time</small>
        <Move direction={moveColour(total)}><b>{formatMove(total, { isHidden })}</b></Move>
      </summary>
      {sold.map(({ instrument: { id, symbol, name }, profit, profitPercent, soldOn }) => (
        <button key={id} type="button" className={styles.holding} aria-current={id === openId} onClick={() => go({ screen: 'stock', id })}>
          <span><b>{symbol}</b>{name !== symbol && <small>{name}</small>}</span>
          <span className={styles.right}><small>Last sold</small><small>{formatDate(soldOn)}</small></span>
          <Move direction={moveColour(profit)}>
            <span className={styles.right}><b>{formatPercent(profitPercent)}</b><small className={styles.gained}>{formatMove(profit, { isHidden })}</small></span>
          </Move>
        </button>
      ))}
    </details>
  );
}
