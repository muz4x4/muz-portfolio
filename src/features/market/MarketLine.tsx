import { hoursWarning, marketStatus } from '../../domain';
import { Icon } from '../../ui';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import styles from './market.module.css';
import { marketInWords } from './marketWords';

/** Whether the US market is open, in the user's own time, and why not. */
export function MarketLine() {
  const now = useNow(60_000);
  const status = marketStatus(now);
  const { title, detail, early } = marketInWords(status, now);
  const { mode } = useWorkspace();
  const { trends } = useStore(useApp().insights.state);
  const warning = mode === 'demo' ? null : hoursWarning(trends?.ahead?.dates ?? [], status.day);
  return (
    <button type="button" className={styles.line} onClick={() => go({ screen: 'us-market' })}>
      <i data-open={status.isOpen} />
      <span>
        <b>{title}</b>
        <small>{detail}</small>
        {early && <small className={styles.warning}>{early}</small>}
        {warning && <small className={styles.warning}>Insights says: {warning.title}. Tap to check.</small>}
      </span>
      <Icon name="next" size={18} weight={2.5} />
    </button>
  );
}
