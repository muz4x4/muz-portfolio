import { useState } from 'react';
import { backupStatus } from '../../domain';
import { Icon, IconButton } from '../../ui';
import { SyncStatus } from '../drive/SyncStatus';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { InsightsButton } from '../insights/InsightsButton';
import { go } from '../router';
import styles from './home.module.css';
import { UpdatePrompt } from './UpdatePrompt';
import { UpdateWaiting } from './UpdateWaiting';

/** The top line of Home: version, backup light, Insights, hide amounts, help and settings. */
export function StatusBar() {
  const app = useApp();
  const { mode, portfolio } = useWorkspace();
  const areAmountsHidden = useStore(app.areAmountsHidden);
  const status = backupStatus(useStore(portfolio).backup, useNow(60_000));

  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <div className={styles.statusRoom}>
        <div className={styles.statusBar}>
          <VersionButton onAsk={() => setIsAsking(true)} />
          {mode === 'real' && status !== 'overdue' && (
            <button
              type="button" className={styles.small} style={{ color: status === 'due' ? 'var(--warn)' : 'var(--up)' }} onClick={() => go({ screen: 'backup' })}
              aria-label={status === 'due' ? 'Back up. Something has changed since the last backup' : 'Backed up. Nothing has changed since'}
            >
              <Icon name="backup" size={20} weight={2.4} />
            </button>
          )}
          <SyncStatus />
          <div className={styles.spacer} />
          <InsightsButton />
          <div className={styles.tools}>
            <IconButton icon={areAmountsHidden ? 'eyeOff' : 'eye'} label={areAmountsHidden ? 'Show dollar amounts' : 'Hide dollar amounts'} onClick={app.toggleAmounts} />
            <IconButton icon="help" label="Help" onClick={() => go({ screen: 'help' })} />
          </div>
          <IconButton isLarge icon="settings" label="Settings" onClick={() => go({ screen: 'settings' })} />
        </div>
      </div>
      {!isAsking && <UpdateWaiting onAsk={() => setIsAsking(true)} />}
      {/* Outside, because in some browsers a window can't grow past an element that measures its room. */}
      {isAsking && <AskToUpdate onLater={() => setIsAsking(false)} />}
    </>
  );
}

function AskToUpdate({ onLater }: { onLater(): void }) {
  const update = useStore(useApp().updates.state);
  return update.stage === 'ready' && <UpdatePrompt version={update.version} onLater={onLater} />;
}

function VersionButton({ onAsk }: { onAsk(): void }) {
  const { updates } = useApp();
  const update = useStore(updates.state);
  const text = {
    current: `v${updates.version}`,
    downloading: 'Getting update',
    ready: update.stage === 'ready' && update.version ? `v${update.version} ready` : 'Update ready',
  }[update.stage];
  return (
    <button
      type="button" className={styles.version} data-stage={update.stage} aria-label={`Version. ${text}`}
      onClick={() => (update.stage === 'ready' ? onAsk() : go({ screen: 'settings' }))}
    >
      <span>{text}</span>
    </button>
  );
}

/** Replaces the small backup light once a change has gone three days without a backup. */
export function OverdueBar() {
  const { mode, portfolio } = useWorkspace();
  const { backup } = useStore(portfolio);
  const now = useNow(60_000);
  if (mode === 'demo' || backupStatus(backup, now) !== 'overdue') return null;
  return (
    <div role="alert" className={styles.overdue}>
      <Icon name="backup" size={28} weight={2.4} />
      <div>
        <strong>Backup overdue</strong>
        {daysSince(backup.firstUnsavedChangeAt, now)} days of changes
      </div>
      <button type="button" onClick={() => go({ screen: 'backup' })}>Back up</button>
    </div>
  );
}

function daysSince(time: number | null, now: number): number {
  return Math.floor((now - (time ?? now)) / 86_400_000);
}
