import { Button, Message } from '../../ui';
import { useApp, useNow, useStore } from '../hooks';
import { SlowUpdate } from '../SlowUpdate';
import styles from './home.module.css';

const LOOK_EVERY = 1_000;
const REASONS = {
  undo: 'you can still undo your last change',
  typing: 'you’ve typed something that isn’t saved',
  screen: 'the screen that’s open may be part way through something',
  unsaved: 'your last change couldn’t be saved',
};

/** Says why a new version hasn't arrived or switched by itself, because otherwise it looks stuck. */
export function UpdateWaiting({ onAsk }: { onAsk(): void }) {
  const { updates, whatHolds, drive } = useApp();
  const update = useStore(updates.state);
  const { status } = useStore(drive.state);
  useNow(LOOK_EVERY);
  if (update.stage === 'downloading' && update.isSlow) {
    // `OldVersion` says it then, lower down.
    return status !== 'old-version' && <div className={styles.waiting}><SlowUpdate hasReopened={update.hasReopened} /></div>;
  }
  const hold = update.stage === 'ready' ? whatHolds() : null;
  const isOverdue = update.stage === 'ready' && update.isOverdue;
  const reason = hold === null || hold === 'moment' ? null : REASONS[hold];
  if (reason === null && !isOverdue) return null;
  return (
    <div className={styles.waiting} role="status">
      {reason
        ? <Message tone="plain">The new version is waiting because {reason}.</Message>
        : <Message tone="warning">The new version is ready but hasn’t taken over. Tap Update now. If this is still here after that, close the app fully, by swiping it away in the app switcher, then open it again. Your data stays.</Message>}
      <Button look="link" onClick={onAsk}>Update now</Button>
    </div>
  );
}
