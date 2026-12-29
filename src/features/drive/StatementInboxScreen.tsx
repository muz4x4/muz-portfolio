import { useEffect, useState } from 'react';
import type { InboxContents } from '../../services';
import { Actions, Button, Card, Message, Note, ScreenHeader, Stack } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';

export function StatementInboxScreen() {
  const { drive } = useApp();
  const { mode } = useWorkspace();
  const { stage } = useStore(drive.state);
  return (
    <>
      <ScreenHeader title="Statement inbox" onBack={goBack} />
      {mode === 'demo' && <Note>Leave the demo first. Demo data is never sent anywhere.</Note>}
      {mode === 'real' && (stage === 'on' ? <Inbox /> : <NotConnected />)}
    </>
  );
}

function NotConnected() {
  return (
    <>
      <Note>This needs Google Drive.</Note>
      <Actions><Button onClick={() => go({ screen: 'drive' })}>Connect Google Drive</Button></Actions>
    </>
  );
}

/** Proves that the sheet can be passed both ways. Nothing in it is loaded yet. */
function Inbox() {
  const { inbox } = useApp().drive;
  const [contents, setContents] = useState<InboxContents | null>();
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    inbox.look()
      .then((next) => isCurrent && setContents(next), (error: unknown) => isCurrent && setProblem(textOf(error)))
      .finally(() => isCurrent && setIsBusy(false));
    return () => {
      isCurrent = false;
    };
  }, [inbox]);

  async function run(work: () => Promise<InboxContents | null>): Promise<void> {
    setIsBusy(true);
    setProblem(undefined);
    try {
      setContents(await work());
    } catch (error) {
      setProblem(textOf(error));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      <Note>A Google Sheet in your Drive that an assistant such as Claude can add your broker’s statements to. This is a test: the app counts the rows and loads nothing.</Note>
      <Stack><Message tone="warning">Unlike your backups, this sheet isn’t locked. Google, and any assistant you let into your Drive, can read what’s in it.</Message></Stack>
      {contents && (
        <div style={{ paddingTop: 12 }}>
          <Card>
            <strong style={{ fontSize: 20 }}>{contents.rowCount === 0 ? 'The sheet is ready' : `${contents.rowCount} ${contents.rowCount === 1 ? 'row' : 'rows'} found`}</strong>
            <div style={{ color: 'var(--muted)', overflowWrap: 'anywhere' }}>
              {contents.rowCount === 0 ? 'It’s called Statement inbox, in the Muz Portfolio folder in your Drive. It has no rows yet.' : `Newest: ${contents.newestKey?.slice(0, 80) || 'no key'}`}
            </div>
          </Card>
        </div>
      )}
      {problem && <div style={{ padding: '10px 12px 0' }}><Message tone="problem">{problem}</Message></div>}
      <Actions>
        {contents === null
          ? <Button disabled={isBusy} onClick={() => void run(inbox.create)}>{isBusy ? 'Making the sheet…' : 'Make the sheet'}</Button>
          : <Button look="raised" disabled={isBusy} onClick={() => void run(inbox.look)}>{isBusy ? 'Looking in your Drive…' : 'Check again'}</Button>}
      </Actions>
    </>
  );
}

function textOf(error: unknown): string {
  return error instanceof Error ? error.message : 'That didn’t work. Try again.';
}
