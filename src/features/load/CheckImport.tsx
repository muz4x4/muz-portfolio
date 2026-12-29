import { useMemo, useState, type ReactNode } from 'react';
import { buildPosition, cashNow, totalAmount, type Movement, type MovementKind, type Portfolio } from '../../domain';
import type { ImportPlan, OpenedFiles } from '../../services';
import { Actions, Button, formatDate, formatMoney, formatMove, formatUnits, MASK, MainAction, Message, Note, Row, SectionTitle } from '../../ui';
import { useApp, useStore } from '../hooks';
import { ImportQuestionCard } from './ImportQuestionCard';
import styles from './load.module.css';
import type { OtherChoices } from './LoadFilesSteps';

interface CheckImportProps {
  contents: OpenedFiles['contents'];
  saved: Portfolio;
  planFor(choices: OtherChoices): ImportPlan;
  onSave(choices: OtherChoices): Promise<void>;
  onTickers(): void;
  onCancel(): void;
}

/** Shows exactly what saving would do. Nothing has changed yet. */
export function CheckImport({ contents, saved, planFor, onSave, onTickers, onCancel }: CheckImportProps) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const isYahoo = contents.source === 'yahoo';
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  // Yahoo's cash lines are often just a balance someone typed, so they start left out.
  const [withMovements, setWithMovements] = useState(!isYahoo);
  const [withWatched, setWithWatched] = useState(contents.watched.length > 0);
  /** Null until the user chooses. Then cash is set only if the records look complete. */
  const [cashChoice, setCashChoice] = useState<boolean | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const others = { answers, withMovements, withWatched };
  const records = planFor({ ...others, withCash: false });
  const { cash, questions, problems } = records;
  const canSetCash = cash !== null && !cash.isWorkedOut && cash.balance >= 0;
  const withCash = canSetCash && (cashChoice ?? cash.isSuggested);
  const choices = { ...others, withCash };
  const plan = planFor(choices);
  const unanswered = questions.filter(({ id }) => answers[id] === undefined).length;
  const isNothingNew = plan.portfolio === saved;
  const currentCash = cashNow(saved)?.balance;
  const cashAfter = cashNow(plan.portfolio);
  const replaced = [...plan.replacedTrades, ...plan.replacedMovements];

  async function save(): Promise<void> {
    setIsSaving(true);
    await onSave(choices);
    setIsSaving(false);
  }

  return (
    <>
      <SectionTitle title="What will change" note="Nothing is saved yet" />
      <Row title="New trades" end={<strong>{plan.addedTrades.length}</strong>} />
      <NewMovements movements={plan.addedMovements} isHidden={isHidden} />
      {replaced.length > 0 && (
        <Row title="Updated from the file" detail="Ones you’d typed, or loaded from a screenshot, a statement or Yahoo. The file has the final word." end={<strong>{replaced.length}</strong>} />
      )}
      {plan.unchanged > 0 && <Row title="Already here" detail="Skipped, so nothing is added twice" end={<strong>{plan.unchanged}</strong>} />}

      {isYahoo && contents.movements.length > 0 && (
        <Choice isOn={withMovements} onChange={setWithMovements} title={`Include ${contents.movements.length === 1 ? 'the cash line' : `${contents.movements.length} cash lines`}`}>
          {contents.movements.length === 1 && contents.movements[0] ? `${formatMoney(contents.movements[0].amount, { isHidden })} on ${formatDate(contents.movements[0].date)}. ` : ''}
          Tick only if it’s real money in or out. Yahoo’s is often just a balance.
        </Choice>
      )}
      {contents.watched.length > 0 && (
        <Choice isOn={withWatched} onChange={setWithWatched} title="Add to your watchlist">{contents.watched.join(', ')}</Choice>
      )}
      {canSetCash && cash.balance !== currentCash && (
        <Choice isOn={withCash} onChange={setCashChoice} title={`Set cash to ${formatMoney(cash.balance, { decimals: 2, isHidden })}`}>
          {cash.statementOn
            ? `The closing cash on your statement of ${formatDate(cash.statementOn)}${cash.isSuggested ? '' : ', though you’ve typed a balance since'}`
            : cash.isFromTyped ? `The balance you typed, with ${plan.addedTrades.length === 1 ? 'this trade' : 'these trades'} counted${cash.isSuggested ? '' : '. You typed it after trading, so it may count them already'}`
              : 'Everything in, less everything out. It should match your broker’s cash figure'}{currentCash === undefined ? '' : `. Now ${formatMoney(currentCash, { decimals: 2, isHidden })}`}.
        </Choice>
      )}

      {cash?.isWorkedOut && cashAfter && (
        <Row
          title="Cash" end={<strong>{formatMoney(cashAfter.balance, { decimals: 2, isHidden })}</strong>}
          detail={cashAfter.source === 'override' ? 'Your own figure stays in use' : `Everything in, less everything out. It should match your broker’s cash figure${currentCash === undefined || currentCash === cashAfter.balance ? '' : `. Now ${formatMoney(currentCash, { decimals: 2, isHidden })}`}`}
        />
      )}

      {plan.portfolio.cashFileOn !== saved.cashFileOn && plan.portfolio.cashFileOn && (
        <Row title="Broker’s records up to" end={<strong>{formatDate(plan.portfolio.cashFileOn)}</strong>} />
      )}

      <div className={styles.message} style={{ display: 'grid', gap: 10 }}>
        {cash !== null && cash.statementOutBy !== 0 && unanswered === 0 && (
          <Message tone="warning">
            Your statement’s cash is {formatMoney(Math.abs(cash.statementOutBy), { decimals: 2, isHidden })} {cash.statementOutBy > 0 ? 'more' : 'less'} than the records here come to. A statement may be missing.
            Load any you’ve skipped, or use Update from IG.
          </Message>
        )}
        {cash !== null && cash.shortOn !== null && unanswered === 0 && (
          <Message tone="warning">On {formatDate(cash.shortOn)} these records spend more than there was. Something earlier may be missing, so download again from before you opened the account.</Message>
        )}
        {contents.warnings.map((warning) => <Message key={warning} tone="warning">{warning}</Message>)}
      </div>

      {questions.length > 0 && <SectionTitle title="The app isn’t sure" note={unanswered > 0 ? `${unanswered} to answer` : 'All answered'} />}
      {questions.map((question) => (
        <ImportQuestionCard
          key={question.id} question={question} instruments={{ ...saved.instruments, ...plan.portfolio.instruments }} answer={answers[question.id]} isHidden={isHidden}
          onAnswer={(answer) => setAnswers({ ...answers, [question.id]: answer })}
        />
      ))}

      {contents.leftOut.length > 0 && (
        <Fold title={`${contents.leftOut.length} left out`}>
          <ul className={styles.lines}>{contents.leftOut.map((line, index) => <li key={index}>{line}</li>)}</ul>
        </Fold>
      )}
      {!isNothingNew && <HoldingsAfter portfolio={plan.portfolio} isHidden={isHidden} />}

      {problems.length > 0 && unanswered === 0 && (
        <div className={styles.message}>
          <Message tone="problem">
            <strong>This can’t be saved yet.</strong> {problems.map(({ instrument, text }) => `${instrument.symbol} ${text}.`).join(' ')} Check the tickers, or download again from an earlier date.
            If you moved shares in from elsewhere, first add them by hand as “Already hold”, dated before that sale.
          </Message>
        </div>
      )}
      {isNothingNew && unanswered === 0 && <div className={styles.message}><Message tone="good">Nothing new in there. You’re up to date.</Message></div>}
      <Actions>
        {(isYahoo ? 0 : contents.trades.length) + (contents.statements?.trades.length ?? 0) + contents.slips.length > 0 && <Button look="raised" disabled={isSaving} onClick={onTickers}>Check the tickers again</Button>}
        <Button look="link" disabled={isSaving} onClick={onCancel}>Cancel</Button>
      </Actions>
      <MainAction>
        <Button disabled={isSaving || unanswered > 0 || problems.length > 0 || isNothingNew} onClick={() => void save()}>
          {isSaving ? 'Saving…' : unanswered > 0 ? 'Answer the questions first' : 'Save'}
        </Button>
      </MainAction>
    </>
  );
}

