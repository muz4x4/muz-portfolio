import { countQuestions } from '../../domain';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import styles from './drive.module.css';
import { describeAge, describeSync } from './syncText';

/** The sync at a glance, beside the version on Home. Tapping it syncs, or opens the fix. */
export function SyncStatus() {
  const { drive } = useApp();
  const { mode, portfolio } = useWorkspace();
  const state = useStore(drive.state);
  const questions = countQuestions(useStore(portfolio).sync);
  const now = useNow(15_000);
  if (mode === 'demo' || state.stage !== 'on') return null;

  const isWell = state.status === 'synced' && questions === 0;
  const isBusy = state.status === 'saving' || state.status === 'syncing';
  const age = describeAge(state.lastSyncedAt, Math.max(now, state.lastSyncedAt ?? 0));

  function open(): void {
    if (isWell || (state.status === 'offline' && questions === 0)) void drive.sync();
    else if (state.status === 'sign-in') void drive.signIn().then((hasLeft) => { if (!hasLeft) go({ screen: 'drive' }); });
    else if (!isBusy || questions > 0) go({ screen: 'drive' });
  }

  return (
    <button type="button" className={styles.status} data-tone={isWell ? 'good' : isBusy && questions === 0 ? 'busy' : 'warning'} onClick={open}>
      <span role="status">{describeSync(state, questions)}</span>
      {(isWell || state.status === 'offline') && <small>{age}</small>}
    </button>
  );
}
