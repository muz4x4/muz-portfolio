import { useEffect, useState, type ReactNode } from 'react';
import { Actions, Button, LinkButton, Message, Note, SectionTitle, Stack } from '../../ui';
import { CopyButton } from '../CopyButton';
import { useApp, useStore } from '../hooks';
import { AutomaticSwitch } from './AutomaticSwitch';
import { CLAUDE_PROMPT, DONE_LABEL, TO_DO_LABEL } from './claudePrompt';
import { DriveProblem, useNeedsSignIn } from './SignInButton';
import styles from './drive.module.css';

/** The parts outside the app: labels in Gmail, and a daily check by the user's own Claude. What goes before them is in `children`. */
export function EmailSteps({ children }: { children?: ReactNode }) {
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  return (
    <>
      <Note>Each morning Claude looks in your Gmail for a new IG statement and adds it to the sheet, and the app loads it from there. It reads IG Australia’s share trading statements only, and needs your own paid Claude account.</Note>
      {children}
      <SectionTitle title="In Gmail, on a computer" />
      <ol className={styles.steps}>
        <li>Make two labels: <strong>{TO_DO_LABEL}</strong> and <strong>{DONE_LABEL}</strong>.</li>
        <li>Open an IG statement email. In the three-dot menu at the top, choose <strong>Filter messages like these</strong>, tick <strong>Has attachment</strong>, then <strong>Create filter</strong>.</li>
        <li>Tick <strong>Apply the label</strong>, choose {TO_DO_LABEL}, and save.</li>
      </ol>
      <SectionTitle title="In Claude" />
      <ol className={styles.steps}>
        <li>In Settings, Connectors, connect <strong>Gmail</strong>, <strong>Google Drive</strong> and <strong>Google Sheets</strong>.</li>
        <li>Copy the words below and send them to Claude in a new chat. Say yes when it asks to use Gmail and your sheet.</li>
      </ol>
      <Actions>
        <CopyButton label="Copy the words for Claude" text={CLAUDE_PROMPT} fallback="Tap See the words, then press and hold to copy them." />
        <LinkButton look="raised" href="https://claude.ai/new">Open Claude</LinkButton>
        <Button look="link" aria-expanded={isPromptOpen} onClick={() => setIsPromptOpen(!isPromptOpen)}>{isPromptOpen ? 'Hide the words' : 'See the words'}</Button>
      </Actions>
      {isPromptOpen && <p className={styles.words}>{CLAUDE_PROMPT}</p>}
      <Stack><Message tone="warning">Claude will be able to read your Gmail and this sheet, which isn’t locked. Skip this if you’re not happy with that.</Message></Stack>
      <Note>To stop it, delete the task in Claude and turn off the switch here.</Note>
    </>
  );
}

/** The whole job in the setup guide, where the sheet and the switch aren't already on the screen. */
export function EmailStatementsStep() {
  const { drive } = useApp();
  const { stage } = useStore(drive.state);
  if (stage !== 'on') return <Note>This needs Google Drive. Go back a step to connect it, or skip this and do it later: tap the gear, Google Drive, Statement inbox.</Note>;
  return (
    <>
      <EmailSteps>
        <SectionTitle title="First, the sheet" />
        <MakeSheet />
      </EmailSteps>
      <SectionTitle title="Last, turn it on here" />
      <AutomaticSwitch />
    </>
  );
}

function MakeSheet() {
  const { statements } = useApp();
  const contents = useStore(statements.contents);
  const needsSignIn = useNeedsSignIn();
  const [isBusy, setIsBusy] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const fail = (error: unknown) => setProblem(error instanceof Error ? error.message : 'That didn’t work. Try again.');

  // Another of the user's devices may have made it already.
  useEffect(() => {
    let isCurrent = true;
    statements.check()
      .catch((error: unknown) => isCurrent && fail(error))
      .finally(() => isCurrent && setIsBusy(false));
    return () => {
      isCurrent = false;
    };
  }, [statements]);

  if (contents) return <Stack><Message tone="good">Your Statement inbox sheet is ready ✓</Message></Stack>;
  return (
    <>
      <DriveProblem problem={problem} />
      {!needsSignIn && <Actions><Button disabled={isBusy} onClick={() => {
        setIsBusy(true);
        setProblem(null);
        void statements.create().catch(fail).finally(() => setIsBusy(false));
      }}>{isBusy ? 'Looking in your Drive…' : 'Make the sheet'}</Button></Actions>}
    </>
  );
}
