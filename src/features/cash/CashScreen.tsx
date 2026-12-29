import { useState } from 'react';
import { checkCash, latestCash, parseAmount, setCash } from '../../domain';
import { Actions, Button, Card, Field, formatDateTime, formatCash, formatMove, Move, moveColour, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { describeSince } from '../describeSince';
import { useApp, useMoneySummary, useNow, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import { describeBalance } from '../money/movementText';
import { go } from '../router';
import { CashCheckCard } from './CashCheckCard';

/** The cash balance the user entered, set against their records, with its past values. */
export function CashScreen() {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const now = useNow(60_000);
  const money = describeBalance(useMoneySummary(), isHidden);
  const [balance, setBalance] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string>();
  const current = latestCash(portfolio);
  const check = checkCash(portfolio, useToday());
  /** Shown only until a balance is entered. Below zero, it can't be right. */
  const workedOut = !current && check && check.workedOut >= 0 ? check.workedOut : null;
  const past = [...portfolio.cashEntries].sort((a, b) => b.enteredAt - a.enteredAt);

  async function save(): Promise<void> {
    const amount = parseAmount(balance);
    if (amount === null) return setProblem('Enter the new balance, such as 25,000.');
    if (await store.edit((data) => setCash(data, { id: crypto.randomUUID(), balance: amount, enteredAt: Date.now(), note: note.trim() || null }))) return;
    setBalance('');
    setNote('');
    setProblem(undefined);
  }

  return (
    <>
      <ScreenHeader title="Cash" />
      <Card isBrand>
        <div style={{ color: 'var(--on-brand)', fontWeight: 600 }}>{workedOut === null ? 'In your portfolio now' : `Worked out from ${check?.fileOn ? 'your files' : 'your records'}`}</div>
        <div style={{ font: '700 44px/1.1 var(--heading)' }}>{current || workedOut !== null ? formatCash(current?.balance ?? workedOut ?? 0, { isHidden }) : 'Not set'}</div>
        {current && <div>{describeSince('Set', current.enteredAt, now)}</div>}
        {workedOut !== null && <div>Not set yet</div>}
      </Card>
      {check && <><div style={{ height: 10 }} /><CashCheckCard check={check} /></>}
      <Row icon="graph" title="Cash over time" detail="A graph of any period" onClick={() => go({ screen: 'graph', id: 'cash' })} />
      <Row icon="list" title="Money in and out" detail={money ?? 'See if it all adds up'} onClick={() => go({ screen: 'money' })} />
      {portfolio.trades.length > 0 && <Row icon="tick" title="IG check" detail="Your stocks as IG shows them, to compare" onClick={() => go({ screen: 'ig-check' })} />}
      <div style={{ height: 8 }} />
      <Stack>
        <Field label="New cash balance, A$" inputMode="decimal" value={balance} problem={problem} onChange={(event) => setBalance(event.target.value)} />
        <Field label="Note, if you like" value={note} onChange={(event) => setNote(event.target.value)} />
      </Stack>
      <Actions><Button onClick={() => void save()}>Save</Button></Actions>
      <Note>This is the figure you type. A trade, or money in or out, changes it only if “Update cash too” is ticked.</Note>
      {past.length > 0 && <SectionTitle title="Past balances" note="Newest first" />}
      {past.map((entry, index) => {
        const before = past[index + 1];
        const change = before ? entry.balance - before.balance : null;
        return (
          <Row
            key={entry.id} title={formatDateTime(entry.enteredAt)} detail={entry.note}
            end={
              <span style={{ textAlign: 'right' }}>
                <strong style={{ display: 'block', fontSize: 17 }}>{formatCash(entry.balance, { isHidden })}</strong>
                {change !== null && <Move direction={moveColour(change)}>{formatMove(change, { decimals: 2, isHidden })}</Move>}
              </span>
            }
          />
        );
      })}
    </>
  );
}
