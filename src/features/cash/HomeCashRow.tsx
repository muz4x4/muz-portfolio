import { cashNow, checkCash } from '../../domain';
import { formatCash, Row } from '../../ui';
import { describeSince } from '../describeSince';
import { useApp, useNow, usePortfolio, useStore, useToday } from '../hooks';
import { go } from '../router';
import { ByAge } from './ByAge';
import styles from './cash.module.css';
import { describeCashCheck } from './cashCheckText';

/** As large as the headings of the lists around it. */
const TITLE = <span style={{ fontSize: 19 }}>Cash</span>;

/** Cash on Home: the balance, and how far out it is if that needs attention. */
export function HomeCashRow() {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const now = useNow(60_000);
  const today = useToday();
  const cash = cashNow(portfolio);
  const check = checkCash(portfolio, today);
  const text = check && describeCashCheck(check, today, isHidden);
  const open = () => go({ screen: 'cash' });

  if (!cash) {
    // Home's total has no cash in it yet, so a figure here would look counted when it isn't.
    const detail = text?.canUse ? `Not set. Tap to use ${text.source === 'your files' ? 'your files’' : 'your records’'} figure` : 'Not set yet';
    return <Row title={TITLE} detail={detail} end={<strong style={{ fontSize: 17 }}>Set</strong>} onClick={open} />;
  }
  if (cash.source === 'records') {
    // The figure itself carries the colour of the file's age.
    return (
      <Row
        title={TITLE} detail={`From your files, ${text?.fileAge}`} onClick={open}
        end={<strong style={{ fontSize: 17 }}><ByAge freshness={check?.freshness ?? null}>{formatCash(cash.balance, { isHidden })}</ByAge></strong>}
      />
    );
  }
  const isStale = check?.freshness === 'ageing' || check?.freshness === 'old';
  return (
    <Row
      title={TITLE} detail={`${describeSince(cash.source === 'override' ? 'Your figure, set' : 'Set', cash.enteredAt ?? now, now)}${isStale && text?.fileAge ? `, file ${text.fileAge}` : ''}`}
      end={
        <span className={styles.homeEnd}>
          <strong>{formatCash(cash.balance, { isHidden })}</strong>
          {check && text?.needsAttention && <small><ByAge freshness={check.freshness}>{text.gap ? `Out by ${text.gap}` : 'Matches your files'}</ByAge></small>}
        </span>
      }
      onClick={open}
    />
  );
}
