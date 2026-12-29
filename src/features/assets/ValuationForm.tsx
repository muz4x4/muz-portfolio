import { useState, type FormEvent } from 'react';
import { readValuationEntry, unusualBeside, type Valuation, type ValuationEntry, type ValuationProblems, type ValuationValues } from '../../domain';
import { Actions, Button, Field, formatDate, formatMoney, Message, Stack } from '../../ui';
import { useApp, useStore, useToday } from '../hooks';

interface ValuationFormProps {
  /** Set when the asset itself is being added, so its name is asked for first. */
  asksName?: boolean;
  entry: ValuationEntry;
  /** The asset's other valuations, oldest first. */
  others: readonly Valuation[];
  submitText: string;
  /** Gives back a problem to show, or null once it is saved. */
  onSubmit(values: ValuationValues, name: string): Promise<string | null>;
}

/** Typed details of a valuation. A value that looks like a slip must be confirmed before it is saved. */
export function ValuationForm({ asksName = false, entry: initialEntry, others, submitText, onSubmit }: ValuationFormProps) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const today = useToday();
  const [name, setName] = useState('');
  const [nameProblem, setNameProblem] = useState<string>();
  const [entry, setEntry] = useState(initialEntry);
  const [problems, setProblems] = useState<ValuationProblems>({});
  const [doubt, setDoubt] = useState<Valuation | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const edit = (field: keyof ValuationEntry) => (event: { target: { value: string } }) => {
    setEntry({ ...entry, [field]: event.target.value });
    setProblems({ ...problems, [field]: undefined });
    setDoubt(null);
  };

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (isSaving) return;
    const result = readValuationEntry(entry, today);
    const isNameMissing = asksName && name.trim() === '';
    setNameProblem(isNameMissing ? 'Give it a name, such as Car.' : undefined);
    if (!result.ok) return setProblems(result.problems);
    if (isNameMissing) return;
    // A new comment alone is no reason to ask again.
    const isSameValue = entry.value === initialEntry.value && entry.date === initialEntry.date;
    const unusual = isSameValue ? null : unusualBeside(result.values, others);
    if (unusual && !doubt) return setDoubt(unusual);
    setIsSaving(true);
    const problem = await onSubmit(result.values, name.trim());
    setIsSaving(false);
    if (problem && asksName) setNameProblem(problem);
  }

  const typed = readValuationEntry(entry, today);
  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Stack>
        {asksName && <Field label="Name" value={name} maxLength={40} autoCapitalize="words" problem={nameProblem} hint="Such as Home, Car or Boat. You can change it later." onChange={(event) => { setName(event.target.value); setNameProblem(undefined); }} />}
        <Field label="What it’s worth, $" inputMode="decimal" isLarge value={entry.value} onChange={edit('value')} problem={problems.value} />
        <Field label="Date of this value" type="date" value={entry.date} max={today} onChange={edit('date')} problem={problems.date} />
        <Field label="Comment, if you like" value={entry.comment} maxLength={200} onChange={edit('comment')} hint="Such as where the figure came from" />
        {doubt && typed.ok && (
          <Message tone="warning"><strong>Is {formatMoney(typed.values.value, { isHidden })} right?</strong> It was {formatMoney(doubt.value, { isHidden })} on {formatDate(doubt.date)}. Check the number of zeros.</Message>
        )}
      </Stack>
      <Actions><Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : doubt ? 'Yes, save it' : submitText}</Button></Actions>
    </form>
  );
}
