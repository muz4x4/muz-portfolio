import type { Instrument, Movement, Trade } from '../../domain';
import type { ImportQuestion } from '../../services';
import { formatDate, formatMoney, formatMove, formatUnits, MASK, Segments } from '../../ui';
import styles from './load.module.css';

interface ImportQuestionCardProps {
  question: ImportQuestion;
  instruments: Record<string, Instrument>;
  answer: boolean | undefined;
  isHidden: boolean;
  onAnswer(answer: boolean): void;
}

/** What each question says. */
const WORDS: Record<ImportQuestion['kind'], { ask: string; yes: string; no: string }> = {
  'same-trade': { ask: 'Are these the same trade?', yes: 'Same, use the file', no: 'Different, keep both' },
  'slip-again': { ask: 'You already have a trade just like this one, under a different reference. Is it the same trade?', yes: 'Same, leave it out', no: 'Different, add it' },
  'changed-trade': { ask: 'You changed this trade after it was loaded. Which is right?', yes: 'The file', no: 'Mine' },
  opening: { ask: 'You added this as “Already hold”, and the file has the trades behind it. Which should count?', yes: 'The file’s trades', no: 'Mine' },
  'in-opening': { ask: 'You added this as “Already hold”. Does it already count this?', yes: 'Yes, leave it out', no: 'No, add it' },
  yahoo: { ask: 'These came from Yahoo, and your broker’s files don’t show them. The broker’s files are the better record. Remove them?', yes: 'Remove them', no: 'Keep them' },
  'same-movement': { ask: 'Are these the same payment?', yes: 'Same, use the file', no: 'Different, keep both' },
  'changed-movement': { ask: 'You changed this payment after it was loaded. Which is right?', yes: 'The file', no: 'Mine' },
};

export function ImportQuestionCard({ question, instruments, answer, isHidden, onAnswer }: ImportQuestionCardProps) {
  const { ask, yes, no } = WORDS[question.kind];
  const describeTrade = ({ side, units, instrumentId, totalHome, date }: Trade) =>
    `${{ buy: 'Bought', sell: 'Sold', opening: 'Held' }[side]} ${isHidden ? MASK : formatUnits(units)} ${instruments[instrumentId]?.symbol ?? ''}, ${formatMoney(totalHome, { decimals: 2, isHidden })}, ${formatDate(date)}`;
  const describeMovement = ({ amount, date, note }: Movement) => `${formatMove(amount, { decimals: 2, isHidden })}, ${formatDate(date)}${note ? `, ${note}` : ''}`;

  return (
    <section className={styles.question}>
      <p>{ask}</p>
      <dl>
        {question.kind === 'yahoo' ? (
          <><dt>From Yahoo</dt><dd>{describeYahoo(question.trades.length, question.movements.length)}</dd></>
        ) : question.kind === 'in-opening' ? (
          <><dt>Yours</dt><dd>{describeTrade(question.saved)}</dd><dt>New</dt>{question.incoming.map((trade) => <dd key={trade.id}>{describeTrade(trade)}</dd>)}</>
        ) : question.kind === 'opening' ? (
          <><dt>Yours</dt><dd>{describeTrade(question.saved)}</dd><dt>File</dt><dd>{question.incoming.length} trades, from {formatDate(earliest(question.incoming))}</dd></>
        ) : question.kind === 'same-trade' || question.kind === 'changed-trade' || question.kind === 'slip-again' ? (
          <><dt>Yours</dt><dd>{describeTrade(question.saved)}</dd><dt>{question.kind === 'slip-again' ? 'Screenshot' : 'File'}</dt><dd>{describeTrade(question.incoming)}</dd></>
        ) : (
          <><dt>Yours</dt><dd>{describeMovement(question.saved)}</dd><dt>File</dt><dd>{describeMovement(question.incoming)}</dd></>
        )}
      </dl>
      <Segments
        label={ask} options={[{ value: 'yes', text: yes }, { value: 'no', text: no }]}
        value={answer === undefined ? null : answer ? 'yes' : 'no'} onChange={(value) => onAnswer(value === 'yes')}
      />
    </section>
  );
}

function describeYahoo(trades: number, payments: number): string {
  return [trades > 0 && `${trades} ${trades === 1 ? 'trade' : 'trades'}`, payments > 0 && `${payments} cash ${payments === 1 ? 'line' : 'lines'}`].filter(Boolean).join(' and ');
}

function earliest(trades: readonly Trade[]): string {
  return trades.reduce((first, trade) => (trade.date < first ? trade.date : first), trades[0]?.date ?? '');
}
