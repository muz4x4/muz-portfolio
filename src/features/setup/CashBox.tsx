import { useState, type FormEvent } from 'react';
import { cashNow, checkCash, typeCash } from '../../domain';
import { Button, Field, formatCash, Message, SectionTitle, Stack } from '../../ui';
import { describeCashCheck } from '../cash/cashCheckText';
import { useWorkedOutCash } from '../cash/useWorkedOutCash';
import { useApp, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import { readCash } from './cashEntry';

/** Asks for the cash balance, unless it already matches the user's files. */
export function CashBox() {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const today = useToday();
  const applyBalance = useWorkedOutCash();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();
  const current = cashNow(portfolio);
  const check = checkCash(portfolio, today);
  const worked = check && describeCashCheck(check, today, isHidden);
  const { balance, action } = readCash(text);

  if (worked && current?.source === 'records') {
    return (
      <>
        <SectionTitle title="Cash" />
        <Stack>
          <strong style={{ font: '700 40px/1.1 var(--heading)' }}>{worked.workedOut}</strong>
          <p>Worked out from your files, so there’s nothing to type. Check it against your broker’s own cash figure. If it’s wrong, you can type your own on the Cash page.</p>
        </Stack>
      </>
    );
  }

  // Only the button saves. Saving on leaving the box could store a figure nobody meant to keep.
  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (balance === null) return setProblem('Enter an amount, such as 25,000.');
    if (await store.edit((data) => typeCash(data, { id: crypto.randomUUID(), balance, enteredAt: Date.now(), note: null }))) return;
    setText('');
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      <SectionTitle title="Cash" />
      <Stack>
        {current && <Message tone="good"><strong>Cash saved: {formatCash(current.balance, { isHidden })}</strong>. To change it, type a new figure.</Message>}
        {check && worked?.canUse && (
          <>
            <p>Worked out from {worked.source}, cash should be {worked.workedOut}{worked.gap && `, so what you saved is out by ${worked.gap}`}.</p>
            <Button look="raised" onClick={() => void applyBalance(check.workedOut)}>Use {worked.workedOut}</Button>
          </>
        )}
        <p>{worked?.canUse ? 'Or type' : 'Type'} the cash figure your broker shows, such as Funds in IG. A round figure is fine.</p>
        <Field
          label="Cash in your portfolio, A$" isLarge inputMode="decimal" enterKeyHint="done" value={text} problem={problem}
          hint={balance === null ? undefined : 'Not saved yet. Tap the button below.'}
          onChange={(event) => { setText(event.target.value); setProblem(undefined); }}
        />
        <Button type="submit" look={balance === null ? 'plain' : 'light'}>{action}</Button>
      </Stack>
    </form>
  );
}
