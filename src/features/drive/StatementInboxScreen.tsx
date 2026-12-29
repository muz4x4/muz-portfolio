import { useEffect, useMemo, useState } from 'react';
import { openStatement, planInbox, type InboxItem } from '../../services';
import { Actions, Button, Card, formatDate, Message, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { LoadFilesSteps } from '../load/LoadFilesSteps';
import { go, goBack } from '../router';
import { InboxStatement } from './InboxStatement';
import { DriveProblem, useNeedsSignIn } from './SignInButton';
import { countOf, describeState } from './statementText';

/** The statements an assistant has put in the user's sheet, and what became of each. */
export function StatementInboxScreen() {
  const { drive } = useApp();
  const { mode } = useWorkspace();
  const { stage } = useStore(drive.state);
  const [opened, setOpened] = useState<InboxItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const close = () => {
    setOpened(null);
    setIsLoading(false);
  };

  return (
    <>
      <ScreenHeader title="Statement inbox" subtitle={opened && `Statement of ${formatDate(opened.statement.printedOn)}`} onBack={opened ? close : goBack} />
      {mode === 'demo' && <Note>Leave the demo first. Demo data is never sent anywhere.</Note>}
      {mode === 'real' && (stage !== 'on' ? <NotConnected />
        : !opened ? <Inbox onOpen={setOpened} />
          : isLoading ? <LoadOne item={opened} onClose={close} />
            : <InboxStatement item={opened} onLoad={() => setIsLoading(true)} onClose={close} />)}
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

/** The same steps as for a file, so the user sees exactly what would change. */
function LoadOne({ item, onClose }: { item: InboxItem; onClose(): void }) {
  const { statements } = useApp();
  const portfolio = usePortfolio();
  const [opened] = useState(() => openStatement(portfolio, item.statement));
  return <LoadFilesSteps start={{ opened, onSaved: () => statements.settle([item.checksum]), onCancel: onClose }} onLoaded={onClose} />;
}

function Inbox({ onOpen }: { onOpen(item: InboxItem): void }) {
  const { statements, areAmountsHidden } = useApp();
  const { choices: choiceStore } = useWorkspace();
  const contents = useStore(statements.contents);
  const choices = useStore(choiceStore);
  const portfolio = usePortfolio();
  const isHidden = useStore(areAmountsHidden);
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(true);
  const needsSignIn = useNeedsSignIn();
  const plan = useMemo(
    () => planInbox(portfolio, contents?.statements ?? [], { accounts: choices.accounts, done: choices.doneStatements }, 0),
    [portfolio, contents, choices.accounts, choices.doneStatements],
  );

  useEffect(() => {
    let isCurrent = true;
    statements.check()
      .catch((error: unknown) => isCurrent && setProblem(textOf(error)))
      .finally(() => isCurrent && setIsBusy(false));
    return () => {
      isCurrent = false;
    };
  }, [statements]);

  async function run(work: () => Promise<unknown>): Promise<void> {
    setIsBusy(true);
    setProblem(null);
    try {
      const refused = await work();
      setProblem(typeof refused === 'string' ? refused : null);
    } catch (error) {
      setProblem(textOf(error));
    } finally {
      setIsBusy(false);
    }
  }

  const ready = plan.items.filter(({ state }) => state.is === 'ready').length;
  const waiting = plan.items.filter(({ state }) => state.is !== 'here' && state.is !== 'left-out');
  const settled = plan.items.filter((item) => !waiting.includes(item)).reverse();

  return (
    <>
      <Note>A Google Sheet in your Drive. An assistant such as Claude can add your broker’s statements to it, and the app loads them from there.</Note>
      <Stack><Message tone="warning">Unlike your backups, this sheet isn’t locked. Google, and any assistant you let into your Drive, can read what’s in it.</Message></Stack>
      <DriveProblem problem={problem} />
      {contents && (
        <>
          <Automatic />
          <SectionTitle title="Waiting" note={waiting.length === 0 ? '' : 'Oldest first'} />
          {waiting.length === 0 && <Note>Nothing is waiting.</Note>}
          {waiting.map((item) => <Statement key={item.checksum} item={item} isHidden={isHidden} onOpen={onOpen} />)}
        </>
      )}
      <Actions>
        {ready > 0 && <Button disabled={isBusy} onClick={() => void run(statements.loadReady)}>{`Load ${countOf(ready, 'statement')}`}</Button>}
        {!needsSignIn && (contents === null
          ? <Button disabled={isBusy} onClick={() => void run(statements.create)}>{isBusy ? 'Making the sheet…' : 'Make the sheet'}</Button>
          : <Button look="raised" disabled={isBusy} onClick={() => void run(statements.check)}>{isBusy ? 'Looking in your Drive…' : 'Check again'}</Button>)}
      </Actions>
      {contents && contents.unreadable.length > 0 && (
        <Stack><Message tone="warning">{countOf(contents.unreadable.length, 'row')} failed a check, so nothing on {contents.unreadable.length === 1 ? 'it' : 'them'} can be used: {contents.unreadable.join(', ')}.</Message></Stack>
      )}
      {settled.length > 0 && <SectionTitle title="Done" note="Newest first" />}
      {settled.map((item) => <Statement key={item.checksum} item={item} isHidden={isHidden} onOpen={onOpen} />)}
    </>
  );
}

function Statement({ item, isHidden, onOpen }: { item: InboxItem; isHidden: boolean; onOpen(item: InboxItem): void }) {
  return <Row title={formatDate(item.statement.printedOn)} detail={describeState(item, isHidden)} onClick={() => onOpen(item)} />;
}

function Automatic() {
  const { statements } = useApp();
  const { choices } = useWorkspace();
  const { loadsStatements } = useStore(choices);
  function change(isOn: boolean): void {
    choices.change({ loadsStatements: isOn });
    if (isOn) void statements.check().catch(() => undefined);
  }
  return (
    <div style={{ paddingTop: 12 }}>
      <Card>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <input type="checkbox" checked={loadsStatements} onChange={(event) => change(event.target.checked)} />
          <span><strong style={{ fontSize: 17 }}>Load clean statements by themselves</strong><br />Only when every stock is known and the cash agrees to the cent. You’ll see a message with Undo. Anything unclear waits for you.</span>
        </label>
      </Card>
    </div>
  );
}

function textOf(error: unknown): string {
  return error instanceof Error ? error.message : 'That didn’t work. Try again.';
}
