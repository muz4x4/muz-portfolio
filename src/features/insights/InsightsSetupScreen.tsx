import { useEffect, useState } from 'react';
import { Actions, Button, Card, LinkButton, Message, Note, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { CopyButton } from '../CopyButton';
import { DriveProblem, NotConnected, useNeedsSignIn } from '../drive/SignInButton';
import { useApp, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { INSIGHTS_PROMPT } from './insightsPrompt';
import styles from '../drive/drive.module.css';

/** Turns Insights on, and gives the steps outside the app: the user's own Claude writes them on a schedule. */
export function InsightsSetupScreen() {
  const { mode } = useWorkspace();
  const { stage } = useStore(useApp().drive.state);
  return (
    <>
      <ScreenHeader title="Set up Insights" onBack={goBack} />
      {mode === 'demo' ? <Note>Leave the demo first. Demo data is never sent anywhere.</Note> : (
        <>
          <Note>A short read on how the US market went overnight, what moved your stocks and why, with links to the stories. Your own Claude writes it four times each trading morning and leaves it in your Google Drive. The app shows the newest.</Note>
          {stage === 'on' ? <Steps /> : <NotConnected />}
        </>
      )}
    </>
  );
}

function Steps() {
  const { summary } = useApp();
  const { sharesSummary } = useStore(useWorkspace().choices);
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  return (
    <>
      <Stack><Message tone="warning"><strong>These files aren’t locked.</strong> Google, and any assistant you let into your Drive, can read which stocks you hold, how many, and what they’ve gained or lost.</Message></Stack>
      <SectionTitle title="1. Tell Claude what you hold" />
      {sharesSummary
        ? <Stack><Message tone="good">Summary for Claude is on ✓</Message></Stack>
        : <><Note>This keeps a plain text file of your holdings, cash and profit in your Drive. Claude reads the holdings from it.</Note><Actions><Button onClick={() => summary.setOn(true)}>Turn on Summary for Claude</Button></Actions></>}
      <SectionTitle title="2. Make the sheet" />
      <Sheet />
      <SectionTitle title="3. In Claude" />
      <ol className={styles.steps}>
        <li>You need a paid Claude account. In Settings, Connectors, connect <strong>Google Drive</strong> and <strong>Google Sheets</strong>.</li>
        <li>Copy the words below and send them to Claude in a new chat. Say yes when it asks to use your Drive and your sheet.</li>
      </ol>
      <Actions>
        <CopyButton label="Copy the words for Claude" text={INSIGHTS_PROMPT} fallback="Tap See the words, then press and hold to copy them." />
        <LinkButton look="raised" href="https://claude.ai/new">Open Claude</LinkButton>
        <Button look="link" aria-expanded={isPromptOpen} onClick={() => setIsPromptOpen(!isPromptOpen)}>{isPromptOpen ? 'Hide the words' : 'See the words'}</Button>
      </Actions>
      {isPromptOpen && <p className={styles.words}>{INSIGHTS_PROMPT}</p>}
      <SectionTitle title="4. Guide it, if you like" />
      <Note>Say what to cover, what to skip and how long to make it. You can change it any time.</Note>
      <Actions><Button look="raised" onClick={() => go({ screen: 'insights-guide' })}>Guide my Insights</Button></Actions>
      <SectionTitle title="Good to know" />
      <Note>Each run uses some of your Claude allowance, whether you read it or not. Claude knows what you hold only as of the last time you opened this app, and the page says when that was.</Note>
      <Note>Nothing is written on a day the US market is closed. The last one stays, with its date.</Note>
      <Note>To stop it, delete the task in Claude and turn off the switch above. You can delete the sheet in your Drive.</Note>
    </>
  );
}

function Sheet() {
  const { insights } = useApp();
  const { showsInsights } = useStore(useWorkspace().choices);
  const { hasSheet, latest } = useStore(insights.state);
  const needsSignIn = useNeedsSignIn();
  const [isBusy, setIsBusy] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const fail = (error: unknown) => setProblem(error instanceof Error ? error.message : 'That didn’t work. Try again.');

  // Another of the user's devices may have made it already.
  useEffect(() => {
    let isCurrent = true;
    insights.check()
      .catch((error: unknown) => isCurrent && fail(error))
      .finally(() => isCurrent && setIsBusy(false));
    return () => {
      isCurrent = false;
    };
  }, [insights]);

  function make(): void {
    setIsBusy(true);
    setProblem(null);
    void insights.create().catch(fail).finally(() => setIsBusy(false));
  }

  return (
    <>
      <DriveProblem problem={problem} />
      {hasSheet && (
        <Card>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <input type="checkbox" style={{ width: 24, height: 24, flex: 'none' }} checked={showsInsights} onChange={(event) => insights.setShown(event.target.checked)} />
            <span><strong style={{ fontSize: 17 }}>Show Insights on Home</strong><br />Your Insights sheet is ready ✓</span>
          </label>
        </Card>
      )}
      {!hasSheet && !needsSignIn && <Actions><Button disabled={isBusy} onClick={make}>{isBusy ? 'Looking in your Drive…' : 'Make the sheet'}</Button></Actions>}
      {hasSheet && latest && <Actions><Button look="raised" onClick={() => go({ screen: 'insights' })}>Open the newest</Button></Actions>}
    </>
  );
}
