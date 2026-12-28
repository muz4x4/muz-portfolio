import { useState, type FormEvent, type ReactNode } from 'react';
import {
  needsDirection, readMovementEntry, withKind, type MovementDirection, type MovementEntry, type MovementKind, type MovementProblems,
  type MovementValues,
} from '../../domain';
import { Actions, Button, Field, Segments, Stack } from '../../ui';
import { useToday } from '../hooks';
import { KIND_NAMES } from './movementText';

const KINDS = (['money-in', 'money-out', 'dividend', 'other'] as const).map((value) => ({ value, text: KIND_NAMES[value] }));
const DIRECTIONS: { value: MovementDirection; text: string }[] = [
  { value: 'added', text: 'Added to cash' },
  { value: 'taken', text: 'Taken from cash' },
];
const HINTS: Record<MovementKind, string> = {
  'money-in': 'Money you put in to invest',
  'money-out': 'A pension payment or withdrawal',
  dividend: 'What reached your cash, after any tax',
  other: 'A fee, interest or a correction',
};

interface MovementFormProps {
  entry: MovementEntry;
  submitText: string;
  onSubmit(values: MovementValues): void;
  /** Shown above the button, for what is typed so far. Null values mean it isn't complete yet. */
  children?: (values: MovementValues | null) => ReactNode;
}

/** Typed details of money in or out. Checks them, then hands them on. Saves nothing itself. */
export function MovementForm({ entry: initialEntry, submitText, onSubmit, children }: MovementFormProps) {
  const [entry, setEntry] = useState(initialEntry);
  const [problems, setProblems] = useState<MovementProblems>({});
  // Once shown, the direction stays until another kind is picked, so choosing one doesn't hide the choice.
  const [showsDirection, setShowsDirection] = useState(needsDirection(initialEntry));
  const today = useToday();
  const result = readMovementEntry(entry, today);
  const edit = (field: 'amount' | 'date' | 'note') => (event: { target: { value: string } }) => {
    setEntry({ ...entry, [field]: event.target.value });
    setProblems({ ...problems, [field]: undefined });
  };

  function pickKind(kind: MovementKind): void {
    const next = withKind(entry, kind);
    setEntry(next);
    setShowsDirection(needsDirection(next));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (result.ok) onSubmit(result.values);
    else setProblems(result.problems);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack>
        <Segments label="Kind" options={KINDS} value={entry.kind} onChange={pickKind} />
        {showsDirection && (
          <Segments label="Which way it went" options={DIRECTIONS} value={entry.direction} onChange={(direction) => setEntry({ ...entry, direction })} />
        )}
        <Field label="Amount, A$" inputMode="decimal" value={entry.amount} onChange={edit('amount')} problem={problems.amount} hint={HINTS[entry.kind]} />
        <Field label="Date" type="date" value={entry.date} onChange={edit('date')} problem={problems.date} max={today} />
        <Field label="Note, if you like" value={entry.note} onChange={edit('note')} />
      </Stack>
      {children?.(result.ok ? result.values : null)}
      <Actions><Button type="submit">{submitText}</Button></Actions>
    </form>
  );
}
