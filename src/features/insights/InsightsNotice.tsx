import { Icon, IconButton } from '../../ui';
import { useApp, useRouteScreen, useStore, useWorkspace } from '../hooks';
import styles from '../Notices.module.css';
import { go } from '../router';

/** Says that the one the user asked for is here. Its own page shows it without being told. */
export function InsightsNotice() {
  const { insights } = useApp();
  const { mode } = useWorkspace();
  const { hasArrived } = useStore(insights.state);
  const screen = useRouteScreen();
  if (!hasArrived || mode === 'demo' || screen === 'insights') return null;
  return (
    <div className={styles.notice}>
      <button type="button" className={styles.noticeText} onClick={() => go({ screen: 'insights' })}>
        <Icon name="tick" />
        <span><strong>Your new Insights is ready</strong>Tap to read it</span>
      </button>
      <IconButton icon="close" label="Dismiss" onClick={insights.dismissArrival} />
    </div>
  );
}
