import { useState } from 'react';
import { hoursWarning, marketStatus } from '../../domain';
import { Icon } from '../../ui';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import styles from './market.module.css';
import { marketInWords, marketLabel } from './marketWords';

/** Whether the US market is open, or will be later today or tonight, as small as can be, with the rundown folded under it. */
export function MarketDropdown() {
  const [isShown, setIsShown] = useState(false);
  const now = useNow(60_000);
  const status = marketStatus(now);
  const label = marketLabel(status, now);
  const { title, detail, early } = marketInWords(status, now);
  const { mode } = useWorkspace();
  const { trends } = useStore(useApp().insights.state);
  const warning = mode === 'demo' ? null : hoursWarning(trends?.ahead?.dates ?? [], status.day);
  return (
    <div className={styles.market} data-market>
      <button type="button" aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
        <span data-state={label.state}>{label.words}</span><Icon name="next" size={14} weight={2.6} />
      </button>
      {/* Shown even while folded, because it may mean that the label is wrong. */}
      {warning && <p className={styles.alert}>Insights says: {warning.title}. Check it under Holidays and key dates.</p>}
      {isShown && (
        <div className={styles.rundown}>
          <p><b>{title}</b></p>
          <p>{detail}</p>
          {early && <p className={styles.alert}>{early}</p>}
          <button type="button" onClick={() => go({ screen: 'us-market' })}>Holidays and key dates<Icon name="next" size={14} weight={2.6} /></button>
        </div>
      )}
    </div>
  );
}
