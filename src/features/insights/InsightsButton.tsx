import { isAwaited } from '../../services';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { describeAge } from '../drive/syncText';
import { go } from '../router';
import { isBehind } from './insightsText';
import styles from './insights.module.css';

/** On the top line of Home. Green when there is one the user hasn't read, and yellow while one they asked for is on its way. Not there until they have set it up. */
export function InsightsButton() {
  const { insights, drive } = useApp();
  const { mode, choices } = useWorkspace();
  const { showsInsights } = useStore(choices);
  const state = useStore(insights.state);
  const { latest, isRead } = state;
  const { stage } = useStore(drive.state);
  const now = useNow(60_000);
  const isDemo = mode === 'demo';
  if (!isDemo && (!showsInsights || stage !== 'on')) return null;

  const isNew = isDemo || (latest !== null && !isRead);
  const isWaiting = !isDemo && !isNew && isAwaited(state, now);
  const age = !isDemo && !isWaiting && latest && isBehind(latest.writtenAt, now) ? describeAge(latest.writtenAt, now) : null;
  const said = isNew ? 'A new one is ready' : isWaiting ? 'Waiting for a new one' : latest ? 'Nothing new since you read it' : 'None yet';
  return (
    <button type="button" className={styles.button} data-new={isNew || undefined} data-waiting={isWaiting || undefined} aria-label={`Insights. ${said}${age ? `, written ${age}` : ''}`} onClick={() => go({ screen: 'insights' })}>
      <span>Insights</span>
      {isWaiting && <small>waiting…</small>}
      {age && <small>{age}</small>}
    </button>
  );
}
