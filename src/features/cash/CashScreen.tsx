import { useState } from 'react';
import { latestCash, parseAmount, setCash } from '../../domain';
import { Actions, Button, Card, Field, formatDateTime, formatMoney, formatMove, Move, moveColour, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { describeSince } from '../describeSince';
import { useApp, useMoneySummary, useNow, usePortfolio, useStore, useWorkspace } from '../hooks';
import { describeBalance } from '../money/movementText';
import { go } from '../router';

/** The cash balance: one figure the user types, with its past values. */
export function CashScreen() {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const now = useNow(60_000);
  const check = describeBalance(useMoneySummary(), isHidden);
  const [balance, setBalance] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string>();
  const current = latestCash(portfolio);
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
        <div style={{ color: 'var(--on-brand)', fontWeight: 600 }}>In your portfolio now</div>
        <div style={{ font: '700 44px/1.1 var(--heading)' }}>{current ? formatMoney(current.balance, { isHidden }) : 'Not set'}</div>
        {current && <div>{describeSince('Set', current.enteredAt, now)}</div>}
      </Card>
      <Row icon="list" title="Money in and out" detail={check ?? 'See if it all adds up'} onClick={() => go({ screen: 'money' })} />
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
                <strong style={{ display: 'block', fontSize: 17 }}>{formatMoney(entry.balance, { isHidden })}</strong>
                {change !== null && <Move direction={moveColour(change)}>{formatMove(change, { isHidden })}</Move>}
              </span>
            }
          />
        );
      })}
    </>
  );
}
