import { useState, type FormEvent } from 'react';
import { adviseOnCash, parseAmount, USUAL_MONTHS, usualMonthlyOut, type CashGoals, type SliderChoice } from '../../domain';
import { Actions, Button, Card, Field, formatMoney, Stack } from '../../ui';
import { useApp, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import styles from './cashAndShares.module.css';
import { CALLS, describeAdvice } from './planText';
import type { Planning } from './usePlanning';

/** What the user's own rules make of their cash and prices now. Nothing shows until they have said how much cash they like. */
export function CashAdviceCard({ shares, cash, isPriceMissing, onShow }: Pick<Planning, 'shares' | 'cash' | 'isPriceMissing'> & { onShow(choice: SliderChoice): void }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const { choices } = useWorkspace();
  const { cashGoals } = useStore(choices);
  const [isEditing, setIsEditing] = useState(false);

  if (isEditing) return <Card><GoalsForm goals={cashGoals} onDone={(goals) => { if (goals) choices.change({ cashGoals: goals }); setIsEditing(false); }} /></Card>;
  if (!cashGoals) {
    return (
      <Card>
        <p>Say how much cash you like to keep, and this shows whether your cash and share prices lean towards selling, holding or buying.</p>
        <div className={styles.buttons}><Button look="raised" onClick={() => setIsEditing(true)}>Set my cash rules</Button></div>
      </Card>
    );
  }
  const advice = cash === null || isPriceMissing ? null : adviseOnCash(shares, cash, cashGoals);
  return (
    <Card>
      <div className={styles.callLabel}>
        <span>By your cash rules</span>
        <button type="button" aria-label="Change my cash rules" onClick={() => setIsEditing(true)}>Change</button>
      </div>
      {advice ? (
        <>
          <div className={styles.call} data-side={advice.call.split('-')[0]}>{CALLS[advice.call]}</div>
          <p>{describeAdvice(advice, cashGoals, isHidden)}</p>
          <details className={styles.how}>
            <summary>How it decides</summary>
            <p>Cash comes first: under the months you want to keep, it says Sell. Then prices: overbought shares let cash run a quarter over the part you like, and oversold ones a quarter under. Big needs both to point the same way.</p>
            <p>On past prices it did about as well as keeping your cash steady, with fewer trades. Being overbought didn’t warn of falls. It’s for information only.</p>
          </details>
        </>
      ) : <p>{cash === null ? 'Set your cash first, on the Cash screen.' : 'This needs a price for every share, and its history.'}</p>}
      {advice && advice.amount > 0 && (
        <div className={styles.buttons}>
          <Button look="light" onClick={() => onShow({ side: advice.call.startsWith('sell') ? 'sell' : 'buy', amount: advice.amount })}>Show which shares</Button>
        </div>
      )}
    </Card>
  );
}

function GoalsForm({ goals, onDone }: { goals: CashGoals | null; onDone(goals: CashGoals | null): void }) {
  const { movements } = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const recorded = usualMonthlyOut(movements, useToday());
  const [percent, setPercent] = useState(goals ? String(goals.percent) : '');
  const [monthlyOut, setMonthlyOut] = useState(goals ? String(goals.monthlyOut) : '');
  const [months, setMonths] = useState(String(goals?.months ?? USUAL_MONTHS));
  const [isTried, setIsTried] = useState(false);

  const amounts = { percent: parseAmount(percent), monthlyOut: monthlyOut.trim() === '' ? 0 : parseAmount(monthlyOut), months: parseAmount(months) };
  const problems = {
    percent: amounts.percent === null || amounts.percent > 100 ? 'Enter a figure from 0 to 100.' : undefined,
    monthlyOut: amounts.monthlyOut === null ? 'Enter an amount, such as 1,000, or leave it empty.' : undefined,
    months: amounts.months === null || amounts.months > 120 ? 'Enter a figure from 0 to 120.' : undefined,
  };

  function save(event: FormEvent): void {
    event.preventDefault();
    setIsTried(true);
    const { percent: share, monthlyOut: out, months: kept } = amounts;
    if (share === null || out === null || kept === null || Object.values(problems).some(Boolean)) return;
    onDone({ percent: share, monthlyOut: out, months: kept });
  }

  return (
    <form onSubmit={save} noValidate className={styles.goals}>
      <Stack>
        <Field label="Cash I like to hold, % of shares and cash" inputMode="decimal" value={percent} problem={isTried ? problems.percent : undefined} hint="A middle, not a limit. It can run lower when prices are down, and higher when they’re up." onChange={(event) => setPercent(event.target.value)} />
        <Field
          label="What I take out each month, $" inputMode="decimal" value={monthlyOut} problem={isTried ? problems.monthlyOut : undefined}
          hint={recorded === null ? 'Leave it empty if you don’t.' : `Your records show about ${formatMoney(recorded, { isHidden })} a month lately.`} onChange={(event) => setMonthlyOut(event.target.value)}
        />
        <Field label="Months of that to always keep" inputMode="decimal" value={months} problem={isTried ? problems.months : undefined} hint="So a fall in prices doesn’t force you to sell." onChange={(event) => setMonths(event.target.value)} />
      </Stack>
      <Actions>
        <Button type="submit">Save</Button>
        <Button look="raised" onClick={() => onDone(null)}>Cancel</Button>
      </Actions>
    </form>
  );
}
