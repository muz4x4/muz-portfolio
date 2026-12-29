import { useState } from 'react';
import { Button, Message, Stack } from '../../ui';
import { UpdatePrompt } from '../home/UpdatePrompt';
import { useApp, useStore, useWorkspace } from '../hooks';
import { useUpdateCheck } from '../useUpdateCheck';

/** Sync has stopped here because another device saved something this version can't read. Says so, with the way to fix it. */
export function OldVersion() {
  const { drive, updates, movedTo } = useApp();
  const { mode } = useWorkspace();
  const { stage, status } = useStore(drive.state);
  const update = useStore(updates.state);
  const newAddress = useStore(movedTo);
  const { looking, look } = useUpdateCheck();
  const [isAsking, setIsAsking] = useState(false);
  if (mode === 'demo' || stage !== 'on' || status !== 'old-version') return null;

  // A copy at the old address gets no more updates, so a button to look for one would lead nowhere.
  if (newAddress !== null && update.stage === 'current') {
    return <Message tone="warning"><strong>Another device has a newer version of the app.</strong> This copy can’t be updated, because the app has moved to {new URL(newAddress).host}. Your data here is safe.</Message>;
  }

  return (
    <Stack>
      <Message tone="warning"><strong>Another device has a newer version of the app.</strong> Update this one to keep syncing. Your data here is safe.</Message>
      {update.stage === 'ready' && <Button onClick={() => setIsAsking(true)}>Update now</Button>}
      {update.stage === 'downloading' && (
        <>
          <Button disabled>Getting the update…</Button>
          <div role="status">
            <Message tone="plain">{update.isSlow ? 'This is taking longer than usual. The app will open itself again once you stop touching the screen.' : 'This can take a minute. You can keep using the app.'}</Message>
          </div>
          {update.isSlow && <Button look="raised" onClick={updates.reopen}>Open the app again now</Button>}
        </>
      )}
      {update.stage === 'current' && (
        <>
          <Button disabled={looking === 'yes'} onClick={() => void look()}>{looking === 'yes' ? 'Checking…' : 'Check for update'}</Button>
          {looking === 'failed' && <Message tone="plain">Couldn’t get the update. Check that you’re online, then try again in a minute.</Message>}
          {looking === 'newest' && <Message tone="plain">The new version isn’t out for this device yet. Try again in a few minutes.</Message>}
        </>
      )}
      {isAsking && update.stage === 'ready' && <UpdatePrompt version={update.version} onLater={() => setIsAsking(false)} />}
    </Stack>
  );
}
