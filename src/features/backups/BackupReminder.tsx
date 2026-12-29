import { shouldRemind } from '../../domain';
import { Button, Dialog, Icon } from '../../ui';
import { useNow, useRouteScreen, useStore, useWorkspace } from '../hooks';
import { go } from '../router';

/** Once a day while a backup is overdue. It must be answered, so it can't be missed. The ticker display is for watching, so it waits. */
export function BackupReminder() {
  const { mode, portfolio } = useWorkspace();
  const { backup } = useStore(portfolio);
  const now = useNow(60_000);
  const screen = useRouteScreen();
  if (mode === 'demo' || !shouldRemind(backup, now) || screen === 'backup' || screen === 'ticker') return null;
  const days = Math.floor((now - (backup.firstUnsavedChangeAt ?? now)) / 86_400_000);

  return (
    <Dialog label="Your backup is overdue">
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ flex: 'none', width: 56, height: 56, borderRadius: 18, background: 'var(--danger)', display: 'grid', placeItems: 'center' }}><Icon name="backup" size={30} weight={2.4} /></span>
        <h2 style={{ fontSize: 24 }}>Your backup is overdue</h2>
      </div>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>
        You changed your data {days} days ago and it isn’t backed up. If you lose this device, you lose that change.
      </p>
      <Button onClick={() => go({ screen: 'backup' })}>Back up now</Button>
      <Button look="link" onClick={() => void portfolio.snoozeBackupReminder()}>I understand, remind me tomorrow</Button>
    </Dialog>
  );
}
