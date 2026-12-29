import { useState } from 'react';
import { Actions, Button, Card, Message, Note, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { goBack } from '../router';
import { DriveProblem, NotConnected } from './SignInButton';
import { describeAge } from './syncText';

/** Turns on a plain summary in the user's Drive, for an assistant they have chosen to read. */
export function AssistantSummaryScreen() {
  const { drive } = useApp();
  const { mode } = useWorkspace();
  const { stage } = useStore(drive.state);
  return (
    <>
      <ScreenHeader title="Summary for Claude" onBack={goBack} />
      {mode === 'demo' ? <Note>Leave the demo first. Demo data is never sent anywhere.</Note> : stage === 'on' ? <Summary /> : <NotConnected />}
    </>
  );
}

function Summary() {
  const { summary } = useApp();
  const { sharesSummary } = useStore(useWorkspace().choices);
  const { writtenAt, problem } = useStore(summary.state);
  const now = useNow(15_000);
  const [preview, setPreview] = useState<string | null>(null);

  return (
    <>
      <Note>Keeps a text file called “Portfolio summary” in your Google Drive, so Claude, or another assistant you have connected to your Drive, can answer questions about your portfolio.</Note>
      <Stack><Message tone="warning"><strong>This file isn’t locked.</strong> Google, and any assistant you let into your Drive, can read what you hold, what it’s worth, your cash, your profit and what’s on your watchlist.</Message></Stack>
      <div style={{ paddingTop: 12 }}>
        <Card>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <input type="checkbox" style={{ width: 24, height: 24, flex: 'none' }} checked={sharesSummary} onChange={(event) => summary.setOn(event.target.checked)} />
            <span><strong style={{ fontSize: 17 }}>Keep a summary in my Drive</strong><br />Updated after each change, and about every hour while the app is open. Turning it off moves the file to your Drive’s bin.</span>
          </label>
        </Card>
      </div>
      <DriveProblem problem={problem} />
      {sharesSummary && !problem && <Note>{writtenAt === null ? 'Waiting to write it…' : `Written ${describeAge(writtenAt, Math.max(now, writtenAt))}.`}</Note>}
      <Actions><Button look="link" aria-expanded={preview !== null} onClick={() => setPreview(preview === null ? summary.preview() : null)}>{preview === null ? 'See exactly what’s in it' : 'Hide it'}</Button></Actions>
      {preview !== null && <Card><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 14 }}>{preview}</p></Card>}
      <SectionTitle title="How to use it" />
      <Note>In Claude, connect Google Drive under Settings, Connectors. Then ask something like: “Read Portfolio summary in my Google Drive. Which holding has lost me the most?”</Note>
      <Note>It never holds your trades, your broker’s references, your price keys or your passphrase. Nothing an assistant writes in it reaches this app.</Note>
    </>
  );
}
