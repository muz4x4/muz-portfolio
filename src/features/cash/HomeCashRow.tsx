import { checkCash, latestCash } from '../../domain';
import { formatMoney, Row } from '../../ui';
import { describeSince } from '../describeSince';
import { useApp, useNow, usePortfolio, useStore, useToday } from '../hooks';
import { go } from '../router';
import { ByAge } from './ByAge';
import styles from './cash.module.css';
import { describeCashCheck } from './cashCheckText';

/** Cash on Home: the balance, and how far out it is if that needs attention. */
export function HomeCashRow() {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const now = useNow(60_000);
  const today = useToday();
  const cash = latestCash(portfolio);
  const check = checkCash(portfolio, today);
  const text = check && describeCashCheck(check, today, isHidden);
  const open = () => go({ screen: 'cash' });

  if (!cash) {
    // Home's total has no cash in it yet, so a figure here would look counted when it isn't.
    const detail = text?.canUse ? `Not set. Tap to use ${text.source === 'your files' ? 'your files’' : 'your records’'} figure` : 'Not set yet';
    return <Row title="Cash" detail={detail} end={<strong style={{ fontSize: 17 }}>Set</strong>} onClick={open} />;
  }
  const isStale = check?.freshness === 'ageing' || check?.freshness === 'old';
  return (
    <Row
      title="Cash" detail={`${describeSince('Set', cash.enteredAt, now)}${isStale && text?.fileAge ? `, file ${text.fileAge}` : ''}`}
      end={
        <span className={styles.homeEnd}>
          <strong>{formatMoney(cash.balance, { isHidden })}</strong>
          {check && text?.needsAttention && <small><ByAge freshness={check.freshness}>{text.gap ? `Out by ${text.gap}` : 'Matches your files'}</ByAge></small>}
        </span>
      }
      onClick={open}
    />
  );
}
