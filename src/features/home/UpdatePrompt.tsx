import { useState } from 'react';
import { backupStatus } from '../../domain';
import { Button, Dialog, Message } from '../../ui';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go } from '../router';

/** How often it looks whether a sync or backup has finished. */
const LOOK_EVERY = 500;

/** Asks before switching to a version that has downloaded, and says what switching now would interrupt. */
export function UpdatePrompt({ version, onLater }: { version: string | null; onLater(): void }) {
  const { updates, drive } = useApp();
  const { mode, portfolio } = useWorkspace();
  const { past, undone } = useStore(portfolio.steps);
  const now = useNow(LOOK_EVERY);
  const status = backupStatus(useStore(portfolio).backup, now);
  const isBusy = drive.isWorking();
  const canUndo = past.length + undone.length > 0;
  const [isSwitching, setIsSwitching] = useState(false);
  const heading = version ? `Update to ${version} now?` : 'Update now?';

  function backUp(): void {
    // Home stays open beside the backup screen on an iPad, and this would cover both.
    onLater();
    go({ screen: 'backup' });
  }

  function update(): void {
    setIsSwitching(true);
    updates.switchNow();
  }

  return (
    <Dialog label={heading}>
      <h2 style={{ fontSize: 24 }}>{heading}</h2>
      <p style={{ margin: '8px 0 14px', lineHeight: 1.4 }}>You have {updates.version}. The app closes and opens again, which takes a few seconds. Your data stays.</p>
      {isBusy && <div style={{ marginBottom: 10 }}><Message tone="warning">A sync or backup is running. You can update as soon as it finishes.</Message></div>}
      {canUndo && <div style={{ marginBottom: 10 }}><Message tone="warning">You can still undo what you changed since you opened the app. Once you update, you can’t.</Message></div>}
      {mode === 'real' && status !== 'backed-up' && (
        <div style={{ marginBottom: 10 }}>
          <Message tone="warning">Something has changed since your last backup.</Message>
          <Button look="link" onClick={backUp}>Back up first</Button>
        </div>
      )}
      <Button disabled={isBusy || isSwitching} onClick={update}>{isSwitching ? 'Updating…' : 'Update'}</Button>
      {!isSwitching && <Button look="link" onClick={onLater}>Later</Button>}
    </Dialog>
  );
}
