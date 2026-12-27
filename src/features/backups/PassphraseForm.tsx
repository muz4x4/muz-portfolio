import { useState, type FormEvent } from 'react';
import { Actions, Button, Field, Message, Stack } from '../../ui';
import { useApp } from '../hooks';

const SHORTEST = 12;

/** Chooses the words that lock every backup made on this device. */
export function PassphraseForm({ onDone }: { onDone(): void }) {
  const { backups } = useApp();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (first.trim().length < SHORTEST) return setProblem(`Use at least ${SHORTEST} letters. Four random words work well.`);
    if (first !== second) return setProblem('The two don’t match.');
    setIsSaving(true);
    try {
      await backups.setPassphrase(first);
      onDone();
    } catch {
      setProblem('It could not be saved. Close and reopen the app, then try again.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      <Stack>
        <Field label="Passphrase" type="password" autoComplete="new-password" value={first} onChange={(event) => setFirst(event.target.value)} hint="Four or more random words work well" />
        <Field label="Type it again" type="password" autoComplete="new-password" value={second} problem={problem} onChange={(event) => { setSecond(event.target.value); setProblem(undefined); }} />
        <Message tone="warning"><strong>Nobody can recover it.</strong> Forget it and your backups can’t be opened. Save it in a password manager.</Message>
      </Stack>
      <Actions><Button type="submit" disabled={isSaving}>{isSaving ? 'Setting it…' : 'Use this passphrase'}</Button></Actions>
    </form>
  );
}
