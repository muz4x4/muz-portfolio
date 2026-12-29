import { assetsNow, listAssets, valuationsOf } from '../../domain';
import { Button, formatDate, formatMoney } from '../../ui';
import { useApp, usePortfolio, useStore } from '../hooks';
import { go } from '../router';
import { FoldHeading } from './FoldHeading';
import styles from './home.module.css';

/** What the user owns besides the portfolio, in their own order. */
export function AssetsList({ openId }: { openId: string | null }) {
  const app = useApp();
  const portfolio = usePortfolio();
  const isHidden = useStore(app.areAmountsHidden);
  const isOpen = !useStore(app.foldedLists).includes('assets');
  const assets = listAssets(portfolio);

  if (assets.length === 0) {
    return (
      <section className={`${styles.panel} ${styles.assets}`}>
        <header><h2>Assets</h2></header>
        <div className={styles.empty}>
          <p>Add what else you own, such as a home or a car, to see your total assets.</p>
          <Button look="link" onClick={() => go({ screen: 'add-asset' })}>Add an asset</Button>
        </div>
      </section>
    );
  }
  return (
    <section className={`${styles.panel} ${styles.assets}`}>
      <header>
        <FoldHeading isOpen={isOpen} onToggle={() => app.toggleList('assets')}>{isOpen ? 'Assets' : `Assets (${assets.length})`}</FoldHeading>
        {isOpen && <button type="button" aria-label="Edit assets" onClick={() => go({ screen: 'assets' })}>Edit</button>}
        <b>{formatMoney(assetsNow(portfolio), { isHidden })}</b>
      </header>
      {isOpen && assets.map(({ id, name }) => {
        const latest = valuationsOf(portfolio, id).at(-1);
        return (
          <button key={id} type="button" className={styles.asset} aria-current={id === openId} onClick={() => go({ screen: 'asset', id })}>
            <span><b>{name}</b><small>{latest ? formatDate(latest.date) : 'No value yet'}</small></span>
            {latest && <b>{formatMoney(latest.value, { isHidden })}</b>}
          </button>
        );
      })}
    </section>
  );
}
