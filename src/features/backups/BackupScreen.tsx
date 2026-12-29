import { useEffect, useState } from 'react';
import { backupStatus, OVERDUE_AFTER } from '../../domain';
import type { PreparedBackup } from '../../services';
import { Actions, Button, Card, formatDateTime, Message, Note, Row, ScreenHeader } from '../../ui';
import { BackUpToDrive } from '../drive/DriveScreen';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { PassphraseForm } from './PassphraseForm';

export function BackupScreen() {
  const { mode } = useWorkspace();
  return (
    <>
      <ScreenHeader title="Back up" onBack={goBack} />
      {mode === 'demo'
        ? <Note>There is nothing to back up in the demo. Go back to your data first.</Note>
        : <><BackupLight /><DrivePart /><BackupSteps /><Actions><Button look="link" onClick={() => go({ screen: 'restore' })}>Restore a backup</Button></Actions></>}
    </>
  );
}

/** Google Drive first, once it's connected, because it needs no share sheet. */
function DrivePart() {
  const { drive } = useApp();
  const { stage } = useStore(drive.state);
  if (stage === 'on') return <BackUpToDrive />;
  return drive.isOffered ? <Row icon="sync" title="Google Drive" detail="Backs up by itself, and syncs your devices" onClick={() => go({ screen: 'drive' })} /> : null;
}

function BackupLight() {
  const { backup } = useStore(useWorkspace().portfolio);
  const now = useNow(60_000);
  const status = backupStatus(backup, now);
  const colour = { 'backed-up': 'var(--up)', due: 'var(--warn)', overdue: 'var(--danger)' }[status];
  const title = { 'backed-up': backup.lastBackupAt ? 'Backed up' : 'Nothing to back up yet', due: 'Backup due', overdue: 'Backup overdue' }[status];
  const detail = backup.firstUnsavedChangeAt !== null
    ? `Changed since ${formatDateTime(backup.firstUnsavedChangeAt)}.${status === 'due' ? ` Turns red ${formatDateTime(backup.firstUnsavedChangeAt + OVERDUE_AFTER)}.` : ''}`
    : backup.lastBackupAt ? `Last backup ${formatDateTime(backup.lastBackupAt)}. Nothing has changed since.` : 'Add something first.';
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span aria-hidden="true" style={{ flex: 'none', width: 40, height: 40, borderRadius: '50%', background: colour }} />
        <div><strong style={{ fontSize: 18 }}>{title}</strong><div style={{ color: 'var(--muted)' }}>{detail}</div></div>
      </div>
    </Card>
  );
}

/**
 * Backing up to a file: passphrase, share sheet, then "did it save?". The file is made
 * before the tap, because an iPhone opens the share sheet only straight after one.
 */
export function BackupSteps() {
  const { backups, drive, unfinishedBackups } = useApp();
  const unfinished = useStore(unfinishedBackups.state);
  const isInDrive = useStore(drive.state).stage === 'on';
  const { portfolio } = useWorkspace();
  const { portfolio: data, backup } = useStore(portfolio);
  const hasPassphrase = useStore(backups.hasPassphrase);
  const [prepared, setPrepared] = useState<PreparedBackup | null>(null);
  const [stage, setStage] = useState<'ready' | 'saved' | 'not-saved'>('ready');
  const [isChanging, setIsChanging] = useState(false);

  useEffect(() => {
    if (!hasPassphrase || isChanging) return;
    let isCurrent = true;
    void backups.prepare(portfolio).then((next) => {
      if (isCurrent) setPrepared(next);
    });
    return () => {
      isCurrent = false;
    };
  }, [backups, portfolio, data, hasPassphrase, isChanging]);

  if (!hasPassphrase || isChanging) {
    return <><Note>{isInDrive ? 'Your other devices will ask for the new passphrase. Let them finish syncing before you change it.' : 'First, choose a passphrase. It locks your backups before they leave this device.'}</Note><PassphraseForm onDone={() => setIsChanging(false)} /></>;
  }

  // The setup guide keeps this on the page, so something may have changed since.
  const isSaved = stage === 'saved' && backup.firstUnsavedChangeAt === null;

  async function share(): Promise<void> {
    if (!prepared) return;
    setStage('ready');
    unfinishedBackups.beginFile(prepared.madeAt);
    if ((await backups.share(prepared)) === 'cancelled') await unfinishedBackups.end();
  }

  async function confirm(): Promise<void> {
    if (!unfinished || (await portfolio.confirmBackup(unfinished.madeAt))) return;
    await unfinishedBackups.end();
    setStage('saved');
  }

  async function deny(): Promise<void> {
    await unfinishedBackups.end();
    setStage('not-saved');
  }

  return (
    <>
      <Row icon="file" title="To a file" detail="iCloud Drive or this device. On the share sheet, tap Save to Files." end={<span />} />
      <Actions><Button look={isSaved || isInDrive ? 'raised' : 'primary'} disabled={!prepared} onClick={() => void share()}>Back up to a file</Button></Actions>
      {unfinished?.to === 'file' && (
        <Card>
          <strong style={{ fontSize: 16 }}>Did the file from {formatDateTime(unfinished.madeAt)} save?</strong>
          <p style={{ color: 'var(--muted)', margin: '4px 0 10px' }}>The app can’t see your files, so tell it. The light turns green on yes.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button look="light" onClick={() => void confirm()}>Yes, it saved</Button>
            <Button look="raised" onClick={() => void deny()}>No</Button>
          </div>
        </Card>
      )}
      <div style={{ padding: '0 12px' }}>
        {isSaved && <Message tone="good">Backed up. Old backup files stay until you delete them yourself.</Message>}
        {stage === 'not-saved' && <Message tone="warning">Nothing was marked as backed up. Try again when you’re ready.</Message>}
      </div>
      <Note>Locked with your passphrase before it leaves this device. Price keys are never included.</Note>
      <Actions><Button look="link" onClick={() => setIsChanging(true)}>Change the passphrase</Button></Actions>
    </>
  );
}
