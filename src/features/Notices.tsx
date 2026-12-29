import { AlertNotices } from './analysis/AlertNotices';
import { StatementNotice } from './drive/StatementNotice';
import { ChangeNotice } from './ChangeNotice';
import { InsightsNotice } from './insights/InsightsNotice';
import styles from './Notices.module.css';

/** What has just happened, over whichever screen is open. */
export function Notices() {
  return (
    <>
      <div className={styles.notices} role="status"><InsightsNotice /><StatementNotice /><AlertNotices /></div>
      <ChangeNotice />
    </>
  );
}
