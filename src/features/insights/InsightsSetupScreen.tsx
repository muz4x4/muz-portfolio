import { useEffect, useMemo, useState } from 'react';
import { claudeAddress, CLAUDE_TASKS, placeOf, suggestTimes, timesInWords } from '../../domain';
import { Actions, Button, Card, Field, FieldClear, LinkButton, Message, Note, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { CopyButton } from '../CopyButton';
import { DriveProblem, NotConnected, useNeedsSignIn } from '../drive/SignInButton';
import { useApp, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { CHANGE_TIMES, changeTimes, insightsPrompt } from './insightsPrompt';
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
          <Note>A short read on how the US market went overnight, what moved your stocks and why, with links to the stories. On days without US trading, it covers the world economy instead. Your own Claude writes it every day, at the times you choose, and leaves it in your Google Drive. The app shows the newest.</Note>
          {stage === 'on' ? <Steps /> : <NotConnected />}
        </>
      )}
    </>
  );
}

function Steps() {
  const { summary } = useApp();
  const { sharesSummary } = useStore(useWorkspace().choices);
  return (
    <>
      <Stack><Message tone="warning"><strong>These files aren’t locked.</strong> Google, and any assistant you let into your Drive, can read which stocks you hold, how many, what they’ve gained or lost, and what you’re watching.</Message></Stack>
      <SectionTitle title="1. Tell Claude what you hold" />
      {sharesSummary
        ? <Stack><Message tone="good">Summary for Claude is on ✓</Message></Stack>
        : <><Note>This keeps a plain text file of your holdings, cash, profit and watchlist in your Drive. Claude reads what you hold and watch from it.</Note><Actions><Button onClick={() => summary.setOn(true)}>Turn on Summary for Claude</Button></Actions></>}
      <SectionTitle title="2. Make the sheet" />
      <Sheet />
      <SectionTitle title="3. In Claude" />
      <InClaude />
      <SectionTitle title="4. Save the link to your task" />
      <TaskLink />
      <SectionTitle title="5. Guide it, if you like" />
      <Note>Say what to cover, what to skip and how long to make it. You can change it any time.</Note>
      <Actions><Button look="raised" onClick={() => go({ screen: 'insights-guide' })}>Guide my Insights</Button></Actions>
      <SectionTitle title="Good to know" />
      <Note>Each run uses some of your Claude allowance, whether you read it or not. Claude knows what you hold only as of the last time you opened this app, and the page says when that was.</Note>
      <Note>To change the times later, send Claude this, with your own times: “{CHANGE_TIMES}”</Note>
      <Note>On weekends and US holidays it’s shorter: news from the world economy, and any coin that moved a lot. If you set up your task before version 0.44.0, it skips those days until you give it the new words. Help, Insights says how.</Note>
      <Note>To stop it, delete the task in Claude and turn off the switch above. You can delete the sheet in your Drive.</Note>
    </>
  );
}

