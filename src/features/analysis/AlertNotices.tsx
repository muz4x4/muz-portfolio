import type { AlertNotice } from '../../services';
import { formatTime, Icon, IconButton } from '../../ui';
import { usePortfolio, useRouteScreen, useStore, useWorkspace } from '../hooks';
import { go, goInstead } from '../router';
import { showPrice } from '../showPrice';
import { tickerLabel } from '../tickerLabel';
import styles from './analysis.module.css';

/** Says that a price crossed an alert, over whichever screen is open. */
export function AlertNotices() {
  const { alerts } = useWorkspace();
  const notices = useStore(alerts.notices);
  if (notices.length === 0) return null;
  return (
    <div className={styles.notices} role="status">
      {notices.map((notice) => <Notice key={notice.id} notice={notice} onDismiss={() => alerts.dismiss(notice.id)} />)}
    </div>
  );
}

function Notice({ notice: { instrumentId, alertPrice, price, isAbove, at }, onDismiss }: { notice: AlertNotice; onDismiss(): void }) {
  const instrument = usePortfolio().instruments[instrumentId];
  const isAnalysing = useRouteScreen() === 'analyse';
  if (!instrument) return null;

  function open() {
    onDismiss();
    // From one stock's analysis to another's, so Close still leads back to where the user started.
    (isAnalysing ? goInstead : go)({ screen: 'analyse', id: instrumentId });
  }
  return (
    <div className={styles.notice}>
      <button type="button" className={styles.noticeText} onClick={open}>
        <Icon name="bell" />
        <span><strong>{tickerLabel(instrument)} went {isAbove ? 'above' : 'below'} {showPrice(instrument, alertPrice)}</strong>{showPrice(instrument, price)} at {formatTime(at)}</span>
      </button>
      <IconButton icon="close" label="Dismiss" onClick={onDismiss} />
    </div>
  );
}
