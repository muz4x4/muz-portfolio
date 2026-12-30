import { useState, type ChangeEvent, type FormEvent } from 'react';
import { backupStatus, cashNow, isEmptyPortfolio, lastChange, positionOf, splitWatchlist } from '../../domain';
import type { OpenedBackup } from '../../services';
import { Actions, Button, formatDateTime, formatCash, Message, Note, Row, ScreenHeader, Stack } from '../../ui';
import { DriveBackups } from '../drive/DriveBackups';
import { useDriveJob } from '../drive/useDriveJob';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go, goBack, goInstead } from '../router';
import { PassphraseField } from './PassphraseField';

export function RestoreScreen() {
  const { mode } = useWorkspace();
  return (
    <>
      <ScreenHeader title="Restore" onBack={goBack} />
      {mode === 'demo'
        ? <Note>Leave the demo before you restore, so your backup goes into your own data.</Note>
        : <RestoreSteps onRestored={() => goInstead({ screen: 'home' })} />}
    </>
  );
}

/** Pick a file, unlock it, look at what is in it, and only then replace what is here. */
export function RestoreSteps({ onRestored }: { onRestored(): void }) {
  const { backups } = useApp();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [opened, setOpened] = useState<OpenedBackup | null>(null);
  const [problem, setProblem] = useState<string>();
  const [isOpening, setIsOpening] = useState(false);

  /** From Drive. It opens at once if it was locked with this device's passphrase. */
  async function chooseFromDrive(name: string, text: string): Promise<void> {
    const here = await backups.openHere(text);
    if (here) setOpened(here);
    else setFile({ name, text });
  }

  async function choose(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const chosen = event.target.files?.[0];
    if (!chosen) return;
    setProblem(undefined);
    setFile({ name: chosen.name, text: await chosen.text() });
  }

  async function unlock(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!file) return;
    setIsOpening(true);
    try {
      setOpened(await backups.open(file.text, passphrase));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That file could not be opened.');
    } finally {
      setIsOpening(false);
    }
  }

  if (opened) return <ConfirmRestore opened={opened} onCancel={() => setOpened(null)} onRestored={onRestored} />;

  return (
    <form onSubmit={(event) => void unlock(event)}>
      <DriveBackups onChoose={chooseFromDrive} />
      <Stack>
        {file && <Message tone="plain">{file.name}</Message>}
        <label>
          <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 6 }}>Backup file, from iCloud Drive or this device</span>
          {/* No file types are listed, because an iPhone would then grey out backup files. */}
          <input type="file" onChange={(event) => void choose(event)} style={{ font: 'inherit', maxWidth: '100%', minHeight: 44 }} />
        </label>
        {file && <PassphraseField label="Passphrase for this backup" value={passphrase} problem={problem} onChange={(event) => { setPassphrase(event.target.value); setProblem(undefined); }} />}
      </Stack>
      {file && <Actions><Button type="submit" disabled={isOpening || passphrase === ''}>{isOpening ? 'Unlocking…' : 'Unlock and check'}</Button></Actions>}
      <Note>Nothing changes until you’ve seen what’s in the backup and said yes.</Note>
    </form>
  );
}

function ConfirmRestore({ opened, onCancel, onRestored }: { opened: OpenedBackup; onCancel(): void; onRestored(): void }) {
  const { backups, drive } = useApp();
  const isShared = useStore(drive.state).stage === 'on';
  const [isWorking, setIsWorking] = useState(false);
  const { start, jobWindow } = useDriveJob();
  const { portfolio: store } = useWorkspace();
  const { portfolio: current, backup } = useStore(store);
  const now = useNow(60_000);
  const [problem, setProblem] = useState<string>();
  const { portfolio } = opened;
  const { prices, indicators } = splitWatchlist(portfolio);
  const held = Object.keys(portfolio.instruments).filter((id) => positionOf(portfolio, id).units > 0).length;
  const cash = cashNow(portfolio);
  const hasUnsaved = backupStatus(backup, now) !== 'backed-up';
  const changedHere = lastChange(current);
  const changedInBackup = lastChange(portfolio);
  const isOlder = changedHere !== null && changedHere > (changedInBackup ?? 0);
  const isEmpty = isEmptyPortfolio(current);

  async function replace(): Promise<void> {
    if (isShared) {
      start({
        title: 'Restoring your backup',
        doneTitle: 'Restored',
        doneText: 'The backup is on this device. Your other devices get it once they and this one have synced.',
        work: (onStep) => drive.restore(opened, onStep),
        onDone: onRestored,
      });
      return;
    }
    setIsWorking(true);
    try {
      await backups.restore(store, opened);
      onRestored();
    } catch (error) {
      setIsWorking(false);
      setProblem(error instanceof Error ? error.message : 'It could not be restored. Nothing was changed.');
    }
  }

  return (
    <>
      <Row title={formatDateTime(opened.createdAt)} detail="Unlocked and checked" end={<span />} />
      <Row title="Stocks held" end={<strong>{held}</strong>} />
      <Row title="Trades" end={<strong>{portfolio.trades.length}</strong>} />
      <Row title="Cash" end={<strong>{cash ? formatCash(cash.balance) : 'Not set'}</strong>} />
      {portfolio.assets.length > 0 && <Row title="Assets" end={<strong>{portfolio.assets.length}</strong>} />}
      <Row title="Watchlist" end={<strong>{prices.length}</strong>} />
      {indicators.length > 0 && <Row title="Indicators" end={<strong>{indicators.length}</strong>} />}
      <div style={{ padding: 12, display: 'grid', gap: 10 }}>
        {!isEmpty && isOlder && (
          <Message tone="problem">
            <strong>This backup is older than what’s here.</strong> Last change here: {formatDateTime(changedHere)}. Last change in the backup: {changedInBackup ? formatDateTime(changedInBackup) : 'none'}.
          </Message>
        )}
        {!isEmpty && (
          <Message tone="warning">
            <strong>{isShared ? 'This replaces everything on all your synced devices.' : 'This replaces everything here now.'}</strong> {hasUnsaved ? 'Some of it isn’t in any backup, and you’d lose it.' : 'What’s here is already backed up.'}
          </Message>
        )}
        {problem && <Message tone="problem">{problem}</Message>}
      </div>
      <Actions>
        {!isEmpty && hasUnsaved && <Button onClick={() => go({ screen: 'backup' })}>Back up this device first</Button>}
        <Button look={isEmpty ? 'primary' : 'raised'} disabled={isWorking} onClick={() => void replace()}>{isWorking ? 'Restoring…' : isEmpty ? 'Restore' : isOlder ? 'Replace with the older backup' : 'Replace everything'}</Button>
        <Button look="link" onClick={onCancel}>Cancel</Button>
      </Actions>
      {jobWindow}
    </>
  );
}