/** Done only once. When one has already come, the steps are put away, so nobody makes a second task by mistake. */
function InClaude() {
  const { latest } = useStore(useApp().insights.state);
  const { choices } = useWorkspace();
  const { insightsTask, insightsTimes } = useStore(choices);
  const [isWanted, setIsWanted] = useState(false);
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [zone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [now] = useState(() => Date.now());
  const suggested = useMemo(() => suggestTimes(zone, now), [zone, now]);
  // Kept as the user left them, so that a time doesn't jump to the other box while it is being chosen.
  const [boxes, setBoxes] = useState<{ first: string; second: string } | null>(null);
  const times = insightsTimes ?? suggested;
  const { first, second } = boxes ?? { first: times[0] ?? '', second: times[1] ?? '' };
  if (latest && !isWanted) {
    return (
      <>
        <Stack><Message tone="good">Claude is already writing your Insights ✓ There’s nothing more to do here. It runs at the times set in your task in Claude. This app can’t see them.</Message></Stack>
        <Actions><LinkButton look="raised" href={insightsTask || CLAUDE_TASKS}>See its times in Claude</LinkButton><Button look="link" onClick={() => setIsWanted(true)}>Show the steps again</Button></Actions>
      </>
    );
  }
  const words = insightsPrompt({ times: [...times], zone });
  const hasTime = times.length > 0;

  function choose(next: { first: string; second: string }): void {
    setBoxes(next);
    choices.change({ insightsTimes: [...new Set([next.first, next.second])].filter((time) => time !== '').sort() });
  }

  return (
    <>
      {latest && <Stack><Message tone="warning">These steps are for making a new task. The app can’t see the times your own task runs at.</Message></Stack>}
      <Note>Choose when Claude writes it, in {placeOf(zone)} time. We suggest {timesInWords(suggested)}: one while the US market is open, and one after it closes, whatever the clocks do during the year. One is enough: tap the cross in the other to empty it.</Note>
      <div className={styles.times}>
        <Field label="First time" type="time" value={first} hint={first === '' ? 'Empty' : undefined} onChange={(event) => choose({ first: event.target.value, second })}
          action={first !== '' && <FieldClear label="Empty the first time" onClick={() => choose({ first: '', second })} />} />
        <Field label="Second time" type="time" value={second} hint={second === '' ? 'Empty' : undefined} onChange={(event) => choose({ first, second: event.target.value })}
          action={second !== '' && <FieldClear label="Empty the second time" onClick={() => choose({ first, second: '' })} />} />
      </div>
      <div role="status">{boxes && <Note>Saved in this app ✓{latest && ' This doesn’t change the task you already have, because its times are kept in Claude.'}</Note>}</div>
      {hasTime
        ? <Note>With {times.length > 1 ? 'these times' : 'this time'}, a new task will run every day at {timesInWords(times)}. More runs use more of your Claude allowance.</Note>
        : <Stack><Message tone="warning">Choose at least one time. Then you can copy the words for Claude.</Message></Stack>}
      {latest && insightsTimes && hasTime && (
        <>
          <Note>To change that task too, send Claude this in the chat where you made it: “{changeTimes(times)}”</Note>
          <Actions><CopyButton label="Copy the change for Claude" text={changeTimes(times)} fallback="Press and hold the words above to copy them." /></Actions>
        </>
      )}
      <ol className={styles.steps}>
        <li>You need a paid Claude account. In Settings, Connectors, connect <strong>Google Drive</strong> and <strong>Google Sheets</strong>.</li>
        <li>Copy the words below and send them to Claude in a new chat. It asks you to approve one scheduled task. Tap <strong>Schedule</strong>.</li>
        <li>Open the link Claude gives you to the task. Check that its connectors are <strong>only Google Drive and Google Sheets</strong>, and remove any others, such as your email. It doesn’t need them.</li>
        <li>Tap <strong>Run now</strong> for the first one.</li>
      </ol>
      <Actions>
        {hasTime && <CopyButton label="Copy the words for Claude" text={words} fallback="Tap See the words, then press and hold to copy them." />}
        <LinkButton look="raised" href="https://claude.ai/new">Open Claude</LinkButton>
        {hasTime && <Button look="link" aria-expanded={isPromptOpen} onClick={() => setIsPromptOpen(!isPromptOpen)}>{isPromptOpen ? 'Hide the words' : 'See the words'}</Button>}
      </Actions>
      {isPromptOpen && hasTime && <p className={styles.words}>{words}</p>}
      <Note>If Claude starts opening web pages in that chat, stop it. It only needs to make the task.</Note>
    </>
  );
}

/** So New Insights now opens the task itself, not the list of them. */
function TaskLink() {
  const { choices } = useWorkspace();
  const { insightsTask } = useStore(choices);
  const [text, setText] = useState(insightsTask);
  const [problem, setProblem] = useState<string | undefined>();
  const isSaved = insightsTask !== '' && text === insightsTask;

  function save(): void {
    const address = text.trim() === '' ? '' : claudeAddress(text);
    if (address === null) return setProblem('That isn’t a claude.ai link. Copy the address of your task’s page.');
    setText(address);
    choices.change({ insightsTask: address });
  }

  return (
    <>
      <Note>New Insights now, on the Insights page, opens your task in Claude so you can tap Run now. Claude gives you the link when it sets up the task. Paste it here. Without it, the button opens your list of tasks.</Note>
      <form onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className={styles.box}>
          <Field label="Link to your task" inputMode="url" autoCapitalize="none" placeholder={`${CLAUDE_TASKS}/…`} value={text} problem={problem}
            hint={isSaved ? 'Saved ✓' : undefined} onChange={(event) => { setText(event.target.value); setProblem(undefined); }} />
        </div>
        <Actions><Button type="submit" look="raised" disabled={text.trim() === insightsTask}>Save the link</Button></Actions>
      </form>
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
      {!hasSheet && !needsSignIn && <Actions><Button disabled={isBusy} aria-busy={isBusy} onClick={make}>{isBusy ? 'Looking in your Drive…' : 'Make the sheet'}</Button></Actions>}
      {hasSheet && latest && <Actions><Button look="raised" onClick={() => go({ screen: 'insights' })}>Open the newest</Button></Actions>}
    </>
  );
}
