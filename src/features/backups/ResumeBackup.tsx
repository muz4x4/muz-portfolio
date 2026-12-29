import { useEffect } from 'react';
import { Button, Dialog, formatDateTime } from '../../ui';
import { INTERRUPTED, useBackUpToDrive } from '../drive/useBackUpToDrive';
import { useApp, useRouteScreen, useStore, useWorkspace } from '../hooks';
import { go } from '../router';

/** Picks up a backup that was cut off by leaving or closing the app. */
export function ResumeBackup() {
  const { unfinishedBackups, drive } = useApp();
  const { mode } = useWorkspace();
  const unfinished = useStore(unfinishedBackups.state);
  const { stage, status } = useStore(drive.state);
  const screen = useRouteScreen();
  const { start, jobWindow } = useBackUpToDrive(INTERRUPTED);
  // Waits for the first sync, because until then the app may still go to Google to renew the sign-in.
  const canRestart = mode === 'real' && unfinished?.to === 'drive' && stage === 'on' && status === 'synced';

  useEffect(() => {
    if (canRestart) start();
    // Once for each interruption. `start` is new on every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRestart]);

  if (mode === 'demo') return null;
  if (unfinished?.to !== 'file' || screen === 'backup') return jobWindow;
  return (
    <Dialog label="Your backup isn’t finished">
      <h2 style={{ fontSize: 24 }}>Your backup isn’t finished</h2>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>
        The app doesn’t know if the file from {formatDateTime(unfinished.madeAt)} was saved, so it isn’t counted as a backup yet.
      </p>
      <Button onClick={() => go({ screen: 'backup' })}>Finish backup</Button>
      <Button look="link" onClick={() => void unfinishedBackups.end()}>Leave it</Button>
    </Dialog>
  );
}
