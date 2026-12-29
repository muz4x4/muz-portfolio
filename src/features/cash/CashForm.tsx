import { useState } from 'react';
import { dropOverride, parseAmount, typeCash } from '../../domain';
import { Actions, Button, Field, Note, Stack } from '../../ui';
import { useWorkspace } from '../hooks';
import styles from './cash.module.css';

/** For someone without a broker's files, whose cash is whatever they type. */
export function TypedCash() {
  return (
    <>
      <div style={{ height: 8 }} />
      <BalanceForm label="New cash balance, A$" hasNote />
      <Note>This is the figure you type. A trade, or money in or out, changes it only if “Update cash too” is ticked.</Note>
    </>
  );
}

/** Off unless the user wants a figure of their own in place of the one worked out from their files. */
export function CashOverride({ isOn }: { isOn: boolean }) {
  const { portfolio: store } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  const isTicked = isOn || isOpen;

  function change(isNowTicked: boolean): void {
    setIsOpen(isNowTicked);
    if (!isNowTicked && isOn) void store.edit(dropOverride);
  }

  return (
    <>
      <label className={styles.override}>
        <input type="checkbox" checked={isTicked} onChange={(event) => change(event.target.checked)} />
        <span>
          <b>Use my own figure</b>
          <small>{isOn ? 'Untick to go back to the figure from your files.' : isOpen ? 'Your files’ figure stays until you save one.' : 'Off, so cash comes from your files.'}</small>
        </span>
      </label>
      {isTicked && <BalanceForm label="Cash now, A$" />}
    </>
  );
}

function BalanceForm({ label, hasNote = false }: { label: string; hasNote?: boolean }) {
  const { portfolio: store } = useWorkspace();
  const [balance, setBalance] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string>();

  async function save(): Promise<void> {
    const amount = parseAmount(balance);
    if (amount === null) return setProblem('Enter the new balance, such as 25,000.');
    if (await store.edit((data) => typeCash(data, { id: crypto.randomUUID(), balance: amount, enteredAt: Date.now(), note: note.trim() || null }))) return;
    setBalance('');
    setNote('');
    setProblem(undefined);
  }

  return (
    <>
      <Stack>
        <Field label={label} inputMode="decimal" value={balance} problem={problem} onChange={(event) => setBalance(event.target.value)} />
        {hasNote && <Field label="Note, if you like" value={note} onChange={(event) => setNote(event.target.value)} />}
      </Stack>
      <Actions><Button onClick={() => void save()}>Save</Button></Actions>
    </>
  );
}
