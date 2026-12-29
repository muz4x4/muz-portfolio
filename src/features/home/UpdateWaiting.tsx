import { Button, Message } from '../../ui';
import { useApp, useNow, useStore } from '../hooks';
import styles from './home.module.css';

const LOOK_EVERY = 1_000;
const REASONS = {
  undo: 'you can still undo your last change',
  typing: 'you’ve typed something that isn’t saved',
  screen: 'the screen that’s open may be part way through something',
  unsaved: 'your last change couldn’t be saved',
};

/** Says why a new version hasn't switched by itself, because otherwise it looks stuck. */
export function UpdateWaiting({ onAsk }: { onAsk(): void }) {
  const { updates, whatHolds } = useApp();
  const update = useStore(updates.state);
  useNow(LOOK_EVERY);
  const hold = update.stage === 'ready' ? whatHolds() : null;
  if (hold === null || hold === 'moment') return null;
  return (
    <div className={styles.waiting} role="status">
      <Message tone="plain">The new version is waiting because {REASONS[hold]}.</Message>
      <Button look="link" onClick={onAsk}>Update now</Button>
    </div>
  );
}
