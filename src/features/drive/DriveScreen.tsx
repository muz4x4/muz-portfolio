import { useEffect, useState, type FormEvent } from 'react';
import type { FoundInDrive } from '../../services';
import { Actions, Button, Card, Field, Message, Note, Row, ScreenHeader, Segments, Stack } from '../../ui';
import { PassphraseForm } from '../backups/PassphraseForm';
import { useApp, useNow, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { Questions } from './Questions';
import { describeAge, describeSync } from './syncText';

export function DriveScreen() {
  const { mode } = useWorkspace();
  return (
    <>
      <ScreenHeader title="Google Drive" onBack={goBack} />
      {mode === 'demo' ? <Note>Leave the demo first. Demo data is never sent anywhere.</Note> : <DriveSteps />}
    </>
  );
}

/** Connecting, and everything after it. In the setup guide no other screen can be opened, so nothing links to one. */
export function DriveSteps({ isInGuide = false, onJoined }: { isInGuide?: boolean; onJoined?: () => void }) {
  const { stage } = useStore(useApp().drive.state);
  if (stage === 'off') return <Connect />;
  if (stage === 'joining') return <Join isInGuide={isInGuide} onJoined={onJoined} />;
  return isInGuide ? <BackUpToDrive /> : <Connected />;
}

function Connect() {
  const { problem } = useStore(useApp().drive.state);
  return (
    <>
      <Note>Backs up by itself when something changes, and keeps your devices in step. Google can’t read any of it, because it’s locked with your passphrase first.</Note>
      <Note>The app can only see files it made, never the rest of your Drive. Google sees that the files exist, their size and when they change.</Note>
      {problem && <Stack><Message tone="problem">{problem}</Message></Stack>}
      <Actions><SignInButton text="Connect Google Drive" /></Actions>
    </>
  );
}

function SignInButton({ text }: { text: string }) {
  const { drive } = useApp();
  const [stage, setStage] = useState<'ready' | 'leaving' | 'unreachable'>('ready');

  async function signIn(): Promise<void> {
    setStage('leaving');
    if (!(await drive.signIn())) setStage('unreachable');
  }

  return (
    <>
      <Button disabled={stage === 'leaving'} onClick={() => void signIn()}>{stage === 'leaving' ? 'Opening Google…' : text}</Button>
      {stage === 'unreachable' && <Message tone="problem">Google can’t be reached. Check your connection, then try again.</Message>}
    </>
  );
}

/** Signed in, but nothing is shared until the user has seen what is in Drive and agreed. */
function Join({ isInGuide, onJoined }: { isInGuide: boolean; onJoined: (() => void) | undefined }) {
  const { drive, backups } = useApp();
  const { email } = useStore(drive.state);
  const hasPassphrase = useStore(backups.hasPassphrase);
  const { trades, cashEntries, watchlist, movements } = usePortfolio();
  const [found, setFound] = useState<FoundInDrive | null>(null);
  const [how, setHow] = useState<'drive' | 'combine' | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const hasDataHere = trades.length + cashEntries.length + watchlist.length + movements.length > 0;

  useEffect(() => {
    let isCurrent = true;
    drive.look().then(
      (next) => isCurrent && setFound(next),
      () => isCurrent && setProblem('Google Drive couldn’t be read. Check your connection, then try again.'),
    );
    return () => {
      isCurrent = false;
    };
  }, [drive, attempt]);

  if (!found) {
    return problem
      ? <><Stack><Message tone="problem">{problem}</Message></Stack><Actions><Button onClick={() => { setProblem(undefined); setAttempt(attempt + 1); }}>Try again</Button><SignInButton text="Sign in again" /></Actions></>
      : <Note>Looking in your Google Drive…</Note>;
  }
  if (!found.hasCopies && !hasPassphrase) {
    return <><Note>Signed in{email && ` as ${email}`}. Now choose a passphrase. It locks your data before it leaves this device.</Note><PassphraseForm /></>;
  }

  const mustChoose = found.hasCopies && hasDataHere;

  async function join(event: FormEvent): Promise<void> {
    event.preventDefault();
    setIsBusy(true);
    setProblem(undefined);
    try {
      await drive.join(mustChoose && how === 'drive' ? 'drive' : 'combine', passphrase || null);
      onJoined?.();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That didn’t work. Nothing was changed.');
      setIsBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void join(event)} autoComplete="off">
      <Note>{email ? `Signed in as ${email}. ` : ''}{found.hasCopies ? 'Your other device already keeps its data here.' : 'Nothing is here yet, so this device will be the first.'}</Note>
      <Stack>
        {found.needsPassphrase && (
          <Field label="The passphrase from your other device" autoCapitalize="none" value={passphrase} hint="It locks this device’s backups from now on too." onChange={(event) => setPassphrase(event.target.value)} />
        )}
        {mustChoose && (
          <>
            <Message tone="warning"><strong>This device has data too.</strong> If you loaded the same things on both, use the copy from Drive.</Message>
            <Segments<'drive' | 'combine'>
              label="What to do with the data on this device" value={how} onChange={setHow}
              options={[{ value: 'drive', text: 'Use Drive’s copy' }, { value: 'combine', text: 'Combine both' }]}
            />
            {how === 'drive' && <Message tone="warning">What’s on this device now will be replaced.{!isInGuide && <> <button type="button" style={{ textDecoration: 'underline', fontWeight: 700 }} onClick={() => go({ screen: 'backup' })}>Back it up to a file first</button> if you might want it.</>}</Message>}
            {how === 'combine' && <Message tone="plain">Trades with the same broker reference count once. Anything typed on both without a reference will be there twice.</Message>}
          </>
        )}
        {problem && <Message tone="problem">{problem}</Message>}
      </Stack>
      <Actions>
        <Button type="submit" disabled={isBusy || (mustChoose && !how) || (found.needsPassphrase && passphrase === '')}>{isBusy ? 'Starting…' : 'Start backing up and syncing'}</Button>
        <Button look="link" onClick={() => void drive.disconnect()}>Don’t connect</Button>
      </Actions>
    </form>
  );
}

function Connected() {
  const { drive } = useApp();
  const state = useStore(drive.state);
  const now = useNow(15_000);
  const [isLeaving, setIsLeaving] = useState(false);
  const isBusy = state.status === 'saving' || state.status === 'syncing';

  return (
    <>
      <Card>
        <strong style={{ fontSize: 20 }}>{describeSync(state, 0)}</strong>
        <div style={{ color: 'var(--muted)' }}>Last synced {describeAge(state.lastSyncedAt, Math.max(now, state.lastSyncedAt ?? 0))}{state.email && ` with ${state.email}`}</div>
      </Card>
      {state.problem && <div style={{ padding: '10px 12px 0' }}><Message tone="problem">{state.problem}</Message></div>}
      {state.status === 'sign-in' && <><Note>Google asks for this from time to time. Your changes are safe on this device, and sync once you sign in.</Note><Actions><SignInButton text="Sign in to Google" /></Actions></>}
      {state.status === 'passphrase' && <Unlock />}
      <Questions />
      <BackUpToDrive />
      <Row icon="file" title="Restore a backup" detail="Pick from the list in your Drive" onClick={() => go({ screen: 'restore' })} />
      <Actions>
        <Button look="raised" disabled={isBusy} onClick={() => void drive.sync()}>{isBusy ? 'Syncing…' : 'Sync now'}</Button>
        {isLeaving ? (
          <>
            <Message tone="warning">This device stops syncing and backing up. Your data stays here, and what’s in Drive stays there.</Message>
            <Button look="danger" onClick={() => void drive.disconnect()}>Disconnect</Button>
            <Button look="link" onClick={() => setIsLeaving(false)}>Stay connected</Button>
          </>
        ) : <Button look="link" onClick={() => setIsLeaving(true)}>Disconnect Google Drive</Button>}
      </Actions>
    </>
  );
}

/** One tap makes a backup at once. The app also makes its own after changes. */
export function BackUpToDrive() {
  const { drive } = useApp();
  const [stage, setStage] = useState<'ready' | 'working' | 'done'>('ready');
  const [problem, setProblem] = useState<string | null>(null);

  async function backUp(): Promise<void> {
    setStage('working');
    setProblem(null);
    try {
      await drive.backUpNow();
      setStage('done');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'It couldn’t be backed up.');
      setStage('ready');
    }
  }

  return (
    <>
      <Row icon="backup" title="Backs up by itself" detail="Soon after you change something. The newest 7 are kept, in the Muz Portfolio folder in your Drive." />
      <Actions><Button disabled={stage === 'working'} onClick={() => void backUp()}>{stage === 'working' ? 'Backing up…' : 'Back up now'}</Button></Actions>
      {(stage === 'done' || problem) && (
        <div style={{ padding: '0 12px 8px' }}>
          {problem ? <Message tone="problem">{problem}</Message> : <Message tone="good">Backed up to Google Drive.</Message>}
        </div>
      )}
    </>
  );
}

/** The passphrase was changed on another device. */
function Unlock() {
  const { drive } = useApp();
  const [passphrase, setPassphrase] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  async function unlock(event: FormEvent): Promise<void> {
    event.preventDefault();
    setIsBusy(true);
    try {
      await drive.unlock(passphrase);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That didn’t work. Try again.');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void unlock(event)} autoComplete="off">
      <Note>The passphrase was changed on your other device. Type the new one here to carry on syncing.</Note>
      <Stack><Field label="New passphrase" autoCapitalize="none" value={passphrase} problem={problem} onChange={(event) => { setPassphrase(event.target.value); setProblem(undefined); }} /></Stack>
      <Actions><Button type="submit" disabled={isBusy || passphrase === ''}>{isBusy ? 'Checking…' : 'Carry on syncing'}</Button></Actions>
    </form>
  );
}
