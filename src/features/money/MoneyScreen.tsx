import type { ReactNode } from 'react';
import {
  byFinancialYear, cashRecord, newestFirst, totalAmount, type MoneySummary, type Movement, type MovementKind,
} from '../../domain';
import {
  Actions, Button, Card, formatDate, formatMoney, formatMove, Icon, Move, moveColour, Note, Row, ScreenHeader, SectionTitle,
} from '../../ui';
import { UpdateFromIg } from '../guides';
import { useApp, useMoneySummary, usePortfolio, useStore } from '../hooks';
import { go, goBack } from '../router';
import styles from './money.module.css';
import { describeBalance } from './movementText';

/** What went in, what came out and what was made, set against what there is now. */
export function MoneyScreen() {
  const summary = useMoneySummary();
  const { movements, cashFileOn } = usePortfolio();
  const ofKind = (kind: MovementKind) => movements.filter((movement) => movement.kind === kind);
  const moneyIn = ofKind('money-in');
  const moneyOut = ofKind('money-out');
  const hasStarted = moneyIn.length > 0;

  return (
    <>
      <ScreenHeader title="Money in and out" onBack={goBack} />
      {hasStarted ? <BalanceCard summary={summary} /> : <StartCard />}
      {hasStarted && (
        <>
          <div style={{ height: 12 }} />
          <Statement summary={summary} />
          <Actions>
            <Button look="plain" onClick={() => go({ screen: 'add-movement' })}>Add money in or out</Button>
            {cashFileOn && <UpdateFromIg look="plain" />}
            <Button look="plain" onClick={() => go({ screen: 'load-files' })}>Load broker files</Button>
          </Actions>
        </>
      )}
      <Years title="Money out" movements={moneyOut} emptyText="No payments out yet. Add each pension payment or withdrawal here." />
      {hasStarted && <Years title="Money in" movements={moneyIn} />}
      <Extras dividends={ofKind('dividend')} other={ofKind('other')} />
    </>
  );
}

function StartCard() {
  return (
    <Card isBrand>
      <h2 className={styles.answer}>See if it all adds up</h2>
      <p className={styles.brandText}>
        Add the money you put in and the payments you took out. This page adds your profit and checks the total against what you have now.
      </p>
      <p className={styles.brandText}>Leave out what you paid for any stock marked “Already hold”. It’s counted for you.</p>
      <div className={styles.cardActions}>
        <Button look="light" onClick={() => go({ screen: 'add-movement' })}>Add money in or out</Button>
        <Button look="light" onClick={() => go({ screen: 'load-files' })}>Load broker files</Button>
      </div>
    </Card>
  );
}

function BalanceCard({ summary }: { summary: MoneySummary }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const { gap, isBalanced } = summary;
  const updateCash = (text: string) => <div className={styles.cardActions}><Button look="light" onClick={() => go({ screen: 'cash' })}>{text}</Button></div>;

  if (summary.isCashWorkedOut) {
    return (
      <Card isBrand>
        <h2 className={styles.answer}>{describeBalance(summary, isHidden)}</h2>
        <p className={styles.brandText}>Cash is worked out from these same entries, so this page always adds up and can’t show a missing one. To be sure, compare your cash with your broker’s own figure.</p>
        {updateCash('See your cash')}
      </Card>
    );
  }
  if (gap === null) {
    return (
      <Card isBrand>
        <h2 className={styles.answer}>Does it balance?</h2>
        <p className={styles.brandText}>Enter your cash balance and this page can check it.</p>
        {updateCash('Enter your cash')}
      </Card>
    );
  }
  return (
    <Card isBrand>
      <h2 className={styles.answer} data-tone={isBalanced ? 'good' : 'warning'}>
        <Icon name={isBalanced ? 'tick' : 'warning'} size={30} weight={3} />
        {describeBalance(summary, isHidden)}
      </h2>
      {isBalanced
        ? <p className={styles.brandText}>What you put in, less what you took out, plus your profit, matches what you have now.</p>
        : <LikelyCause gap={gap} />}
      {!isBalanced && updateCash('Update cash')}
    </Card>
  );
}

function LikelyCause({ gap }: { gap: number }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const { balance, shortOn } = cashRecord(usePortfolio());
  const isMore = gap > 0;
  return (
    <>
      <p className={styles.brandText}>
        {isMore
          ? 'You have more than your records explain. Some money in probably hasn’t been entered.'
          : 'You have less than your records say. A payment out probably hasn’t been entered, or your cash figure is out of date.'}
      </p>
      {isMore && shortOn && <p className={styles.brandText}>Your records first run short of cash on {formatDate(shortOn)}, so look on or before that day.</p>}
      {!isMore && balance >= 0 && <p className={styles.brandText}>Your records say cash should be {formatMoney(balance, { decimals: 2, isHidden })}.</p>}
    </>
  );
}

