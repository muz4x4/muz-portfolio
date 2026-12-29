import { isEmptyPortfolio } from '../../domain';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { FoundInDrive } from '../../services';
import { Actions, Button, Card, Message, Note, Row, ScreenHeader, Segments, Stack } from '../../ui';
import { PassphraseField } from '../backups/PassphraseField';
import { PassphraseForm } from '../backups/PassphraseForm';
import { useApp, useNow, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { OldVersion } from './OldVersion';
import { Questions } from './Questions';
import { SignInButton, useNeedsSignIn } from './SignInButton';
import { describeAge, describeSync } from './syncText';
import { useBackUpToDrive } from './useBackUpToDrive';
import { useDriveJob, type DriveJob } from './useDriveJob';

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
export function DriveSteps({ isInGuide = false, whenOn, onJoined }: { isInGuide?: boolean; /** Shown once connected, in place of the buttons for backing up. */ whenOn?: ReactNode; onJoined?: () => void }) {
  const { drive } = useApp();
  const { stage } = useStore(drive.state);
  // The window is here because joining moves on to the next stage before it has finished.
  const { start, jobWindow } = useDriveJob();
  const connect = (work: DriveJob['work']) => start({
    title: 'Connecting this device',
    doneTitle: 'All set',
    doneText: 'This device now backs up and syncs by itself.',
    work,
    canRetry: () => drive.state.get().stage === 'on',
    onDone: onJoined,
  });
  return (
    <>
      {stage === 'off' && <Connect />}
      {stage === 'joining' && <Join isInGuide={isInGuide} onStart={connect} />}
      {stage === 'on' && (whenOn ?? (isInGuide ? <BackUpToDrive /> : <Connected />))}
      {jobWindow}
    </>
  );
}

function Connect() {
  const { problem } = useStore(useApp().drive.state);
  return (
    <>
      <Note>Backs up by itself when something changes, and keeps your devices in step. Google can’t read any of it, because it’s locked with your passphrase first.</Note>
      <Note>The app can only see files it made, never the rest of your Drive. Google sees that the files exist, their size and when they change.</Note>
      <Stack><Message tone="plain"><strong>Ask Muz to add you first.</strong> Google refuses anyone who hasn’t been added. Give the address of your Google account: usually Gmail, or another email you already sign in to Google with. A plain Outlook or iCloud address won’t work.</Message></Stack>
      {problem && <Stack><Message tone="problem">{problem}</Message></Stack>}
      <Actions><SignInButton text="Connect Google Drive" /></Actions>
    </>
  );
}

/** Signed in, but nothing is shared until the user has seen what is in Drive and agreed. */
function Join({ isInGuide, onStart }: { isInGuide: boolean; onStart(work: DriveJob['work']): void }) {
  const { drive, backups } = useApp();
  const { email } = useStore(drive.state);
  const hasPassphrase = useStore(backups.hasPassphrase);
  const portfolio = usePortfolio();
  const [found, setFound] = useState<FoundInDrive | null>(null);
  const [how, setHow] = useState<'drive' | 'combine' | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [problem, setProblem] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const hasDataHere = !isEmptyPortfolio(portfolio);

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

  function join(event: FormEvent): void {
    event.preventDefault();
    onStart((onStep) => drive.join(mustChoose && how === 'drive' ? 'drive' : 'combine', passphrase || null, onStep));
  }

  return (
    <form onSubmit={join}>
      <Note>{email ? `Signed in as ${email}. ` : ''}{found.hasCopies ? 'Your other device already keeps its data here.' : 'Nothing is here yet, so this device will be the first.'}</Note>
      <Stack>
        {found.needsPassphrase && (
          <PassphraseField label="The passphrase from your other device" value={passphrase} hint="If you saved it on that device, tap the box and pick “Muz Portfolio”. It locks this device’s backups from now on too." onChange={(event) => setPassphrase(event.target.value)} />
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
      </Stack>
      <Actions>
        <Button type="submit" disabled={(mustChoose && !how) || (found.needsPassphrase && passphrase === '')}>Start backing up and syncing</Button>
        <Button look="link" onClick={() => void drive.disconnect()}>Don’t connect</Button>
      </Actions>
    </form>
  );
}

function Connected() {
  const { drive } = useApp();
  const state = useStore(drive.state);
  const { sharesSummary, showsInsights } = useStore(useWorkspace().choices);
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
      {state.status === 'sign-in' && <>{!state.problem && <Note>Google asks for this from time to time. Your changes are safe on this device, and sync once you sign in.</Note>}<Actions><SignInButton text="Sign in to Google" /></Actions></>}
      {state.status === 'passphrase' && <Unlock />}
      <OldVersion />
      <Questions />
      {state.status !== 'sign-in' && <BackUpToDrive />}
      <Row icon="file" title="Restore a backup" detail="Pick from the list in your Drive" onClick={() => go({ screen: 'restore' })} />
      <Row icon="file" title="Statement inbox" detail="IG statements an assistant adds for you" onClick={() => go({ screen: 'statement-inbox' })} />
      <Row icon="file" title="Summary for Claude" detail={sharesSummary ? 'On. Not locked, so an assistant can read it' : 'Off. Lets an assistant read your holdings'} onClick={() => go({ screen: 'assistant-summary' })} />
      <Row icon="file" title="Insights" detail={showsInsights ? 'On. A market summary each trading morning' : 'Off. A market summary your Claude writes'} onClick={() => go({ screen: 'insights-setup' })} />
      <Actions>
        {state.status !== 'sign-in' && state.status !== 'old-version' && <Button look="raised" disabled={isBusy} onClick={() => void drive.sync()}>{isBusy ? 'Syncing…' : 'Sync now'}</Button>}
        {isLeaving ? (
          <>
            <Message tone="warning">This device stops syncing and backing up. Your data stays here, and what’s in Drive stays there.{sharesSummary && ' That includes the summary for Claude, which isn’t locked. Turn it off first to remove it.'}</Message>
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
  const { start, isWorking, jobPanel } = useBackUpToDrive();
  const needsSignIn = useNeedsSignIn();

  return (
    <>
      <Row icon="backup" title="Backs up by itself" detail="Soon after you change something. The newest 7 are kept, in the Muz Portfolio folder in your Drive." />
      {jobPanel && <div style={{ paddingTop: 12 }}>{jobPanel}</div>}
      {!isWorking && !needsSignIn && <Actions><Button onClick={start}>Back up now</Button></Actions>}
      {!jobPanel && needsSignIn && <><Note>Google wants you to sign in again before the app can back up there.</Note><Actions><SignInButton text="Sign in to Google" /></Actions></>}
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
    <form onSubmit={(event) => void unlock(event)}>
      <Note>The passphrase was changed on your other device. Type the new one here to carry on syncing.</Note>
      <Stack><PassphraseField label="New passphrase" value={passphrase} problem={problem} onChange={(event) => { setPassphrase(event.target.value); setProblem(undefined); }} /></Stack>
      <Actions><Button type="submit" disabled={isBusy || passphrase === ''}>{isBusy ? 'Checking…' : 'Carry on syncing'}</Button></Actions>
    </form>
  );
}
