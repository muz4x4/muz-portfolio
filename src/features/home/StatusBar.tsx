import { backupStatus } from '../../domain';
import { Icon, IconButton } from '../../ui';
import { SyncStatus } from '../drive/SyncStatus';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import styles from './home.module.css';

/** The top line of Home: version, backup light, demo, hide amounts and settings. */
export function StatusBar() {
  const app = useApp();
  const { mode, portfolio } = useWorkspace();
  const areAmountsHidden = useStore(app.areAmountsHidden);
  const status = backupStatus(useStore(portfolio).backup, useNow(60_000));

  return (
    <div className={styles.statusBar}>
      <VersionButton />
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
      {mode === 'real' && <button type="button" className={styles.demo} onClick={() => void app.enterDemo()}>Demo</button>}
      <IconButton icon={areAmountsHidden ? 'eyeOff' : 'eye'} label={areAmountsHidden ? 'Show dollar amounts' : 'Hide dollar amounts'} onClick={app.toggleAmounts} />
      <IconButton isLarge icon="settings" label="Settings and help" onClick={() => go({ screen: 'settings' })} />
    </div>
  );
}

function VersionButton() {
  const { updates } = useApp();
  const update = useStore(updates.state);
  const text = {
    current: `v${updates.version}`,
    downloading: 'Getting update',
    ready: update.stage === 'ready' && update.version ? `v${update.version} ready` : 'Update ready',
  }[update.stage];
  return (
    <button type="button" className={styles.version} data-stage={update.stage} aria-label={`Version. ${text}`} onClick={() => go({ screen: 'settings' })}>
      <span>{text}</span>
    </button>
  );
}

/** Takes back the last change made on any screen. Shown only once there is one. */
export function UndoBar() {
  const { portfolio } = useWorkspace();
  const { past, undone } = useStore(portfolio.steps);
  if (past.length + undone.length === 0) return null;
  return (
    <div className={styles.undo}>
      <button type="button" disabled={past.length === 0} onClick={() => void portfolio.undo()}><Icon name="undo" size={20} />Undo</button>
      <button type="button" disabled={undone.length === 0} onClick={() => void portfolio.redo()}><Icon name="redo" size={20} />Redo</button>
    </div>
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
