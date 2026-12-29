import { useState } from 'react';
import { cashByDay, isCashWorkedOut } from '../../domain';
import { Actions, Button, formatCash, formatDate, formatDateTime, formatMove, Move, moveColour, Row, SectionTitle } from '../../ui';
import { useApp, usePortfolio, useStore } from '../hooks';
import styles from './cash.module.css';
import { describeCashDay } from './cashDayText';

const SHOWN_AT_FIRST = 15;

interface Line {
  id: string;
  title: string;
  detail: string | null;
  balance: number;
  change: number | null;
}

/** Where a broker's files are loaded, only what they say. Otherwise the balances typed are all there is. */
export function PastBalances() {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const [areAllShown, setAreAllShown] = useState(false);
  const isWorkedOut = isCashWorkedOut(portfolio);
  const lines: Line[] = isWorkedOut
    ? cashByDay(portfolio).map((day) => ({ id: day.date, title: formatDate(day.date), detail: describeCashDay(day, portfolio.instruments), balance: day.value, change: day.change }))
    : [...portfolio.cashEntries].sort((a, b) => a.enteredAt - b.enteredAt).map(({ id, enteredAt, note, balance }, index, all) => {
      const before = all[index - 1];
      return { id, title: formatDateTime(enteredAt), detail: note, balance, change: before ? balance - before.balance : null };
    });
  if (lines.length === 0) return null;
  const newestFirst = lines.reverse();

  return (
    <>
      <SectionTitle title="Past balances" note={isWorkedOut ? 'From your files, newest first' : 'Newest first'} />
      {(areAllShown ? newestFirst : newestFirst.slice(0, SHOWN_AT_FIRST)).map(({ id, title, detail, balance, change }) => (
        <Row
          key={id} title={title} detail={detail}
          end={
            <span className={styles.homeEnd}>
              <strong>{formatCash(balance, { isHidden })}</strong>
              {change !== null && <Move direction={moveColour(change)}>{formatMove(change, { decimals: 2, isHidden })}</Move>}
            </span>
          }
        />
      ))}
      {!areAllShown && lines.length > SHOWN_AT_FIRST && <Actions><Button look="plain" onClick={() => setAreAllShown(true)}>Show all {lines.length}</Button></Actions>}
    </>
  );
}
