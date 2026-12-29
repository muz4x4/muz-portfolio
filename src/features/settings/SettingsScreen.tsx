import { useState } from 'react';
import { backupStatus, listUserChanges } from '../../domain';
import { Button, Card, Message, Row, ScreenHeader } from '../../ui';
import { describeSync } from '../drive/syncText';
import { useApp, useNow, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { useUpdateCheck } from '../useUpdateCheck';

export function SettingsScreen() {
  const app = useApp();
  const { mode, portfolio } = useWorkspace();
  const keys = useStore(app.keys);
  const data = usePortfolio();
  const { watchlist } = data;
  const changed = listUserChanges(data).length;
  const { backup } = useStore(portfolio);
  const status = backupStatus(backup, useNow(60_000));
  const driveState = useStore(app.drive.state);
  const statusText = { 'backed-up': 'Up to date', due: 'Due now', overdue: 'Overdue' }[status];

  return (
    <>
      <ScreenHeader title="Settings" onBack={goBack} />
      {mode === 'real' && (
        <>
          <Row icon="backup" title="Backup" detail={statusText} onClick={() => go({ screen: 'backup' })} />
          {app.drive.isOffered && <Row icon="sync" title="Google Drive" detail={driveState.stage === 'on' ? describeSync(driveState, 0) : 'Automatic backup, and your devices in step'} onClick={() => go({ screen: 'drive' })} />}
          <Row icon="file" title="Restore" detail={driveState.stage === 'on' ? 'From Google Drive or a file' : 'From a backup file'} onClick={() => go({ screen: 'restore' })} />
          <Row icon="file" title="Load files" detail="IG or Yahoo files, IG statements and screenshots" onClick={() => go({ screen: 'load-files' })} />
          <Row icon="key" title="Price keys" detail={`${Number(keys.finnhub) + Number(keys.twelveData)} of 2 saved`} onClick={() => go({ screen: 'keys' })} />
          <Row icon="guide" title="Setup guide" detail="Run it again any time" onClick={() => app.setSetupStep(0)} />
        </>
      )}
      <Row icon="trade" title="Add a trade" detail="By hand, or start a new stock" onClick={() => go({ screen: 'trade' })} />
      <Row icon="undo" title="Changes" detail={changed === 0 ? 'What you’ve changed, and the way back' : `${changed} ${changed === 1 ? 'trade' : 'trades'} from your broker, corrected or deleted`} onClick={() => go({ screen: 'changes' })} />
      <Row icon="list" title="Watchlist" detail={`${watchlist.length} ${watchlist.length === 1 ? 'item' : 'items'}`} onClick={() => go({ screen: 'watchlist' })} />
      <Row icon="help" title="Help" detail="How everything works, with pictures" onClick={() => go({ screen: 'help' })} />
      {mode === 'real' && <Row icon="play" title="Demo" detail="Look around with made-up data" onClick={() => void app.enterDemo().then(() => go({ screen: 'home' }))} />}
      <div style={{ height: 14 }} />
      <VersionCard isBackupNeeded={mode === 'real' && status !== 'backed-up'} />
      <div style={{ height: 16 }} />
    </>
  );
}

function VersionCard({ isBackupNeeded }: { isBackupNeeded: boolean }) {
  const { updates, movedTo } = useApp();
  const newAddress = useStore(movedTo);
  const update = useStore(updates.state);
  const { past, undone } = useStore(useWorkspace().portfolio.steps);
  const canUndo = past.length + undone.length > 0;
  const [isSwitching, setIsSwitching] = useState(false);
  const { looking, look } = useUpdateCheck();
  // The switch couldn't be made, for example offline, so it can be tried again later.
  if (isSwitching && update.stage === 'current') setIsSwitching(false);

  function switchNow(): void {
    setIsSwitching(true);
    updates.switchNow();
  }

  return (
    <Card>
      <h2 style={{ fontSize: 20 }}>Muz Portfolio</h2>
      <p style={{ fontWeight: 600, marginTop: 2 }}>Version {updates.version}</p>
      <p style={{ color: 'var(--muted)', margin: '4px 0 12px' }}>
        {update.stage === 'current' && newAddress !== null && `The app has moved to ${new URL(newAddress).host}, so this copy gets no more updates. Home shows how to move your data.`}
        {update.stage === 'current' && newAddress === null && {
          no: 'Up to date, as far as it knows. New versions arrive by themselves.',
          yes: 'Looking for a new version…',
          found: 'Up to date, as far as it knows. New versions arrive by themselves.',
          newest: 'This is the newest version.',
          failed: 'Couldn’t check or get a new version. Check that you’re online, then try again in a minute.',
        }[looking]}
        {update.stage === 'downloading' && (update.isSlow ? 'The new version is taking longer than usual. The app will try opening again by itself, once you stop touching the screen. If this is still here in a few minutes, close the app fully and open it again. Your data stays.' : 'Getting a new version. This can take a minute, and you can keep using the app.')}
        {update.stage === 'ready' && `${update.version ? `Version ${update.version}` : 'A new version'} is ready. ${canUndo ? 'It’s waiting because you can still undo your last change. It switches by itself when you next close and open the app.' : 'It switches by itself in a few seconds, once you stop touching the screen.'} Your data stays.`}
      </p>
      {update.stage === 'ready' && (
        <>
          {isBackupNeeded && (
            <>
              <Message tone="warning">Something has changed since your last backup. Back up before you switch, to be safe.</Message>
              <div style={{ height: 10 }} />
              <Button look="light" onClick={() => go({ screen: 'backup' })}>Back up first</Button>
              <div style={{ height: 8 }} />
            </>
          )}
          <Button look="raised" disabled={isSwitching} onClick={switchNow}>{isSwitching ? 'Switching…' : 'Switch now'}</Button>
        </>
      )}
      {update.stage === 'downloading' && update.isSlow && <Button look="raised" onClick={updates.reopen}>Open the app again now</Button>}
      {update.stage === 'current' && newAddress === null && <Button look="raised" disabled={looking === 'yes'} onClick={() => void look()}>{looking === 'yes' ? 'Checking…' : 'Check for a new version'}</Button>}
    </Card>
  );
}
