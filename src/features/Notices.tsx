import { AlertNotices } from './analysis/AlertNotices';
import { StatementNotice } from './drive/StatementNotice';
import styles from './Notices.module.css';

/** What has happened by itself, over whichever screen is open. */
export function Notices() {
  return <div className={styles.notices} role="status"><StatementNotice /><AlertNotices /></div>;
}