/** The sum behind the answer, with cents so that it can be checked by hand. */
function Statement({ summary }: { summary: MoneySummary }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const { moneyIn, moneyOut, openingCost, heldProfit, salesProfit, dividends, other, expected, stocks, cash, gap, isBalanced, countedAtCost } = summary;
  const plain = (amount: number) => formatMove(amount, { decimals: 2, isHidden });
  const profit = (amount: number) => <Move direction={moveColour(amount)}>{plain(amount)}</Move>;
  const total = (amount: number) => formatMoney(amount, { decimals: 2, isHidden });

  return (
    <>
      <Card>
        <dl className={styles.statement}>
          <Line name="Money in">{plain(moneyIn)}</Line>
          <Line name="Money out">{plain(-moneyOut)}</Line>
          {openingCost > 0 && <Line name="Stocks you already held, at cost">{plain(openingCost)}</Line>}
          <Line name="Profit on stocks held">{profit(heldProfit)}</Line>
          <Line name="Profit on sales">{profit(salesProfit)}</Line>
          <Line name="Dividends">{profit(dividends)}</Line>
          {other !== 0 && <Line name="Fees and other">{profit(other)}</Line>}
          <Line name="Should be worth" isTotal>{total(expected)}</Line>
          <Line name="Cash">{cash === null ? 'Not set' : formatMoney(cash, { symbol: '$', decimals: 2, isHidden })}</Line>
          <Line name="Stocks">{formatMoney(stocks, { symbol: '$', decimals: 2, isHidden })}</Line>
          <Line name="Is worth" isTotal>{cash === null ? '–' : total(cash + stocks)}</Line>
          {gap !== null && Math.abs(gap) >= 0.005 && (
            <div className={styles.gap} data-tone={isBalanced ? undefined : 'warning'}><dt>{isBalanced ? 'Rounding' : 'Unexplained'}</dt><dd>{plain(gap)}</dd></div>
          )}
        </dl>
      </Card>
      {countedAtCost > 0 && (
        <Note>{countedAtCost === 1 ? '1 stock has no price, so it’s' : `${countedAtCost} stocks have no price, so they’re`} counted at cost here.</Note>
      )}
    </>
  );
}

function Line({ name, isTotal = false, children }: { name: string; isTotal?: boolean; children: ReactNode }) {
  return <div className={isTotal ? styles.total : undefined}><dt>{name}</dt><dd>{children}</dd></div>;
}

/** A list split into financial years, with only the latest open, because payments add up to a long one. */
function Years({ title, movements, emptyText }: { title: string; movements: Movement[]; emptyText?: string }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const total = <strong className={styles.amount} style={{ color: 'var(--ink)' }}>{formatMoney(Math.abs(totalAmount(movements)), { decimals: 2, isHidden })}</strong>;
  return (
    <>
      <SectionTitle title={title} note={movements.length > 0 && <>{countOf(movements)}, {total}</>} />
      {movements.length === 0 && <Note>{emptyText}</Note>}
      {byFinancialYear(movements).map((year, index) => (
        <Fold key={year.name} title={`${year.name} financial year`} movements={year.movements} isOpen={index === 0} />
      ))}
    </>
  );
}

function Extras({ dividends, other }: { dividends: Movement[]; other: Movement[] }) {
  if (dividends.length + other.length === 0) return null;
  return (
    <>
      <SectionTitle title="Dividends and other" />
      {dividends.length > 0 && <Fold title="Dividends" movements={newestFirst(dividends)} />}
      {other.length > 0 && <Fold title="Fees, interest and other" movements={newestFirst(other)} />}
    </>
  );
}

function Fold({ title, movements, isOpen = false }: { title: string; movements: Movement[]; isOpen?: boolean }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const show = (amount: number) => formatMove(amount, { decimals: 2, isHidden });
  return (
    <details className={styles.fold} open={isOpen}>
      <summary>
        <Icon name="next" size={18} weight={2.5} />
        <span className={styles.foldText}>{title}<small>{countOf(movements)}</small></span>
        <span className={styles.amount}>{show(totalAmount(movements))}</span>
      </summary>
      {movements.map(({ id, date, note, amount }) => (
        <Row
          key={id} title={formatDate(date)} detail={note} end={<span className={styles.amount}>{show(amount)}</span>}
          onClick={() => go({ screen: 'edit-movement', id })}
        />
      ))}
    </details>
  );
}

function countOf({ length }: readonly unknown[]): string {
  return length === 1 ? '1 entry' : `${length} entries`;
}