const KIND_ROWS: [kind: MovementKind, title: string, detail: string][] = [
  ['money-in', 'New money in', 'What you put in'],
  ['money-out', 'New payments out', 'Pension payments and withdrawals'],
  ['dividend', 'New dividends', ''],
  ['other', 'New fees and other', ''],
];

function NewMovements({ movements, isHidden }: { movements: Movement[]; isHidden: boolean }) {
  return KIND_ROWS.map(([kind, title, detail]) => {
    const list = movements.filter((movement) => movement.kind === kind);
    if (list.length === 0) return null;
    return <Row key={kind} title={`${title}: ${list.length}`} detail={detail} end={<strong>{formatMove(totalAmount(list), { decimals: 2, isHidden })}</strong>} />;
  });
}

/** The quickest check of all: do these match the broker's own list? */
function HoldingsAfter({ portfolio, isHidden }: { portfolio: Portfolio; isHidden: boolean }) {
  const held = useMemo(() => Object.values(portfolio.instruments)
    .map((instrument) => ({ instrument, units: buildPosition(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id)).units }))
    .filter(({ units }) => units > 0)
    .sort((a, b) => a.instrument.symbol.localeCompare(b.instrument.symbol)), [portfolio]);
  if (held.length === 0) return null;
  return (
    <Fold title={`You’d hold ${held.length} ${held.length === 1 ? 'stock' : 'stocks'}`}>
      <Note>Compare these with your broker’s list.</Note>
      {held.map(({ instrument, units }) => <Row key={instrument.id} title={instrument.symbol} detail={instrument.name} end={<strong>{isHidden ? MASK : formatUnits(units)}</strong>} />)}
    </Fold>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return <details className={styles.fold}><summary>{title}</summary>{children}</details>;
}

function Choice({ isOn, onChange, title, children }: { isOn: boolean; onChange(isOn: boolean): void; title: string; children: ReactNode }) {
  return (
    <label className={styles.choice}>
      <input type="checkbox" checked={isOn} onChange={(event) => onChange(event.target.checked)} />
      <span><b>{title}</b><small>{children}</small></span>
    </label>
  );
}
