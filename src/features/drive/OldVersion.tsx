import { useState } from 'react';
import { Button, Message, Stack } from '../../ui';
import { UpdatePrompt } from '../home/UpdatePrompt';
import { useApp, useStore, useWorkspace } from '../hooks';

/** Sync has stopped here because another device saved something this version can't read. Says so, with the way to fix it. */
export function OldVersion() {
  const { drive, updates, movedTo } = useApp();
  const { mode } = useWorkspace();
  const { stage, status } = useStore(drive.state);
  const update = useStore(updates.state);
  const newAddress = useStore(movedTo);
  const [looking, setLooking] = useState<'no' | 'yes' | 'found-nothing'>('no');
  const [isAsking, setIsAsking] = useState(false);
  if (mode === 'demo' || stage !== 'on' || status !== 'old-version') return null;

  // A copy at the old address gets no more updates, so a button to look for one would lead nowhere.
  if (newAddress !== null) {
    return <Message tone="warning"><strong>Another device has a newer version of the app.</strong> This copy can’t be updated, because the app has moved to {new URL(newAddress).host}. Your data here is safe.</Message>;
  }

  async function look(): Promise<void> {
    setLooking('yes');
    await updates.check();
    setLooking('found-nothing');
  }

  return (
    <Stack>
      <Message tone="warning"><strong>Another device has a newer version of the app.</strong> Update this one to keep syncing. Your data here is safe.</Message>
      {update.stage === 'ready' && <Button onClick={() => setIsAsking(true)}>Update now</Button>}
      {update.stage === 'downloading' && <Button disabled>Getting the update…</Button>}
      {update.stage === 'current' && (
        <>
          <Button disabled={looking === 'yes'} onClick={() => void look()}>{looking === 'yes' ? 'Checking…' : 'Check for update'}</Button>
          {looking === 'found-nothing' && <Message tone="plain">No update found yet. Check that you’re online, then try again in a minute.</Message>}
        </>
      )}
      {isAsking && update.stage === 'ready' && <UpdatePrompt version={update.version} onLater={() => setIsAsking(false)} />}
    </Stack>
  );
}
